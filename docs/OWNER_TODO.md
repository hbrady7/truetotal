# Things only the owner can do

Each item has exact click steps. Nothing here needs code or a terminal. Items marked **Optional** can be skipped.

## Open

- **Watch the repository so its issues reach your email** (about 1 minute). The repository is public and the site's contact link sends people to its issues; the scheduled jobs open issues there too. On GitHub, open hbrady7/truetotal, click **Watch**, then **All Activity** (or **Custom** → **Issues**).
- **Set up the monthly check-up** (about 5 minutes, free with your Claude plan): see "Monthly check-up" in docs/RUNBOOK.md for where to paste the prompt.

- **Turn off Vercel's AI training on your data (about 2 minutes, recommended).** Vercel's terms say that on the free Hobby plan it "may use Your Content to train our artificial intelligence" unless you opt out (Vercel Terms of Service §3, checked December 30, 2026). For a site about medical bills, opt out:
  1. In the Vercel dashboard, click **Team Settings** at the top left (not Account Settings).
  2. Click **Data Preferences**.
  3. Switch it from **Opt-In** to **Opt-Out**.
  These steps are from Vercel's changelog post "Updates to Terms of Service" (March 17, 2026); if the menu has moved, search the dashboard for "Data Preferences". The change applies from then on.

- Open these 12 state complaint pages in a normal browser and tell Claude if any address is wrong or doesn't take consumer complaints. They block automated checks, so the site marks them unconfirmed until you do (each takes about a minute):
  - AK: Alaska Division of Insurance, Consumer Services — https://commerce.alaska.gov/web/ins/Consumers/Complaints
  - AK: Alaska Department of Law (Attorney General), Consumer Protection Unit — https://www.law.alaska.gov/consumer/cp_complaint.html
  - AR: Arkansas Insurance Department, Consumer Services Division — https://insurance.arkansas.gov/
  - AZ: Arizona Department of Insurance and Financial Institutions, Consumer Services — https://difi.az.gov/faq/where-can-consumers-turn-help-or-file-complaint
  - KS: Kansas Insurance Department, Consumer Assistance Division — https://insurance.kansas.gov/
  - KS: Kansas Attorney General, Consumer Protection Division — https://ag.ks.gov/
  - LA: Louisiana Department of Insurance — https://www.ldi.la.gov/OnlineServices/ConsumerComplaintForm/Complaints
  - MN: Minnesota Department of Commerce, Consumer Services (for HMO plans, the Minnesota Department of Health) — https://mn.gov/commerce/consumers/file-a-complaint/
  - MT: Montana Department of Justice, Office of Consumer Protection — https://dojmt.gov/office-of-consumer-protection/
  - NM: New Mexico Department of Justice (Attorney General), Consumer Protection complaints — https://secure.nmag.gov/ECS
  - SC: South Carolina Department of Insurance — https://doi.sc.gov/
  - WV: West Virginia Offices of the Insurance Commissioner, Consumer Services — https://www.wvinsurance.gov/Consumer_Services
- Spot-check that www.myfloridalegal.com is the Florida Attorney General's official site (we couldn't find a Florida .gov page that links to it).
- **Optional: turn on "Read with Claude"** (about 5 minutes, still $0 on a Max, Ultra or Team plan; skip it on Pro). Everything works without it; it only adds a more accurate reader for hard photos and a Claude-written summary, each used only when a visitor chooses it.
  1. On claude.ai, open **Settings**, then **Billing** (on a Team plan: **Organization settings**, then **Billing**). In **API credits**, click **Link organization**, create a new Console organization, and accept the terms.
  2. Open the Claude Console (platform.claude.com) with the same email. Open **API keys**, click **Create key**, and copy it. Don't add a payment method in the Console: that's what keeps it at $0.
  3. In Vercel, open the **truetotal** project, then **Settings**, then **Environment Variables**. Add the name `ANTHROPIC_API_KEY`, paste the key as the value, leave all environments checked, and click **Save**.
  4. In GitHub, open the repository, then **Settings**, then **Secrets and variables**, then **Actions**. Click **New repository secret**, name it `ANTHROPIC_API_KEY`, paste the same key, and click **Add secret**. This lets the twice-weekly quality test check Claude's reading (about $3–4 a run from the same credits).
  5. Tell Claude "API key added". Never paste the key into a chat with anyone, Claude included.

## Done

- 2026-12-31: **Launch.** You said "launch - it is ready" (lawyer review and preview done).
- 2026-12-31: **Speed check:** use the standard test (Lighthouse's standard phone settings; Total Blocking Time reported but not blocking; a direct test that taps respond within 200 ms).
- 2026-12-31: **Operator and contact:** Hollis Brady; people reach you by opening an issue on the (now public) GitHub repository, with a form that warns them not to post bill or health details.
- 2026-12-31: **Name:** TrueTotal.
