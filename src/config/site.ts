export function publicAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;
}

function policyUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export const policyLinks = {
  privacy: policyUrl(import.meta.env.VITE_PRIVACY_POLICY_URL),
  terms: policyUrl(import.meta.env.VITE_TERMS_URL),
  cookies: policyUrl(import.meta.env.VITE_COOKIE_POLICY_URL),
};
