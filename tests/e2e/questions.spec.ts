import { expect, test } from "@playwright/test";
import { buildEob, renderEob, type EobStyle } from "../synth/eob";
import { Rng } from "../synth/random";
import { sampleScenario } from "../synth/sample";
import { expectNoSeriousA11yIssues, uploadSample } from "./helpers";

const EOB_STYLE: EobStyle = {
  font: "Helvetica",
  fontSize: 8,
  dateFormat: "MM/DD/YYYY",
  moneyFormat: "dollar",
  variant: 0,
  labelVariant: 0,
  networkStyle: "label",
  totalsLabel: "Total",
  upperCase: false,
};

async function toQuestions(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "A few questions" })).toBeVisible();
}

test("the questions step has no serious accessibility issues and can be skipped", async ({ page }) => {
  await uploadSample(page);
  await toQuestions(page);
  await expect(page.getByRole("group", { name: "What coverage did you have when you got this care?" })).toBeVisible();
  await expectNoSeriousA11yIssues(page);
  await page.getByRole("button", { name: "Skip the questions and see what we found" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "We found 2 things worth a closer look" })).toBeVisible({ timeout: 30_000 });
});

test("answers change the results: a Medicaid bill is likely a mistake", async ({ page }) => {
  await uploadSample(page);
  await toQuestions(page);
  await page.getByRole("radio", { name: "Medicaid", exact: true }).check();
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3, name: "You had Medicaid, so you may not owe this" })).toBeVisible({ timeout: 30_000 });
  // Medicaid is coverage, and the sample bill shows no insurance, so EOB-02 asks about that too.
  await expect(page.getByRole("heading", { level: 3, name: "We don't see that this bill went to your insurance" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "We found 4 things worth a closer look" })).toBeVisible();
  // The balance is counted once, never more than the bill asks for.
  await expect(page.getByRole("region", { name: /worth a closer look/ })).toContainText("$4,182.50");
});

test("a ZIP code finds the state and lists its hospitals", async ({ page }) => {
  await uploadSample(page);
  await toQuestions(page);
  await page.getByLabel("Your ZIP code").fill("43210");
  await expect(page.getByText("That's in Ohio.")).toBeVisible();
  const search = page.getByLabel(/Search hospitals in Ohio/);
  await expect(search).toBeVisible({ timeout: 15_000 });
  await search.fill("columbus");
  const picker = page.getByRole("group", { name: "Which hospital sent this bill?" });
  await expect(picker.getByRole("radio").first()).toBeVisible();
  await picker.getByRole("radio").first().check();
  await expect(page.getByRole("button", { name: "Clear my choice" })).toBeVisible();
  await expectNoSeriousA11yIssues(page);
});

test("an EOB is read on the device and compared with the bill", async ({ page }) => {
  const scenario = sampleScenario();
  scenario.insurance = { name: "Example Health Plan", memberId: "EX123456789" };
  const truth = buildEob(scenario, new Rng(7), EOB_STYLE, { network: "in", denied: false });
  const bytes = await renderEob(truth, scenario);
  await uploadSample(page);
  await page.getByRole("button", { name: "Back" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "eob.pdf", mimeType: "application/pdf", buffer: Buffer.from(bytes) });
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Explanation of Benefits · 12 services/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Services on eob.pdf" }).locator(":scope > li")).toHaveCount(12);
  await expectNoSeriousA11yIssues(page);
  await toQuestions(page);
  await page.getByRole("radio", { name: "A plan from a job, or one I bought myself" }).check();
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Your bill asks for more than your EOB says you owe" })).toBeVisible({ timeout: 30_000 });
  await expectNoSeriousA11yIssues(page);
});

test("state law reaches the results: Minnesota's ban on reporting medical debt", async ({ page }) => {
  await uploadSample(page);
  await toQuestions(page);
  await page.getByLabel("Your ZIP code").fill("55101");
  await expect(page.getByText("That's in Minnesota.")).toBeVisible();
  await page.getByRole("group", { name: "Is it on your credit report?" }).getByRole("radio", { name: "Yes" }).check();
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { level: 3, name: "This medical debt may not belong on your credit report" }) });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText("Minnesota law bans reporting medical debt");
  await expect(card).toContainText("courts will decide");
  await expectNoSeriousA11yIssues(page);
});
