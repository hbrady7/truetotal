import { formatLongDate } from "@/lib/dates";
import type { Citation } from "@/lib/states/schema";

/** The official sources behind a statement, each with the date we checked it. */
export function Citations({ items, label = "Sources" }: { items: Citation[]; label?: string }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3 rounded-md bg-paper px-4 py-3 text-sm" data-citations>
      <p className="font-semibold">{label}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {items.map((c) => (
          <li key={`${c.url}-${c.title}`}>
            <a href={c.url} rel="noreferrer" className="text-primary underline [overflow-wrap:anywhere]">
              {c.title}
            </a>{" "}
            <span className="text-ink-soft">(checked {formatLongDate(c.checked)})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
