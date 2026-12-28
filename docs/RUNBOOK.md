# Runbook

How the site runs and how to fix common problems. Finished in M11.

## Branches and deploys

- `main` is production (`truetotal.vercel.app`). Until launch it only shows "Coming soon".
- `build` holds the full site. Every push to `build` makes a private Vercel preview (you must be logged in to Vercel to see it).
- Pushes that only change `docs/`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `.github/` or `evals/reports/` skip the Vercel build (`scripts/vercel-ignore.sh`).

## CI

All jobs are in `.github/workflows/site.yml`:
- **Verify** runs `npm run verify` on pushes to `main` and `build`, and on pull requests into `main`.
- **Secret scan** runs gitleaks over the whole git history.

_More sections (data jobs, health checks, switching the Claude model, turning the Claude reader off, replacing the key) are added in M7 and M11._
