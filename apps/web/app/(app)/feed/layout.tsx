import { redesignFonts } from "@/lib/fonts";

/** Puts the feed, its loading state and its error page on the redesign fonts. */
export default function FeedLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${redesignFonts} landing`}>{children}</div>;
}
