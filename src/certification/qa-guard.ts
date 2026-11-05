let certificationQaMode = false;
let pendingCertificationInvokes = 0;

/**
 * Toggle the certification API's local QA boundary.
 * Enabling is refused while a live request is pending so a request started in
 * production mode cannot overlap the simulated QA session.
 */
export function setCertificationQaMode(enabled: boolean): boolean {
  if (enabled && pendingCertificationInvokes > 0) return false;
  certificationQaMode = enabled;
  return true;
}

export function isCertificationQaMode(): boolean {
  return certificationQaMode;
}

export function beginCertificationInvoke(): void {
  if (certificationQaMode) {
    throw new Error("Certification API is unavailable in QA mode.");
  }
  pendingCertificationInvokes += 1;
}

export function finishCertificationInvoke(): void {
  pendingCertificationInvokes = Math.max(0, pendingCertificationInvokes - 1);
}
