# MAC Product Completeness — Help and Credits QA

Date: 2026-08-24  
Pre-change checkpoint: `89aa36c checkpoint: completed unit assessment learner experience`

## Scope

This pass adds only two learner-facing information routes: functional Help at `#/help` and Acknowledgements / Project Credits at `#/credits`. It does not change the 35-lesson curriculum, lesson order or timestamps, LessonPlayer, lesson 6.1, question bank, unit-assessment interaction or scoring, progress gating, God Mode, final assessment, certificate eligibility, HubSpot, or Certopus.

## Changed files

- `src/App.tsx` — exact Help/Credits routes, functional Academy `Yardım` control, public-footer links, and restrained enrolled-learner secondary links.
- `src/app.css` — Help hover treatment, Academy secondary navigation, and mobile header accommodation.
- `src/App.test.tsx` — route/discoverability and progress non-mutation checks.
- `src/info/info-pages.tsx` — registration-aware support form, typed attachment/request model, isolated submission adapter boundary, manifest-derived organization helper, acknowledgements, and exact project credits.
- `src/info/info-pages.css` — Academy-consistent editorial/form layouts, attachment states, responsive organization grid, focus and validation states.
- `src/info/info-pages.test.tsx` — organization derivation, identity fallback, request payload, attachment types/limits/removal, acknowledgements wording, and exact credits.
- `MAC-PRODUCT-COMPLETENESS-QA.md` — this verification record.

## Support-form implementation

When valid locally registered identity is available, the Help page shows a compact request-owner panel with the learner's name and `Yanıtı {email} adresine göndereceğiz.` It does not repeat the name/email inputs. When either value is unavailable or the stored email is malformed, only the missing field is shown with visible labels and appropriate autocomplete/input semantics. No account or profile store was added.

The learner-facing order is category, message, attachments, then `Destek talebi gönder`. The category menu contains exactly:

1. Video / ders oynatma
2. İlerleme / tamamlanma
3. Ünite testi
4. Sertifika
5. Hesap / kayıt
6. Teknik sorun
7. Diğer

Submission performs client-side required-field and email-format validation. Invalid fields receive `aria-invalid`, field-specific descriptions, and a visible `role="alert"` summary. No success state is shown, fields/files are not cleared, and nothing is uploaded or sent through mailto.

The support-request model contains:

- `learner`: normalized name and email
- `category`: one of the seven supported categories
- `message`: normalized learner message
- `attachments`: original `File` references plus ID, filename, byte size, MIME type, and last-modified timestamp
- `createdAt`: ISO timestamp created only for a valid submission attempt

`onSubmitRequest` is the single injected transport boundary. With no approved backend adapter, the local application supplies no handler and the natural `Destek talebi gönder` button remains disabled. This avoids a silent no-op or false receipt while preserving the final form UI. `emre@mmaglobal.com` remains an internal operational configuration value for future wiring and is not shown as a learner-facing person or mailto action. Learner-facing support identity remains `MMA Academy Ekibi`.

## Attachment behavior

The keyboard-accessible multiple-file picker accepts PNG, JPG, JPEG, PDF, and WEBP. Each accepted attachment is listed with its readable filename, formatted size, and a keyboard-accessible `Kaldır` action. Removing an item removes both its displayed metadata and original `File` reference from the future payload.

Temporary configurable limits are:

- 10 MiB per file (`MAX_SUPPORT_FILE_BYTES`)
- 5 files (`MAX_SUPPORT_ATTACHMENTS`)
- 25 MiB combined (`MAX_SUPPORT_TOTAL_BYTES`)

Empty files, duplicate selections, unsupported extension/MIME combinations, per-file oversize, count overflow, and total-size overflow are rejected with named accessible errors. Valid files selected alongside invalid files remain attached. The native input is reset after processing so a removed file can be selected again.

## Organization derivation

Organizations are generated at runtime only from `lesson-manifest.json` → `units[].lessons[].participants[].company`. Null affiliations are excluded, strings are NFC-normalized and trimmed, and a `Set` deduplicates before Turkish locale sorting. The obsolete single speaker/company model is not used.

Three role-bearing source values receive narrow mechanical normalization:

- `MMA Türkiye Chairwoman` → `MMA Türkiye`
- `MMA APAC CEO` → `MMA APAC`
- `MMA MEA & DACH CEO` → `MMA MEA & DACH`

The resulting 30-name list is:

