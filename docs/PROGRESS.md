# Progress

Working name: **TrueTotal** (repo `hbrady7/truetotal`, Vercel project `truetotal`).
Build branch: `build`. Production branch: `main` ("Coming soon" only until launch).

## Status by milestone

| Milestone | Status | Notes |
|---|---|---|
| M0 Setup | Done 2026-12-27 | `main` serves Coming soon at truetotal.vercel.app (noindex, security headers); `build` preview is behind Vercel login; CI green; launch PR #1 open |
| M1 Foundations | Done 2026-12-28 | Design tokens, layout, nav, home, how-it-works, trust page drafts, sample bill figure, PWA shell (manifest, icons, service worker, offline page), security headers, cookieless page-view analytics. axe clean on 16 pages × 2 viewports; Lighthouse ≥ targets on 5 pages |
| M2 On-device PDF reading, manual entry | Not started | |
| M3 Data v1 and core rules | Not started | |
| M4 Questions and rights rules | Not started | |
| M5 Letters, scripts, plans | Not started | |
| M6 Photo reading | Not started | |
| M7 Claude reader and summary | Not started | |
| M8 Saved cases | Not started | |
| M9 Tools, code lookup, guides | Not started | |
| M10 Polish | Not started | |
| M11 Automation | Not started | |
| M12 Launch readiness | Not started | |

## Current plan

M2: synthetic bill generator v1 (100 documents), on-device PDF text extraction in a Web Worker, layout rebuild, parsing, the review table, manual entry and the totals check. Done when the text-PDF target (≥ 97% of lines exactly right) is met.

## Latest verify result

2026-12-28 (M1): `npm run verify` passed locally: types, lint, 3 unit tests, build (22 static routes), secret check, 46 Playwright tests (axe on every page, phone + desktop), Lighthouse CI on 5 pages (performance ≥ 0.99 warm, accessibility 1.0, best practices ≥ 0.96, SEO 1.0 with `is-crawlable` skipped).

## Data versions

None yet.

## Log

- 2026-12-28: M1 done. Enabled Vercel Web Analytics on the project (cookieless page views; query strings stripped in `beforeSend`).
- 2026-12-27: M0 done. Created the private repo `hbrady7/truetotal` and the Vercel project `truetotal` (prj_TKzSVrebW5Yk5irWgyxNUvkZmrHS, team hollisbrady2004-gmailcoms-projects) through the Vercel integration, so the owner didn't need to import it. Set the project's framework to Next.js, Node 24.x, and turned off the Vercel toolbar on previews.
- 2026-12-27: Session 1 started (local Claude Code). Re-checked free limits and package versions (see DECISIONS.md). Picked the working name TrueTotal.
