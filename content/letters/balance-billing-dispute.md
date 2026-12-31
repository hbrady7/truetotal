---
id: balance-billing-dispute
title: Dispute a bill for more than you owe
summary: For surprise bills, Medicaid, the QMB program, or a bill higher than your EOB.
recipient: provider
basis: Federal rules limit what you can be billed in these cases. The letter names the rule that applies.
source: 45 CFR 149.410 — emergency services | https://www.ecfr.gov/current/title-45/section-149.410 | 2026-12-28
source: 45 CFR 149.420 — out-of-network providers at in-network facilities | https://www.ecfr.gov/current/title-45/section-149.420 | 2026-12-28
source: 45 CFR 149.440 — air ambulance | https://www.ecfr.gov/current/title-45/section-149.440 | 2026-12-28
source: 42 CFR 447.15 — Medicaid payment in full | https://www.ecfr.gov/current/title-42/section-447.15 | 2026-12-28
source: CMS: the ban on billing Qualified Medicare Beneficiaries | https://www.cms.gov/medicare/medicaid-coordination/about/qualified-medicare-beneficiary-program | 2026-12-28
---
{{today}}

{{senderName}}
{{senderAddress}}

{{recipientName}}
{{recipientAddress}}

Re: Account {{accountNumber}}{{#if patientName}}, patient {{patientName}}{{/if}}
Dates of service: {{serviceDates}}

To the billing office:

This bill asks me to pay {{amountDue}}. I believe I do not owe that amount.

{{#if nsaEmergency}}This bill is for emergency care. Under the No Surprises Act, an out-of-network provider can't bill me more than my in-network share for emergency care (45 CFR 149.410).{{/if}}
{{#if nsaFacility}}I got this care at a hospital or surgery center in my plan's network. Under the No Surprises Act, an out-of-network provider there can't bill me more than my in-network share (45 CFR 149.420).{{#if ancillary}} For this kind of care, I can't be asked to give up that protection.{{/if}}{{/if}}
{{#if nsaAir}}This bill is for an air ambulance. Under the No Surprises Act, an out-of-network air ambulance company can't bill me more than my in-network share (45 CFR 149.440).{{/if}}
{{#if medicaid}}I had Medicaid when I got this care. A provider that takes Medicaid must accept what Medicaid pays, plus any copay Medicaid allows, as payment in full (42 CFR 447.15).{{/if}}
{{#if qmb}}I am in the Qualified Medicare Beneficiary (QMB) program. Federal law does not let Medicare providers bill me for Medicare deductibles, coinsurance or copays.{{/if}}
{{#if eobOwe}}My plan's Explanation of Benefits says I owe {{eobOwe}} for this care.{{/if}}

Please:

- correct the bill so it asks only for {{#if eobOwe}}{{eobOwe}}, the share my plan says I owe{{else}}the amount I can be billed{{/if}}
- refund anything I have paid above that amount
- hold my account while you review this, so it is not sent to collections

Please reply in writing.

{{senderName}}
{{#if senderPhone}}{{senderPhone}}{{/if}}
