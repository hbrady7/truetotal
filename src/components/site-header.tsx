import Link from "next/link";
import { PRIMARY_NAV } from "@/lib/site";
import { MobileNav } from "./mobile-nav";
import { Wordmark } from "./wordmark";

export function SiteHeader() {
  return (
    <header className="relative border-b border-rule bg-paper">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="rounded-sm no-underline" aria-label="TrueTotal home">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {PRIMARY_NAV.filter((item) => item.href !== "/check").map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center rounded-md px-3 font-semibold text-ink no-underline hover:bg-primary-faint hover:text-primary-strong"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/check" prefetch={false} className="btn btn-primary hidden sm:inline-flex">
            Check my bill
          </Link>
          <MobileNav links={PRIMARY_NAV} />
        </div>
      </div>
    </header>
  );
}
