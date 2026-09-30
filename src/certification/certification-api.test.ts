import { describe, expect, it } from "vitest";
import { learnerMessageForCertificationError } from "./certification-api";

describe("certification API learner errors", () => {
  it("turns expected server codes into useful Turkish guidance", () => {
    expect(learnerMessageForCertificationError("unit_lessons_incomplete"))
      .toBe("Bu değerlendirmeye başlamadan önce ünitedeki dersleri tamamla.");
    expect(learnerMessageForCertificationError("certificate_service_not_configured"))
      .toBe("Sertifika hizmeti henüz kullanıma hazır değil.");
  });

  it("does not expose unknown server details to the learner", () => {
    expect(learnerMessageForCertificationError("database_internal_detail"))
      .toBe("İşlem tamamlanamadı. Lütfen yeniden deneyin.");
    expect(learnerMessageForCertificationError({ message: "secret" }))
      .toBe("İşlem tamamlanamadı. Lütfen yeniden deneyin.");
  });
});
