import {
  dispatchCertificateToZapier,
  type PrivateQuestion,
  scoreAnswers,
} from "./core.ts";

function assertEquals(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, received ${
        JSON.stringify(actual)
      }`,
    );
  }
}
async function assertRejects(action: () => Promise<unknown>, message: string) {
  try {
    await action();
  } catch (error) {
    if ((error as Error).message === message) return;
    throw error;
  }
  throw new Error(`Expected rejection: ${message}`);
}

const question = (
  id: string,
  correctOptionIds: ("A" | "B")[],
): PrivateQuestion => ({
  id,
  unit: 1,
  unitLabel: "Unit 1",
  currentLessonId: "1.1",
  lessonTitle: "Lesson",
  type: correctOptionIds.length === 2
    ? "Multi-select — choose 2"
    : "Single-select",
  options: [{ id: "A", text: "A" }, { id: "B", text: "B" }],
  correctOptionIds,
  rationale: "R",
  objectiveTag: "O",
  remediation: { lessonId: "1.1", lessonTitle: "Lesson" },
});

Deno.test("server scoring ignores client score/pass fields and enforces exact answers", () => {
  const bank = new Map([["q1", question("q1", ["A"])], [
    "q2",
    question("q2", ["A", "B"]),
  ]]);
  assertEquals(
    scoreAnswers(["q1", "q2"], { q1: ["A"], q2: ["A", "B"] }, bank).score,
    2,
  );
  assertEquals(
    scoreAnswers(["q1", "q2"], { q1: ["B"], q2: ["A", "B"] }, bank).score,
    1,
  );
});

Deno.test("server scoring rejects incomplete and out-of-attempt answers", () => {
  const bank = new Map([["q1", question("q1", ["A"])]]);
  try {
    scoreAnswers(["q1"], { q1: [] }, bank);
    throw new Error("expected rejection");
  } catch (error) {
    assertEquals((error as Error).message, "incomplete_answer");
  }
  try {
    scoreAnswers(["q1"], { q1: ["A"], q2: ["A"] }, bank);
    throw new Error("expected rejection");
  } catch (error) {
    assertEquals((error as Error).message, "answer_outside_attempt");
  }
});

Deno.test("Zapier dispatch sends only the approved certificate request", async () => {
  let captured: { url?: string; body?: unknown } = {};
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    captured = {
      url: String(input),
      body: JSON.parse(String(init?.body)),
    };
    return Promise.resolve(new Response("ok", { status: 200 }));
  }) as typeof fetch;
  const result = await dispatchCertificateToZapier(
    "https://hooks.zapier.com/hooks/catch/123/abc/",
    {
      issuanceId: "issuance-1",
      idempotencyKey: "issuance-1",
      learner: { email: "learner@example.test", name: "Learner Name" },
      course: { id: "course-1", title: "Course" },
    },
    fetcher,
  );
  assertEquals(result, { accepted: true });
  assertEquals(captured, {
    url: "https://hooks.zapier.com/hooks/catch/123/abc/",
    body: {
      schemaVersion: 1,
      event: "certificate.issuance.requested",
      issuanceId: "issuance-1",
      idempotencyKey: "issuance-1",
      learner: { email: "learner@example.test", name: "Learner Name" },
      course: { id: "course-1", title: "Course" },
    },
  });
});

Deno.test("Zapier dispatch rejects unsafe URLs and reports webhook rejection", async () => {
  const rejected =
    (() =>
      Promise.resolve(new Response("no", { status: 429 }))) as typeof fetch;
  await assertRejects(
    () =>
      dispatchCertificateToZapier(
        "https://hooks.zapier.com/hooks/catch/123/abc/",
        {
          issuanceId: "issuance-1",
          idempotencyKey: "issuance-1",
          learner: { email: "learner@example.test", name: "Learner" },
          course: { id: "course-1", title: "Course" },
        },
        rejected,
      ),
    "zapier_webhook_rejected",
  );
  await assertRejects(
    () =>
      dispatchCertificateToZapier(
        "http://example.test/capture",
        {
          issuanceId: "issuance-1",
          idempotencyKey: "issuance-1",
          learner: { email: "learner@example.test", name: "Learner" },
          course: { id: "course-1", title: "Course" },
        },
      ),
    "zapier_webhook_invalid",
  );
});
