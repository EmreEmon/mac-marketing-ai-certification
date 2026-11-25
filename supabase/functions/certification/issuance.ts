import type { SupabaseClient } from "npm:@supabase/supabase-js@2.116.0";
import { dispatchCertificateToZapier } from "./core.ts";

export const COURSE_ID = "d31e2a90-b648-4c77-9a3b-04d8e6f12001";
const CERTIFICATE_FIELDS =
  "status,provider_certificate_id,verification_url,pdf_url,image_url,issued_at,last_error_code";

type Certificate = {
  status: string;
  provider_certificate_id?: string | null;
  verification_url?: string | null;
  pdf_url?: string | null;
  image_url?: string | null;
  issued_at?: string | null;
  last_error_code?: string | null;
};

export type CertificateResult = {
  httpStatus: number;
  claimed: boolean;
  body:
    | { eligibility: unknown; certificate: Certificate | null }
    | { error: string };
};

export function isHeldCertificateCandidate(
  certificate: {
    status: string;
    last_error_code: string | null;
  } | null,
) {
  return !certificate || (certificate.status === "failed" &&
    certificate.last_error_code === "configuration_missing");
}

export async function issueCertificate({
  service,
  learner,
  webhookUrl,
  claimMode,
  fetcher = fetch,
}: {
  service: SupabaseClient;
  learner: { id: string; email?: string };
  webhookUrl: string | undefined;
  claimMode: "automatic" | "explicit" | "held";
  fetcher?: typeof fetch;
}): Promise<CertificateResult> {
  async function readIssuedCertificate(
    issuanceId: string,
  ): Promise<Certificate | null> {
    const { data, error } = await service.from("certificate_issuances")
      .select(CERTIFICATE_FIELDS).eq("id", issuanceId).eq("user_id", learner.id)
      .eq("course_id", COURSE_ID).eq("status", "issued").maybeSingle();
    if (error) throw new Error("certificate_status_unavailable");
    return data;
  }

  async function lookupRecipient(): Promise<
    | { name: string; email: string }
    | { httpStatus: number; error: string; message: string }
  > {
    const { data: profile, error } = await service.from("profiles")
      .select("first_name,last_name").eq("id", learner.id).maybeSingle();
    if (error) {
      return {
        httpStatus: 503,
        error: "learner_identity_unavailable",
        message: "Certificate identity could not be looked up.",
      };
    }
    const name = profile
      ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim()
      : "";
    const email = learner.email?.trim();
    if (!email || !name) {
      return {
        httpStatus: 422,
        error: "learner_identity_incomplete",
        message: "Certificate identity is incomplete.",
      };
    }
    return { name, email };
  }

  const heldRecipient = claimMode === "held" ? await lookupRecipient() : null;
  if (heldRecipient && "error" in heldRecipient) {
    return {
      httpStatus: heldRecipient.httpStatus,
      claimed: false,
      body: { error: heldRecipient.error },
    };
  }

  const { data: claim, error: claimError } = claimMode === "held"
    ? await service.rpc("claim_held_certificate_issuance", {
      p_user_id: learner.id,
    })
    : await service.rpc("claim_certificate_issuance", {
      p_user_id: learner.id,
      p_retry_failed: claimMode === "explicit",
    });
  if (claimError) throw new Error("certificate_claim_failed");
  if (!claim?.claimed) {
    const result = typeof claim?.eligible === "boolean"
      ? { data: claim, error: null }
      : await service.rpc("get_certificate_eligibility_for_user", {
        p_user_id: learner.id,
      });
    if (result.error) throw new Error("certificate_eligibility_unavailable");
    const certificate = claim?.status === "issued"
      ? await readIssuedCertificate(claim.issuanceId)
      : claim?.status
      ? {
        status: claim.status,
        provider_certificate_id: claim.providerCertificateId ?? null,
        verification_url: claim.verificationUrl ?? null,
        pdf_url: claim.pdfUrl ?? null,
      }
      : null;
    return {
      httpStatus: 200,
      claimed: false,
      body: { eligibility: result.data, certificate },
    };
  }

  const issuanceId = claim.issuanceId as string;
  const claimToken = claim.claimToken as string;
  async function finish(
    status: string,
    errorCode: string | null = null,
    message: string | null = null,
  ): Promise<Certificate> {
    const { data, error } = await service.from("certificate_issuances")
      .update({
        status,
        claim_token: null,
        last_error_code: errorCode,
        last_error_message: message,
      }).eq("id", issuanceId).eq("claim_token", claimToken)
      .select(CERTIFICATE_FIELDS).maybeSingle();
    if (error) throw new Error("certificate_status_write_failed");
    if (data) return data;

    // Certopus can report issuance before the Catch Hook response settles.
    const issued = await readIssuedCertificate(issuanceId);
    if (!issued) throw new Error("certificate_status_write_failed");
    return issued;
  }

  if (!webhookUrl) {
    await finish(
      "failed",
      "configuration_missing",
      "Zapier certificate webhook is not configured.",
    );
    return {
      httpStatus: 503,
      claimed: true,
      body: { error: "certificate_service_not_configured" },
    };
  }
  const recipient = heldRecipient ?? await lookupRecipient();
  if ("error" in recipient) {
    await finish("failed", recipient.error, recipient.message);
    return {
      httpStatus: recipient.httpStatus,
      claimed: true,
      body: { error: recipient.error },
    };
  }

  let certificate: Certificate;
  try {
    await dispatchCertificateToZapier(
      webhookUrl,
      {
        issuanceId,
        idempotencyKey: issuanceId,
        learner: { email: recipient.email, name: recipient.name },
        course: { id: COURSE_ID, title: "Marketing AI Certification" },
      },
      fetcher,
      AbortSignal.timeout(12000),
    );
    certificate = await finish("queued");
  } catch (error) {
    const providerError = error as {
      message?: string;
      responseReceived?: boolean;
      status?: number;
    };
    const invalidWebhook = providerError?.message === "zapier_webhook_invalid";
    const rejected = Boolean(providerError?.responseReceived);
    const providerStatus = providerError?.status ?? 0;
    const failed = invalidWebhook ||
      (rejected && providerStatus > 0 && providerStatus < 500 &&
        providerStatus !== 408);
    const errorCode = invalidWebhook
      ? "zapier_webhook_invalid"
      : rejected
      ? "zapier_webhook_rejected"
      : "issuance_unavailable";
    certificate = await finish(
      failed ? "failed" : "reconciliation_required",
      errorCode,
      failed
        ? "Certificate issuance failed. Retry is available."
        : "The provider result must be reconciled before retrying.",
    );
  }
  return {
    httpStatus: 200,
    claimed: true,
    body: {
      eligibility: { eligible: true, reason: "eligible" },
      certificate,
    },
  };
}
