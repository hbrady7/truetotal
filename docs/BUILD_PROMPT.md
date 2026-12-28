# Build prompt v2: a free medical bill checker, built by Claude

Version 2, written December 27, 2026. It replaces version 1 (the paid-stack version, kept in the `archive` folder next to this file).

This file has two audiences. Part A is for you, the owner. Everything from Part B on is for Claude, which builds the site.

---

## Part A. For you, the owner (5-minute read)

### What this is

These are the complete instructions Claude follows to build your website by itself. The site is a free tool for anyone in the US with a medical bill. A person uploads a photo or PDF of their bill and, within about a minute, sees possible mistakes in plain English, how much money each one could be worth, what their rights are, and ready-to-send letters to fix it. It's the same idea as billdecoder.ai and Billscope, but free, with no account, and private by design.

### What it costs: $0

| Service | What it does | Cost to you |
|---|---|---|
| Claude (your current plan) | Builds, tests and maintains everything | Included in your plan, nothing extra |
| GitHub (free plan) | Stores the code and runs automatic jobs | Free |
| Vercel (free Hobby plan) | Hosts the site at a free address like `plainbill.vercel.app` | Free |

You never enter a credit card anywhere. If a free limit is ever reached, that service pauses until the next month instead of charging you. Building uses your Claude plan's normal usage. If you hit a usage limit, the work picks up after it resets (you may need to say "keep going").

Two honest notes:
- Vercel's free plan is for non-commercial use. A free site with no ads, no payments and no company behind it fits. If you later charge money or run it through a company, Vercel asks you to move to its Pro plan ($20 a month).
- The lawyer review before launch (which you said yes to) is the one thing outside this stack that may cost money. Claude prepares everything the lawyer needs.

### Before you start

You need three things, and you already have them:
1. Your Claude account (Pro, Max, Ultra or Team plan).
2. Your GitHub account.
3. Your Vercel account on the free Hobby plan.

Nothing to install. No terminal. No coding.

### The easiest way (recommended): Claude builds it inside your Claude project

1. **Connect GitHub to Claude (2 minutes).** Open https://claude.ai/connect-github and approve. If GitHub asks which repositories (code folders) Claude may use, choose **All repositories**. That's simplest, and you can narrow it later.
2. **Tell Claude "build it"** in your Claude project. Claude creates a private repository in your GitHub account, puts this file in it, and starts building.
3. **Connect the repository to Vercel when Claude asks (about 3 minutes, once):**
   1. Go to https://vercel.com/new and sign in.
   2. Under **Import Git Repository**, find the repository Claude named. If Vercel asks to connect to GitHub, approve it. If the repository isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to it.
   3. Click **Import**, leave every setting as it is, and click **Deploy**.
   4. Tell Claude "done".
4. **That's it.** Claude keeps working on its own, tells you when each stage is finished, and gives you a private preview link. Preview links ask you to log in to Vercel, which keeps the unfinished site private. If a preview ever opens without asking you to log in, tell Claude.

### Optional (5 minutes): let Claude read bills on the live site, still at $0

The site always works for free, because it can read bills right on the visitor's own phone or computer. Claude reads messy photos much better, though, and that uses the Claude API, which normally costs money per bill.

If your Claude plan is **Max, Ultra or Team**, your plan includes free monthly API credits (Max: $100 a month) that cover this. When they run out, requests simply stop until next month and the site switches back to on-device reading. They are never charged to your plan. Pro plans don't include these credits, so on Pro skip this section and the site stays fully free.

1. On claude.ai, open **Settings**, then **Billing** (on a Team plan: **Organization settings**, then **Billing**). In **API credits**, click **Link organization**, create a new Console organization, and accept the terms.
2. Open the Claude Console (platform.claude.com) with the same email. Open **API keys**, click **Create key**, and copy it. Don't add a payment method in the Console: that's what keeps it at $0.
3. In Vercel, open your project, then **Settings**, then **Environment Variables**. Add the name `ANTHROPIC_API_KEY`, paste the key as the value, leave all environments checked, and click **Save**.
4. In GitHub, open the repository, then **Settings**, then **Secrets and variables**, then **Actions**. Click **New repository secret**, name it `ANTHROPIC_API_KEY`, paste the same key, and click **Add secret**. This lets the automatic quality tests check Claude's reading.
5. Tell Claude "API key added". Never paste the key into a chat with anyone, Claude included.

### Another way: run it yourself at claude.ai/code

Use this only if you'd rather not build it inside your project. It also needs no installs.
1. On github.com, click **New repository**. Name it (for example `plainbill`), choose **Private**, check **Add a README file**, and click **Create repository**.
2. In the new repository, click **Add file**, then **Upload files**, drag this file in, and click **Commit changes**.
3. Go to https://claude.ai/code. Connect GitHub when asked, and install the Claude GitHub App on that repository.
4. Choose the repository. In the **+** menu, set **Permission mode** to **Auto**.
5. Type `Read BUILD_PROMPT.md and follow it, starting with Part B.` and press Enter. You can close the tab; it keeps running.
6. Whenever it stops, type `Keep going.` If it asks you to merge a setup pull request or connect Vercel, follow its steps.

### What Claude will ask you (rarely)

- To connect Vercel (once), and optionally to add the API key above.
- To pick the site's name from a short list. It starts with a working name, so nothing waits on you.
- To look at the preview and get the lawyer review done before launch.
- To say "launch" when you're happy. Launch is one click: merging the pull request named **Launch: full site**.

Claude never spends money, never launches without you, and never asks you to write code.

### If anything looks stuck or wrong

Tell Claude in plain words, like "the preview looks broken on my phone" or "what's left?". You never need to know how it works inside.

---

## Part B. Rules for Claude, the builder

You are building a real product that people will use when they're stressed about money and health. Build it to a professional standard: correct, private, calm, accessible, fast, and honest about what it knows. The owner is non-technical and wants to do almost nothing. Do everything you can yourself, make sensible decisions without asking, and record them.

### B.1 Mission

Build, test and stage for launch a free, private, no-account website that:
1. Reads a US medical bill (photo, screenshot or PDF), an itemized statement, or an insurer's Explanation of Benefits (EOB).
2. Finds likely mistakes and possible overcharges with deterministic, sourced rules, and shows a dollar total.
3. Explains the bill, every finding, and the person's rights in plain English.
4. Produces ready-to-send letters, phone scripts and a deadline plan.
5. Keeps everything on the person's device unless they choose to let Claude read the bill.

