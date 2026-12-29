---
id: billing-office
title: Call the billing office
summary: Ask about the charges that look wrong and ask them to hold the bill.
recipient: provider
source: CMS: Check your medical bill for errors | https://www.cms.gov/medical-bill-rights/help/guides/bill-errors | 2026-12-28
---
Before you call:
- Have the bill, your account number{{#if accountNumber}} ({{accountNumber}}){{/if}} and a pen ready.
- Call the number for billing questions, not the payment line.

What to say:
"Hi, I'm calling about account {{accountNumber}}. I reviewed my bill and I have questions about some charges."

{{#if findings}}Then go through each one:
{{#each findings}}- {{title}}{{#if amount}} ({{amount}}){{/if}}
{{/each}}{{/if}}

Ask:
- "Can you check these charges against my medical records?"
- "Can you send me an itemized bill with the codes for each charge?"
- "Can you put my account on hold while you review it, so it doesn't go to collections?"
- "Do you have a financial assistance program, or a discount if I pay in full?"

Write down:
- the date and time of the call
- the name of the person you spoke with
- what they agreed to do, and when
- any reference number for the call

If they agree to fix something, ask them to confirm it in writing.
