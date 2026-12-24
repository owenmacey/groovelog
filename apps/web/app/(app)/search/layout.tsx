import { redesignFonts } from "@/lib/fonts";

/** Puts the browse and search page, its loading state and its error page on the redesign fonts. */
export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${redesignFonts} landing`}>{children}</div>;
}
