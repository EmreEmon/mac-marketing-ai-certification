export type StableOptionId = "A" | "B" | "C" | "D";

export type AssessmentQuestionType =
  | "Single-select"
  | "Scenario-based single-select"
  | "Multi-select — choose 2"
  | "True/false";

export type AssessmentOption = { id: StableOptionId; text: string };

export type AssessmentQuestion = {
  id: string;
  unit: number;
  unitLabel: string;
  currentLessonId: string;
  lessonTitle: string;
  type: AssessmentQuestionType;
  question: string;
  options: AssessmentOption[];
  correctOptionIds: StableOptionId[];
  rationale: string;
  objectiveTag: string;
  difficulty: string;
  remediation: { lessonId: string; lessonTitle: string };
  internal: { evidenceStatus: string };
};

export type AttemptBlueprint = {
  questionIds: string[];
  optionOrder: Record<string, StableOptionId[]>;
};

export type StoredAssessmentAttempt = AttemptBlueprint & {
  id: string;
  unit: number;
  answers: Record<string, StableOptionId[]>;
  submittedQuestionIds: string[];
  pendingQuestionId?: string;
  revealedCorrectOptionIds?: Record<string, StableOptionId[]>;
  revealedRationales?: Record<string, string>;
  currentQuestionIndex: number;
  startedAt: string;
  submittedAt?: string;
  score?: number;
  passed?: boolean;
};

export type FinalWeakArea = {
  unit: number;
  unitLabel: string;
  missedQuestionCount: number;
  objectives: string[];
  recommendedLessons: { lessonId: string; lessonTitle: string }[];
};

export type StoredFinalAssessmentAttempt = AttemptBlueprint & {
  id: string;
  cycle: number;
  attemptInCycle: number;
  answers: Record<string, StableOptionId[]>;
  currentQuestionIndex: number;
  startedAt: string;
  submittedAt?: string;
  score?: number;
  passed?: boolean;
  weakAreas?: FinalWeakArea[];
  submissionPending?: boolean;
};
