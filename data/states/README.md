# State rights data

One JSON file per state plus DC (`al.json` … `wy.json`, `dc.json`), validated by `src/lib/states/schema.ts` (`node scripts/data/validate-states.mjs`). These files power the `/states/[state]` pages and the state parts of the rights rules (ground ambulance, charity care, facility fees, credit reporting, interest caps, time limits to sue, complaint contacts).

## Research rules

1. **Cite only official sources.** A state legislature's statute or session-law site, a state code site run by or for the state, or a state government agency site (insurance department, attorney general, health department). Secondary sources (KFF, NCSL, Commonwealth Fund, law firms, news, Wikipedia, Justia/FindLaw/Casetext) may help you find the statute, but are never cited.
2. **Open every cited page** and confirm it says what the summary claims. Record the date you checked it (`checked`).
3. **If you can't confirm something, say "unknown"** and explain in the summary ("We couldn't confirm whether …"). Never guess. A wrong "yes" is worse than an honest "unknown".
4. **Plain English, grade 6–8.** Short sentences, no legalese, 1–3 sentences per summary, under 600 characters. Explain what it means for a person with a medical bill.
5. **Be precise about scope.** Say who a law covers ("hospitals", "nonprofit hospitals", "state-regulated health plans", "ground ambulance providers") and any income limits as percent of the federal poverty level.
6. **Current law only, as of the `lastVerified` date.** Note laws that take effect later only if already enacted, with the date.

## Fields

- `surpriseBilling.stateLaw`: does the state have its own surprise (balance) billing law for state-regulated health plans? `comprehensive` (emergency and non-emergency out-of-network care at in-network facilities), `partial`, `none`, `unknown`. The federal No Surprises Act applies everywhere regardless; this field is about extra state protections.
- `surpriseBilling.groundAmbulance.protected`: does state law protect patients from balance bills for ground ambulance rides (not covered by the federal law)?
- `charityCare`: a state law requiring hospitals to offer free or discounted care. Fill the federal poverty level limits when the law sets them (e.g. free care up to 200%, discounts up to 400%) and say which hospitals it applies to.
- `medicalDebt.creditReporting`: state law that bans (`banned`) or limits (`limited`) reporting medical debt to credit bureaus.
- `medicalDebt.interestCap`: a cap on interest for medical debt or for judgments on it. `maxAnnualPercent` when a single number applies.
- `medicalDebt.statuteOfLimitations`: years a creditor has to sue on medical debt (usually the contract or open-account statute). Say which basis you used.
- `medicalDebt.otherProtections`: up to 6 other notable protections (limits on liens, wage garnishment, home foreclosure, lawsuits, required notices).
- `facilityFees`: laws that limit or ban hospital facility fees for clinic or telehealth visits.
- `complaints`: the state insurance department and attorney general consumer complaint pages, with phone numbers when the page lists one. If the page blocked automated access and couldn't be opened, add `"confirmed": false` to that contact so a person checks it before launch.

## Example (structure only — not real facts)

```json
{
  "state": "XX",
  "name": "Example State",
  "lastVerified": "2026-12-28",
  "surpriseBilling": {
    "stateLaw": "partial",
    "summary": "State-regulated plans must cover out-of-network emergency care at in-network cost sharing. The law doesn't cover non-emergency care.",
    "citations": [{ "title": "Example Stat. § 12-345", "url": "https://legislature.example.gov/statutes/12-345", "checked": "2026-12-28" }],
    "groundAmbulance": {
      "protected": "unknown",
      "summary": "We couldn't confirm whether state law protects patients from ground ambulance balance bills.",
      "citations": []
    }
  },
  "charityCare": {
    "stateLaw": "yes",
    "summary": "Hospitals must give free care to people with income up to 200% of the federal poverty level and discounts up to 300%.",
    "freeCareUpToFplPercent": 200,
    "discountUpToFplPercent": 300,
    "appliesTo": "All licensed hospitals",
    "citations": [{ "title": "Example Stat. § 45-678", "url": "https://legislature.example.gov/statutes/45-678", "checked": "2026-12-28" }]
  },
  "medicalDebt": {
    "creditReporting": { "status": "none", "summary": "Example State has no law of its own on reporting medical debt to credit bureaus.", "citations": [] },
    "interestCap": { "status": "capped", "maxAnnualPercent": 3, "summary": "Interest on medical debt is capped at 3% a year.", "citations": [{ "title": "Example Stat. § 1-2", "url": "https://legislature.example.gov/statutes/1-2", "checked": "2026-12-28" }] },
    "statuteOfLimitations": { "years": 6, "basis": "written contracts", "summary": "A creditor generally has 6 years to sue on a written contract.", "citations": [{ "title": "Example Stat. § 9-10", "url": "https://legislature.example.gov/statutes/9-10", "checked": "2026-12-28" }] },
    "otherProtections": []
  },
  "facilityFees": { "status": "none", "summary": "We found no state law limiting hospital facility fees.", "citations": [] },
  "complaints": {
    "insuranceDepartment": { "name": "Example State Department of Insurance", "url": "https://insurance.example.gov/complaints", "phone": "1-800-555-0100" },
    "attorneyGeneral": { "name": "Example State Attorney General, Consumer Protection", "url": "https://ag.example.gov/consumer-complaint", "phone": null },
    "citations": []
  }
}
```
