import { loadEnv } from "vite";
import { buildBasePath, validatePublicEnvironment } from "./build-safety.ts";

const env = loadEnv("production", process.cwd(), "");
const missing = ["VITE_PRIVACY_POLICY_URL", "VITE_TERMS_URL", "VITE_COOKIE_POLICY_URL", "PUBLIC_APP_URL"]
  .filter(name => !env[name]);
if (missing.length) {
  console.error(`Public-launch configuration is incomplete: ${missing.join(", ")}. The MMA web team must supply the approved destinations.`);
  process.exit(1);
}
validatePublicEnvironment(env);
const base = buildBasePath(env.SITE_BASE_PATH);
const app = new URL(env.PUBLIC_APP_URL);
if (app.protocol !== "https:" || app.username || app.password || app.search || app.hash || !app.pathname.endsWith("/")) throw new Error("PUBLIC_APP_URL must be the exact HTTPS application URL ending in /.");
if (app.hostname !== "mmamea.org" && !app.hostname.endsWith(".mmamea.org")) throw new Error("PUBLIC_APP_URL must be on the approved mmamea.org domain.");
if (base !== "./" && app.pathname !== base) throw new Error("PUBLIC_APP_URL path must match SITE_BASE_PATH.");
console.log(`Build configuration ready for ${app.href}`);
console.log(`Allow this exact Supabase Auth callback: ${app.href}`);
console.log(`Allow this exact recovery callback: ${app.href}?auth_action=recovery`);
console.log("Before publishing, the web team must also verify approved consent versions in complete_registration, production SMTP/confirmation/recovery delivery, Google sign-in, host security headers, and the held certificate flag. This command does not verify those external settings.");
