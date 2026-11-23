import { Buffer } from "node:buffer";

type Environment = Record<string, string | undefined>;

export function isPrivilegedKey(value: string) {
  if (value.startsWith("sb_secret_")) return true;
  try {
    const parts = value.split(".");
    return parts.length === 3 && JSON.parse(Buffer.from(parts[1], "base64url").toString()).role === "service_role";
  } catch { return false; }
}

export function buildBasePath(value = "/") {
  if (value === "./") return value;
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(value)) {
    throw new Error("SITE_BASE_PATH must be /, ./, or an absolute folder path ending in / (for example /ai-certification/).");
  }
  return value;
}

export function validatePublicEnvironment(env: Environment) {
  for (const [name, value] of Object.entries(env)) {
    if (name.startsWith("VITE_") && value && (isPrivilegedKey(value) || /https:\/\/hooks\.zapier\.com\/hooks\/catch\//i.test(value))) {
      throw new Error(`${name} contains a server credential. It must never be exposed to a browser build.`);
    }
  }
  const url = new URL(env.VITE_SUPABASE_URL ?? "");
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("VITE_SUPABASE_URL must be a bare HTTPS project URL.");
  }
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
  let anonymousJwt = false;
  try { anonymousJwt = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "anon"; } catch { /* Modern publishable keys are opaque. */ }
  if (!key.startsWith("sb_publishable_") && !anonymousJwt) throw new Error("Set a Supabase publishable or anonymous key for the browser build.");
  for (const name of ["VITE_PRIVACY_POLICY_URL", "VITE_TERMS_URL", "VITE_COOKIE_POLICY_URL"]) {
    const value = env[name];
    if (!value) continue;
    const policy = new URL(value);
    if (policy.protocol !== "https:" || policy.username || policy.password) throw new Error(`${name} must be an approved HTTPS policy URL.`);
  }
  return url;
}

/** Public final questions contain presentation data only; grading and mappings stay server-side. */
export function publicAssessmentBank(bank: { questions: Record<string, unknown>[] }, final: boolean) {
  if (!Array.isArray(bank.questions)) throw new Error("Assessment questions are missing.");
  const keys = final
    ? ["id", "unit", "unitLabel", "type", "question", "options"]
    : ["id", "unit", "unitLabel", "currentLessonId", "lessonTitle", "type", "question", "options", "objectiveTag", "difficulty", "remediation"];
  return { questions: bank.questions.map(question => Object.fromEntries(keys.map(key => [key, question[key]]))) };
}

export function securityHeaders(projectUrl: URL, base: string) {
  const scope = base === "./" ? "/" : base;
  const csp = [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'",
    "script-src 'self' https://www.youtube.com https://s.ytimg.com",
    "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: https://i.ytimg.com https://img.youtube.com",
    `connect-src 'self' ${projectUrl.origin} wss://${projectUrl.host}`,
    "frame-src https://www.youtube.com https://www.youtube-nocookie.com", "form-action 'self'",
  ].join("; ");
  return `${scope}*\n  Content-Security-Policy: ${csp}\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n  Strict-Transport-Security: max-age=31536000\n  Cache-Control: no-cache\n\n${scope}assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
}
