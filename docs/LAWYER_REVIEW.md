# Lawyer review packet

This file collects everything a lawyer should review before launch. It is filled in as the build goes and finished in M12.

## 1. What the site is

A free, private website. A person uploads a medical bill; the site points out possible billing errors and rights that may apply, and fills in letter templates the person can send. No account, no payments, no ads, no data stored on a server.

## 2. Open questions for the lawyer

### Q1. Publishing CPT code numbers taken from CMS data files (high priority)

**What we plan to do.** The checks for unbundled codes (NCCI-01), units over Medicare's daily limits (UNITS-01) and Medicare price context (PRICE-01, MCR-01, code lookup) need CMS data files that list CPT code numbers, for example pairs like "80053 with 36415" or "71046: limit 1 per day". A build job downloads these files from cms.gov and turns them into small static data files served with the site, so a person's browser can check their own bill without sending it anywhere. We publish code numbers, pairs, limits and Medicare prices only. We never copy the AMA's CPT descriptions; every description on the site is our own wording.

**Why we're asking.** CMS puts these files behind the AMA's "End User Point and Click Agreement" (checked December 28, 2026 at https://www.cms.gov/license/ama). Relevant text: users "are authorized to use CPT only as contained in the following authorized materials of [CMS] internally within your organization within the United States... Use is limited to use in Medicare, Medicaid or other programs administered by CMS... Any use not authorized herein is prohibited, including... transferring copies of CPT to any party not bound by this agreement, creating any modified or derivative work of CPT, or making any commercial use of CPT."

**The question.** Does publishing derived tables of CPT code numbers (without descriptors) for free, non-commercial consumer use fit within this license, fair use, or some other basis? If not, which of these should we do?

- **A. Keep the plan** (code numbers and prices in plain data files), if the lawyer is comfortable.
- **B. Publish no CPT numbers in data files.** Store each CPT-keyed entry under a one-way hash of the code (the browser hashes the codes printed on the person's own bill to look them up). The checks work the same; the files can't be read as a list of CPT codes. CPT codes still appear on screen only where they came from the person's own bill or what they typed. This is a small engineering change.
- **C. Get a license from the AMA.** This may cost money, which the owner has said no to by default.
- **D. Drop the CPT-based checks** and keep only checks based on HCPCS Level II codes (public), revenue codes and math.

Until this is answered, the preview uses option A. Nothing is public before launch.

### Q2. State bans on reporting medical debt, after the CFPB's 2025 preemption rule (high priority)

**What we do.** When someone says a bill is on their credit report, CR-01 lists reasons it may not belong there: the three bureaus' own policy (no paid medical debt, nothing under $500, nothing less than a year old; CFPB archived blog, checked 2026-12-28) and, where our state research found one, a state law that bans or limits reporting medical debt.

**Why we're asking.** On October 28, 2025 the CFPB published an interpretive rule (Federal Register 2025-19671) saying the Fair Credit Reporting Act generally preempts state laws about what appears on credit reports, including medical debt. The same notice says it "does not have the force or effect of law" and that courts decide. California's AG disagrees, and our research notes litigation involving Colorado. CR-01 now says: "In October 2025 the federal Consumer Financial Protection Bureau said it believes federal law overrides state laws like this one. That view isn't binding and courts will decide, so mention the state law when you dispute."

**The question.** Is that wording fair and safe? Should we instead leave state reporting bans out of CR-01 until the courts decide?

### Q3. Judgment calls in the state rights data (data/states)

Researchers marked each state's laws from official sources. These calls could reasonably go the other way:

- **Surprise billing "partial" or "none":** PA (Act 68 §2116 requires plans to pay for emergency care but doesn't expressly bar balance billing), MD (for PPO members only when the doctor takes an assignment of benefits), RI (HMO enrollee-liability law only, §27-41-26), MA (c.176O §6(a)(4), c.111 §228(e)). UT, AK and MT only require in-network cost sharing for some out-of-network care and don't stop provider balance billing, so they're marked "none".
- **Ground ambulance:** DE "partial" (Reg. 1316 counts emergency transport as emergency care; volunteer fire companies excluded), VT "partial" (DFR Bulletin 213 reading Rule H-2009-03 §2.4(B)), NY and ME "partial" (emergency transport only), NH "yes" (RSA 358-T:5 from January 1, 2026; reach to self-funded plans is a question), MT "partial" (no ban, but no credit reporting, MCA 30-14-2602), AZ "no" (state sets ambulance rates, A.R.S. 36-2239), NV "no" (insurance division FAQ). CO "unknown": a 2025 ban was vetoed, and the 2019 law's payment rules couldn't be confirmed.
- **Interest caps:** only caps specific to medical or consumer debt count as "capped". MD and VT (no interest for financial-assistance patients) and ME (debt collectors only) are "capped" with no number; DE is 0% (no interest, including judgments); RI's cap floats 1.5–4% (recorded as 4); CT's 5% is for hospital debt and is at the judge's discretion; NY's 2% is CPLR 5004. General judgment rates (PA 6%, MD 10%, MA 12%) are "none". OR SB 605 (2025) caps interest at 2–5%: does it reach providers beyond hospitals and collectors?
- **Charity care:** NM "no" (its patient debt law bars suits and garnishment up to 200% FPL but doesn't require free care); CT "yes" with a 250% discount limit only after a Medicaid denial; MA is the Health Safety Net program; ME §1716-A (from July 1, 2026) sets free care to 200%; WA uses the 200%/300% floor (larger systems 300%/400%); DE's law starts January 1, 2027 (85 Del. Laws c. 349).
- **Time limits to sue:** NM's shorter limit for open accounts wasn't confirmed (6 years on written contracts is); MT shortened written contracts to 6 years in 2025 (ch. 174): does it apply to older debts?; RI uses the 10-year general civil limit; WA relies on the account-receivable rule in RCW 4.16.040.
- **Central and South states:** TX ground ambulance protection ends September 1, 2027 unless extended, and TX charity care covers nonprofit hospitals without a guaranteed income limit; OK's 300% FPL hospital discount law (63 O.S. § 1-723.2, 2006) is still in force?; ND's medical interest and late-fee cap (N.D.C.C. § 13-01-14.1): does it bind debt buyers, and does the ground ambulance law (§ 23-27-08) reach self-funded plans?; AR's 2-year limit to sue over medical charges (§ 16-56-106) was cited through Act 1032 of 2021, so confirm no later change; LA's 3% cap (R.S. 51:1503): does it cover judgment interest?; MO uses 10 years (written promise) rather than 5; IL ground ambulance is "partial" (HMO members only until January 1, 2027, P.A. 104-490); NE's Medical Debt Relief program may be inactive; MN's homestead figure changes over time; NC's charity care, credit reporting limit and 3% interest cap come from NCDHHS's HASP Medicaid program conditions, not statutes (confirm they continue in 2027); SC's MIAP program and its rules conflict, and its manual link is broken; TN surprise billing relies on 2019 Ch. 239's text of TCA 68-11-243; VA's Medical Debt Protection Act (2025 c. 692) effective date wasn't confirmed officially, and VA charity care "yes" with no income limits is a judgment call; MS ground ambulance cites 2024 HB 1489 (not codified), and MS surprise billing is "partial" because it depends on assignment of benefits; IN ground ambulance excludes hospital-run services. Laws enacted but not yet in effect are recorded as current law with the start date in the summary (GA HB 506 ground ambulance from January 1, 2027; OH ORC 3727.46 facility fees from January 1, 2028); sunsets: AL Act 2026-349 (June 1, 2029), MS ambulance payment rule (June 30, 2028). The state data needs updating when these dates pass.
- **Other items to confirm:** CA's DMHC-plan protections rest on an Assembly committee summary and an AG press release (the statute site blocked automated access); CO's credit reporting ban ends July 1, 2028, and its indigent care program was repealed July 1, 2025 (HB24-1399); MA's credit reporting rules were approved December 9, 2026 to start "January 2027" (cited from the Governor's press release; the regulation number wasn't found); DC Law 26-172's medical debt protections: the DC Code note still says "not implemented" although Law 26-189 §7271 removed the funding condition; NV AB 343 (2026) collection limits; NM 2026 HB 306 facility fee bans start January 1, 2027.

### Q4. Plain-language rewording of the state summaries (December 29, 2026)

To meet our grade 8 reading target, every state summary in `data/states/*.json` was reworded on December 29, 2026: long sentences were split and hard words swapped (for example "underinsured" → "whose insurance doesn't cover enough", "oral agreement" → "spoken agreement", "held harmless" → "shouldn't have to pay extra", "attachment and execution" → "seized or sold to pay the judgment", "not a statute" → "not a law passed by lawmakers"). No facts, numbers, dates or conditions were meant to change, and the citations are the same. Two unsourced phrases were removed ("Many hospitals still have financial assistance programs" in six states; "That is shorter than in most states" in Alaska). Please check that the plainer wording still says what each law says. The git history has the before and after (`git log -p -- data/states`).

## 3. Claims we could not verify (kept out of the product)

- **State complaint pages that blocked automated access** (13) are marked `"confirmed": false` in the state files and must be opened by a person before launch (listed in OWNER_TODO.md).
- **Sources on hosts we couldn't confirm as official:** publications.tnsosfiles.com (Tennessee public chapters; the host blocked automated access, so we couldn't confirm it's the Secretary of State's) and attorneygenerallynnfitch.com (Mississippi). They stay flagged by the validator until a person confirms them.
- **Marked unknown because the official source couldn't be opened:** Colorado ground ambulance rules (HB19-1174); the time limit to sue in Tennessee, Georgia, Mississippi and Alabama (their codes are published through a site that blocks automated access); Georgia charity care (Ga. Comp. R. & Regs. 111-3-6-.03, reported as free care under 125% FPL for hospitals receiving DSH funds, not confirmed); West Virginia ground ambulance before 2026 SB 645 takes effect for policies from January 1, 2027, and West Virginia charity care (Tax Department rule 110CSR3-24, scanned PDFs only).
- **Florida Attorney General's site** (www.myfloridalegal.com) wasn't confirmed through a Florida .gov page; flagged for a spot-check.

## 4. Every legal claim with its citation

Federal rules the checks rely on, each opened and checked on 2026-12-28 (titles and links are in `src/lib/rules/sources.ts`, and every finding shows its sources):

| Rule | What we tell people | Citation |
|---|---|---|
| EOB-01, EOB-02 | Compare the bill with the EOB; the amount you owe should match. If you get no EOB, ask whether a claim was sent. | CMS "How to read your medical bill" and "Check your bill for errors" |
| NSA-01 | Emergency care can't be billed above in-network cost sharing (most job-based and individual plans). | 45 CFR 149.410; CMS "Know your rights with insurance" |
| NSA-02 | Out-of-network clinicians at in-network facilities can't balance bill; for ancillary care (emergency medicine, anesthesia, pathology, radiology, neonatology, assistant surgeons, hospitalists, intensivists, diagnostic services) the protection can't be waived. | 45 CFR 149.420(a)–(b) |
| NSA-03 | Out-of-network air ambulance can't bill above in-network cost sharing. | 45 CFR 149.440 |
| AMB-01 | Ground ambulances aren't covered by the No Surprises Act unless state law says otherwise. | CMS "Know your rights with insurance"; CMS ground ambulance action plan |
| GFE-01 | Uninsured or self-pay patients can dispute a bill at least $400 above the provider's Good Faith Estimate, within 120 calendar days of the first bill; the fee is $25 and comes off the amount owed if the decision goes their way. | 45 CFR 149.620; CMS "Dispute a medical bill" |
| GFE-02 | Estimates are required when care is scheduled at least 3 business days ahead, or on request. | 45 CFR 149.610 |
| MCD-01 | Providers that accept Medicaid must take Medicaid's payment plus allowed cost sharing as payment in full. | 42 CFR 447.15 |
| MCR-01 | A non-participating doctor who doesn't accept assignment can charge Original Medicare patients at most 115% of the non-participating fee schedule amount, which is 95% of the regular amount. | 42 CFR 414.48(b), 414.20(b) |
| MCR-02 | Providers can't bill Qualified Medicare Beneficiaries for Medicare cost sharing. | CMS QMB program page |
| DENIAL-01 | At least 180 days for an internal appeal and 4 months for external review (private plans); 120 days for a Medicare redetermination; 60 days for Medicare Advantage reconsideration (receipt presumed 5 days after the notice); 60 days for a Medicaid managed care appeal; Medicaid fair hearings no more than 90 days. | 29 CFR 2560.503-1(h)(3)(i); 45 CFR 147.136; 42 CFR 405.942, 422.582, 438.402(c)(2)(ii), 431.221(d) |
| FAP-01 | Nonprofit hospitals must have a written financial assistance policy; we compare income with the HHS poverty guidelines but say each hospital sets its limits. Medicaid can pay up to 3 months back; for applications from January 1, 2027, 1 month for the adult expansion group and 2 months for most others. | 26 CFR 1.501(r)-4; HHS 2026 poverty guidelines; 42 CFR 435.915; CMS Informational Bulletin of November 18, 2026 (P.L. 119-21 §71112) |
| FAP-02 | Applications are accepted for at least 240 days after the first post-discharge bill; applying pauses extraordinary collection actions. | 26 CFR 1.501(r)-1(b)(3), 1.501(r)-6(c)(8) |
| FAP-03 | Hospitals may presume eligibility from third-party information or an earlier approval. | 26 CFR 1.501(r)-6(c)(2) |
| AGB-01 | People eligible for assistance can't be charged more than amounts generally billed for emergency and medically necessary care, or gross charges for other covered care. | 26 CFR 1.501(r)-5 |
| ECA-01, ECA-02 | Credit reporting, lawsuits and similar actions must wait at least 120 days after the first post-discharge bill, follow a notice about financial assistance, and pause while an application is pending. | 26 CFR 1.501(r)-6(b), (c) |
| PRICE-02 | Hospitals must post standard charges, including the discounted cash price. | 45 CFR 180.20, 180.50 |
| CR-01 | The bureaus' policy on paid, under-$500 and under-one-year medical debt; the CFPB's 2024 rule was vacated July 11, 2025; the CFPB's 2025 preemption view (see Q2). | CFPB archived blog; CFPB Regulation V page; Federal Register 2025-19671 |
| SOL-01 | Debt collectors can't sue or threaten to sue on time-barred debt. | 12 CFR 1006.26(b) |

State claims come only from `data/states/*.json`, each with its own citations and dates (Q3 lists the judgment calls).

How the state research was done: four research helpers each took a region, under the rules in `data/states/README.md` (official sources only; open every cited page; "unknown" when unconfirmed). Some state sites block automated access. Two helpers opened such pages in a real browser, which is ordinary reading. None tried to get around a CAPTCHA or a block, and anything still unconfirmed is listed above.

## 5. Letter templates

Thirteen letters and four phone scripts, in `content/letters` and `content/scripts`. Each states its legal basis in plain words and lists official sources; the text is what a person would write themselves and makes requests rather than legal demands, except where a rule clearly applies (then it names the rule). Please review each one:

- Ask for an itemized bill and your billing records; Dispute billing errors (lists our findings with the lines and amounts); Ask the provider to bill your insurance.
- Dispute a bill for more than you owe: No Surprises Act (45 CFR 149.410, 149.420, 149.440), Medicaid payment in full (42 CFR 447.15), the QMB billing ban, and an EOB share.
- Good Faith Estimate dispute summary (45 CFR 149.620; CMS dispute page: the $25 fee, the portal, and that the provider can't send the bill to collections or collect late fees during the dispute).
- Apply for financial assistance (cover letter) and Ask them to hold collections (26 CFR 1.501(r)-6 for nonprofit hospitals; 12 CFR 1006.38 for collectors).
- Appeal a denied claim (29 CFR 2560.503-1, including free copies of relevant documents) and Ask for an external review (45 CFR 147.136).
- Ask a debt collector to prove the debt (12 CFR 1006.34, 1006.38); Dispute medical debt on your credit report (CFPB guidance; bureau policy); Ask for a lower price or a payment plan (Medicare and posted cash prices as context); Ask for your medical records (45 CFR 164.524: 30 days, reasonable cost-based fee).
- Phone scripts: the billing office, your health plan, a debt collector, the No Surprises Help Desk (1-800-985-3059).

Question for the lawyer: does any template read as legal advice or as practicing law (section 10)? Each one is the person's own letter, filled in by them.

## 6. Policies and disclaimers

_Filled in during M1 and M12._

- **Consent for the optional Claude reader** (the checker's "How should we read this file?" card, `src/components/checker/add-step.tsx`, and the privacy page's "If you choose Read with Claude" section). Nothing is sent unless the visitor presses "Read with Claude"; nothing is pre-selected. The text says what is sent (the pages, or a PDF's text), to whom (Anthropic's Claude), that we don't store it or log its content, and Anthropic's API policy as published on December 29, 2026: inputs and outputs deleted within 30 days unless flagged for a usage-policy review or required by law, and not used for training by default (privacy.claude.com). Please confirm a button press with this text next to it is adequate consent under the health privacy laws in section 9 (Washington's My Health My Data Act requires consent for sharing consumer health data).

## 6b. Public content added in M9 (please skim)

- **19 guides** (`content/guides/*.md`, live at /guides): each cites official sources from our verified list. Points most worth a lawyer's eye: the Medicaid "payment in full" and QMB statements (42 CFR 447.15; CMS QMB page), the Medicare limiting charge wording (42 CFR 414.48), the 501(r) summaries (26 CFR 1.501(r)-1, -4, -5, -6), and the debt collection guide (12 CFR 1006.26, 1006.34, 1006.38).
- **Rights tools** (/tools): the surprise bill checker's verdicts ("Protects you", "Likely", "May", "Doesn't apply") and the consent-form wording for out-of-network providers at in-network facilities (45 CFR 149.420); the Good Faith Estimate checker ($400 per provider, 120 days, $25; 45 CFR 149.620).
- **State pages** (/states/[state]): generated from the researched state data, with the judgment calls listed under Q3.

## 7. Code sets and copyrighted text

- CPT codes and descriptors belong to the American Medical Association. We use code numbers and CMS prices only, and write our own plain-English descriptions.
- Revenue code descriptions belong to the National Uniform Billing Committee. We write our own category descriptions.
- The code lookup (/tools/codes) describes CPT codes only by family and level in our own words (`src/lib/codes/describe.ts`), and shows CMS's public descriptions for HCPCS Level II codes. Please confirm that describing CPT code ranges and visit levels in our own words, next to the code numbers, is fine (see Q1).

## 8. Hosting terms

Vercel's Hobby plan is for non-commercial use. The site has no ads, no payments and no company behind it.

## 9. Health privacy laws to check

The FTC Act, the FTC Health Breach Notification Rule, Washington's My Health My Data Act, Nevada's and Connecticut's consumer health data laws. Details in M12.

## 10. Risk that letters look like legal practice

Discussed in M12.
