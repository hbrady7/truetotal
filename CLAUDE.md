# CLAUDE.md — rules for any Claude session on TrueTotal

@AGENTS.md

TrueTotal is a free, private, no-account US medical bill checker. The full spec is `docs/BUILD_PROMPT.md` (Part B = your rules, Parts C–I = the product, Part H = milestones).

## Start of every session
1. Read this file, then `docs/PROGRESS.md`, `docs/OWNER_TODO.md`, `docs/DECISIONS.md`, then only the parts of `docs/BUILD_PROMPT.md` you need.
2. Pick the next unfinished task from Part H. Note your plan in PROGRESS.md.
3. Build it with tests. Run `npm run verify` before every push.
4. Update PROGRESS.md and DECISIONS.md before you stop.

## Hard rules (summary of Part B)
- **$0.** Only GitHub (free), Vercel (Hobby) and Claude. No other services, trials, cards, CDNs, font services, analytics vendors or databases. The Claude API is used only through `ANTHROPIC_API_KEY` if the owner adds it, never through Vercel AI Gateway.
- **Private.** Bills, answers, findings and letters live in the browser. Server routes keep nothing and never log bodies, images, extracted text or model output.
- **Works without AI.** Every feature must work with no API key.
- **Launched 2026-12-31.** Work on the `build` branch; changes reach `main` (production) only through a pull request with every check green, merged as the owner (`Hollis Brady`), never with failing checks.
- **Honest.** No "HIPAA compliant", no "AI lawyer", no promised savings, no invented statistics. Say "possible", "likely", "worth asking about".
- **No AMA CPT descriptor text** and no NUBC revenue code descriptions. Write our own plain-English explanations.
- **Verify every legal rule, deadline, dollar threshold and URL** against an official source and record the citation and date checked (B.9). If you can't confirm it, mark it `unverified`, keep it out of the product, and list it in `docs/LAWYER_REVIEW.md`.
- **No secrets** in code, logs, commits, issues or chat.
- Ask the owner only for the items in B.7, with exact click steps, via `docs/OWNER_TODO.md`.

## Repo conventions
- Commits: author `Hollis Brady <hollisbrady2004@gmail.com>`. **No `Co-Authored-By` trailers** (Vercel Hobby blocks deployments of commits with unknown co-authors).
- Push with the SSH remote `git@github.com:hbrady7/truetotal.git`.
- Next.js 16.5 with Cache Components. Read `node_modules/next/dist/docs/` before using an API you haven't checked. Keep every page static; only `/api/*` routes run functions.
- Money is always integer cents (`src/lib/money`). Rules are pure functions in `src/lib/rules`, one file per rule, each with sources and tests.
- Keep all GitHub Actions in `.github/workflows/site.yml`. Stay under ~1,500 Actions minutes a month.
