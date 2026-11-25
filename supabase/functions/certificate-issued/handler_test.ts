import assert from "node:assert/strict";
import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { COURSE_ID } from "../certification/issuance.ts";
import { createCertificateIssuedHandler } from "./handler.ts";

const SECRET = "callback-test-secret";
const ISSUANCE_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_ISSUANCE_ID = "00000000-0000-4000-8000-000000000002";
const CERTIFICATE_ID = "2bf90be8fdf04ad6a3f6f9d630cba962";
const OTHER_CERTIFICATE_ID = "63d958f090b148b29ac11476e8c41b7e";
const result = {
  issuanceId: ISSUANCE_ID,
  certificateId: CERTIFICATE_ID,
  issuedDate: "25/11/2026",
};

function callback(
  body: BodyInit | null = JSON.stringify(result),
  options: RequestInit = {},
) {
  return new Request(
    "https://academy.example/functions/v1/certificate-issued",
    {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json; charset=UTF-8",
        "x-certificate-callback-secret": SECRET,
      },
      ...options,
    },
  );
}

type Row = {
  id: string;
  user_id: string;
  status: string;
  provider_certificate_id: string | null;
};

function fixture(options: { eligible?: boolean; secret?: string | null } = {}) {
  const env: Record<string, string | undefined> = {
    CERTIFICATE_CALLBACK_SECRET: options.secret === null
      ? undefined
      : options.secret ?? SECRET,
    SUPABASE_URL: "https://supabase.example",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
  };
  const learner = {
    id: ISSUANCE_ID,
    user_id: "learner-id",
    status: "queued",
    provider_certificate_id: null,
  };
  const otherLearner = {
    ...learner,
    id: OTHER_ISSUANCE_ID,
    user_id: "other-learner-id",
  };
  const rows = new Map<string, Row>([[learner.id, learner], [
    otherLearner.id,
    otherLearner,
  ]]);
  const calls: Request[] = [];
  const updates: Record<string, unknown>[] = [];
  const checkedLearners: string[] = [];
  let clientCreations = 0;
  let beforeUpdate: (() => void) | undefined;

  const database: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    calls.push(request);
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    assert.equal(request.headers.get("x-certificate-callback-secret"), null);
    const url = new URL(request.url);
    if (url.pathname === "/rest/v1/rpc/get_certificate_eligibility_for_user") {
      checkedLearners.push((await request.json()).p_user_id);
      return Response.json({ eligible: options.eligible ?? true });
    }
    assert.equal(url.pathname, "/rest/v1/certificate_issuances");
    assert.equal(url.searchParams.get("course_id"), `eq.${COURSE_ID}`);
    assert.equal(url.searchParams.get("provider"), "eq.certopus");
    const id = url.searchParams.get("id")?.slice(3) ?? "";
    const row = rows.get(id);
    if (request.method === "GET") {
      assert.equal(
        url.searchParams.get("select"),
        "user_id,status,provider_certificate_id",
      );
      return Response.json(row ? [row] : []);
    }

    assert.equal(request.method, "PATCH");
    assert.equal(url.searchParams.get("select"), "id");
    assert.equal(url.searchParams.get("user_id"), `eq.${row?.user_id}`);
    assert.equal(url.searchParams.get("status"), "in.(queued,issuing)");
    assert.equal(url.searchParams.get("provider_certificate_id"), "is.null");
    const update = await request.json();
    updates.push(update);
    beforeUpdate?.();
    const current = rows.get(id);
    if (
      !current || current.provider_certificate_id !== null ||
      !["queued", "issuing"].includes(current.status)
    ) return Response.json([]);
    if (
      [...rows.values()].some((other) =>
        other.provider_certificate_id === update.provider_certificate_id
      )
    ) {
      return Response.json({
        code: "23505",
        message: "private database details",
      }, { status: 409 });
    }
    rows.set(id, { ...current, ...update });
    return Response.json([{ id }]);
  };

  const handle = createCertificateIssuedHandler({
    env: (name) => env[name],
    makeClient: (url, key) => {
      clientCreations++;
      return createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: database },
      });
    },
  });
  return {
    handle,
    calls,
    updates,
    rows,
    checkedLearners,
    learner,
    otherLearner,
    clientCreations: () => clientCreations,
    onBeforeUpdate: (callback: () => void) => {
      beforeUpdate = callback;
    },
  };
}

Deno.test("requires POST and the separate secret before parsing or using the database", async () => {
  const test = fixture();
  const get = await test.handle(callback(null, { method: "GET" }));
  assert.equal(get.status, 405);
  assert.equal(get.headers.get("allow"), "POST");
  for (const supplied of [undefined, "invalid-test-secret"]) {
    const headers = new Headers({ "content-type": "application/json" });
    if (supplied) headers.set("x-certificate-callback-secret", supplied);
    const unauthorized = await test.handle(
      callback("not even JSON", { headers }),
    );
    assert.equal(unauthorized.status, 401);
    assert.deepEqual(await unauthorized.json(), {
      error: "invalid_callback_secret",
    });
  }
  const unconfigured = fixture({ secret: null });
  assert.equal((await unconfigured.handle(callback())).status, 503);
  assert.equal(unconfigured.clientCreations(), 0);
  assert.equal(test.clientCreations(), 0);
});

