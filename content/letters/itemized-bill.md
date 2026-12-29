---
id: itemized-bill
title: Ask for an itemized bill and your billing records
summary: Get a list of every charge, with dates and codes, so you can check them.
recipient: provider
basis: You can ask for an itemized bill. CMS suggests checking it for errors before you pay.
source: CMS: Check your medical bill for errors | https://www.cms.gov/medical-bill-rights/help/guides/bill-errors | 2026-12-28
source: CMS: How to read your medical bill | https://www.cms.gov/medical-bill-rights/help/guides/how-to-read-bill | 2026-12-28
---
{{today}}

{{senderName}}
{{senderAddress}}

{{recipientName}}
{{recipientAddress}}

Re: Account {{accountNumber}}{{#if patientName}}, patient {{patientName}}{{/if}}
Dates of service: {{serviceDates}}

To the billing office:

I am asking for an itemized bill for this account. Please list every charge. For each one, please show:

- the date of service
- the billing code (CPT, HCPCS or revenue code)
- what the service or item was
- the number of units
- the price

Please also send a record of every payment and adjustment on this account, including payments from insurance.

Please do not send this account to collections while I wait for the itemized bill and review it.

You can send it to the address above{{#if senderEmail}} or to {{senderEmail}}{{/if}}.

Thank you,

{{senderName}}
{{#if senderPhone}}{{senderPhone}}{{/if}}
