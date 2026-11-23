export type OptionId = "A" | "B" | "C" | "D";
export type PrivateQuestion = {
  id: string;
  unit: number;
  unitLabel: string;
  currentLessonId: string;
  lessonTitle: string;
  type: string;
  options: { id: OptionId; text: string }[];
  correctOptionIds: OptionId[];
  rationale: string;
  objectiveTag: string;
  remediation: { lessonId: string; lessonTitle: string };
};

export class AnswerValidationError extends Error {
  constructor(
    code: "invalid_answer" | "incomplete_answer" | "answer_outside_attempt",
  ) {
    super(code);
  }
}

export function normalizeAnswer(value: unknown): OptionId[] {
  if (!Array.isArray(value)) throw new AnswerValidationError("invalid_answer");
  const allowed = new Set<OptionId>(["A", "B", "C", "D"]);
  const result = [
    ...new Set(
      value.filter((item): item is OptionId =>
        typeof item === "string" && allowed.has(item as OptionId)
      ),
    ),
  ];
  if (result.length !== value.length) {
    throw new AnswerValidationError("invalid_answer");
  }
  return result.sort();
}

export function answerIsComplete(
  question: PrivateQuestion,
  answer: OptionId[],
) {
  return question.type === "Multi-select — choose 2"
    ? answer.length === 2
    : answer.length === 1;
}

export function answerIsCorrect(question: PrivateQuestion, answer: OptionId[]) {
  return answer.join("+") === [...question.correctOptionIds].sort().join("+");
}

export function scoreAnswers(
  questionIds: string[],
  answers: Record<string, unknown>,
  bank: Map<string, PrivateQuestion>,
) {
  if (new Set(questionIds).size !== questionIds.length) {
    throw new Error("invalid_attempt_questions");
  }
  const normalized: Record<string, OptionId[]> = {};
  let score = 0;
  for (const id of questionIds) {
    const question = bank.get(id);
    if (!question) throw new Error("unknown_question");
    const answer = normalizeAnswer(answers[id]);
    if (!answerIsComplete(question, answer)) {
      throw new AnswerValidationError("incomplete_answer");
    }
    if (
      answer.some((optionId) =>
        !question.options.some((option) => option.id === optionId)
      )
    ) throw new AnswerValidationError("invalid_answer");
    normalized[id] = answer;
    if (answerIsCorrect(question, answer)) score += 1;
  }
  if (Object.keys(answers).some((id) => !questionIds.includes(id))) {
    throw new AnswerValidationError("answer_outside_attempt");
  }
  return { score, answers: normalized };
}

export function weakAreas(
  questionIds: string[],
  answers: Record<string, OptionId[]>,
  bank: Map<string, PrivateQuestion>,
) {
  const missed = questionIds.map((id) => bank.get(id)!).filter((question) =>
    !answerIsCorrect(question, answers[question.id])
  );
  return [...new Set(missed.map((question) => question.unit))].sort().map(
    (unit) => {
      const questions = missed.filter((question) => question.unit === unit);
      const lessons = new Map(
        questions.map((
          question,
        ) => [question.remediation.lessonId, question.remediation]),
      );
      return {
        unit,
        unitLabel: questions[0].unitLabel,
        missedQuestionCount: questions.length,
        objectives: [
          ...new Set(questions.map((question) => question.objectiveTag)),
        ],
        recommendedLessons: [...lessons.values()],
      };
    },
  );
}

