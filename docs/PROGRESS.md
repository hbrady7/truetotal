# Progress

Working name: **TrueTotal** (repo `hbrady7/truetotal`, Vercel project `truetotal`).
Build branch: `build`. Production branch: `main` ("Coming soon" only until launch).

## Status by milestone

| Milestone | Status | Notes |
|---|---|---|
| M0 Setup | Done 2026-12-27 | `main` serves Coming soon at truetotal.vercel.app (noindex, security headers); `build` preview is behind Vercel login; CI green; launch PR #1 open |
| M1 Foundations | Done 2026-12-28 | Design tokens, layout, nav, home, how-it-works, trust page drafts, sample bill figure, PWA shell (manifest, icons, service worker, offline page), security headers, cookieless page-view analytics. axe clean on 16 pages × 2 viewports; Lighthouse ≥ targets on 5 pages |
| M2 On-device PDF reading, manual entry | Done 2026-12-28 | Reader in a Web Worker (pdf.js, self-hosted); layout rebuild from data gaps; parsing of dates, codes, modifiers, units, money, header facts and document kind; review step with editing, "Check this" marks, not-recognized flag, undo; manual entry; paste text; totals check. Synthetic generator v1. Text-PDF eval: 100% exact lines on `tune` (100 docs, 892 lines) and `holdout` (50 docs, 382 lines) |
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

M3: data jobs (NCCI PTP, MUE, PFS with ZIP→locality, OPPS Addendum B, CLFS, ASP, HCPCS) and the core rules DUP-01, UNITS-01, NCCI-01, CODE-01, DATE-01, ROOM-01, MATH-01, PAY-01, ITEM-01, PRICE-01, plus the results screen. Current CMS files found 2026-12-28: NCCI PTP and MUE for Q1 2027 (v330r0), HCPCS January 2027. The CPT license question is Q1 in LAWYER_REVIEW.md.

## Latest verify result

2026-12-28 (M1): `npm run verify` passed locally: types, lint, 3 unit tests, build (22 static routes), secret check, 46 Playwright tests (axe on every page, phone + desktop), Lighthouse CI on 5 pages (performance ≥ 0.99 warm, accessibility 1.0, best practices ≥ 0.96, SEO 1.0 with `is-crawlable` skipped).

## Data versions

None yet.

## Log

- 2026-12-28: M2 done. Reader eval: 100% exact lines on tune and holdout. 130 unit tests; reader parsing coverage ≥ 90% lines / ≥ 85% branches. Found the AMA CPT license terms on the NCCI downloads and logged them as Q1 for the lawyer.
- 2026-12-28: M1 done. Enabled Vercel Web Analytics on the project (cookieless page views; query strings stripped in `beforeSend`).
- 2026-12-27: M0 done. Created the private repo `hbrady7/truetotal` and the Vercel project `truetotal` (prj_TKzSVrebW5Yk5irWgyxNUvkZmrHS, team hollisbrady2004-gmailcoms-projects) through the Vercel integration, so the owner didn't need to import it. Set the project's framework to Next.js, Node 24.x, and turned off the Vercel toolbar on previews.
- 2026-12-27: Session 1 started (local Claude Code). Re-checked free limits and package versions (see DECISIONS.md). Picked the working name TrueTotal.
