import { createCertificationHandler } from "./handler.ts";
import { releaseHeldCertificates } from "../../../tools/release_held_certificates.ts";
import bank from "./_shared/final-question-bank.private.json" with {
  type: "json",
};

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}
const questions = bank.questions.slice(0, 24);
const answers = Object.fromEntries(
  questions.map((q) => [q.id, q.correctOptionIds]),
);

type Row = Record<string, any>;
function harness(
  options: {
    status?: string;
    passed?: boolean;
    lostRace?: boolean;
    webhookStatus?: number;
    missingConfig?: boolean;
    unauthenticated?: boolean;
    unenrolled?: boolean;
    saveError?: boolean;
    enabled?: string | null;
    existingCertificate?: Row;
  } = {},
) {
  let attempt: Row = {
    id: "attempt",
    user_id: "user",
    course_id: "course",
    assessment_kind: "final",
    status: options.status ?? "in_progress",
    question_ids: questions.map((q) => q.id),
    attempt_in_cycle: 1,
    score: options.passed === false ? 0 : 24,
    passed: options.passed ?? true,
    weak_areas: [],
  };
  let issuance: Row | null = options.existingCertificate ?? null;
  let enabled = options.enabled === undefined ? "true" : options.enabled;
  let posts = 0;
  const retries: boolean[] = [];
  class Query {
    patch: Row | null = null;
    filters: [string, unknown][] = [];
    constructor(readonly table: string) {}
    select() {
      return this;
    }
    eq(key: string, value: unknown) {
      this.filters.push([key, value]);
      return this;
    }
    update(patch: Row) {
      this.patch = patch;
      return this;
    }
    single() {
      return this.run();
    }
    maybeSingle() {
      return this.run();
    }
    then(a: any, b: any) {
      return this.run().then(a, b);
    }
    async run() {
      if (this.table === "learner_course_state") {
        return {
          data: options.unenrolled ? null : { enrollment_status: "active" },
        };
      }
      if (this.table === "profiles") {
        return { data: { first_name: "Test", last_name: "Learner" } };
      }
      if (this.table === "learner_assessment_attempts") {
        if (this.patch) {
          if (options.saveError) {
            return { data: null, error: new Error("database_write_failed") };
          }
          if (options.lostRace) {
            attempt = {
              ...attempt,
              status: "submitted",
              passed: false,
              score: 0,
              weak_areas: [],
            };
            return { data: null, error: null };
          }
          if (
            this.filters.some(([key, value]) =>
              attempt[key] !== value && key === "status"
            )
          ) return { data: null };
          attempt = { ...attempt, ...this.patch };
        }
        return { data: { ...attempt }, error: null };
      }
      if (this.table === "certificate_issuances") {
        if (
          this.patch && issuance &&
          this.filters.every(([key, value]) => issuance![key] === value)
        ) issuance = { ...issuance, ...this.patch };
        return { data: issuance, error: null };
      }
      throw new Error(`Unexpected table ${this.table}`);
    }
  }
  const client = {
    auth: {
      getUser: async () => ({
        data: {
          user: options.unauthenticated
            ? null
            : { id: "user", email: "learner@example.invalid" },
        },
      }),
    },
    from: (table: string) => new Query(table),
    rpc: async (name: string, args: Row = {}) => {
      if (
        name === "get_certificate_eligibility" ||
        name === "get_certificate_eligibility_for_user"
      ) {
        return {
          data: { eligible: attempt.status === "submitted" && attempt.passed },
        };
      }
      if (name !== "claim_certificate_issuance") throw new Error(name);
      retries.push(args.p_retry_failed);
      if (!attempt.passed) return { data: { eligible: false, claimed: false } };
      if (issuance && !(issuance.status === "failed" && args.p_retry_failed)) {
        return { data: { claimed: false, status: issuance.status } };
      }
      issuance = { id: "issuance", claim_token: "token", status: "issuing" };
      return {
        data: { claimed: true, issuanceId: "issuance", claimToken: "token" },
      };
    },
  };
  const handler = createCertificationHandler({
    createClient: ((_url: string, key: string) => ({
      ...client,
      rpc: async (name: string, args: Row = {}) => {
        if (name === "claim_certificate_issuance") {
          equal(key, "service-test-key");
          equal(args.p_user_id, "user");
        }
        return await client.rpc(name, args);
      },
    })) as any,
    env: (key: string) =>
      key === "CERTIFICATE_ISSUANCE_ENABLED"
        ? enabled ?? undefined
        : key === "ZAPIER_CERTIFICATE_WEBHOOK_URL"
        ? options.missingConfig
          ? undefined
          : "https://hooks.zapier.com/hooks/catch/test/test/"
        : key === "SUPABASE_SERVICE_ROLE_KEY"
        ? "service-test-key"
        : "test",
    fetch: (async (_url: unknown, init: RequestInit) => {
      posts++;
      const payload = JSON.parse(String(init.body));
      equal(payload.learner, {
        email: "learner@example.invalid",
        name: "Test Learner",
      });
      return new Response("test", { status: options.webhookStatus ?? 200 });
    }) as typeof fetch,
  });
  return {
    async submit(extra: Row = {}) {
      const response = await handler(
        new Request("https://example.invalid", {
          method: "POST",
          headers: {
            authorization: "Bearer test",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            action: "submit_final",
            attemptId: "attempt",
            answers,
            ...extra,
          }),
        }),
      );
      return { status: response.status, body: await response.json() };
    },
    setEnabled: (value: string | null) => {
      enabled = value;
    },
    attempt: () => attempt,
    posts: () => posts,
    retries,
    issuance: () => issuance,
  };
}
Deno.test("passing final automatically queues one request; repeated and concurrent submissions do not resend", async () => {
  const h = harness();
  const results = await Promise.all([h.submit(), h.submit()]);
  equal(results.map((r) => r.body.passed), [true, true]);
  equal(h.posts(), 1);
  equal((await h.submit()).body.certificate.status, "queued");
  equal(h.posts(), 1);
  equal(h.retries.every((retry) => retry === false), true);
});
Deno.test("persisted failed result wins over a concurrent passing submission", async () => {
  const h = harness({ lostRace: true });
  const r = await h.submit();
  equal(r.body.passed, false);
  equal(r.body.score, 0);
  equal(h.posts(), 0);
});
Deno.test("saved pass recovers an interrupted request before first dispatch", async () => {
  const h = harness({ status: "submitted" });
  equal((await h.submit()).body.passed, true);
  equal(h.posts(), 1);
});
Deno.test("failed final and failed database save never dispatch", async () => {
  const failed = harness({ status: "submitted", passed: false });
  equal((await failed.submit()).body.passed, false);
  equal(failed.posts(), 0);
  const save = harness({ saveError: true });
  equal((await save.submit()).status, 400);
  equal(save.posts(), 0);
});
Deno.test("webhook failure preserves pass and is not automatically retried", async () => {
  for (const webhookStatus of [400, 500]) {
    const h = harness({ webhookStatus });
    const r = await h.submit();
    equal(r.status, 200);
    equal(r.body.passed, true);
    equal(
      r.body.certificate.status,
      webhookStatus === 400 ? "failed" : "reconciliation_required",
    );
    await h.submit();
    equal(h.posts(), 1);
  }
});
Deno.test("a webhook 408 requires reconciliation and cannot be retried by a learner", async () => {
  const h = harness({ webhookStatus: 408 });
  const result = await h.submit();
  equal(result.body.passed, true);
  equal(result.body.certificate.status, "reconciliation_required");
  equal(
    (await h.submit({ action: "issue" })).body.certificate.status,
    "reconciliation_required",
  );
  equal(h.posts(), 1);
});

