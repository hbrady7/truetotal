import Link from "next/link";

/** Placeholder for a part of the site that a later milestone builds. */
export function BeingBuilt({ what }: { what: string }) {
  return (
    <div className="card max-w-2xl p-6">
      <h2 className="text-xl font-bold">This part is being built</h2>
      <p className="mt-2 text-ink-soft">{what}</p>
      <p className="mt-4">
        <Link href="/">Back to the home page</Link>
      </p>
    </div>
  );
}
