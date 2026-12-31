---
id: price-request
title: Ask for a lower price or a payment plan
summary: Ask for a discount, a cash price or an interest-free payment plan.
recipient: provider
basis: There's no law that sets these, but hospitals often agree. Medicare's price and the hospital's posted cash price are useful facts to mention.
source: CMS: Physician Fee Schedule | https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files | 2026-12-28
source: 45 CFR 180.50 — hospital standard charges | https://www.ecfr.gov/current/title-45/section-180.50 | 2026-12-28
---
{{today}}

{{senderName}}
{{senderAddress}}

{{recipientName}}
{{recipientAddress}}

Re: Account {{accountNumber}}{{#if patientName}}, patient {{patientName}}{{/if}}
Dates of service: {{serviceDates}}

To the billing office:

I want to pay this bill, but {{amountDue}} is more than I can afford. I am asking you to work with me.

{{#if medicareTotal}}For the services on my bill that Medicare prices, Medicare pays about {{medicareTotal}}. My bill charges {{chargedTotal}} for them.{{/if}}
{{#if cashPrices}}Your posted cash prices are lower than my charges for some services:
{{#each cashPrices}}- {{name}}: billed {{billed}}, posted cash price {{cash}}
{{/each}}{{/if}}

Please consider:

- lowering the bill{{#if cashPrices}} to your posted cash prices{{/if}}
- a discount if I pay the rest in full soon
- an interest-free payment plan{{#if paymentOffer}} of {{paymentOffer}} a month{{/if}}

Please hold my account while we work this out, so it is not sent to collections.

Thank you,

{{senderName}}
{{#if senderPhone}}{{senderPhone}}{{/if}}