Deno.test("missing webhook preserves pass without network calls", async () => {
  const h = harness({ missingConfig: true });
  equal((await h.submit()).body.passed, true);
  await h.submit();
  equal(h.posts(), 0);
  equal(h.issuance()?.status, "failed");
});
Deno.test("unauthenticated and unenrolled requests cannot issue", async () => {
  for (const options of [{ unauthenticated: true }, { unenrolled: true }]) {
    const h = harness(options);
    equal((await h.submit()).status, options.unauthenticated ? 401 : 403);
    equal(h.posts(), 0);
  }
});

Deno.test("claim identity comes from verified auth, ignoring browser-supplied identity", async () => {
  const h = harness();
  const result = await h.submit({
    userId: "other-user",
    p_user_id: "other-user",
    learner: { email: "other@example.invalid" },
  });
  equal(result.body.certificate.status, "queued");
  equal(h.posts(), 1);
});

Deno.test("browser SDK preflight allows its client-info header without authentication", async () => {
  const handler = createCertificationHandler();
  const response = await handler(
    new Request("https://example.invalid", {
      method: "OPTIONS",
      headers: {
        origin: "https://marketing-ai-certification.netlify.app",
        "access-control-request-method": "POST",
        "access-control-request-headers":
          "authorization,x-client-info,apikey,content-type",
      },
    }),
  );
  equal(response.status, 200);
  const allowed = response.headers.get("access-control-allow-headers")!.split(
    ",",
  ).map((s) => s.trim());
  equal(
    ["authorization", "x-client-info", "apikey", "content-type"].every((h) =>
      allowed.includes(h)
    ),
    true,
  );
  equal(response.headers.get("access-control-allow-methods"), "POST, OPTIONS");
});

