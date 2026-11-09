# Street Poster implementation and internal audit

Date: 5 November 2026 · Updated: 8 November 2026

## Result

The actual React site now uses the approved first Campaign Landing composition and the Street Poster design throughout its existing learner journey. The implementation is isolated on `codex/street-poster-site`.

The review baseline is `codex/street-poster-baseline` (commit `3686477`), which preserves the existing working app and its internal QA safeguards. The baseline includes earlier authentication and certification work that had not yet reached `main`; the redesign PR targets that baseline so its diff contains the visual work. Nothing was merged or deployed to production.

## Implemented scope

- Campaign landing: original outlined headline, spray artwork, deliberate can crop through the hero boundaries, larger certificate sticker, black feature strip, six unit posters, expert artwork, and existing audience/outcome/format information.
- Shared Söhne typography, continuous full-width campaign paper, accessible focus states, gold pill actions, balanced highlight padding, and supplied iconography.
- Real sign-up, sign-in, profile completion, password recovery/reset, and account controls inside the campaign auth layout.
- Program orientation, live learner counts, resume action, six unit introductions and lesson lists, lesson briefing, and the existing video player.
- Unit/final assessment briefings, native answer controls, checked-answer feedback, real pass/retry/remediation results, and clearly separated score denominators.
- Completion and certificate states, with verified eligibility and issuance behavior preserved.
- Help/support and credits surfaces.
- A compact, keyboard-operable mobile curriculum menu that closes after navigation; sign-out remains available in the mobile footer.

## Checks performed

| Check | Outcome |
| --- | --- |
| Baseline regression suite | 322 tests passed before visual changes |
| Final regression suite | 323 tests passed across 25 files, including the new compact-navigation regression |
| TypeScript | Passed as part of both builds |
| Production build | Passed; public bundle excludes QA tools, answer keys, and server secrets |
| Internal QA build | Passed; QA tools/answer keys intentionally present, server secrets absent |
| Existing auth preview generator | Passed; generates 9 inert real auth states |
| Full visual fixture generator | Passed; 42 states rendered from actual components, no external service calls |
| Responsive matrix | 42 states at 1440, 768, 390, and 320px: 168 layout checks |
| Final matrix findings | No broken artwork, document-level horizontal overflow, or clipped text detected |
| Live mobile spot checks | Landing-to-sign-up navigation, empty-form validation, return to program, and public Help route checked |
| Console during live checks | No warnings or errors captured |

Tests that refer to the old public headline or split score text were updated to the approved headline and accessible score labels. Authentication/session-boundary, progress isolation, answer locking, assessment retry/remediation, and certificate tests continue to run.

The fixture gallery covers signed-out and enrolled landing states; sign-in, sign-up, recovery and profile forms; program orientation; fresh/in-progress course home; all six unit covers and lesson lists; expanded mobile navigation; lesson briefing/player layout; unit intro/question/feedback/pass/retry; final intro/question/pass/remediation; and certificate evidence-pending, eligible, issuing, queued, failed, reconciliation-required and issued views. These are inert sample states, not backend end-to-end tests.

Manual visual inspection included desktop landing, auth, home, unit cover and retry screens, and narrow-screen navigation, lesson list, checked-answer feedback and completion screens.

## Issues found and fixed during the audit

1. Legacy horizontal mobile-rail widths conflicted with the new grid; reset the old flex/max-content widths and added a compact disclosure.
2. Existing `!important` mobile columns overrode the intended counters and unit map; applied scoped responsive corrections.
3. Old white-on-dark card colors remained after switching several cards to paper; corrected unit counts, onboarding metrics and lesson-start card text colors.
4. Legacy chapter grid areas interfered with the large unit number; converted the poster to a block layout and corrected selector specificity.
5. Long status text overflowed narrow unit tiles; shortened the passed label and allowed wrapping.
6. Signed-in header controls squeezed the logo on small screens; moved the narrow-screen sign-out action to the footer.
7. The auth poster duplicated the form's h1; changed the decorative poster heading to h2.
8. Assessment reading areas needed a quieter surface; placed the question content on a clean paper card.

## 6 November visual refinements

