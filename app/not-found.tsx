import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export default function NotFound() {
  return (
    <PageShell title="We couldn't find that page" lede="The link may be old, or the address may have a typo.">
      <p>
        <Link href="/">Go to the home page</Link> or <Link href="/check">check a bill</Link>.
      </p>
    </PageShell>
  );
}
