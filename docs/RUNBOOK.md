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

## The Claude reader (optional)

The site works fully without it. With it on, people can choose "Read with Claude" for a hard-to-read photo, and ask for a summary written by Claude on the results page.

- **Is it on?** Open `https://<site>/api/health`. It shows `"reader": "on"` or `"off"` and the data versions. It never shows the key.
- **Turn it on:** add the `ANTHROPIC_API_KEY` environment variable in Vercel (Settings → Environment Variables, all environments), then redeploy (Deployments → ⋯ on the latest → Redeploy). Environment changes only apply to new deployments.
- **Turn it off:** delete `ANTHROPIC_API_KEY` in Vercel and redeploy. The choice screen disappears and everything reads on the device.
- **Replace the key:** create a new key in the Claude Console, paste it as the new value of `ANTHROPIC_API_KEY` in Vercel (and the GitHub secret of the same name), redeploy, then delete the old key in the Console.
- **Switch the model:** set `CLAUDE_MODEL` in Vercel and redeploy. The default is `claude-opus-5-6` (most accurate; about 10–15 cents a bill). `claude-haiku-5-5` costs far less (under half a cent a bill) but has no server-side fallback after a refusal, so more refusals fall back to on-device reading. Remove `CLAUDE_MODEL` to go back to the default.
- **Spending:** the Claude Console's spend limit is the final backstop. When credit runs out, every request falls back to on-device reading, and people see "Claude couldn't read this just now, so we read it on this device instead."
- **Logs:** the routes log one line per request: a random id, the route, status, page count, time taken, number of API calls and token counts. Never the pages, text, results or IP addresses. Vercel keeps runtime logs for one hour on Hobby.
- **Abuse:** requests must come from the site's own pages (Origin and Sec-Fetch-Site are checked), bodies are capped at 4.4 MB and 10 pages, each instance allows 8 reads per visitor and 120 in total every 10 minutes, and a Vercel WAF rule sits in front: "Rate limit the Claude reader" (Vercel → the project → Firewall), 30 requests per IP address per 10 minutes across `/api/read` and `/api/summary`, answered with 429 (free on Hobby, up to 1 million allowed requests a month).

_More sections (data jobs, health checks) are added in M11._