export function shuffled<T>(values: readonly T[], random = Math.random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function validUnitSelection(questions: PrivateQuestion[]) {
  const single =
    questions.filter((question) =>
      question.type === "Single-select" ||
      question.type === "Scenario-based single-select"
    ).length;
  const multi =
    questions.filter((question) => question.type === "Multi-select — choose 2")
      .length;
  const trueFalse =
    questions.filter((question) => question.type === "True/false").length;
  const lessonCounts = new Map<string, number>();
  for (const question of questions) {
    lessonCounts.set(
      question.currentLessonId,
      (lessonCounts.get(question.currentLessonId) ?? 0) + 1,
    );
  }
  return questions.length === 8 && single >= 4 && single <= 5 && multi >= 1 &&
    multi <= 2 && trueFalse <= 1 &&
    [...lessonCounts.values()].every((count) => count <= 2);
}

function combinations<T>(values: T[], size: number) {
  const result: T[][] = [];
  const visit = (start: number, selected: T[]) => {
    if (selected.length === size) {
      result.push([...selected]);
      return;
    }
    for (
      let index = start;
      index <= values.length - (size - selected.length);
      index += 1
    ) {
      selected.push(values[index]);
      visit(index + 1, selected);
      selected.pop();
    }
  };
  visit(0, []);
  return result;
}

function objectiveScore(questions: PrivateQuestion[]) {
  const counts = new Map<string, number>();
  for (const question of questions) {
    counts.set(
      question.objectiveTag,
      (counts.get(question.objectiveTag) ?? 0) + 1,
    );
  }
  const values = [...counts.values()];
  return {
    uniqueObjectives: counts.size,
    maximumPerObjective: Math.max(...values),
    sumSquares: values.reduce((sum, count) => sum + count * count, 0),
    uniqueLessons:
      new Set(questions.map((question) => question.currentLessonId)).size,
  };
}

function compareObjectiveScores(
  left: ReturnType<typeof objectiveScore>,
  right: ReturnType<typeof objectiveScore>,
) {
  return left.uniqueObjectives - right.uniqueObjectives ||
    right.maximumPerObjective - left.maximumPerObjective ||
    right.sumSquares - left.sumSquares ||
    left.uniqueLessons - right.uniqueLessons;
}

export function unitBlueprint(
  unit: number,
  questions: PrivateQuestion[],
  random = Math.random,
) {
  const candidates = questions.filter((question) => question.unit === unit);
  if (candidates.length !== 12) throw new Error("invalid_unit_bank");
  const eligible = combinations(candidates, 8).filter(validUnitSelection);
  if (!eligible.length) throw new Error("unit_blueprint_unavailable");
  let bestScore = objectiveScore(eligible[0]);
  let best = [eligible[0]];
  for (const candidate of eligible.slice(1)) {
    const score = objectiveScore(candidate);
    const comparison = compareObjectiveScores(score, bestScore);
    if (comparison > 0) {
      bestScore = score;
      best = [candidate];
    } else if (comparison === 0) best.push(candidate);
  }
  const selected = best[Math.floor(random() * best.length)];
  const ordered = shuffled(selected, random);
  return {
    questionIds: ordered.map((question) => question.id),
    optionOrder: Object.fromEntries(
      ordered.map((question) => [
        question.id,
        question.type === "True/false"
          ? question.options.map((option) => option.id)
          : shuffled(
            question.options.map((option) => option.id),
            random,
          ),
      ]),
    ),
  };
}

export function finalBlueprint(
  questions: PrivateQuestion[],
  random = Math.random,
) {
  if (
    questions.length !== 24 ||
    [1, 2, 3, 4, 5, 6].some((unit) =>
      questions.filter((question) => question.unit === unit).length !== 4
    )
  ) {
    throw new Error("invalid_final_bank");
  }
  const ordered = shuffled(questions, random);
  return {
    questionIds: ordered.map((question) => question.id),
    optionOrder: Object.fromEntries(
      ordered.map((
        question,
      ) => [
        question.id,
        shuffled(question.options.map((option) => option.id), random),
      ]),
    ),
  };
}

export type ZapierCertificateRequest = {
  issuanceId: string;
  idempotencyKey: string;
  learner: { email: string; name: string };
  course: { id: string; title: string };
};

export function validateCertificateWebhook(webhookUrl: string) {
  let url: URL;
  try {
    url = new URL(webhookUrl);
  } catch {
    throw new Error("zapier_webhook_invalid");
  }
  if (
    url.protocol !== "https:" || url.host !== "hooks.zapier.com" ||
    url.username || url.password
  ) {
    throw new Error("zapier_webhook_invalid");
  }
  return url;
}

export async function dispatchCertificateToZapier(
  webhookUrl: string,
  request: ZapierCertificateRequest,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
) {
  const url = validateCertificateWebhook(webhookUrl);
  const response = await fetcher(url, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      schemaVersion: 1,
      event: "certificate.issuance.requested",
      issuanceId: request.issuanceId,
      idempotencyKey: request.idempotencyKey,
      learner: request.learner,
      course: request.course,
    }),
    signal,
  });
  if (!response.ok) {
    throw Object.assign(new Error("zapier_webhook_rejected"), {
      status: response.status,
      responseReceived: true,
    });
  }
  return { accepted: true as const };
}
