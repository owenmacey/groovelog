import { redesignFonts } from "@/lib/fonts";

/** Puts the entry page, its loading state and its error page on the redesign fonts. */
export default function EntryLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${redesignFonts} landing`}>{children}</div>;
}
