import { useMemo, useState } from "react";
import CompletionPage from "../completion/CompletionPage";
import type { TrustedCertificate, TrustedCertificateStatus } from "../certification/certification-api";

type Props = {
  learnerName: string;
  finalScore: number | null;
  units: { unit: number; name: string }[];
  onViewCourse: () => void;
  onViewFinalResult: () => void;
};

export default function QaCompletion(props: Props) {
  const [state, setState] = useState<TrustedCertificate["status"]>("queued");
  const certification = useMemo(() => ({
    status: async (): Promise<TrustedCertificateStatus> => ({
      eligibility: { eligible: true, reason: "eligible", lessonsCompleted: 35, lessonsRequired: 35, unitAssessmentsPassed: 6, finalPassed: true, issuanceStatus: state },
      certificate: { status: state },
      issuanceEnabled: false,
    }),
    issue: async (): Promise<TrustedCertificateStatus> => { throw new Error("Certificate actions are disabled in this preview."); },
  }), [state]);
  return <>
    <section className="qa-completion-preview" aria-labelledby="qa-completion-title">
      <h1 id="qa-completion-title">INTERNAL QA · Tamamlanma önizlemesi</h1>
      <p role="status">QA modu: Bu ekran yalnızca test içindir. Gerçek sertifika oluşturulmadı. Aşağıdaki bilgiler örnektir; LinkedIn işlemi devre dışıdır.</p>
      <label>Sertifika durumu önizlemesi <select value={state} onChange={event => setState(event.target.value as TrustedCertificate["status"])}>
        <option value="pending">Beklemede</option><option value="queued">İstek alındı</option><option value="issued">Düzenlendi</option><option value="failed">Hata</option><option value="reconciliation_required">İnceleme gerekiyor</option>
      </select></label>
    </section>
    <CompletionPage key={state} {...props} finalScore={props.finalScore !== null && props.finalScore >= 18 && props.finalScore <= 24 ? props.finalScore : 24} certification={certification} readOnlyPreview />
  </>;
}
