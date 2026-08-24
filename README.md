# Phase D Localhost QA App

Standalone Vite/React harness for manual browser QA of all 35 MAC — Marketing AI Certification lessons.

## Run

```bash
npm install
npm run dev
```

Open the localhost URL shown by Vite (normally http://127.0.0.1:5173/).

## Söhne fonts

The CSS preserves the approved Söhne font-family and @font-face references, but font binaries are intentionally not included in this package. If you already have the approved font files locally, place them here before running if you want exact typography:

- `public/fonts/Sohne-Leicht.otf`
- `public/fonts/Sohne-Halbfett.otf`

Without them, the UI falls back to Helvetica Neue / sans-serif and all QA functionality still works.

## QA storage

- Course progress: `ainm:v1:progress`
- QA verdicts: `ainm:v1:phase-d-qa`

Both are browser-local by design.
