import { expect, test } from "@playwright/test";
import { expectNoSeriousA11yIssues } from "./helpers";

test("the surprise bill checker explains the No Surprises Act, and state law for ground ambulances", async ({ page }) => {
  await page.goto("/tools/surprise-bill");
  await expect(page.getByRole("heading", { level: 2, name: "Answer two questions" })).toBeVisible();
  await page.getByRole("radio", { name: "Plan from a job or bought myself" }).check();
  await page.getByRole("radio", { name: "Emergency care" }).check();
  const result = page.getByRole("region", { name: "The No Surprises Act protects emergency care" });
  await expect(result).toContainText("Protects you");
  await expect(result).toContainText("your copay, coinsurance and deductible");
  await expect(result.getByRole("link", { name: "Write a letter to the provider" })).toHaveAttribute("href", "/letters?template=balance-billing-dispute");
  await expectNoSeriousA11yIssues(page);

  await page.getByRole("radio", { name: "Ground ambulance" }).check();
  await page.getByLabel("Which state was the ride in?").selectOption("OH");
  await expect(page.getByRole("region", { name: /but Ohio law may/ })).toContainText("Ohio:");
});

test("the Good Faith Estimate checker finds a bill $400 over and gives the deadline", async ({ page }) => {
  await page.goto("/tools/estimate-dispute");
  await page.getByLabel("Provider", { exact: true }).fill("Example Surgery Center");
  await page.getByLabel("Estimate", { exact: true }).fill("1,200");
  await page.getByLabel("Billed", { exact: true }).fill("1,750");
  await page.getByLabel("When did you get the first bill?").fill("2026-11-02");
  const result = page.getByRole("region", { name: "You can dispute this bill" });
  await expect(result).toContainText("$550.00 more");
  await expect(result).toContainText("Start the dispute by March 2, 2027");
  await expect(result.getByRole("link", { name: "Start a dispute (CMS)" })).toHaveAttribute("href", "https://nsa-idr.cms.gov/billdisputes/s/");
  await expectNoSeriousA11yIssues(page);
});

test("the financial help screener compares income with the poverty guidelines and state law", async ({ page }) => {
  await page.goto("/tools/financial-help");
  await page.getByLabel("How many people are in your household?").fill("25");
  // On a slow test machine the page may still be waking up, so allow it time to catch up.
  await expect(page.getByText("Enter a whole number from 1 to 20.")).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("How many people are in your household?").fill("4");
  await expect(page.getByText("Enter a whole number from 1 to 20.")).toHaveCount(0);
  await page.getByLabel("What's your household's yearly income before taxes?").fill("40,000");
  await page.getByLabel("Your ZIP code").fill("43210");
  await expect(page.getByText("That's in Ohio.")).toBeVisible();
  const result = page.getByRole("region", { name: /help/ });
  await expect(result).toContainText("about 121% of the 2026 federal poverty guideline");
  await expect(result).toContainText("Ohio law");
  await expect(result).toContainText("you may also qualify for Medicaid");
  await expectNoSeriousA11yIssues(page);
});

test("the EOB explainer reads the sample EOB and explains what you owe", async ({ page }) => {
  await page.goto("/tools/eob");
  await page.getByRole("button", { name: "Try a sample EOB" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "You owe $721.15 for this claim" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The EOB says the provider is in your plan's network.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Each service" }).locator("li")).toHaveCount(12);
  await expectNoSeriousA11yIssues(page);
});

test("the code lookup describes codes in our own words, with Medicare prices and edits", async ({ page }) => {
  await page.goto("/tools/codes");
  await page.getByLabel("Code or words").fill("99285");
  await page.getByRole("button", { name: "Look it up" }).click();
  const card = page.getByRole("article");
  await expect(card).toContainText("Emergency room visit, level 5 of 5", { timeout: 30_000 });
  await expect(card).toContainText("Medicare, hospital outpatient");
  await expect(card).toContainText("CPT's official descriptions belong to the American Medical Association");
  await expectNoSeriousA11yIssues(page);

  await page.getByLabel("Code or words").fill("blood count");
  await page.getByRole("button", { name: "Look it up" }).click();
  const hits = page.getByRole("list", { name: "Matching codes" });
  await expect(hits).toContainText("85025");
  await hits.getByRole("button", { name: /85025/ }).click();
  await expect(card).toContainText("Medicare lab fee", { timeout: 30_000 });

  await page.getByLabel("Code or words").fill("J2405");
  await page.getByRole("button", { name: "Look it up" }).click();
  await expect(card).toContainText("Description from CMS's HCPCS file.", { timeout: 30_000 });
});

test("state pages show each law with its sources and dates", async ({ page }) => {
  await page.goto("/states");
  await page.getByRole("link", { name: "Ohio" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Medical bill rights in Ohio" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Ohio at a glance" })).toContainText("Generally 6 years");
  await expect(page.getByRole("link", { name: /Ohio Rev. Code 2305.07/ })).toHaveAttribute("href", /codes\.ohio\.gov/);
  await expect(page.getByText(/checked December 28, 2026/).first()).toBeVisible();
  await expectNoSeriousA11yIssues(page);
  const missing = await page.goto("/states/zz");
  expect(missing?.status()).toBe(404);
});

test("guides have a summary, deadlines and dated sources", async ({ page }) => {
  await page.goto("/guides");
  await expect(page.getByRole("heading", { level: 1, name: "Guides to your rights" })).toBeVisible();
  await page.getByRole("link", { name: /Good Faith Estimates if you're uninsured/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Good Faith Estimates if you're uninsured" })).toBeVisible();
  await expect(page.getByRole("region", { name: "The short version" })).toContainText("$400 or more");
  await expect(page.getByRole("table")).toContainText("Within 120 calendar days of getting the first bill");
  await expect(page.getByRole("region", { name: "Sources" })).toContainText("(checked December 28, 2026)");
  await expect(page.getByText("Last reviewed December 29, 2026")).toBeVisible();
  await expectNoSeriousA11yIssues(page);
  const missing = await page.goto("/guides/not-a-guide");
  expect(missing?.status()).toBe(404);
});

test("what someone types before the page's scripts load still counts", async ({ page }) => {
  // Hold the scripts back, like a slow phone, and type as soon as the fields appear.
  let release!: () => void;
  const scriptsMayLoad = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => {
    await scriptsMayLoad;
    await route.continue();
  });
  await page.goto("/tools/financial-help", { waitUntil: "commit" });
  await page.getByLabel("How many people are in your household?").fill("4");
  await page.getByLabel("What's your household's yearly income before taxes?").fill("40,000");
  release();
  await expect(page.getByRole("region", { name: /help/ })).toContainText("about 121% of the 2026 federal poverty guideline", { timeout: 30_000 });
  await expect(page.getByLabel("How many people are in your household?")).toHaveValue("4");
});
