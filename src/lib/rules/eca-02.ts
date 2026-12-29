/**
 * ECA-02: collection actions while a financial assistance application is
 * pending. A nonprofit hospital must pause them until it decides
 * (26 CFR 1.501(r)-6(c)(8)).
 */
import { isNonprofitHospital } from "./case";
import { hospitalBillsDue } from "./fap";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { makeFinding } from "./util";

export const eca02: Rule = {
  id: "ECA-02",
  version: "1.0.0",
  title: "Collections while an application is pending",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    const a = c.answers;
    if (!isNonprofitHospital(data) || a.assistance !== "pending") return findings;
    if (a.inCollections !== "yes" && a.onCreditReport !== "yes") return findings;
    findings.push(
      makeFinding(
        {
          ruleId: "ECA-02",
          ruleVersion: "1.0.0",
          title: "Collections should pause while you apply for help",
          summary: `You told us you applied for financial assistance and this bill is ${a.onCreditReport === "yes" ? "on your credit report" : "with a collection agency"}.`,
          why: "If you applied during the application window, a nonprofit hospital must pause serious collection actions, like credit reporting or lawsuits, until it decides on your application. Send a letter asking them to hold collections, and keep a copy of your application.",
          confidence: "your_rights",
          confidenceReason: "The pause covers serious actions such as reporting to credit bureaus, suing or selling the debt. It applies to applications made during the application window.",
          evidence: hospitalBillsDue(c).map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "Not counted as savings.",
          sources: [SOURCES.fapCollections, SOURCES.fapApplicationPeriod],
          nextSteps: [{ kind: "letter", template: "hold-collections", label: "Ask them to hold collections" }],
        },
        "pending",
      ),
    );
    return findings;
  },
};
