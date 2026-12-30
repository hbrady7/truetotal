import Link from "next/link";
import type { ReactNode } from "react";

/** Renders the guides' small inline syntax: **bold** and [links](/path or https://…). No HTML is ever injected. */
export function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={key++}>{m[1]}</strong>);
    else {
      const href = m[3]!;
      out.push(
        href.startsWith("/") ? (
          <Link key={key++} href={href}>
            {m[2]}
          </Link>
        ) : (
          <a key={key++} href={href} rel="noreferrer">
            {m[2]}
          </a>
        ),
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