Deno.test("rejects malformed, oversized, and unexpected callback input before database access", async () => {
  const test = fixture();
  for (
    const body of [
      "invalid JSON",
      "null",
      "[]",
      JSON.stringify({ ...result, issuanceId: "not-a-uuid" }),
      JSON.stringify({ ...result, certificateId: `${CERTIFICATE_ID}/..` }),
      JSON.stringify({ ...result, issuedDate: "31/02/2026" }),
      JSON.stringify({ ...result, issuedDate: "2026-02-29" }),
      JSON.stringify({ ...result, issuedDate: "0000-01-01" }),
      JSON.stringify({ ...result, issuedDate: null }),
      JSON.stringify({ ...result, userId: test.otherLearner.user_id }),
      JSON.stringify({ ...result, verificationUrl: "https://other.example" }),
    ]
  ) {
    const response = await test.handle(callback(body));
    assert.equal(response.status, 400, body);
  }
  assert.equal((await test.handle(callback("x".repeat(1040)))).status, 413);
  const wrongContentType = await test.handle(callback("{}", {
    headers: {
      "x-certificate-callback-secret": SECRET,
      "content-type": "text/plain",
    },
  }));
  assert.equal(wrongContentType.status, 415);
  assert.equal(test.clientCreations(), 0);
});

Deno.test("records the provider result exactly once for the eligible queued learner", async () => {
  const test = fixture();
  const completed = await test.handle(callback());
  assert.equal(completed.status, 200);
  assert.deepEqual(await completed.json(), { status: "issued" });
  assert.deepEqual(test.checkedLearners, [test.learner.user_id]);
  assert.deepEqual(test.updates, [{
    status: "issued",
    provider_certificate_id: CERTIFICATE_ID,
    verification_url: `https://certopus.com/c/${CERTIFICATE_ID}`,
    issued_at: "2026-11-25T00:00:00.000Z",
    claim_token: null,
    last_error_code: null,
    last_error_message: null,
  }]);
  assert.deepEqual(test.rows.get(OTHER_ISSUANCE_ID), test.otherLearner);

  const retry = await test.handle(
    callback(JSON.stringify({ ...result, issuedDate: "2026-11-26" })),
  );
  assert.equal(retry.status, 200);
  const conflict = await test.handle(
    callback(
      JSON.stringify({ ...result, certificateId: OTHER_CERTIFICATE_ID }),
    ),
  );
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error: "certificate_id_conflict" });
  assert.equal(test.updates.length, 1);
  assert.equal(test.checkedLearners.length, 1);
});

Deno.test("handles a provider result while dispatch is still issuing", async () => {
  const test = fixture();
  test.rows.set(ISSUANCE_ID, { ...test.learner, status: "issuing" });
  const response = await test.handle(
    callback(JSON.stringify({ ...result, issuedDate: "2024-02-29" })),
  );
  assert.equal(response.status, 200);
  assert.equal(test.updates[0].issued_at, "2024-02-29T00:00:00.000Z");
});

Deno.test("rejects unknown and non-pending requests and rechecks the matched learner's eligibility", async () => {
  const test = fixture();
  test.rows.delete(ISSUANCE_ID);
  assert.equal((await test.handle(callback())).status, 404);
  for (const status of ["failed", "reconciliation_required"]) {
    test.rows.set(ISSUANCE_ID, { ...test.learner, status });
    assert.equal((await test.handle(callback())).status, 409);
  }
  assert.deepEqual(test.checkedLearners, []);
  assert.deepEqual(test.updates, []);

  const ineligible = fixture({ eligible: false });
  const response = await ineligible.handle(callback());
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "learner_not_eligible" });
  assert.deepEqual(ineligible.checkedLearners, [ineligible.learner.user_id]);
  assert.deepEqual(ineligible.updates, []);
});

Deno.test("does not assign a certificate ID already recorded for another learner", async () => {
  const test = fixture();
  test.rows.set(OTHER_ISSUANCE_ID, {
    ...test.otherLearner,
    status: "issued",
    provider_certificate_id: CERTIFICATE_ID,
  });
  const response = await test.handle(callback());
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "certificate_id_conflict" });
  assert.deepEqual(test.rows.get(ISSUANCE_ID), test.learner);
});

Deno.test("reads the canonical issued row when another callback wins the update", async () => {
  for (const winningId of [CERTIFICATE_ID, OTHER_CERTIFICATE_ID]) {
    const test = fixture();
    test.onBeforeUpdate(() => {
      test.rows.set(ISSUANCE_ID, {
        ...test.learner,
        status: "issued",
        provider_certificate_id: winningId,
      });
    });
    const response = await test.handle(callback());
    assert.equal(response.status, winningId === CERTIFICATE_ID ? 200 : 409);
    assert.equal(
      test.rows.get(ISSUANCE_ID)?.provider_certificate_id,
      winningId,
    );
    assert.equal(test.calls.at(-1)?.method, "GET");
  }
});

Deno.test("accepts one Certopus line item and rejects ambiguous batches", async () => {
  const test = fixture();
  const response = await test.handle(callback(JSON.stringify({
    ...result,
    certificateId: [CERTIFICATE_ID],
    issuedDate: [result.issuedDate],
  })));
  assert.equal(response.status, 200);
  assert.equal(test.updates[0].provider_certificate_id, CERTIFICATE_ID);
  assert.equal(test.updates[0].issued_at, "2026-11-25T00:00:00.000Z");
  for (
    const fields of [
      { certificateId: [] },
      { certificateId: [CERTIFICATE_ID, OTHER_CERTIFICATE_ID] },
      { certificateId: [[CERTIFICATE_ID]] },
      { issuedDate: [] },
      { issuedDate: [result.issuedDate, result.issuedDate] },
      { issuanceId: [ISSUANCE_ID] },
    ]
  ) {
    const invalid = fixture();
    assert.equal(
      (await invalid.handle(callback(JSON.stringify({ ...result, ...fields }))))
        .status,
      400,
    );
    assert.equal(invalid.calls.length, 0);
  }
});