- Added Nilay Yanardağ and Güliz Şenok as Project Support, retaining Emre Emon, Serkan Karaman and Alara Adışen. The five cards form a balanced desktop grid and stack on mobile.
- Centralized unit symbols in `UnitArtwork`: Creativity uses the supplied spray can, Experience retains the blue asterisk, and Growth rotates the supplied arrow upward/right. The same mapping applies to landing tiles, course home, introduction covers and unit lesson lists. Monochrome cover icons use semantic classes so their white treatment also survives asset embedding.
- Replaced the nested sticky introduction sidebar with four in-flow section links above the card content. All four section targets, reduced-motion behavior and the lesson-start action remain intact. Browser scrolling confirmed the menu leaves the viewport naturally instead of following the text.
- Replaced font-dependent feedback symbols with centered SVGs. The retry SVG and its 25px circle have the same center (0px offset in both axes).
- Replaced the original 850px-wide embedded paper texture with [White Plaster 02 by Rob Tuytel / Poly Haven](https://polyhaven.com/a/white_plaster_02). The downloaded diffuse image is 4096 × 4096; [CC0 terms](https://polyhaven.com/license) permit commercial use and sharing. Desktop uses a 4K AVIF (about 2.4MB), mobile uses a 2K AVIF (about 738KB), and CSS supplies the warm cream treatment. The course serves these assets locally.
- Added a background comparison HTML with the original/applied landing toggle and source-linked alternatives: [Texturelabs Paper 325](https://texturelabs.org/textures/paper_325/) (XL 6888 × 5055) and [Paper 155](https://texturelabs.org/textures/paper_155/) (XL 7952 × 5304). Those two small source previews load online; their original texture files are not bundled. [Texturelabs terms](https://texturelabs.org/terms/) apply to their use.

Follow-up validation: all 323 regression tests passed. Production and internal QA builds passed, including their bundle-security checks. The regenerated 42-state source gallery passed 168 checks at 1440, 768, 390 and 320px; the self-contained coworker review independently passed the same 168 checks. No broken artwork, horizontal page overflow or clipped text was detected. All six introduction menus computed as static at all widths. The comparison's original/new switch and embedded desktop/mobile backgrounds were checked in the browser.

The export audit caught an oversized CSS custom-property substitution that dropped embedded backgrounds. Direct image declarations fixed the issue; the final shared HTML was checked after that repair. The source application and the offline review now render the same backdrop. Browser evidence, desktop/mobile screenshots and the updated share ZIP are in `outputs/street-poster-site-review/`.

## 8 November CTA and artwork refinements

- Restored the original signed-out `Ücretsiz başla` and enrolled `Kaldığın yerden devam et` labels. Incomplete profiles use `Kaydını tamamla`. Existing signup, orientation and exact resume routing is preserved.
- Added a prominent start/resume panel immediately after the header, a filled gold desktop CTA in a sticky header, a repeated action near the end of the landing, and a persistent bottom action on mobile. The landing reserves space for the mobile bar and device safe area so footer content remains reachable.
- Positioned the two certificate-sticker words independently against the actual artwork; `sertifika` is centered on the orange stroke. Shared geometry applies to landing and auth stickers.
- Replaced the cropped spray-can Creativity icon with a code-native violet lightning symbol, consistently across landing, course cards and unit views.
- Moved the invitation crown to free space on the left of the artwork, clear of the podium and microphone at desktop and mobile sizes.

Validation: 326 tests passed, including signup from header/top panel/mobile action and exact next-lesson resuming from the prominent panel. Production build and bundle-security verification passed. The regenerated 42-screen gallery passed 168 checks at 1440, 768, 390 and 320px with no broken image, horizontal page overflow or clipped text. Manual inspection covered sticker centering, distinct Creativity artwork, the separated crown and both start/resume CTA states. The existing private Netlify preview is updated from the same isolated design branch; production code is not merged.

## 8 November course-reading refinements

- Removed the three repeated numeric labels below the orientation program map; the map retains its unit numbering.
- Corrected the outcome-card selector specificity so the intended reading size applies: 18px on desktop and 17px on mobile, with 1.6 line-height. All six unit introductions share this rule.
- Lesson briefings now use the centralized unit artwork instead of a universal downward arrow. Readiness uses the book; Growth retains its upward/right arrow at all widths. Added real-component visual fixtures for lessons 1.2 and 4.1.

Validation: 326 tests passed with two workers. The first highly parallel run timed out in the existing full QA-attempt test; rerunning with bounded concurrency passed the entire suite. Production and internal QA builds passed their respective bundle-security checks. Checked orientation, all six unit introductions and the two lesson briefings at 1440, 768, 390 and 320px (36 checks): no broken artwork, document overflow or clipped outcome paragraphs; computed outcome sizes match 18px/17px. The source gallery now contains 44 sample states.

The separate `marketing-ai-certification-marcom` Netlify project is a manual-upload QA deployment. Its private visibility for the main URL and previews was explicitly approved and saved before preparing publication of the internal QA bundle. Production remains on its normal build.

## 8 November final icon repairs

- Repaired the Creativity lightning upper point and expanded its SVG viewBox for clear margins around the bolt and accent strokes.
- Replaced the already-cropped blue asterisk extraction with a complete six-arm code-native SVG in the same campaign blue and irregular doodle style. `CampaignImage` now routes every active use of this asset to the repaired SVG, including the course welcome decoration, landing tiles, unit cards/covers and lesson briefings.
- Visually inspected both unit covers. Checked landing, new/in-progress course home, and both units' covers/lists at 1440, 768, 390 and 320px: 28 checks, no broken icon, clipping ancestor or document overflow. Intentional welcome-decoration overhang remains visible. The 44-state real-component fixture generator and production/internal-QA builds passed, including their respective bundle-security checks.

## Verification limits and existing follow-ups

- No real Google OAuth, confirmation/recovery email delivery, live YouTube streaming, Supabase migration, or Certopus issuance was triggered. Their handlers/configuration were not redesigned. Automated tests exercise those boundaries with mocks; live end-to-end testing still requires the intended test accounts and service configuration.
- The existing Privacy Policy, Terms and Cookie Preferences links point to the home route. Approved destinations were requested; no policy text was invented. Resolve these before a public launch.
- The existing Help screen has no submission callback wired in `App`; this redesign preserves its validation/unavailable-delivery behavior. Connecting support delivery is a separate integration task.
- Browser layout checks used the available in-app browser at four widths. Physical-device Safari/Firefox testing was not performed.
- The build retains a non-blocking warning for the existing application chunk exceeding 500 kB. No code-splitting or backend refactor was added to this visual task.

## Reproduce the review

```bash
npm test
npm run build:qa
npm run build
npm run audit:visual
npm run dev
```

With the dev server running, open `/artifacts/street-poster-audit/index.html` to select a real-component sample state. `npm run review:street` creates an offline, self-contained HTML review in `outputs/street-poster-site-review/`. Review fixtures and generators are excluded from the production entry point and bundle.

The production application is the Vite/React app; the offline review is an inert presentation for coworkers. The original design studies are retained separately.

## 9 November Marcom revisions (review branch)

Branch: `codex/marcom-revisions-nov9`, based on the published `main` release `6bee104`.

- Replaced learner-visible MAC abbreviations with Marketing AI Certification, including navigation, breadcrumbs, introduction/lesson copy, assessments, credits and page metadata. Storage keys, course IDs, routes, approved question banks and provenance identifiers remain intact.
- Replaced all-caps UI headings/labels with sentence case and removed forced uppercase CSS. Kept AI, MMA/MEA, file formats and formal program/proper names intact. The landing headline is now responsive live text instead of the outlined all-caps SVG.
- Redesigned lesson completion as a cream poster with a violet offset edge, lime check, highlighted heading and clear replay/next actions. Focus, ready-state disabling, timing, callback and progress behavior are preserved. Fixed a narrow-player aspect-ratio expansion and a collision between lesson and certificate action styles found during visual checking.
- Replaced the dark orientation program table with six paper-style unit posters and shared unit artwork.
- Removed the grey charcoal brush from the hero; enlarged the hero certificate sticker approximately 1.5x with a narrow-screen size cap and safe margins.
- Removed punctuation after the learner name in the home and completion greetings.

Validation: 326 tests passed across 25 files. The real-component gallery now has 45 states, including the lesson-complete poster. Checked all 45 at 1440, 768, 390 and 320px (180 checks): no broken images, document-level overflow, visible MAC abbreviation, unintended all-caps labels, or unexpected content clipping. The clipping check excludes the intentionally scrollable curriculum rail. Manual inspection included the 320px completion card/actions, desktop landing/sticker, route map and name greeting. Independent source review found no auth/session, storage key, ID, route or scoring changes; both question-bank JSON files have no diff. Vitest now excludes generated handoff copies under outputs/ so historical export tests are not rediscovered.

Production and internal-QA bundles are verified independently. These revisions are for branch/private Marcom review; main is not merged by this task.
