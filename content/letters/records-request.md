---
id: records-request
title: Ask for your medical records
summary: Get a copy of your records and billing records to check what was done.
recipient: provider
basis: The HIPAA Privacy Rule gives you the right to a copy of your health information. The provider must act within 30 days, and any fee must be reasonable and cost-based.
source: 45 CFR 164.524 — access to your health information | https://www.ecfr.gov/current/title-45/section-164.524 | 2026-12-28
---
{{today}}

{{senderName}}
{{senderAddress}}

{{recipientName}}
{{recipientAddress}}

Re: Request for my medical and billing records{{#if patientName}} for {{patientName}}{{/if}}
Dates of service: {{serviceDates}}

To the medical records office:

Under the HIPAA Privacy Rule, I have the right to a copy of my health information (45 CFR 164.524). Please send me:

- my medical records for the dates of service above
- my billing records for account {{accountNumber}}

{{#if senderEmail}}Please send them by email to {{senderEmail}}, or in another electronic format if that is easier.{{else}}Please mail them to the address above.{{/if}}

You must act on this request within 30 days. Any fee must be reasonable and based on your cost.

Thank you,

{{senderName}}
{{#if senderPhone}}{{senderPhone}}{{/if}}
