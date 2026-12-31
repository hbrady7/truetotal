# Runbook

How the site runs and how to fix common problems.

## Branches and deploys

- `main` is production (`truetotal.vercel.app`), live since the launch on 2026-12-31.
- `build` is where changes are made. Every push to `build` makes a private Vercel preview (you must be logged in to Vercel to see it). Changes reach production through a pull request from `build` into `main` with every check green; merge commits must be authored by the owner, or Vercel's Hobby plan won't deploy them.
- Pushes that only change `docs/`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `.github/` or `evals/reports/` skip the Vercel build (`scripts/vercel-ignore.sh`).

## CI

All jobs are in `.github/workflows/site.yml`:
- **Verify** runs `npm run verify:light` (types, lint, unit tests, build, secret check) on pushes to `main` and `build`, and the full `npm run verify` (adds Playwright end-to-end + axe on phone and desktop, and Lighthouse CI) on pull requests into `main` and manual runs.
- **Secret scan** runs gitleaks over the whole git history.
- Failed runs upload `test-results/`, `playwright-report/` and `.lighthouseci/` as an artifact for 7 days.

## Running checks locally

- `npm run verify` — everything (needs Google Chrome installed).
- `npm run test:e2e` — Playwright only (builds must exist: run `npm run build` first).
- `npm run test:lighthouse` — Lighthouse CI on the local production build, with Lighthouse's standard phone settings. Total Blocking Time is a warning; taps are tested directly in `tests/e2e/responsiveness.spec.ts` (under 200 ms with a 4x slower CPU).

## Scheduled jobs

Everything is in `.github/workflows/site.yml`. GitHub runs schedules from `main`, so they start at launch. "Run workflow" on the Actions tab with "Run every scheduled job now" ticked runs them by hand. Before launch, a push to `build` with `[jobs]` in the commit message rehearses them against a local build (rehearsals never open issues).

| Job | When (UTC) | What it does | When it fails |
|---|---|---|---|
| Health check | Daily 10:23 | Runs the sample bill through the live site on a phone and a desktop: read it, see the findings, download a letter PDF. Checks `/api/health`. On Mondays, if the Claude reader is on, it also reads one sample photo with Claude (a few cents). | Opens or updates the issue labeled `health-check`; closes it when the check passes again. |
| Link check | Tuesday 11:41 | Checks every source and outbound link: the legal sources, every state citation and complaint page, the dataset pages, and links in letters, guides and pages. | Opens or updates `links` when a link is broken (404, 410 or a server error twice). Sites that block automated checks are listed in the run summary to check by hand. |
| Lighthouse and accessibility | Tuesday 11:41 | axe on every page and the Lighthouse budgets, on the live site. | Opens or updates `site-quality`. |
| Other browsers | Monday and Thursday 09:17 | The main flows on Safari's engine (an iPhone) and Firefox. | The run fails (no issue): look at the Actions tab. |
| Claude reader eval | Monday and Thursday 09:17 | Only with the `ANTHROPIC_API_KEY` secret: 30 synthetic documents read by Claude, scored, report committed to `evals/reports/`. | The run fails. |
| New data releases | The 3rd of each month 12:07 | Looks at each dataset's official page for a newer release. If there is one, it updates `data/sources/<name>.json`, downloads and validates the new data, runs `npm run verify:light`, and commits the data if everything passes. | Opens or updates `data-refresh`, with what it found and which step failed. Nothing is committed. |
| Content freshness | The 3rd of each month 12:07 | Lists guides and state pages not reviewed in 6 months, and legal sources not checked in 12. | Opens or updates `content-freshness`. |
| Claude check-up | The 3rd of each month 12:07 | Only with the `ANTHROPIC_API_KEY` secret (see "Monthly check-up"). | The run fails. |
| Dependency updates | Mondays (Dependabot) | One grouped pull request for patch and minor updates; the `deps` job merges it once the full verify passes. Major updates stay open for the monthly check-up. | The pull request stays open. |

GitHub emails the owner about new issues and comments (Settings → Notifications → "Participating, @mentions and custom" must include issues on this repository; watching the repository is the simplest way).

### Fixing common failures

- **Health check failed.** Open the run; the failing step names the screen. Download `health-check-reports` and open the trace (`npx playwright show-trace trace.zip`). If the site is down, check Vercel → Deployments for a failed build and roll back to the last good deployment (⋯ → Promote). If `/api/health` fails but pages load, check Vercel → Logs. A one-off failure that passes on retry is usually a network blip; the issue closes itself on the next pass.
- **Broken links.** Find the page's new address on the official site, confirm it still says what we cite it for, then update the URL and its `checked` date (in `src/lib/rules/sources.ts`, `data/states/<state>.json`, or the letter or guide). For state files, run `node scripts/data/states.mjs` afterwards.
- **Site check failed.** The run says which page and which check. For an axe failure, fix the markup and add the page to the a11y test if it's new. For a Lighthouse budget, compare with the last passing run's report: a new dependency or a large image is the usual cause.
- **Data refresh failed.** The issue lists each dataset. "Couldn't check" means the official page changed its layout: open the page, find the newest release by hand, put its URLs and version in `data/sources/<name>.json`, and push to the branch (the data job takes it from there). A validation failure ("outside the expected range") means the new file looks different: check what changed before widening the range.
- **Content freshness.** Reread each listed item against its official sources, fix anything that changed, and update its date: `reviewed:` in the guide, `lastVerified` and each citation's `checked` in the state file, `checked` in `src/lib/rules/sources.ts`.

## Monthly check-up

Once a month a Claude session reviews open issues, failed jobs, law and data changes, major dependency updates and eval results, and fixes what it can through pull requests (Part F.3). Pick one way:

- **Free, with your Claude plan (recommended):** at claude.ai/code, open this repository and create a scheduled task that runs monthly (for example on the 4th, after the jobs above) with this prompt:

  > Do TrueTotal's monthly check-up, following docs/RUNBOOK.md ("Monthly check-up") and CLAUDE.md. 1) Read the open issues, the failed workflow runs of the last month, and evals/reports/. 2) Check for changes to the federal rules and state laws the site relies on (src/lib/rules/sources.ts, data/states/), new poverty guidelines, and data releases the data job couldn't handle, using official sources only and recording what you checked and when. 3) Look at open major dependency updates. 4) Fix what you safely can, each fix in its own pull request into main with npm run verify passing. Never merge anything yourself, never weaken a test or check, and never put a secret anywhere. 5) Finish with one issue labeled "check-up" summarizing what you checked, what you fixed, and what needs the owner, in plain words.

- **With the API key:** if the `ANTHROPIC_API_KEY` secret exists, the `checkup` job in site.yml runs the same prompt on the 3rd of each month with Claude Sonnet 5.5 and at most 60 turns. Set a monthly spend limit in the Claude Console; that limit is the cap on cost.

Review its pull requests like any other: CI must pass, and you merge.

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

## Before launch vs. after

- Before launch, scheduled jobs don't run (they live on `build`), Dependabot is inactive (it reads `main`), and rehearsals check a local build.
- At launch: everything in site.yml and dependabot.yml reaches `main`, so the schedules and Dependabot start. If the site's address isn't `https://truetotal.vercel.app`, set a repository variable `SITE_URL` (Settings → Secrets and variables → Actions → Variables) so the health and quality checks test the right site.
