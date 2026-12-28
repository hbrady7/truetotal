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

## 3. Claims we could not verify (kept out of the product)

_None yet._

## 4. Every legal claim with its citation

_Filled in during M4 and M9._

## 5. Letter templates

_Filled in during M5._

## 6. Policies and disclaimers

_Filled in during M1 and M12._

## 7. Code sets and copyrighted text

- CPT codes and descriptors belong to the American Medical Association. We use code numbers and CMS prices only, and write our own plain-English descriptions.
- Revenue code descriptions belong to the National Uniform Billing Committee. We write our own category descriptions.

## 8. Hosting terms

Vercel's Hobby plan is for non-commercial use. The site has no ads, no payments and no company behind it.

## 9. Health privacy laws to check

The FTC Act, the FTC Health Breach Notification Rule, Washington's My Health My Data Act, Nevada's and Connecticut's consumer health data laws. Details in M12.

## 10. Risk that letters look like legal practice

Discussed in M12.
