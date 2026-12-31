/**
 * The home page's signature: a fictional itemized bill, checked line by line,
 * with one line marked by the highlighter the way a careful reader would.
 * Descriptions are our own plain words, never official code descriptors.
 */
const LINES = [
  { code: "99284", what: "Emergency room visit, level 4 of 5", cents: 184_000, flagged: false },
  { code: "85025", what: "Complete blood count", cents: 18_600, flagged: false },
  { code: "80053", what: "Blood chemistry panel", cents: 41_200, flagged: false },
  { code: "85025", what: "Complete blood count", cents: 18_600, flagged: true },
  { code: "96374", what: "IV medicine, first dose", cents: 35_600, flagged: false },
];

const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 text-primary">
      <circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.12" />
      <path d="M6 10.4l2.6 2.6L14.2 7.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 text-money">
      <circle cx="10" cy="10" r="9" fill="#ffd866" />
      <path d="M10 5.2v6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="10" cy="14.4" r="1.3" fill="currentColor" />
    </svg>
  );
}

export function SampleBillFigure() {
  const total = LINES.reduce((sum, line) => sum + line.cents, 0);
  return (
    <figure className="card relative overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-rule-strong/40 px-4 pt-4 pb-3 sm:px-5">
        <div>
          <p className="eyebrow">Sample bill</p>
          <p className="font-semibold">Example Hospital</p>
        </div>
        <p className="font-mono text-sm text-ink-soft tabular">Mar 14</p>
      </div>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          A sample hospital bill with five lines. Four lines look fine. One line is the same blood
          test, on the same day, at the same price, listed twice.
        </caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Result</th>
            <th scope="col">Code</th>
            <th scope="col">Service</th>
            <th scope="col">Charge</th>
          </tr>
        </thead>
        <tbody>
          {LINES.map((line, index) => (
            <tr
              key={index}
              className={line.flagged ? "swipe" : "border-b border-rule last:border-b-0"}
            >
              <td className="w-9 py-2.5 pr-1 pl-4 align-top sm:pl-5">
                {line.flagged ? <FlagIcon /> : <CheckIcon />}
                <span className="sr-only">{line.flagged ? "Worth a closer look" : "Looks fine"}</span>
              </td>
              <td className="py-2.5 pr-3 align-top font-mono text-sm text-ink-soft tabular">{line.code}</td>
              <td className="py-2.5 pr-3 align-top text-sm leading-snug">{line.what}</td>
              <td className="py-2.5 pr-4 text-right align-top font-mono text-sm tabular whitespace-nowrap sm:pr-5">
                {usd(line.cents)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink">
            <td />
            <th scope="row" colSpan={2} className="py-3 pr-3 text-sm font-bold">
              Amount due
            </th>
            <td className="py-3 pr-4 text-right font-mono text-sm font-bold tabular whitespace-nowrap sm:pr-5">
              {usd(total)}
            </td>
          </tr>
        </tfoot>
      </table>
      <figcaption className="border-t border-rule bg-highlight-soft px-4 py-3 text-sm sm:px-5">
        <span className="font-bold">Billed twice?</span> Same test, same day, same price, listed
        twice. Worth asking about: <span className="mark-money tabular">{usd(18_600)}</span>
      </figcaption>
    </figure>
  );
}
