/**
 * FAP-02: the window to apply for financial assistance at a nonprofit hospital.
 * It runs at least 240 days from the first bill after discharge (26 CFR
 * 1.501(r)-1(b)(3)), and applying pauses serious collection actions
 * (26 CFR 1.501(r)-6(c)(8)). For a hospital bill where we don't know the
 * hospital, a gentler note suggests asking about help.
 */
import { addDays, formatLongDate } from "@/lib/dates";
import { firstBill, isNonprofitHospital } from "./case";
import { FAP_STEPS, hospitalBillsDue } from "./fap";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { makeFinding } from "./util";

export const FAP_WINDOW_DAYS = 240;

export const fap02: Rule = {
  id: "FAP-02",
  version: "1.0.0",
  title: "Financial assistance application window",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    const bills = hospitalBillsDue(c);
    if (bills.length === 0) return findings;
    const evidence = bills.map((b) => ({ docId: b.id, lineIds: [] }));
    if (!isNonprofitHospital(data)) {
      if (data.hospital) return findings;
      findings.push(
        makeFinding(
          {
            ruleId: "FAP-02",
            ruleVersion: "1.0.0",
            title: "Ask the hospital about financial assistance",
            summary: "Many hospitals offer free or lower-cost care to people who can't afford their bills. Nonprofit hospitals must have a written financial assistance policy.",
            why: "If this is a nonprofit hospital, you have at least 240 days from the first bill after you left the hospital to apply, and applying pauses serious collection actions like credit reporting or lawsuits. Choose the hospital in the questions to see if it's nonprofit.",
            confidence: "good_to_know",
            confidenceReason: "We don't know yet which hospital sent this bill.",
            evidence,
            impactExplanation: "Not counted as savings.",
            sources: [SOURCES.fapPolicy, SOURCES.fapApplicationPeriod, SOURCES.fapCollections],
            nextSteps: FAP_STEPS,
          },
          "ask",
        ),
      );
      return findings;
    }
    const first = firstBill(c);
    const deadline = first ? addDays(first.date, FAP_WINDOW_DAYS) : undefined;
    findings.push(
      makeFinding(
        {
          ruleId: "FAP-02",
          ruleVersion: "1.0.0",
          dataVersions: [`hospitals ${data.versions.hospitals ?? ""}`.trim()],
          title: "You have at least 240 days to apply for financial help",
          summary: `Medicare's hospital list shows ${data.hospital!.name} as a nonprofit hospital. Nonprofit hospitals must accept applications for financial help for at least 240 days after the first bill they send after your care.${
            deadline ? ` Based on ${first!.fromAnswer ? "the date you got your first bill" : "the date on this bill"}, apply by ${formatLongDate(deadline)}.` : ""
          }`,
          why: "If you apply in this window, the hospital must pause serious collection actions, like reporting you to credit bureaus or suing, until it decides.",
          confidence: "your_rights",
          confidenceReason: first?.fromAnswer
            ? "The rule applies to nonprofit hospitals that are tax-exempt charities, which is most hospitals listed as nonprofit."
            : "We used the date on this bill. If you got an earlier bill, the window started then, but it's always at least 240 days.",
          evidence,
          impactExplanation: "Not counted as savings.",
          sources: [SOURCES.fapApplicationPeriod, SOURCES.fapCollections, SOURCES.hospitalGeneralInfo],
          nextSteps: FAP_STEPS,
          deadline: deadline
            ? { date: deadline, label: "Apply for financial assistance by", basis: "At least 240 days from the first bill after discharge (26 CFR 1.501(r)-1(b)(3))." }
            : undefined,
        },
        "window",
      ),
    );
    return findings;
  },
};
