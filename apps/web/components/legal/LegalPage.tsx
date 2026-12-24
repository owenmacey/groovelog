import Link from "next/link";
import { PageShell } from "@/components/layout/PageShell";
import { redesignFonts } from "@/lib/fonts";
import { LEGAL } from "@/lib/legal";

/** Long-form page for the Terms and the Privacy Policy: readable measure, plain headings. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className={`${redesignFonts} landing`}>
      <PageShell maxWidth="sm">
        <article className="pb-16 pt-4">
          <h1 className="font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary sm:text-5xl">{title}</h1>
          <p className="mt-3 font-mono text-xs text-text-secondary">Last updated {LEGAL.updated}</p>
          <p className="mt-6 max-w-[65ch] text-lg leading-relaxed text-text-secondary">{intro}</p>
          <div className="mt-10 max-w-[65ch]">{children}</div>
          <p className="mt-12 border-t border-border-default pt-6 text-sm text-text-secondary">
            See also:{" "}
            {title === "Privacy Policy" ? (
              <Link href="/terms" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
                Terms of Service
              </Link>
            ) : (
              <Link href="/privacy" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
                Privacy Policy
              </Link>
            )}
          </p>
        </article>
      </PageShell>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10 first:mt-0">
      <h2 className="font-display text-2xl font-bold tracking-[-0.01em] text-text-primary">{title}</h2>
      <div className="mt-3 space-y-3 text-base leading-relaxed text-text-secondary [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-text-primary [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

/** "email us at x" when an address is set; otherwise a visible placeholder, never a made-up address. */
export function Contact() {
  if (LEGAL.contactEmail) {
    return (
      <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
        {LEGAL.contactEmail}
      </a>
    );
  }
  return <strong>[contact email to be added]</strong>;
}
