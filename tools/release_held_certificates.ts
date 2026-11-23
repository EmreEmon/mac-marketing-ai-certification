import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.116.0";
import { validateCertificateWebhook } from "../supabase/functions/certification/core.ts";
import {
  COURSE_ID,
  isHeldCertificateCandidate,
  issueCertificate,
} from "../supabase/functions/certification/issuance.ts";

export async function releaseHeldCertificates({
  service,
  webhookUrl,
  fetcher,
}: {
  service: SupabaseClient;
  webhookUrl?: string;
  fetcher?: typeof fetch;
}) {
  const counts = { candidates: 0, queued: 0, skipped: 0, stopped: false };
  const pageSize = 100;
  let afterUserId: string | undefined;

  // Fail before a claim if the operator supplied an invalid webhook.
  if (webhookUrl !== undefined) validateCertificateWebhook(webhookUrl);

  while (true) {
    let query = service.from("learner_assessment_attempts").select("user_id")
      .eq("course_id", COURSE_ID).eq("assessment_kind", "final")
      .eq("status", "submitted").eq("passed", true)
      .order("user_id").limit(pageSize);
    if (afterUserId) query = query.gt("user_id", afterUserId);
    const { data: rows, error } = await query;
    if (error) return { ...counts, stopped: true };

    for (const userId of new Set(rows.map((row) => row.user_id as string))) {
      const { data: eligibility, error: eligibilityError } = await service.rpc(
        "get_certificate_eligibility_for_user",
        { p_user_id: userId },
      );
      if (eligibilityError || typeof eligibility?.eligible !== "boolean") {
        return { ...counts, stopped: true };
      }
      if (!eligibility.eligible) {
        counts.skipped++;
        continue;
      }

      const { data: certificate, error: issuanceError } = await service.from(
        "certificate_issuances",
      ).select("status,last_error_code").eq("user_id", userId)
        .eq("course_id", COURSE_ID).maybeSingle();
      if (issuanceError) return { ...counts, stopped: true };
      if (!isHeldCertificateCandidate(certificate)) {
        counts.skipped++;
        continue;
      }

      counts.candidates++;
      if (webhookUrl === undefined) continue;
      try {
        const { data, error: userError } = await service.auth.admin.getUserById(
          userId,
        );
        if (userError) return { ...counts, stopped: true };
        if (!data.user?.email) {
          counts.skipped++;
          continue;
        }
        const result = await issueCertificate({
          service,
          learner: data.user,
          webhookUrl,
          claimMode: "held",
          fetcher,
        });
        if (result.httpStatus !== 200 || "error" in result.body) {
          return { ...counts, stopped: true };
        }
        if (!result.claimed) {
          counts.skipped++;
          continue;
        }
        if (result.body.certificate?.status === "queued") {
          counts.queued++;
          continue;
        }
        // Stop on dispatch or persistence errors. The issuance record is the
        // source of truth for operator triage before another run.
        return { ...counts, stopped: true };
      } catch {
        return { ...counts, stopped: true };
      }
    }

    if (rows.length < pageSize) return counts;
    afterUserId = rows.at(-1)!.user_id;
  }
}

async function main() {
  const execute = Deno.args[0] === "--execute";
  if (Deno.args.length !== Number(execute)) {
    console.error("Usage: release_held_certificates.ts [--execute]");
    return 2;
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    return 2;
  }
  const webhookUrl = execute
    ? Deno.env.get("ZAPIER_CERTIFICATE_WEBHOOK_URL")
    : undefined;
  if (
    execute && (!webhookUrl ||
      Deno.env.get("CERTIFICATE_ISSUANCE_ENABLED") !== "true")
  ) {
    console.error(
      "Execution requires CERTIFICATE_ISSUANCE_ENABLED=true and ZAPIER_CERTIFICATE_WEBHOOK_URL.",
    );
    return 2;
  }

  const service = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
  const counts = await releaseHeldCertificates({ service, webhookUrl });
  console.log(
    JSON.stringify({ mode: execute ? "execute" : "dry-run", ...counts }),
  );
  if (counts.stopped) {
    console.error(
      "Release stopped early. Review database and provider status before rerunning.",
    );
    return 1;
  }
  return 0;
}

if (import.meta.main) {
  try {
    Deno.exit(await main());
  } catch {
    console.error(
      "Release could not run. Check configuration and permissions.",
    );
    Deno.exit(1);
  }
}
