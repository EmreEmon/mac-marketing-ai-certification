import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CertificationApi, TrustedEligibility } from "../certification/certification-api";
import CompletionPage from "./CompletionPage";

const eligible: TrustedEligibility = { eligible: true, reason: "eligible", lessonsCompleted: 35, lessonsRequired: 35, unitAssessmentsPassed: 6, finalPassed: true, issuanceStatus: null };
const props = { learnerName: "Test", finalScore: 20, units: Array.from({ length: 6 }, (_, index) => ({ unit: index + 1, name: `Unit ${index + 1}` })), onViewCourse: vi.fn(), onViewFinalResult: vi.fn() };

function api(overrides: Partial<CertificationApi>): CertificationApi {
  return {
    status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: null }),
    issue: vi.fn().mockResolvedValue({ eligibility: { ...eligible, reason: "certificate_already_issued" }, certificate: { status: "issued", provider_certificate_id: "cert-1", verification_url: "https://verify.example/cert-1", pdf_url: "https://verify.example/cert-1.pdf", issued_at: "2026-09-19T00:00:00Z" } }),
    recordLessonCompletion: vi.fn(), startUnit: vi.fn(), checkUnitAnswer: vi.fn(), submitUnit: vi.fn(), startFinal: vi.fn(), submitFinal: vi.fn(), recordRemediationVisit: vi.fn(),
    ...overrides,
  } as CertificationApi;
}

