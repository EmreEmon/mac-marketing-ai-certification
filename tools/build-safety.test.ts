import { describe, expect, it } from "vitest";
import finalBank from "../src/assessment/final-question-bank.json";
import unitBank from "../src/assessment/question-bank.json";
import { buildBasePath, publicAssessmentBank, securityHeaders, validatePublicEnvironment } from "./build-safety";

const env = { VITE_SUPABASE_URL: "https://example.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };

describe("public release boundary", () => {
  it("keeps practice explanations private until the server locks an answer", () => {
    const published = publicAssessmentBank(unitBank, false);
    expect(published.questions).toHaveLength(72);
    expect(published.questions[0]).not.toHaveProperty("rationale");
    expect(published.questions[0]).not.toHaveProperty("correctOptionIds");
    expect(published.questions[0]).not.toHaveProperty("internal");
    expect(published.questions[0].remediation).toEqual(unitBank.questions[0].remediation);
  });
  it("retains final questions/options while removing all grading and feedback mappings", () => {
    const published = publicAssessmentBank(finalBank, true);
    expect(published.questions).toHaveLength(24);
    for (const [index, question] of published.questions.entries()) {
      expect(Object.keys(question)).toEqual(["id", "unit", "unitLabel", "type", "question", "options"]);
      expect(question.question).toBe(finalBank.questions[index].question);
      expect(question.options).toEqual(finalBank.questions[index].options);
    }
    expect(finalBank.questions[0].correctOptionIds).not.toHaveLength(0);
    expect(finalBank.questions[0].rationale).not.toBe("");
  });

  it.each(["sb_secret_test", `a.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.c`])("rejects a privileged browser credential before bundling", (key) => {
    expect(() => validatePublicEnvironment({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: key })).toThrow(/server credential/);
  });

  it("rejects leaked webhook configuration in another VITE variable", () => {
    expect(() => validatePublicEnvironment({ ...env, VITE_OTHER: "https://hooks.zapier.com/hooks/catch/test/" })).toThrow(/server credential/);
  });

  it("accepts a public project and approved HTTPS policies, rejecting unsafe URLs", () => {
    expect(validatePublicEnvironment({ ...env, VITE_TERMS_URL: "https://mmamea.org/terms/" }).origin).toBe(env.VITE_SUPABASE_URL);
    expect(() => validatePublicEnvironment({ ...env, VITE_TERMS_URL: "javascript:alert(1)" })).toThrow();
    expect(() => validatePublicEnvironment({ ...env, VITE_SUPABASE_URL: "http://example.supabase.co" })).toThrow();
  });

  it("supports root, folder and portable builds and rejects ambiguous/traversing bases", () => {
    for (const value of ["/", "./", "/ai-certification/", "/academy/ai/"]) expect(buildBasePath(value)).toBe(value);
    for (const value of ["//attacker.example/", "/../", "/academy", "/academy/?x=1", "/%2e%2e/"]) expect(() => buildBasePath(value)).toThrow();
  });

  it("scopes static host headers to the app and permits required Supabase/YouTube resources", () => {
    const headers = securityHeaders(new URL(env.VITE_SUPABASE_URL), "/academy/ai/");
    expect(headers).toMatch(/^\/academy\/ai\/\*/);
    expect(headers).toContain("script-src 'self' https://www.youtube.com https://s.ytimg.com");
    expect(headers).toContain("connect-src 'self' https://example.supabase.co wss://example.supabase.co");
    expect(headers).toContain("frame-ancestors 'self'");
    expect(headers).not.toContain("'unsafe-eval'");
    expect(headers).toContain("/academy/ai/assets/*");
  });
});