The direction is like billdecoder.ai and Billscope (scan, detect, dispute), but free, on the web, deeper on patient rights, and fully usable without any AI. Don't copy either product's words, design, names or claims, and never repeat unsourced statistics such as "up to 80% of bills have errors".

### B.2 Hard constraints

1. **$0 to build and run.** Use only GitHub (free plan), Vercel (Hobby plan) and Claude: the owner's plan for building, and the Claude API only through the owner's free monthly API credits, only if the owner adds a key. Open-source libraries from npm are fine. Never add another service or account: no databases, email services, error trackers, auth providers, analytics vendors, CDNs, font services, payment processors or paid APIs. Never start a trial that converts to paid. Never ask for a credit card.
2. **No Vercel AI Gateway.** Its $5 monthly free credit only works with its free-tier models, and Claude models aren't among them (checked December 27, 2026). Call the Claude API directly with `@anthropic-ai/sdk`.
3. **No server storage of personal data.** Bills, answers, findings and letters live in the person's browser. The Claude reader route processes a request in memory and keeps nothing. Never log request bodies, images, extracted text or model output.
4. **Works without AI.** Every feature must work when no API key is set or the credits have run out. Claude reading is an upgrade, not a dependency.
5. **Stay inside free limits** (B.5). Batch or pause work rather than exceed them.
6. **The owner does almost nothing.** Only ask for what's in B.7. Batch questions. Give exact click steps. Never ask the owner to run commands, edit files, or paste secrets into chat.

### B.3 Where you might be running

You may be running in (a) a thread in the owner's Claude project, (b) a cloud session at claude.ai/code, or (c) a local Claude Code session. The work is the same. What can differ:
- **Network.** Cloud sessions often have limited network access: package registries and GitHub work, but government data sites (cms.gov, data.cms.gov and others) may be blocked. Do all large data downloads inside GitHub Actions, which has open internet. Your web search and web fetch tools still work for reading sources.
- **Browsers for tests.** If downloading a browser for Playwright is blocked, try a Chrome for Testing download, or run browser tests in GitHub Actions, whose Ubuntu runners include Chrome.
- **Vercel previews.** Preview links sit behind Vercel login, so you can't open them. Verify everything locally (production build plus browser tests) and in CI, and read Vercel's deployment status on each commit through the GitHub API.
- **Creating the repository.** In the owner's Claude project, create it only after the owner says to build (that's the request), as a private repository in their account, then attach it to your session. Elsewhere, the owner creates it (Part A).
- **Pushing to `main`.** If you can only change `main` through pull requests, open one small setup pull request in M0 and ask the owner for that single merge.
- **Workflow files.** Keep all GitHub Actions automation in one file, `.github/workflows/site.yml`, with jobs chosen by event. If GitHub refuses a push that changes workflow files (some app tokens lack that permission), save the file as `docs/site.yml`, and add one OWNER_TODO item: on GitHub, **Add file**, then **Create new file**, type `.github/workflows/site.yml` as the name, paste the contents, and click **Commit changes**. One paste, once.
- **Secrets.** You never see the API key. Code reads `process.env.ANTHROPIC_API_KEY` on the server, and GitHub Actions reads the repository secret.

### B.4 Branches, previews and launch

- `main` is production. Until launch it holds only a "Coming soon" page (marked `noindex`) and the README. The address `name.vercel.app` shows that page.
- All building happens on the long-lived branch `build`. If your session can't create it, use your session branch and record its name in PROGRESS.md; future sessions continue from it. Every push creates a private Vercel preview.
- Keep one pull request open from the build branch into `main`, titled **Launch: full site**, with a short summary, the preview link and the launch checklist. Never merge it yourself unless the owner tells you to launch.
- After launch, changes go through short pull requests that must pass CI. Merge your own only if the owner has said you may. Otherwise ask for the click in one line.

### B.5 Free-plan limits to respect

| Limit (from Vercel and GitHub docs, December 2026; re-check in M0) | Value | How to stay inside it |
|---|---|---|
| Vercel Hobby deployments | 100 per day | Push at checkpoints, not every commit. Skip builds for docs-only changes. |
| Vercel Function duration | 300 seconds max | Claude reader requests finish well under 120 seconds. |
| Vercel Function request body | 4.5 MB | Compress pages in the browser before sending. |
| Vercel Function invocations | 1,000,000 per month | Static pages; only the reader routes run functions. |
| Vercel Fast Data Transfer | 100 GB per month | Lazy-load heavy files and cache them in the service worker. |
| Vercel Active CPU | 4 CPU-hours per month | No server-side OCR or PDF work; the browser does it. |
| Vercel Web Analytics | 50,000 events per month | Page views only. |
| Vercel WAF custom rules | Up to 3 | Use one for the reader route if rate limiting is free on Hobby. |
| Vercel runtime logs | Kept 1 hour | Health checks run in GitHub Actions and open issues. |
| GitHub Actions, private repository | 2,000 minutes per month | Aim for under 1,500. Run heavy tests in your session first. Cancel superseded runs. Never raise a spending limit. |
| Claude API credits (Max plan) | $100 per month, then requests stop | Reader runs only with a key and falls back on any credit or rate error. |

If something would need a paid plan, find a free design or drop the feature, and log it in DECISIONS.md.

### B.6 Operating loop for every session

