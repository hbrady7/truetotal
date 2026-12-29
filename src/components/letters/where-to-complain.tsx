import type { RuleData } from "@/lib/rules/types";

const HELP_DESK = "1-800-985-3059";

/** The No Surprises Help Desk and, when we know the state, its insurance department and attorney general. */
export function WhereToComplain({ state }: { state: RuleData["state"] }) {
  const contacts = state?.data?.complaints;
  const offices = contacts ? [contacts.insuranceDepartment, contacts.attorneyGeneral] : [];
  return (
    <ul className="space-y-4">
      <li className="card p-5">
        <p className="font-bold">No Surprises Help Desk (federal)</p>
        <p className="mt-1 text-ink-soft">For surprise out-of-network bills, air ambulance bills and Good Faith Estimate problems.</p>
        <p className="mt-2">
          Call <a href={`tel:${HELP_DESK.replace(/-/g, "")}`}>{HELP_DESK}</a> or visit{" "}
          <a href="https://www.cms.gov/initiatives/your-patient-rights/medical-bill-rights" target="_blank" rel="noreferrer">
            CMS medical bill rights
          </a>
          .
        </p>
      </li>
      {offices.map((office) => (
        <li key={office.url} className="card p-5">
          <p className="font-bold">{office.name}</p>
          <p className="mt-1 text-ink-soft">
            {office === contacts?.insuranceDepartment
              ? "For problems with a state-regulated health plan, like a denied claim or a surprise bill."
              : "For unfair billing or collection practices."}
          </p>
          <p className="mt-2">
            <a href={office.url} target="_blank" rel="noreferrer">
              Their complaint page
            </a>
            {office.phone ? (
              <>
                {" "}
                or call <a href={`tel:${office.phone.replace(/[^\d+]/g, "")}`}>{office.phone}</a>
              </>
            ) : null}
          </p>
          {office.confirmed === false ? <p className="mt-2 text-sm text-ink-soft">We couldn&apos;t open this page to check it. If the link doesn&apos;t work, search for the office&apos;s name.</p> : null}
        </li>
      ))}
      {!contacts ? (
        <li className="text-ink-soft">Add your ZIP code in the questions to see your state&apos;s insurance department and attorney general.</li>
      ) : null}
    </ul>
  );
}