describe("trusted certificate completion state", () => {
  it("waits for issuance before offering LinkedIn sharing or revealing credential details", async () => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "pending", verification_url: "https://example.com/unreleased", provider_certificate_id: "unreleased-id", issued_at: "2026-09-19" }, issuanceEnabled: false }) });
    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("button", { name: "LinkedIn’e ekle" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "LinkedIn’e ekle" })).not.toBeInTheDocument();
    expect(screen.getByText(/Sertifikan düzenlendiğinde LinkedIn/)).toBeInTheDocument();
    expect(screen.queryByText("https://example.com/unreleased")).not.toBeInTheDocument();
    expect(screen.queryByText("unreleased-id")).not.toBeInTheDocument();
    expect(screen.queryByText("Eylül 2026")).not.toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("passes encoded issued credential details to LinkedIn and offers individual copies", async () => {
    const user = userEvent.setup();
    const verificationUrl = "https://verify.example/credential-123?next=%2Fpath%3Fa%3D1%26b%3D2&lang=tr#record";
    const credentialId = "belge & özel+123?fake=true";
    const certification = api({ status: vi.fn().mockResolvedValue({
      eligibility: { ...eligible, reason: "certificate_already_issued" },
      certificate: { status: "issued", issued_at: "2026-11-30T22:00:30.005456-03:00", verification_url: verificationUrl, provider_certificate_id: credentialId },
    }) });
    render(<CompletionPage {...props} certification={certification} />);
    const link = await screen.findByRole<HTMLAnchorElement>("link", { name: "LinkedIn’e ekle" });
    const url = new URL(link.href);
    expect(`${url.origin}${url.pathname}`).toBe("https://www.linkedin.com/profile/add");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      startTask: "CERTIFICATION_NAME",
      name: "Marketing AI Certification",
      organizationName: "MMA ACADEMY",
      issueYear: "2026",
      issueMonth: "12",
      certId: credentialId,
      certUrl: verificationUrl,
    });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("Aralık 2026")).toBeInTheDocument();
    expect(screen.getByText(credentialId)).toBeInTheDocument();
    expect(screen.getByText(verificationUrl)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Belge bağlantısı alanını kopyala" }));
    expect(await navigator.clipboard.readText()).toBe(verificationUrl);
    expect(screen.getByRole("status")).toHaveTextContent("Belge bağlantısı kopyalandı.");
  });

  it("hides sharing for unverified completion", async () => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: { ...eligible, eligible: false }, certificate: null }) });
    render(<CompletionPage {...props} certification={certification} />);
    await screen.findByText("Kontrol bekleniyor");
    expect(screen.queryByRole("heading", { name: "LinkedIn profiline ekle." })).not.toBeInTheDocument();
  });

  it.each([undefined, "", "last Tuesday", "2026-02-30T00:00:00Z"])("omits missing or invalid issued dates (%s)", async (issued_at) => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "issued", issued_at, provider_certificate_id: "  " } }) });
    render(<CompletionPage {...props} certification={certification} />);
    const link = await screen.findByRole<HTMLAnchorElement>("link", { name: "LinkedIn’e ekle" });
    const { searchParams } = new URL(link.href);
    expect(searchParams.has("issueYear")).toBe(false);
    expect(searchParams.has("issueMonth")).toBe(false);
    expect(searchParams.has("certId")).toBe(false);
    expect(searchParams.has("certUrl")).toBe(false);
    expect(screen.getByText("Sertifikanda yazan tarih")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Veriliş tarihi alanını kopyala" })).not.toBeInTheDocument();
  });

  it.each(["javascript:alert(1)", "https://user:password@example.com/certificate", "http://verify.example/credential"])("rejects unsafe provider links", async (verification_url) => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "issued", verification_url, pdf_url: "https://user:password@example.com/certificate.pdf" }, issuanceEnabled: true }) });
    render(<CompletionPage {...props} certification={certification} />);
    await screen.findByRole("heading", { name: "Sertifikan hazır." });
    expect(screen.queryByRole("link", { name: /PDF|Sertifikayı doğrula/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Görüntüleme bağlantısı için destek/)).toBeInTheDocument();
    expect(screen.queryByText(verification_url)).not.toBeInTheDocument();
    const link = screen.getByRole<HTMLAnchorElement>("link", { name: "LinkedIn’e ekle" });
    expect(new URL(link.href).searchParams.has("certUrl")).toBe(false);
  });

  it("keeps a mock issued certificate from being shared in read-only preview", async () => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "issued", verification_url: "https://verify.example/mock", provider_certificate_id: "mock-id", issued_at: "2026-09-19" } }) });
    render(<CompletionPage {...props} certification={certification} readOnlyPreview />);
    expect(await screen.findByRole("button", { name: "LinkedIn’e ekle" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: /LinkedIn’e ekle|Sertifikayı doğrula/ })).not.toBeInTheDocument();
    expect(screen.queryByText("mock-id")).not.toBeInTheDocument();
    expect(screen.queryByText("Eylül 2026")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /kopyala/ })).not.toBeInTheDocument();
  });

  it("recovers a failed status request without attempting issuance", async () => {
    const certification = api({ status: vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ eligibility: eligible, certificate: { status: "pending" }, issuanceEnabled: false }) });
    render(<CompletionPage {...props} certification={certification} />);
    await userEvent.click(await screen.findByRole("button", { name: "Durumu yeniden kontrol et" }));
    expect(await screen.findByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." })).toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });
  it("shows loading before trusted eligibility resolves", () => {
    const certification = api({ status: vi.fn(() => new Promise<{ eligibility: TrustedEligibility; certificate: null }>(() => undefined)) });
    render(<CompletionPage {...props} certification={certification} />);
    expect(screen.getByText("Doğrulanıyor")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Tamamlama kaydın kontrol ediliyor/ })).toBeInTheDocument();
  });

  it("does not dispatch from browser eligibility or page mounting", async () => {
    const certification = api({});
    render(<CompletionPage {...props} certification={certification} />);
    await screen.findByText("Uygun");
    expect(certification.issue).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Sertifikamı hazırla →" })).not.toBeInTheDocument();
  });

  it.each(["issuing", "reconciliation_required"] as const)("does not offer another request for %s", async (status) => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status } }) });
    render(<CompletionPage {...props} certification={certification} />);
    await screen.findByText("Uygun");
    expect(screen.queryByRole("button", { name: /Sertifikamı hazırla|Yeniden dene/ })).not.toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("restores an already-issued certificate on refresh without reissuing", async () => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: { ...eligible, reason: "certificate_already_issued" }, certificate: { status: "issued", provider_certificate_id: "cert-1", verification_url: "https://verify.example/cert-1" } }) });
    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("heading", { name: "Sertifikan hazır." })).toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("restores a queued Zapier request without offering a duplicate issue action", async () => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "queued" } }) });
    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("heading", { name: "Sertifika isteğin alındı." })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sertifikamı hazırla →" })).not.toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("restores held completion after a refresh and explains later email delivery without dispatching", async () => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "pending", pdf_url: "https://example.com/unreleased.pdf" }, issuanceEnabled: false }) });
    const firstVisit = render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." })).toBeInTheDocument();
    expect(screen.getByText(/Başarılı tamamlama kaydın saklandı/)).toHaveTextContent("Yeniden başvurmana veya değerlendirmeleri tekrarlamana gerek yok.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /PDF|Sertifikayı doğrula/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Yeniden dene|Sertifikamı hazırla/ })).not.toBeInTheDocument();
    firstVisit.unmount();

    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." })).toBeInTheDocument();
    expect(certification.status).toHaveBeenCalledTimes(2);
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("shows issued links when a held learner returns after release", async () => {
    const certification = api({ status: vi.fn()
      .mockResolvedValueOnce({ eligibility: eligible, certificate: { status: "pending" }, issuanceEnabled: false })
      .mockResolvedValueOnce({ eligibility: { ...eligible, reason: "certificate_already_issued" }, certificate: { status: "issued", verification_url: "https://verify.example/cert-1", pdf_url: "https://verify.example/cert-1.pdf" }, issuanceEnabled: true }) });
    const firstVisit = render(<CompletionPage {...props} certification={certification} />);
    await screen.findByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." });
    firstVisit.unmount();

    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("link", { name: "PDF’i aç" })).toHaveAttribute("href", "https://verify.example/cert-1.pdf");
    expect(screen.getByRole("link", { name: "Sertifikayı doğrula →" })).toHaveAttribute("href", "https://verify.example/cert-1");
    expect(screen.queryByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." })).not.toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it.each([false, undefined])("does not offer retry unless issuance is explicitly enabled (flag: %s)", async (issuanceEnabled) => {
    const certification = api({ status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "failed" }, issuanceEnabled }) });
    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("heading", { name: "Sertifikan şu anda hazırlanamadı." })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yeniden dene" })).not.toBeInTheDocument();
    expect(screen.queryByText(/hazırlamak için yeniden deneyebilirsin/)).not.toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("keeps a failed status check distinct from a confirmed certificate hold", async () => {
    const certification = api({ status: vi.fn().mockRejectedValue(new Error("network failure")) });
    render(<CompletionPage {...props} certification={certification} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sertifika durumun şu anda görüntülenemiyor");
    expect(screen.queryByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." })).not.toBeInTheDocument();
    expect(certification.issue).not.toHaveBeenCalled();
  });

  it("keeps a failed issuance retryable", async () => {
    const issue = vi.fn().mockRejectedValueOnce(new Error("provider failure")).mockResolvedValueOnce({ eligibility: eligible, certificate: { status: "issued", provider_certificate_id: "cert-2", verification_url: "https://verify.example/cert-2" } });
    const certification = api({ issue, status: vi.fn().mockResolvedValue({ eligibility: eligible, certificate: { status: "failed" }, issuanceEnabled: true }) });
    render(<CompletionPage {...props} certification={certification} />);
    await userEvent.click(await screen.findByRole("button", { name: "Yeniden dene" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sertifika düzenlenemedi");
    await userEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Sertifikan hazır." })).toBeInTheDocument());
    expect(issue).toHaveBeenCalledTimes(2);
  });
});
