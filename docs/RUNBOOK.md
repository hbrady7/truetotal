# Runbook

How the site runs and how to fix common problems. Finished in M11.

## Branches and deploys

- `main` is production (`truetotal.vercel.app`). Until launch it only shows "Coming soon".
- `build` holds the full site. Every push to `build` makes a private Vercel preview (you must be logged in to Vercel to see it).
- Pushes that only change `docs/`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `.github/` or `evals/reports/` skip the Vercel build (`scripts/vercel-ignore.sh`).

## CI

All jobs are in `.github/workflows/site.yml`:
- **Verify** runs `npm run verify:light` (types, lint, unit tests, build, secret check) on pushes to `main` and `build`, and the full `npm run verify` (adds Playwright end-to-end + axe on phone and desktop, and Lighthouse CI) on pull requests into `main` and manual runs.
- **Secret scan** runs gitleaks over the whole git history.
- Failed runs upload `test-results/`, `playwright-report/` and `.lighthouseci/` as an artifact for 7 days.

## Running checks locally

- `npm run verify` — everything (needs Google Chrome installed).
- `npm run test:e2e` — Playwright only (builds must exist: run `npm run build` first).
- `npm run test:lighthouse` — Lighthouse CI on the local production build.

## Data

- Source records: `data/sources/*.json`. Jobs: `scripts/data/*.mjs`. Output: `public/data/` (committed), listed in `public/data/manifest.json`.
- To refresh a dataset: update its URLs and version in `data/sources/<name>.json` and push to `build`; the CI `data` job downloads, validates and commits. Or run locally: `node scripts/data/<name>.mjs && node scripts/data/validate.mjs`.
- Manual run of every dataset: GitHub → Actions → Site → Run workflow → tick "Rebuild every dataset".
- If a job fails with "outside the expected range", open the source file and check what changed before widening the range.

_More sections (data jobs, health checks, switching the Claude model, turning the Claude reader off, replacing the key) are added in M7 and M11._
