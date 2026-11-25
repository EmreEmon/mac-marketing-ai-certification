import { timingSafeEqual } from "node:crypto";
import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.116.0";
import { COURSE_ID } from "../certification/issuance.ts";

const MAX_REQUEST_BYTES = 1024;
const PROVIDER = "certopus";
const PENDING_STATUSES = ["queued", "issuing"];
const encoder = new TextEncoder();

type Dependencies = {
  env: (name: string) => string | undefined;
  makeClient: (url: string, key: string) => SupabaseClient;
};

const defaults: Dependencies = {
  env: (name) => Deno.env.get(name),
  makeClient: (url, key) =>
    createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
};

function reply(status: number, error?: string) {
  return Response.json(error ? { error } : { status: "issued" }, {
    status,
    headers: {
      "cache-control": "no-store",
      ...(status === 405 ? { allow: "POST" } : {}),
    },
  });
}

function validSecret(expected: string, supplied: string | null) {
  if (!supplied) return false;
  const expectedBytes = encoder.encode(expected);
  const suppliedBytes = encoder.encode(supplied);
  return expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes);
}

class RequestTooLarge extends Error {}

async function readJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    throw new RequestTooLarge();
  }
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => undefined);
        throw new RequestTooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

function parseIssuedDate(value: string) {
  const dayFirst = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const isoDate = dayFirst
    ? `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}`
    : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || isoDate.startsWith("0000")) {
    return null;
  }
  const issuedAt = new Date(`${isoDate}T00:00:00Z`).toJSON();
  return issuedAt?.slice(0, 10) === isoDate ? issuedAt : null;
}

function parseResult(value: unknown) {
  if (
    !value || typeof value !== "object" || Array.isArray(value) ||
    Object.keys(value).length !== 3
  ) return null;
  const fields = value as Record<string, unknown>;
  const issuanceId = fields.issuanceId;
  // Certopus exposes these fields as line items in Zapier, even for one learner.
  // Never silently choose one credential from a multi-recipient response.
  const single = (field: unknown) =>
    Array.isArray(field) ? (field.length === 1 ? field[0] : null) : field;
  const certificateId = single(fields.certificateId);
  const issuedDate = single(fields.issuedDate);
  if (
    typeof issuanceId !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(issuanceId) ||
    typeof certificateId !== "string" ||
    !/^[0-9a-f]{32}$/i.test(certificateId) || typeof issuedDate !== "string"
  ) return null;
  const issuedAt = parseIssuedDate(issuedDate);
  return issuedAt ? { issuanceId, certificateId, issuedAt } : null;
}

export function createCertificateIssuedHandler(
  overrides: Partial<Dependencies> = {},
) {
  const { env, makeClient } = { ...defaults, ...overrides };
  return async (request: Request) => {
    if (request.method !== "POST") return reply(405, "method_not_allowed");

    const secret = env("CERTIFICATE_CALLBACK_SECRET");
    if (!secret) return reply(503, "callback_unavailable");
    if (
      !validSecret(secret, request.headers.get("x-certificate-callback-secret"))
    ) {
      return reply(401, "invalid_callback_secret");
    }
    if (
      request.headers.get("content-type")?.split(";", 1)[0].trim()
        .toLowerCase() !==
        "application/json"
    ) return reply(415, "invalid_content_type");

    let result: ReturnType<typeof parseResult>;
    try {
      result = parseResult(await readJson(request));
    } catch (error) {
      return error instanceof RequestTooLarge
        ? reply(413, "request_too_large")
        : reply(400, "invalid_callback_result");
    }
    if (!result) return reply(400, "invalid_callback_result");

    const serviceUrl = env("SUPABASE_URL");
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceUrl || !serviceKey) return reply(503, "callback_unavailable");

    const { issuanceId, certificateId, issuedAt } = result;
    const unavailable = () => reply(503, "certificate_status_unavailable");
    const conflict = () => reply(409, "certificate_id_conflict");
    const notPending = () => reply(409, "issuance_not_pending");
    try {
      const service = makeClient(serviceUrl, serviceKey);
      const findIssuance = () =>
        service.from("certificate_issuances")
          .select("user_id,status,provider_certificate_id")
          .eq("id", issuanceId).eq("provider", PROVIDER).eq(
            "course_id",
            COURSE_ID,
          )
          .maybeSingle();

      const { data: row, error: lookupError } = await findIssuance();
      if (lookupError) return unavailable();
      if (!row) return reply(404, "issuance_not_found");
      if (row.status === "issued") {
        return row.provider_certificate_id === certificateId
          ? reply(200)
          : conflict();
      }
      if (!PENDING_STATUSES.includes(row.status)) return notPending();

      const { data: eligibility, error: eligibilityError } = await service.rpc(
        "get_certificate_eligibility_for_user",
        { p_user_id: row.user_id },
      );
      if (eligibilityError) return unavailable();
      if (eligibility?.eligible !== true) {
        return reply(409, "learner_not_eligible");
      }

      const { data: saved, error: saveError } = await service
        .from("certificate_issuances")
        .update({
          status: "issued",
          provider_certificate_id: certificateId,
          verification_url: `https://certopus.com/c/${certificateId}`,
          issued_at: issuedAt,
          claim_token: null,
          last_error_code: null,
          last_error_message: null,
        }).eq("id", issuanceId).eq("user_id", row.user_id)
        .eq("course_id", COURSE_ID).eq("provider", PROVIDER)
        .in("status", PENDING_STATUSES).is("provider_certificate_id", null)
        .select("id").maybeSingle();

      if (saveError?.code === "23505") return conflict();
      if (saveError) return unavailable();
      if (saved) return reply(200);

      const { data: current, error: raceLookupError } = await findIssuance();
      if (raceLookupError) return unavailable();
      if (current?.status !== "issued") return notPending();
      return current.provider_certificate_id === certificateId
        ? reply(200)
        : conflict();
    } catch {
      return unavailable();
    }
  };
}
