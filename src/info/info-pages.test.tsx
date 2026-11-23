import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createSupportRequest, CreditsPage, deriveAcknowledgedOrganizations, HelpPage, MAX_SUPPORT_FILE_BYTES, SUPPORT_CATEGORIES, SUPPORT_EMAIL } from "./info-pages";

describe("learner information pages", () => {
  it("derives a normalized, deduplicated organization list from participants", () => {
    const organizations = deriveAcknowledgedOrganizations();
    expect(organizations).toHaveLength(30);
    expect(new Set(organizations).size).toBe(30);
    expect(organizations).toContain("MMA Türkiye");
    expect(organizations).toContain("MMA APAC");
    expect(organizations).toContain("MMA MEA & DACH");
    expect(organizations).not.toContain("MMA Türkiye Chairwoman");
    expect(organizations).not.toContain("MMA APAC CEO");
    expect(organizations).not.toContain("MMA MEA & DACH CEO");
  });

  it("builds the backend-ready support request without serializing files", () => {
    const file = new File(["image"], "hata.png", { type: "image/png", lastModified: 123 });
    const attachment = { id: "one", file, name: file.name, size: file.size, mimeType: file.type, lastModified: file.lastModified };
    const request = createSupportRequest({ name: " İpek Öztürk ", email: "ipek@example.com ", category: "Ünite testi", message: " Son soruda ilerleyemiyorum. " }, [attachment], new Date("2026-08-24T12:00:00.000Z"));
    expect(request).toMatchObject({ learner: { name: "İpek Öztürk", email: "ipek@example.com" }, category: "Ünite testi", message: "Son soruda ilerleyemiyorum.", createdAt: "2026-08-24T12:00:00.000Z" });
    expect(request.attachments[0].file).toBe(file);
    expect(SUPPORT_EMAIL).toBe("emre@mmaglobal.com");
  });

  it("uses a compact registered identity and preserves all categories", () => {
    render(<HelpPage initialIdentity={{ name: "Test Learner", email: "test@example.com" }} onSubmitRequest={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Bir sorun mu yaşıyorsun?" })).toBeInTheDocument();
    expect(screen.getByText("Test Learner")).toBeInTheDocument();
    expect(screen.getByText(/test@example.com/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Ad Soyad")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("E-posta")).not.toBeInTheDocument();
    for (const category of SUPPORT_CATEGORIES) expect(screen.getByRole("option", { name: category })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Destek talebi gönder" })).toBeEnabled();
    expect(screen.queryByText(/E-posta uygulamasında hazırla/i)).not.toBeInTheDocument();
    expect(document.querySelector("a[href^='mailto:']")).toBeNull();
  });

  it("provides the approved email contact when no receiving form service exists", () => {
    render(<HelpPage onBack={vi.fn()} />);
    expect(screen.getByRole("link", { name: SUPPORT_EMAIL })).toHaveAttribute("href", `mailto:${SUPPORT_EMAIL}`);
    expect(screen.getByRole("heading", { name: "Bize e-posta gönder." })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Destek talebi gönder" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Mesaj")).not.toBeInTheDocument();
    expect(screen.queryByText(/başarıyla gönderildi/i)).not.toBeInTheDocument();
  });

  it("shows only missing identity fields and accessible validation", async () => {
    const submitRequest = vi.fn();
    render(<HelpPage initialIdentity={{ name: "Test Learner", email: "not-an-email" }} onSubmitRequest={submitRequest} onBack={vi.fn()} />);
    expect(screen.queryByLabelText("Ad Soyad")).not.toBeInTheDocument();
    expect(screen.getByLabelText("E-posta")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Konu / sorun kategorisi")).toBeInTheDocument();
    expect(screen.getByLabelText("Mesaj")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Destek talebi gönder" }));
    expect(screen.getByRole("alert")).toHaveTextContent("işaretlenen alanları kontrol et");
    expect(screen.getByLabelText("E-posta")).toHaveAttribute("aria-invalid", "true");
    expect(submitRequest).not.toHaveBeenCalled();
    expect(screen.queryByText(/başarıyla gönderildi/i)).not.toBeInTheDocument();
  });

  it("accepts supported attachments, shows metadata, removes files, and submits original File objects", async () => {
    const user = userEvent.setup();
    const submitRequest = vi.fn();
    render(<HelpPage initialIdentity={{ name: "İpek Öztürk", email: "ipek@example.com" }} onSubmitRequest={submitRequest} onBack={vi.fn()} />);
    const files = [
      new File(["png"], "oynatıcı.png", { type: "image/png" }),
      new File(["jpg"], "ekran.jpg", { type: "image/jpeg" }),
      new File(["jpeg"], "ilerleme.jpeg", { type: "image/jpeg" }),
      new File(["pdf"], "rapor.pdf", { type: "application/pdf" }),
      new File(["webp"], "sertifika.webp", { type: "image/webp" }),
    ];
    const picker = screen.getByLabelText(/Ekran görüntüsü veya dosya ekle/);
    await user.upload(picker, files);
    expect(screen.getByRole("list", { name: "Seçilen dosyalar" }).children).toHaveLength(5);
    for (const file of files) expect(screen.getByText(file.name)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "“ekran.jpg” ekini kaldır" }));
    expect(screen.queryByText("ekran.jpg")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Konu / sorun kategorisi"), "Teknik sorun");
    await user.type(screen.getByLabelText("Mesaj"), "Sayfa ilerlemiyor.");
    await user.click(screen.getByRole("button", { name: "Destek talebi gönder" }));
    expect(submitRequest).toHaveBeenCalledOnce();
    const payload = submitRequest.mock.calls[0][0];
    expect(payload.learner).toEqual({ name: "İpek Öztürk", email: "ipek@example.com" });
    expect(payload.attachments).toHaveLength(4);
    expect(payload.attachments.map((attachment: { file: File }) => attachment.file)).toEqual([files[0], files[2], files[3], files[4]]);
    expect(payload.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(window.location.href).not.toContain("mailto:");
  });

  it("rejects unsupported and oversized attachments without discarding valid files", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<HelpPage initialIdentity={{ name: "Test Learner", email: "test@example.com" }} onSubmitRequest={vi.fn()} onBack={vi.fn()} />);
    const valid = new File(["ok"], "hata.png", { type: "image/png" });
    const unsupported = new File(["svg"], "çizim.svg", { type: "image/svg+xml" });
    const oversized = new File([new Uint8Array(MAX_SUPPORT_FILE_BYTES + 1)], "büyük.pdf", { type: "application/pdf" });
    await user.upload(screen.getByLabelText(/Ekran görüntüsü veya dosya ekle/), [valid, unsupported, oversized]);
    expect(screen.getByText("hata.png")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("çizim.svg: Bu dosya türü desteklenmiyor.");
    expect(screen.getByRole("alert")).toHaveTextContent("büyük.pdf: Dosya 10 MB sınırını aşıyor.");
    expect(screen.queryByText("çizim.svg")).not.toBeInTheDocument();
    expect(screen.queryByText("büyük.pdf")).not.toBeInTheDocument();
  });

  it("renders exact project credits and careful acknowledgement language", () => {
    render(<CreditsPage onBack={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Teşekkür ve Proje Ekibi" })).toBeInTheDocument();
    expect(screen.getByText("MMA Academy · Marketing AI Certification")).toBeInTheDocument();
    expect(screen.getByText(/Marketing AI Certification, MMA Academy/)).toBeInTheDocument();
    expect(screen.getByText("Emre Emon").closest("article")).toHaveTextContent("Project Lead");
    expect(screen.getByText("Serkan Karaman").closest("article")).toHaveTextContent("Project Supervisor");
    expect(screen.getByText("Alara Adışen").closest("article")).toHaveTextContent("Project Support");
    expect(screen.getByText("Nilay Yanardağ").closest("article")).toHaveTextContent("Project Support");
    expect(screen.getByText("Güliz Şenok").closest("article")).toHaveTextContent("Project Support");
    expect(screen.getByRole("list", { name: "30 kurum ve marka" }).children).toHaveLength(30);
    expect(screen.getByText(/sponsorluk, kurumsal onay veya ticari iş ortaklığı anlamına gelmez/)).toBeInTheDocument();
  });

  it("lets the learner return without mutating state", () => {
    const onBack = vi.fn();
    render(<CreditsPage onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "← Programa dön" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
