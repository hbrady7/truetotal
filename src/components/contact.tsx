import { SITE } from "@/lib/site";

/** How to reach the person who runs the site. Issues on GitHub are public, so it says what not to share. */
export function ContactLine({ withName = true }: { withName?: boolean }) {
  return (
    <>
      {withName ? `TrueTotal is run by ${SITE.operator.name}. ` : null}To reach us,{" "}
      <a href={SITE.operator.contactUrl} rel="noreferrer">
        open an issue on GitHub
      </a>
      . Issues are public, so don&apos;t include anything from your bill, your name, or anything about your health.
    </>
  );
}
