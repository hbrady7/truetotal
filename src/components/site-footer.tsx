import Link from "next/link";
import { FOOTER_NAV } from "@/lib/site";
import { Wordmark } from "./wordmark";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-rule bg-card">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-xs text-sm text-ink-soft">
              A free, private way to check a medical bill. No ads. No account. No tracking cookies.
            </p>
          </div>
          {FOOTER_NAV.map((group) => (
            <nav key={group.heading} aria-label={group.heading}>
              <h2 className="eyebrow">{group.heading}</h2>
              <ul className="mt-3 space-y-1">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex min-h-11 items-center text-ink no-underline hover:text-primary-strong hover:underline"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-10 max-w-3xl border-t border-rule pt-6 text-sm text-ink-soft">
          TrueTotal points out possible billing problems and shares general information about your
          rights. It is not legal or medical advice. We are not a law firm, and we are not part of
          any government agency, hospital or insurance company.
        </p>
      </div>
    </footer>
  );
}
