---
id: billing-error-dispute
title: Dispute billing errors
summary: List the charges that look wrong and ask for a corrected bill.
recipient: provider
basis: CMS says to ask the provider to fix errors you find on a bill. Each item below comes from a check with its own source.
source: CMS: Check your medical bill for errors | https://www.cms.gov/medical-bill-rights/help/guides/bill-errors | 2026-12-28
---
{{today}}

{{senderName}}
{{senderAddress}}

{{recipientName}}
{{recipientAddress}}

Re: Account {{accountNumber}}{{#if patientName}}, patient {{patientName}}{{/if}}
Dates of service: {{serviceDates}}

To the billing office:

I reviewed my bill and found charges that look wrong. Please review them and send me a corrected bill.

{{#each findings}}
{{number}}. {{title}}
{{summary}}
{{#if charges}}Charges: {{charges}}{{/if}}
{{#if amount}}Amount in question: {{amount}}{{/if}}

{{/each}}
{{#if total}}Together, these come to about {{total}}.{{/if}}

Please:

- check each item above against my medical records
- remove or correct any charge that is wrong
- send me a corrected, itemized bill
- hold my account while you review it, so it is not sent to collections

Please reply in writing. Thank you for your help.

{{senderName}}
{{#if senderPhone}}{{senderPhone}}{{/if}}
