export default function QaCompletion({ onViewCourse }: { onViewCourse: () => void }) {
  return <section className="completion-page"><h1>INTERNAL QA · Tamamlanma önizlemesi</h1>
    <p role="status">QA modu: Bu ekran yalnızca test içindir. Gerçek sertifika oluşturulmadı.</p>
    <p>Test sonuçları geçicidir; gerçek sertifika uygunluğunu değiştirmez.</p>
    <button type="button" className="entry-primary" onClick={onViewCourse}>Programa dön</button>
  </section>;
}