1. Akbank
2. Amazon.com.tr
3. AU Inova Lab
4. Baysal Sezgin Law Firm
5. Borusan Boru
6. Consciouslab
7. Deeper
8. Digital Turbine
9. Eko Lojistik
10. Gravital
11. Hype
12. Integral Ad Science Türkiye
13. iSoftStone
14. Kantar
15. Magfi
16. MigrosOne
17. MMA APAC
18. MMA MEA & DACH
19. MMA Türkiye
20. OMG Türkiye
21. PunchBBDO
22. Reckitt
23. Showheroes
24. Skyne
25. Storyly
26. TikTok
27. Tooplay & Goodroll
28. Viralix
29. Yandex
30. Yapı Kredi

The page thanks speakers, panelists, and moderators and explicitly says that listing does not mean sponsorship, corporate approval, or commercial partnership. It uses text names, not externally sourced logos.

## Project credits

The page shows exactly:

- Emre Emon — Project Lead
- Serkan Karaman — Project Supervisor
- Alara Adışen — Project Support

Project Lead receives measured visual hierarchy inside the institutional MMA Academy / Marketing + Media Alliance treatment.

## Discoverability

- The enrolled Academy header's existing `Yardım` button navigates to `#/help` and remains visible at mobile widths.
- The public footer links to both `Yardım` and `Teşekkür ve Proje Ekibi`.
- A restrained secondary footer at the end of enrolled Academy workspaces links to both pages without adding either to the primary curriculum navigation.
- Both routes are exact public information routes and load with or without registration.

## Verification results

- `npm test`: **7 files, 49 tests passed**.
- `npm run build`: **passed**, including assessment-data validation for 72 approved questions.
- Registered learner: local name/email appeared in a compact identity panel; duplicate identity inputs were absent.
- Missing/invalid identity: only necessary visible name/email fields appeared, with accessible required/email-format validation.
- Attachments: automated UI coverage accepted PNG, JPG, JPEG, PDF, and WEBP together; rendered filenames/sizes; removed a selected file; preserved original `File` objects in the request; and rejected unsupported SVG plus a 10 MiB + 1 byte PDF without discarding a valid PNG selected at the same time.
- No fake transport: the app provides no submission adapter, `Destek talebi gönder` is disabled, no success message is rendered, no mailto link exists, and attachment data is neither uploaded nor serialized into a URL.
- Rendered `#/credits`: route loaded, semantic list contained exactly 30 organizations, deduplicated MMA entries were normalized, and the three exact project credits appeared.
- Normal learner experience: header `Yardım` navigated to `#/help`; the enrolled secondary footer exposed Credits; learner progress was unchanged in automated integration coverage.
- Mobile Help at 390 × 844: 390px document width, 312px attachment picker and submit action, no horizontal overflow, no mailto links, and no email-composer wording.
- Mobile Credits at 390 × 844: 390px document width, single-column organization list, 44px responsive page heading, no horizontal overflow.
- Typography: rendered stack remained `"Helvetica Neue", Helvetica, Arial, sans-serif`.
- Focus: form focus produced a visible 3px gold focus ring and contrasting border.
- Turkish characters and brand casing were preserved; organization names can wrap without a marquee or horizontal carousel.

## Remaining issues

The Help UI and request model are complete, but no request is transmitted until an approved HubSpot/backend adapter is injected through `onSubmitRequest`. That adapter must authenticate/route the request as appropriate, revalidate file type and size server-side, upload the original files, deliver or ticket the request for `emre@mmaglobal.com` / MMA Academy operations, return a real acceptance result, and define retention/privacy/error handling. The current local implementation deliberately does none of those things and never claims success.

## Manual regression checklist

1. Open the normal enrolled learner course and select `Yardım` in the Academy header; confirm `#/help` loads.
2. Confirm the registered name/email appear in the compact request-owner panel and name/email inputs are not repeated.
3. In an anonymous or incomplete-profile session, confirm only missing identity fields appear and invalid email receives an accessible error.
4. Confirm the seven category values, enter a message, and verify the CTA reads `Destek talebi gönder` with no email-composer wording or mailto link.
5. Select PNG, JPG, JPEG, PDF, and WEBP files; confirm each filename and size appears in the selected-file list.
6. Remove an attachment using keyboard only; confirm the named file disappears and can be selected again.
7. Try SVG/TXT and a file larger than 10 MiB; confirm named errors appear and any valid files in the same selection remain attached.
8. Confirm the local CTA is disabled without a backend adapter and that no upload, navigation, success state, or clearing occurs.
9. Open `#/credits`; confirm 30 unique text organization names, the disclaimer, and the exact three project credits remain unchanged.
10. At 390 × 844, check Help for wrapping, visible attachment controls, readable filenames, and no horizontal overflow; then navigate back and confirm existing course/assessment behavior is unchanged.
