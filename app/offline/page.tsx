import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "You're offline",
  description: "TrueTotal is offline. The bill checker still works on this device.",
};

export default function OfflinePage() {
  return (
    <PageShell
      title="You're offline"
      lede="This page isn't saved on your device yet. The bill checker still works without internet, reading on your device."
    >
      <p>
        <Link href="/check" className="btn btn-primary no-underline">
          Open the bill checker
        </Link>
      </p>
      <p>When you&apos;re back online, every page will work again.</p>
    </PageShell>
  );
}