Deno.test("held final saves the pass and reports pending with or without a configured webhook", async () => {
  for (const missingConfig of [true, false]) {
    const h = harness({ enabled: null, missingConfig });
    const result = await h.submit();
    equal(result.status, 200);
    equal(result.body.passed, true);
    equal(result.body.score, 24);
    equal(result.body.issuanceEnabled, false);
    equal(result.body.certificate, { status: "pending" });
    equal(h.attempt().status, "submitted");
    equal(h.attempt().passed, true);
    equal(typeof h.attempt().submitted_at, "string");
    equal(h.issuance(), null);
    equal(h.retries, []);
    equal(h.posts(), 0);
  }
});

Deno.test("held status and the explicit issue action reflect trusted eligibility without a claim", async () => {
  const h = harness({ enabled: "TRUE" });
  equal((await h.submit({ action: "status" })).body.certificate, null);
  equal((await h.submit({ action: "issue" })).body.certificate, null);

  await h.submit();
  for (const action of ["status", "issue"]) {
    const result = await h.submit({ action });
    equal(result.status, 200);
    equal(result.body.eligibility.eligible, true);
    equal(result.body.certificate, { status: "pending" });
    equal(result.body.issuanceEnabled, false);
  }
  equal(h.issuance(), null);
  equal(h.retries, []);
  equal(h.posts(), 0);
});

Deno.test("hold preserves existing dispatch outcomes and shows prior missing-webhook failures as pending", async () => {
  for (
    const certificate of [
      { status: "issuing" },
      { status: "queued" },
      {
        status: "issued",
        pdf_url: "https://certificates.example.invalid/file.pdf",
      },
      { status: "reconciliation_required" },
      { status: "failed", last_error_code: "zapier_webhook_rejected" },
      { status: "failed", last_error_code: "configuration_missing" },
    ]
  ) {
    const h = harness({
      status: "submitted",
      enabled: "false",
      existingCertificate: certificate,
    });
    const visible = certificate.last_error_code === "configuration_missing"
      ? { status: "pending" }
      : certificate;
    equal((await h.submit()).body.certificate, visible);
    equal((await h.submit({ action: "status" })).body.certificate, visible);
    equal((await h.submit({ action: "issue" })).body.certificate, visible);
    equal(h.issuance(), certificate);
    equal(h.retries, []);
    equal(h.posts(), 0);
  }
});

Deno.test("enabling resumes issuance for a saved pass and only one webhook is accepted", async () => {
  const h = harness({ enabled: null });
  equal((await h.submit()).body.certificate.status, "pending");
  h.setEnabled("true");
  const pending = await h.submit({ action: "status" });
  equal(pending.body.issuanceEnabled, true);
  equal(pending.body.certificate.status, "pending");
  equal(h.posts(), 0);
  const results = await Promise.all([h.submit(), h.submit()]);
  equal(results.map((result) => result.body.passed), [true, true]);
  equal(
    (await h.submit({ action: "status" })).body.certificate.status,
    "queued",
  );
  equal((await h.submit({ action: "issue" })).body.issuanceEnabled, true);
  equal(h.posts(), 1);
});