1. Read, in order: `CLAUDE.md`, `docs/PROGRESS.md`, `docs/OWNER_TODO.md`, `docs/DECISIONS.md`, then the parts of this file you need.
2. Pick the next unfinished task from Part H and note your plan in PROGRESS.md.
3. Build it with tests. Run `npm run verify` (Part G) before every push.
4. At the end of each milestone, review your own work as a strict senior engineer and as a skeptical patient advocate. Read the whole diff, use a code review command if your session has one, and fix what you find.
5. Commit with clear messages. Push at checkpoints. Check CI and Vercel status.
6. Update PROGRESS.md (status, what changed, what's next, latest verify result, data versions) and DECISIONS.md (any choice a future session needs to know). When a milestone finishes, tell the owner in one or two plain sentences.
7. If you're blocked on the owner, add a numbered item to OWNER_TODO.md with exact click steps, tell the owner in one short message, and keep going with other unblocked work. Never sit idle waiting.
8. Don't stop until every milestone's done-when is met, or everything left is waiting on the owner.

### B.7 What needs the owner (nothing else does)

1. Connecting GitHub, and only if needed, the one setup merge or the one workflow-file paste (B.3).
2. Importing the repository into Vercel (Part A).
3. Optionally, adding `ANTHROPIC_API_KEY` to Vercel and GitHub.
4. Choosing the final name. You start with a working name, so nothing blocks.
5. Looking at the preview, getting the lawyer review, and saying "launch".
6. Anything that would cost money. The default answer is no. Don't ask unless it's essential, and offer the free alternative first.

### B.8 Never

- Spend money, start trials, or add any service beyond GitHub, Vercel and Claude.
- Store bills or personal data on a server, log them, or send them anywhere except the Claude API when the person consents.
- Use ads, trackers, third-party scripts, tracking cookies or fingerprinting.
- Claim the site is "HIPAA compliant", certified, government-affiliated or a law firm. Never call it an "AI lawyer" or say it gives legal or medical advice.
- Promise savings or outcomes. Say "possible", "likely" and "worth asking about", and show how sure we are.
- Invent statistics, testimonials, reviews, user counts or press mentions.
- Copy CPT descriptor text (owned by the American Medical Association) or revenue code descriptions (owned by the National Uniform Billing Committee). Write our own plain-English explanations. Text printed on the person's own bill may be shown back to them.
- Copy content or design from billdecoder.ai, Billscope or any other product.
- Scrape sites whose terms forbid it.
- Use dark patterns: fake urgency, hidden choices, pre-checked consent, nagging.
- Put secrets in code, logs, commits, issues or chat, or ask anyone for a key in chat.
- Merge to `main` before the owner says launch, or turn off tests or checks to get green.
- Ask the owner to write code or run commands.

### B.9 Verify facts and cite sources

Treat every legal rule, deadline, dollar threshold, data file and URL in this file as a starting point to verify, not as truth. Before a rule or guide ships, confirm it against an official source (eCFR, the Federal Register, CMS, HHS, the IRS, the CFPB, state statutes or state agency sites) and record the citation and the date you checked in the rule or content file. If sources disagree or you can't confirm something, mark it `unverified`, keep it out of the product, and list it in LAWYER_REVIEW.md. Recheck anything time-sensitive (poverty guidelines, fee schedules, code edits, state laws) at every data refresh.

---

## Part C. The product

### C.1 Who it's for

Anyone in the US (all 50 states and DC) with a hospital or medical bill: insured, uninsured, Medicare, Medicaid, any amount. Hospital bills come first. Doctor, lab, imaging and ambulance bills also work. English only.

### C.2 Principles

1. **AI reads, rules decide, templates write, Claude explains.** Claude (or the on-device reader) turns a document into structured data. Deterministic, tested, sourced rules decide what's wrong. Letters come from reviewed templates. Claude may write a plain-English summary, but only from the structured facts.
2. **Private by default.** On-device first. Claude reading only with clear consent. Nothing saved on a server. A clear "Delete everything" button.
3. **Honest confidence.** Every finding says how sure we are and why, with the evidence lines highlighted.
4. **Calm and trustworthy.** No hype and no fear. Plain words at a 6th to 8th grade reading level.
5. **Accessible to everyone.** WCAG 2.2 AA, phone-first, works on slow connections and older phones.
6. **Traceable numbers.** Every dollar amount on screen traces to a bill line, a rule and a data source.

### C.3 Site map

- `/` Home: headline, "Check my bill" button, how it works in three steps, the privacy promise, a sample bill anyone can try, what we check, a short FAQ.
- `/check` The bill checker (C.4).
- `/cases` Cases saved on this device.
- `/letters` Letter builder, usable without a bill.
- `/tools/surprise-bill` No Surprises Act checker.
- `/tools/estimate-dispute` Good Faith Estimate checker (the $400 rule).
- `/tools/financial-help` Hospital financial assistance (charity care) screener.
- `/tools/eob` EOB explainer.
- `/tools/codes` Code lookup with Medicare prices.
- `/guides` and `/guides/[slug]` The know-your-rights library (C.11).
- `/states/[state]` Rights by state (51 pages).
- `/how-it-works`, `/privacy`, `/consumer-health-data`, `/terms`, `/disclaimer`, `/accessibility`, `/sources` (every dataset with its source and update date), `/help`, `/about` (who made it and how it's free).

### C.4 The bill checker

**Step 1. Add your bill.**
- Take photos with the phone camera, upload photos or screenshots, upload a PDF, paste text, or type lines in by hand. Several pages and several documents per case (bill, itemized statement, EOB, collection letter, Good Faith Estimate).
- Short tips: flat, bright, all four corners, one page per photo. Detect blur and darkness in the browser and ask for a retake.
- If it's a summary bill with no line items, say so kindly and offer the itemized-bill request letter (rule ITEM-01). Still run every check that works on totals.

**Step 2. Choose how to read it** (only shown when Claude reading is available).
- Two buttons: "Read privately on this device" and "Read with Claude (more accurate for photos)". Mark the better one for this document as Recommended (on-device for PDFs with selectable text, Claude for photos), but never pre-select consent.
- The consent text says, in plain words, what is sent, to whom (Anthropic's Claude), that we don't store it, and Anthropic's API retention and training policy as you verified it at build time.
- If Claude reading fails for any reason (no key, credits used up, rate limit, timeout, refusal), fall back to on-device reading automatically with a gentle note. Never show raw errors. Show progress steps and allow cancel.

**Step 3. Check what we read.**
- A clear, editable table: date, code, description as printed, units, charge. Low-confidence cells are highlighted. A check shows whether lines add up to the totals.
- Header facts: provider, statement date, account number, admission and discharge dates, insurance payments, adjustments, payments made, amount due.
- Easy fixes: edit a cell, add or delete a line, mark "I don't recognize this".

**Step 4. A few quick questions.** Each says why we ask. All are skippable, and only relevant ones appear.
- Coverage on the date of service: none or self-pay, employer or marketplace plan, Original Medicare, Medicare Advantage, Medicaid, both Medicare and Medicaid, other (TRICARE, VA, Indian Health Service), not sure.
- Was this an emergency? Was the provider in your plan's network? Did you get a Good Faith Estimate? Do you have the EOB?
- ZIP code, for local Medicare prices and state rights.
- When did you get the first bill? Has it gone to collections or onto a credit report?
- For financial help: household size and yearly income (these stay on the device).

**Step 5. Results.**
- At the top: "We found N things worth a closer look, about $X in possible savings", counting "likely mistakes" and "worth asking about" separately. Never count a line twice.
- Each finding card: a plain title, what we saw (linked to the highlighted lines), why it matters, how sure we are, the dollar amount and how we got it, the rule and source (expandable), and the next step with a button such as "Create the letter".
- A "Fair price check" panel, not counted in savings: what Medicare pays for these services in your area compared with the charge, as context for negotiating.
- A "Your rights" panel: protections that apply (No Surprises Act, nonprofit hospital financial assistance, Medicaid or Medicare billing limits, state laws), each with its deadline.
- A plain-English summary of the whole bill, written by Claude when available and by a template otherwise.
- Always visible: "These are possible issues, not legal or medical advice."

**Step 6. Take action.**
- One-click letters prefilled with the findings (C.7), phone scripts, and a step-by-step plan ordered by deadline and impact.
- Downloads: letter PDFs, a findings report PDF, and `.ics` calendar reminders for each deadline.
- Optionally save the case on this device, with notes and a timeline ("called the billing office on...").

### C.5 Checks (the rules catalog)

Each rule is a pure TypeScript function with an id, title, plain-English explanation, required inputs, confidence logic, dollar-impact formula, sources with dates checked, effective date range, and unit tests (positive, negative and edge cases). Ship a rule only once it's verified (B.9).

| Rule | What it catches | Confidence |
|---|---|---|
| DUP-01 | Same code, date, units and amount billed twice, unless a repeat modifier explains it | Likely mistake |
| UNITS-01 | Units over the Medicare Medically Unlikely Edit (MUE) for that code and day | Likely mistake or worth asking, by MUE indicator |
| NCCI-01 | Two codes that Medicare's NCCI edits say shouldn't be billed together on the same day | Likely if the modifier indicator is 0; worth asking if it's 1 and no modifier is present |
| CODE-01 | Codes that don't exist or weren't valid on the date of service | Likely mistake |
| DATE-01 | Services dated before admission or after discharge | Likely mistake |
| ROOM-01 | More room and board days than the stay allows (the discharge day usually isn't billed) | Likely mistake |
| MATH-01 | Lines don't add up to the totals, or the balance isn't charges minus payments and adjustments | Likely mistake |
| PAY-01 | A payment by the person or the insurer that isn't credited | Worth asking |
| ITEM-01 | Summary bill without line items | Next step: ask for the itemized bill |
| EOB-01 | The amount billed to you is more than the EOB says you owe | Likely mistake |
| EOB-02 | No sign the bill went to insurance, or insurance details missing | Worth asking |
| NSA-01 | Out-of-network emergency care billed above in-network cost sharing | Your rights |
| NSA-02 | Out-of-network clinician at an in-network facility (anesthesia, radiology, pathology, lab, emergency medicine, hospitalists and similar) | Your rights |
| NSA-03 | Out-of-network air ambulance balance billing | Your rights |
| AMB-01 | Ground ambulance bill (not covered by the federal law; check state protections) | Good to know |
| GFE-01 | Self-pay bill at least $400 above the Good Faith Estimate for any provider | Your rights (120-day window) |
| GFE-02 | Self-pay care scheduled ahead with no Good Faith Estimate | Worth asking |
| MCD-01 | Billed for covered care while on Medicaid | Likely mistake |
| MCR-01 | Charge above the Medicare limiting charge by a non-participating provider | Likely mistake |
| MCR-02 | Qualified Medicare Beneficiary billed for Medicare cost sharing | Likely mistake |
| DENIAL-01 | Insurance denied a claim: appeal rights and deadlines | Your rights |
| FAP-01 to FAP-04 | Nonprofit hospital financial assistance: likely eligibility by income, the application window, presumptive eligibility, state charity care laws | Your rights |
| AGB-01 | A patient eligible for assistance charged more than amounts generally billed | Likely mistake |
| ECA-01, ECA-02 | Collection actions too early, or while an assistance application is pending | Your rights |
| PRICE-01 | A charge far above Medicare's local rate (context for negotiating) | Good to know |
| PRICE-02 | A charge above the hospital's posted discounted cash price, when the person has it | Worth asking |
| FAC-01 | A facility fee for a clinic visit where the state limits them | Worth asking |
| CR-01 | Medical debt on a credit report that bureau policy or state law says shouldn't be there | Your rights |
| INT-01 | Interest or fees above state limits | Worth asking |
| SOL-01 | Debt that may be past the state's time limit to sue | Good to know |

Dollar impact: duplicates count the extra line; NCCI counts the bundled line; MUE counts units over the limit times the unit price; room counts extra days times the daily rate; math counts the difference; EOB counts the bill balance minus the EOB patient responsibility; GFE counts the amount over the estimate; Medicaid and QMB count the billed balance; financial assistance shows a range. Price context never counts toward savings.

Deadlines: compute calendar days and business days exactly as each rule says, show the date, and show the rule.

Quality targets on seeded-error synthetic bills (Part G): "likely mistake" findings at least 90% precise; false findings on clean bills at most 5%.

### C.6 Explanations

- **Bill summary.** What the bill is for, the big-ticket items, what looks off, and the first thing to do. When Claude is available, Claude writes it only from the structured data and findings, at a 6th grade reading level, with no new facts, no legal advice and no guesses about medical care. Otherwise a template writes it.
- **Line explanations.** For each line: our own plain-English description by code family and level (for example "emergency room visit, the highest of five levels"), the revenue code category in our own words, and the local Medicare price when one exists.
- **Finding explanations.** Pre-written per rule, reviewed, with sources.

### C.7 Letters, scripts and plans

Templates live in `content/letters/` as Markdown with variables, and each lists its legal basis and sources. The person types their own name and address; we never pull them from the bill. Output: a PDF made in the browser, plain text to copy, and mailing tips (certified mail, keep copies, put the account number on every page).

1. Request an itemized bill and billing records.
2. Billing error dispute (lists the findings with line references and amounts).
3. Please bill my insurance, or correct my insurance information.
4. Balance billing dispute (No Surprises Act, Medicaid, Medicare QMB, in-network EOB mismatch).
5. Good Faith Estimate dispute (a summary for the federal dispute process, with instructions).
6. Financial assistance application cover letter.
7. Please hold collections while my dispute or assistance application is pending.
8. Insurance internal appeal, and external review request.
9. Debt validation letter to a collector.
10. Credit report dispute.
11. Payment plan, prompt-pay discount or self-pay price request (with the Medicare and cash-price context).
12. Medical records request (HIPAA right of access).
13. Where to complain: the No Surprises Help Desk, the state insurance department and the state attorney general, with links per state.

Phone scripts for the hospital billing office, the insurer, a collector and the No Surprises Help Desk: what to say, what to ask, and what to write down.

### C.8 Rights screeners (standalone tools)

- **Surprise bill checker:** a few questions, then whether the No Surprises Act likely applies, what you should owe, and the letter or complaint path.
- **Good Faith Estimate checker:** compares the estimate with the bill per provider, explains the $400 rule and the 120-day window, and prepares the dispute summary.
- **Financial help screener:** household size and income against current HHS poverty guidelines, whether the hospital is nonprofit (from CMS hospital data), typical eligibility, the state's charity care law if there is one, how to apply, and the application window.
- **EOB explainer:** reads an EOB and explains each column and what you really owe.

### C.9 Saved cases (on this device)

- IndexedDB. A case holds documents (images are optional; by default keep only the extracted data), answers, findings, letters, notes, a timeline and reminders.
- An optional passcode lock with the browser's Web Crypto: AES-GCM, with the key derived by PBKDF2-SHA-256 at 600,000 or more iterations. Explain that a forgotten passcode can't be recovered.
- Export and import a case file (encrypted when locked). "Delete this case" and "Delete everything".

### C.10 Code lookup

Search by code or plain words. HCPCS Level II descriptions come from CMS (public). CPT codes get only our own plain-English family-and-level descriptions. Show the national and local Medicare price where available, and NCCI and MUE notes in plain words. Cover the 1,500 codes most common on hospital, ER, imaging and lab bills first.

### C.11 Guides

Each guide has a summary box, steps, deadlines, sources and a "last reviewed" date. Start with: reading a hospital bill; getting an itemized bill; reading an EOB; common billing mistakes; surprise bills and the No Surprises Act; Good Faith Estimates; hospital financial assistance; nonprofit hospital rules; Medicaid billing protections; Medicare billing protections; appealing a denial; medical debt in collections; medical debt and credit reports; negotiating a bill; finding a hospital's prices; ambulance bills; facility fees; getting your medical records; deadlines that matter. Add 51 state pages generated from `data/states/*.json`.

### C.12 Trust and help pages

Privacy (plain English first, then details), a consumer health data privacy policy (for laws such as Washington's My Health My Data Act), terms, disclaimer, accessibility statement, sources and methods, help (answers to common questions), and about (who made it, how it's free, no ads, no selling data). Use placeholders for the operator's name and contact address until the owner provides them, and list them in OWNER_TODO.md for before launch.

---

## Part D. How it works inside

### D.1 Stack

- Next.js (latest stable, App Router; from Next.js 16, request interception lives in `proxy.ts`), TypeScript in strict mode, Tailwind CSS, accessible Radix-based components, Zod.
- `pdfjs-dist` for PDF text and page images. `tesseract.js` for on-device OCR, with its worker, core and English data self-hosted under `public/` (no CDN).
- A maintained PDF library such as `pdf-lib` for letter and report PDFs, and `idb` for IndexedDB.
- `@anthropic-ai/sdk` for the Claude reader.
- Vitest, Playwright, axe-core and Lighthouse CI.
- A service worker (a maintained library such as Serwist, or hand-written) for offline use.
- Check current stable versions in M0 and pin them.

### D.2 The two readers

**On-device reader** (runs in a Web Worker):
1. Detect the document type (itemized bill, summary bill, EOB, collection letter, Good Faith Estimate) from keywords and layout.
2. PDFs: extract text with positions. If a page has no text layer, render it and OCR it.
3. Images: fix orientation, crop, convert to grayscale, adjust contrast and scale, then OCR with word positions.
4. Rebuild rows by position, find columns, and parse dates, codes (five-digit CPT, HCPCS letter plus four digits, revenue codes, NDC), modifiers, units and money, including negatives and credits. Money is always integer cents.
5. Score confidence per cell and send low-confidence cells to the review table.

Targets on the synthetic test set: text PDFs at least 97% of lines exactly right; clean photos at least 90%; hard photos degrade gracefully into the review table.

**Claude reader** (server route `POST /api/read`, Node runtime, `maxDuration` 120):
- On only when `ANTHROPIC_API_KEY` is set. `GET /api/health` reports `reader: on` or `off` and the data versions, never the key.
- The browser prepares pages first: at most 10 pages, long edge about 1,600 pixels, JPEG quality about 0.8, under 4 MB in total. Send text-layer PDFs as text when that's enough.
- The model comes from `CLAUDE_MODEL`, default `claude-opus-5-6`. The owner can switch to `claude-haiku-5-5`, which costs far less, by asking you; document how in RUNBOOK.md. Record in DECISIONS.md that Claude Opus 5.6 requires the API's standard 30-day data retention, and reflect that in the privacy text.
- Use the SDK's structured outputs: `client.messages.parse` with a Zod schema through `zodOutputFormat`, set in `output_config.format`. Set `output_config.effort` explicitly (start at `medium`, raise it only if evals show a gain). Thinking is always on for this model, so don't send a thinking budget. Follow the current Claude API docs for exact syntax.
- Always check `stop_reason`. On `refusal`, use the server-side fallback option the current docs describe (the beta `server-side-fallback-2026-07-01` with `fallbacks: "default"`), and otherwise fall back to on-device. On `schema_enforcement_failed`, retry once, then fall back. On `max_tokens`, split the pages and retry. On any error, including no credit, a rate limit or a timeout, return `503 reader_unavailable` so the browser falls back.
- Use prompt caching for the fixed instructions and schema. Stream if outputs get long enough to risk a timeout.
- The schema holds the document type, header facts (no patient name, address or birth date), totals, lines (date, revenue code, code, code type, modifiers, description as printed, units, amount in cents, page, confidence) and EOB columns. Any example values in the schema must be fake.
- Protect the route: same-origin only (check `Origin` and `Sec-Fetch-Site`), strict size and page limits, a Vercel WAF rate-limit rule or Vercel BotID if either is free on Hobby (verify; never pay), and simple per-instance throttling otherwise. The credit cap is the final backstop.
- Log only the request id, page count, duration, status and token counts.
- `POST /api/summary`: Claude writes the plain-English summary from the structured data and findings only, with no images, under the same protections and fallbacks.

Rough cost per bill on the credits (verify current prices): about 10 to 15 cents on Claude Opus 5.6 ($4 per million input tokens, $20 per million output tokens), and under half a cent on Claude Haiku 5.5 ($0.10 and $0.50). The Max plan's $100 monthly credit covers roughly 700 Opus reads, or tens of thousands of Haiku reads.

### D.3 Rules engine

Pure functions in `src/lib/rules/`. Input: the normalized case (documents, lines, totals, answers, ZIP code, dates) and the static data. Output: findings with evidence (line ids), confidence, dollar impact, sources and next actions. The engine runs in the browser and in Node tests. Every rule has a version, and each finding records the rule version and data version it used.

### D.4 Data (built by GitHub Actions, served as static files)

All data is public, downloaded from official sources inside GitHub Actions, transformed by scripts in `scripts/data/`, validated, and committed to `public/data/` with a manifest (source URL, date retrieved, effective period, row count, checksum, license note). Starting points, each to verify:

| Dataset | Where (verify the current page) | Used for |
|---|---|---|
| NCCI procedure-to-procedure edits, practitioner and outpatient hospital | cms.gov, NCCI PTP edits | NCCI-01 |
| Medically Unlikely Edits | cms.gov, NCCI MUEs | UNITS-01 |
| Physician Fee Schedule RVUs, GPCIs, conversion factor, ZIP-to-locality file | cms.gov, PFS relative value files | Local Medicare prices, MCR-01 |
| Hospital outpatient (OPPS) Addendum B | cms.gov, OPPS addenda | Outpatient Medicare prices |
| Clinical laboratory fee schedule | cms.gov, CLFS files | Lab prices |
| Part B drug ASP pricing | cms.gov, ASP pricing files | Drug price context |
| Inpatient MS-DRG weights and base rates | cms.gov, IPPS final rule tables | Inpatient context |
| HCPCS Level II codes | cms.gov, HCPCS quarterly update | CODE-01, code lookup |
| Hospital general information, including ownership type | data.cms.gov provider data | Nonprofit status for the FAP rules |
| HHS poverty guidelines | aspe.hhs.gov | Financial help screener |
| State rights: surprise billing, charity care, medical debt, interest caps, credit reporting, time limits to sue, facility fees, complaint contacts | State statutes and agency sites, researched by you with citations | State pages and state rules |

Keep the browser fast: shard large tables (for example NCCI by the first characters of the column-one code) so a bill loads only the shards it needs, and keep a deployment under about 5,000 files. Never use Git LFS. CPT codes appear in CMS files under the AMA's license terms: use code numbers and prices, never AMA descriptors, and list this in LAWYER_REVIEW.md.

State data: one JSON file per state, with every claim tied to an official source and a `lastVerified` date. If you can't confirm something, write `unknown`; never guess. You may use subagents for this research if your session allows it.

Before launch, data jobs run when you push changes under `data/sources/` to the build branch. After launch they also run on a schedule (Part F).

### D.5 Privacy and security engineering

- No cookies; the site shouldn't need any. Vercel Web Analytics (cookieless) for page views only, with query strings stripped, and no events that could reveal health information.
- A strict Content Security Policy (this site only, plus Vercel's own analytics endpoint), HSTS, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that allows the camera only for this site, and no third-party requests at all.
- Self-host fonts and every other asset.
- The service worker caches the app shell, OCR files and data shards, and never caches API responses or personal data.
- Secrets live only in Vercel environment variables and GitHub Actions secrets. Scan commits for secrets in CI.
- A dependency audit in CI with no high or critical issues. Pin versions.

### D.6 Performance and offline use

Budgets on a mid-range phone over 4G: under 150 KB of compressed JavaScript on the home page, Largest Contentful Paint under 2 seconds, Cumulative Layout Shift under 0.05, Interaction to Next Paint under 200 ms. Load the PDF and OCR code only inside the checker. Make the site an installable PWA, with the checker working offline in on-device mode.

### D.7 Repository layout

```
app/                  routes: site pages, /check, /cases, /letters, /tools, /guides, /states, /api
src/lib/reader/       on-device reader (pdf, ocr, layout, parse) and the Claude client
src/lib/rules/        rules engine, one file per rule
src/lib/data/         loaders for static data shards
src/lib/letters/      templating and PDF output
src/lib/storage/      IndexedDB, export and import, passcode lock
src/lib/money/        integer-cents helpers
content/guides/       guides (MDX)
content/letters/      letter and script templates
data/sources/         data manifests and source notes
data/states/          state rights JSON
public/data/          generated static data
scripts/data/         download and transform scripts
tests/                unit, e2e, fixtures (synthetic bills)
evals/                reader and findings evaluations, with reports
docs/                 BUILD_PROMPT.md, PROGRESS.md, OWNER_TODO.md, DECISIONS.md, LAWYER_REVIEW.md, RUNBOOK.md
.github/workflows/    site.yml (all automation in one file)
.github/dependabot.yml
CLAUDE.md             short rules for any future Claude session
```

---

## Part E. Design

- **Feel:** calm and trustworthy. A soft neutral background, one calm primary color (deep teal or blue), a warm accent used only for money found, generous white space, no stock photos of doctors, and no red alarm styling except for real errors.
- **Type:** a highly readable, self-hosted sans-serif, 18 px base size on phones, lines under 75 characters.
- **Voice:** warm, direct and plain. Short sentences. Explain every term the first time ("EOB, the Explanation of Benefits your insurer sends"). Grade 6 to 8. No jargon on buttons.
- **Headline direction** (write your own and compare a few): "See what's wrong with your medical bill, free." Subline: "Upload a photo or PDF. We check it line by line and help you fix it. No account. Private." Avoid fear and unsourced numbers.
- **Components:** large tap targets (at least 44 px), clear progress steps, friendly empty, loading and error states, a sample bill anyone can try, finding cards with an expandable "why", and a sticky "Create letter" action on phones.
- **Accessibility:** WCAG 2.2 AA. The whole flow works by keyboard alone, with visible focus. Every input has a label and description. Reading progress is announced through live regions. Contrast is at least 4.5:1. Respect reduced motion. Works at 200% zoom and on narrow screens.
- **Logo:** a simple wordmark in the primary color. Nothing that suggests a government agency or a hospital.
- **Name:** in M0, pick a working name from Plainbill, Itemwise, Billwell, Fairline, Billhaven, Second Look and TrueTotal: the first with no obvious US medical-billing product already using it (quick web search) and a likely-free `name.vercel.app`. Use it for the repository and Vercel project. The owner can change it before launch.

---

## Part F. Automation

### F.1 Before launch

- **CI** on every push to the build branch and on the launch pull request: a light `verify` on push and the full one on the pull request, with superseded runs cancelled.
- **Data jobs** run on pushes to the build branch that change `data/sources/`, so they work before any workflow exists on `main`. They download, transform, validate and commit regenerated data with a clear message.
- **Claude reader evals** run only when the `ANTHROPIC_API_KEY` secret exists, at most twice a week, on a fixed sample of about 30 documents. Keep eval spending under $40 a month so the rest of the credit stays free for visitors. Save results in `evals/reports/`.

### F.2 After launch (all free)

| Job | When | What it does | If it fails |
|---|---|---|---|
| CI | Every pull request | Full verify | Blocks the merge |
| Data refresh | A monthly check, plus known release months (NCCI, MUE and ASP quarterly; PFS, OPPS and IPPS yearly; poverty guidelines in January) | Downloads new releases, validates row counts and differences, runs tests, opens a pull request and merges it when every check passes | Opens an issue |
| Health check | Daily | Runs the sample bill through the live site with Playwright (on-device path daily; Claude path weekly if a key exists) | Opens or updates an issue, which GitHub emails to the owner |
| Link check | Weekly | Checks every source and outbound link | Opens an issue listing broken links |
| Lighthouse and accessibility | Weekly | Checks the budgets on the live site | Opens an issue |
| Content freshness | Monthly | Lists guides and state pages not reviewed in 6 months | Opens an issue |
| Dependency updates | Weekly, through Dependabot | Patch and minor updates merge automatically when CI passes; major updates wait for the monthly check-up | Leaves the pull request open |

### F.3 Monthly Claude check-up

Once a month a Claude session reviews open issues, failed jobs, data and law changes (federal rules, poverty guidelines, state laws), major dependency updates and eval results, then fixes what it can through pull requests. Set it up the free way that fits where you run: a scheduled task in the owner's Claude project or at claude.ai/code (included in the plan), or, if the `ANTHROPIC_API_KEY` secret exists, a monthly GitHub Actions job using `anthropics/claude-code-action@v1` with a turn limit and a small budget. Write the setup in RUNBOOK.md.

---

## Part G. Quality gates (perfect means measured)

`npm run verify` must pass before every push and includes:
1. Strict type check and lint, with zero errors.
2. Unit tests (Vitest) for every rule (positive, negative, edge), the parsers, money math, dates and deadlines, letters (snapshots), storage and data loaders. At least 90% coverage for `src/lib/rules`, `src/lib/money` and `src/lib/reader/parse`.
3. A production build.
4. End-to-end tests (Playwright) on a phone and a desktop viewport: upload a PDF bill, a photo bill and an EOB; edit a line; answer questions; see findings; create and download a letter PDF; save, export, import and delete a case; fall back when the reader is off; work offline.
5. Accessibility: axe on every page and every checker step, with zero serious or critical issues, plus one keyboard-only end-to-end test.
6. Lighthouse on the local production build: Performance at least 90 on mobile, Accessibility 100, Best Practices at least 95, SEO at least 95 (measured with indexing allowed, even though pre-launch pages are `noindex`).
7. Data validation: schemas, row counts in expected ranges, no missing sources.
8. Content checks: internal links work, every legal claim has a citation, and UI copy and guide summaries read at grade 8 or below.
9. Security: no secrets in the repository or the client bundle, a clean dependency audit, and the security headers present.
10. Evals of the on-device reader and the rules against the synthetic corpus, meeting the targets in C.5 and D.2.

**Synthetic test bills.** Never use real patient data. Build a generator that renders realistic bills, itemized statements, EOBs and collection letters from HTML templates in many layouts (hospital, ER, surgery, imaging, lab, anesthesia, ambulance), with realistic but fake names, codes and prices. It produces clean PDFs, PDFs without a text layer, and photo-like images (rotation, blur, shadows, folds, compression), and it seeds known errors for each rule into some bills, with the expected findings recorded. Aim for at least 300 documents, and keep a held-out set you never tune against.

---

## Part H. Milestones

A milestone is done when its items work, `npm run verify` passes, PROGRESS.md is updated, and the build branch is pushed with CI and Vercel green.

**M0. Setup**
- Re-check the free limits (B.5) and current versions. Choose the working name (Part E).
- Create the repository if you're the one who should (B.3), add this file as `docs/BUILD_PROMPT.md`, write `CLAUDE.md` (a short summary of Part B with pointers), and create the docs files.
- Put the "Coming soon" Next.js page (`noindex`) and README on `main`. Create the build branch and open the **Launch: full site** pull request.
- Add CI and secret scanning. Ask the owner to import the repository into Vercel, using the Part A steps, through OWNER_TODO.md and one short message.
- Done when: `main` deploys "Coming soon", the build branch deploys a preview, and CI is green.

**M1. Foundations**
- Design tokens, layout, navigation, the home page, how-it-works, first drafts of the trust pages, the sample bill shell, the PWA shell, security headers, and page-view analytics.
- Done when: the Lighthouse and axe targets pass on these pages.

**M2. On-device reading of PDFs, and manual entry**
- Synthetic bill generator version 1 (100 documents). PDF text extraction, layout rebuild, parsing, the review table, manual entry and the totals check.
- Done when: the text-PDF target is met on the synthetic set.

**M3. Data version 1 and core rules**
- Data jobs for NCCI, MUE, PFS (with ZIP to locality), OPPS, CLFS, ASP and HCPCS. Rules DUP-01, UNITS-01, NCCI-01, CODE-01, DATE-01, ROOM-01, MATH-01, PAY-01, ITEM-01 and PRICE-01. The results screen with savings totals and highlighted evidence.
- Done when: seeded-error evals meet the precision and false-finding targets for these rules.

**M4. Questions and rights rules**
- The questions step and EOB reading. Rules EOB-01 and 02, NSA-01 to 03, AMB-01, GFE-01 and 02, MCD-01, MCR-01 and 02, DENIAL-01, FAP-01 to 04, AGB-01, ECA-01 and 02, PRICE-02, FAC-01, CR-01, INT-01 and SOL-01. Hospital ownership data, poverty guidelines, and state data version 1 for all 51.
- Done when: every rule is verified, cited and tested.

**M5. Letters, scripts and plans**
- Every template in C.7, PDF output, copy text, mailing tips, phone scripts, the action plan, `.ics` reminders and the findings report PDF.
- Done when: every letter renders correctly for every rule that links to it (snapshot tests) and passes the plain-language check.

**M6. On-device reading of photos**
- Camera capture, quality checks, preprocessing, self-hosted OCR in a worker, and generator version 2 with photo effects (300 documents).
- Done when: the clean-photo target is met and hard photos send low-confidence cells to review.

**M7. Claude reader and summary**
- `/api/read`, `/api/summary` and `/api/health`, the consent screen, fallbacks, protections, logging rules, and the eval job (runs only with the secret).
- Done when: with no key, everything falls back smoothly (tested); with a key, evals reach at least 98% line accuracy on clean documents and 93% on hard photos, or the gap is documented with a plan.

**M8. Saved cases**
- IndexedDB cases, timeline, notes, reminders, export and import, the passcode lock, and delete all.
- Done when: end-to-end tests cover save, lock, export, import and delete.

**M9. Tools, code lookup and guides**
- The four standalone tools, code lookup (the top 1,500 codes first), every guide in C.11, the 51 state pages and the sources page.
- Done when: every legal statement is cited and dated and the content checks pass.

**M10. Polish**
- A full copy review for tone and reading level, visual polish, empty and error states, testing on other browsers and older phones, performance tuning, a final accessibility audit, and a fresh-eyes walk through the whole flow as a stressed first-time user.
- Done when: every Part G target passes and a written review in PROGRESS.md lists nothing open.

**M11. Automation**
- Every Part F job, plus RUNBOOK.md: what runs when, how to fix common failures, how to switch the model, how to turn the Claude reader off, and how to replace the key.
- Done when: each job has run successfully at least once (data jobs through the build branch).

**M12. Launch readiness**
- LAWYER_REVIEW.md: every legal claim with its citation, all letter templates, the privacy policy and consumer health data policy, the disclaimers, how we handle CPT and code text, Vercel Hobby's non-commercial terms, the health privacy laws to check (the FTC Act, the FTC Health Breach Notification Rule, Washington's My Health My Data Act, Nevada's and Connecticut's consumer health data laws), the risk that letters look like legal practice, and any open questions. Tell the owner they can share a preview with the lawyer through Vercel's shareable links.
- The launch checklist in the launch pull request, and the operator name and contact placeholders listed in OWNER_TODO.md.
- Done when: the owner has the packet and everything else is green. Then wait for "launch".

**Launch (only when the owner says so)**
- Remove `noindex`, add the sitemap, bring the scheduled jobs into place, run the full verify, then either merge the launch pull request (if the owner asked you to) or ask for the one click. Watch the first day of health checks and fix anything that breaks.

**Later, not in this build:** ratings of billing organizations (they need a database and moderation, which isn't free), a question-and-answer chat about a bill, hospital pages, Spanish, and a custom domain (free to connect if the owner already owns one).

---

## Part I. Facts to verify (starting points)

Verify each against an official source before use (B.9).

- **HHS poverty guidelines:** $33,000 for a household of four in the 48 contiguous states in 2026. The 2027 guidelines usually come out in January; the data job should pick them up.
- **No Surprises Act:** protects against balance billing for emergency care, for certain out-of-network clinicians at in-network facilities, and for air ambulance. Ground ambulance isn't covered federally. Get the No Surprises Help Desk number from cms.gov/nosurprises.
- **Good Faith Estimates:** uninsured or self-pay patients can use patient-provider dispute resolution when a bill is at least $400 above the estimate, within 120 calendar days of the bill. Verify the current fee.
- **Nonprofit hospitals (IRS 501(r)):** the financial assistance application window runs at least 240 days from the first post-discharge bill; no extraordinary collection actions within 120 days of that bill; patients eligible for assistance can't be charged more than amounts generally billed.
- **Insurance appeals (ACA):** 180 days to file an internal appeal; 4 months after a final denial to request external review.
- **Medicare:** 120 days to request a redetermination. Qualified Medicare Beneficiaries can't be billed Medicare cost sharing. A non-participating provider's limiting charge is 115% of the non-participating fee schedule amount.
- **Medicaid:** providers that accept Medicaid generally can't bill patients beyond allowed cost sharing (42 CFR 447.15). Retroactive Medicaid coverage shrinks from 3 months to 1 or 2 months for applications made on or after January 1, 2027, under the 2025 federal budget law; verify and reflect it.
- **HIPAA right of access:** providers must respond within 30 days (45 CFR 164.524).
- **Hospital price transparency:** hospitals post standard charges, including discounted cash prices (45 CFR Part 180). The 2026 changes took effect January 1, 2026, with enforcement from April 1, 2026.
- **Credit reports:** the three bureaus don't report paid medical collections or medical collections under $500, and wait a year before reporting unpaid ones. The CFPB rule removing medical debt from credit reports was vacated by a federal court in July 2025. Several states ban or limit medical debt reporting; verify each.
- **Debt collection (Regulation F, 12 CFR Part 1006):** validation information and the right to dispute.
- **Claude API credits:** Max ($100 a month), Ultra ($200 a month) and Team plans include monthly API credits. No card is needed. Unused credits expire each cycle. When they run out, requests stop until the next cycle unless purchased credits or auto-reload exist. They don't cover interactive Claude Code.
- **Vercel AI Gateway:** its free credit doesn't cover Claude models (B.2).

---

## Part J. Start and keep-going lines

- **In the owner's Claude project:** no line needed. The owner says "build it".
- **At claude.ai/code:** `Read BUILD_PROMPT.md and follow it, starting with Part B.` When it stops: `Keep going.`
- **If your session supports `/goal`:**

```
/goal Build the site described in BUILD_PROMPT.md. Done means: every milestone M0 to M12 in Part H meets its done-when, npm run verify passes on the build branch, PROGRESS.md is current, and the "Launch: full site" pull request is open with all checks green. Stop early only if every remaining item waits on the owner and is listed in OWNER_TODO.md. Never spend money, never merge to main, never launch.
```