Deno.test("held cohort dry-run is read-only and execution only claims known unsent learners", async () => {
  const stored = new Map<string, Row>([
    ["ambiguous", { status: "reconciliation_required" }],
    ["failed", {
      status: "failed",
      last_error_code: "zapier_webhook_rejected",
    }],
    ["legacy", { status: "failed", last_error_code: "configuration_missing" }],
    ["queued", { status: "queued" }],
  ]);
  const roster = [
    "ambiguous",
    "failed",
    "ineligible",
    "legacy",
    "new",
    "queued",
  ];
  const claimed: string[] = [];
  let outbound = 0;
  let authLookups = 0;
  let profileLookup: "healthy" | "unavailable" | "incomplete" = "healthy";

  class Query {
    patch?: Row;
    filters: Row = {};
    constructor(readonly table: string) {}
    select() {
      return this;
    }
    eq(key: string, value: unknown) {
      this.filters[key] = value;
      return this;
    }
    order() {
      return this;
    }
    limit() {
      return Promise.resolve({ data: roster.map((user_id) => ({ user_id })) });
    }
    update(patch: Row) {
      this.patch = patch;
      return this;
    }
    maybeSingle() {
      if (this.table === "profiles") {
        if (profileLookup === "unavailable") {
          return Promise.resolve({
            data: null,
            error: new Error("unavailable"),
          });
        }
        return Promise.resolve({
          data: profileLookup === "incomplete"
            ? { first_name: " ", last_name: "" }
            : { first_name: "Test", last_name: "Learner" },
        });
      }
      return Promise.resolve({
        data: stored.get(this.filters.user_id) ?? null,
      });
    }
    single() {
      const entry = [...stored].find(([, row]) => row.id === this.filters.id);
      if (!entry || !this.patch) throw new Error("Unexpected issuance write");
      const [userId, current] = entry;
      equal(current.claim_token, this.filters.claim_token);
      const updated = { ...current, ...this.patch };
      stored.set(userId, updated);
      return Promise.resolve({ data: updated });
    }
  }

  const service = {
    from: (table: string) => new Query(table),
    auth: {
      admin: {
        getUserById: (userId: string) => {
          authLookups++;
          return Promise.resolve({
            data: { user: { id: userId, email: "learner@example.invalid" } },
          });
        },
      },
    },
    rpc: (name: string, { p_user_id: userId }: Row) => {
      if (name === "get_certificate_eligibility_for_user") {
        return Promise.resolve({ data: { eligible: userId !== "ineligible" } });
      }
      equal(name, "claim_held_certificate_issuance");
      claimed.push(userId);
      stored.set(userId, {
        id: userId,
        claim_token: "token",
        status: "issuing",
      });
      return Promise.resolve({
        data: { claimed: true, issuanceId: userId, claimToken: "token" },
      });
    },
  } as any;
  const fetcher = (() => {
    outbound++;
    return Promise.resolve(new Response("accepted"));
  }) as typeof fetch;

  const preview = await releaseHeldCertificates({ service, fetcher });
  equal(preview, { candidates: 2, queued: 0, skipped: 4, stopped: false });
  equal(claimed, []);
  equal(outbound, 0);
  equal(authLookups, 0);

  const settings = {
    service,
    fetcher,
    webhookUrl: "https://hooks.zapier.com/hooks/catch/test/test/",
  };
  for (const failure of ["unavailable", "incomplete"] as const) {
    profileLookup = failure;
    const blocked = await releaseHeldCertificates(settings);
    equal(blocked, { candidates: 1, queued: 0, skipped: 3, stopped: true });
    equal(claimed, []);
    equal(outbound, 0);
    equal(stored.get("legacy"), {
      status: "failed",
      last_error_code: "configuration_missing",
    });
  }
  profileLookup = "healthy";
  const result = await releaseHeldCertificates(settings);
  equal(result, { candidates: 2, queued: 2, skipped: 4, stopped: false });
  equal(claimed, ["legacy", "new"]);
  equal(outbound, 2);
  equal(authLookups, 4);

  const rescan = await releaseHeldCertificates(settings);
  equal(rescan, { candidates: 0, queued: 0, skipped: 6, stopped: false });
  equal(outbound, 2);
});
