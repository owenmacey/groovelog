import { redesignFonts } from "@/lib/fonts";

/** Puts the profile, its loading state and its error page on the redesign fonts. */
export default function UserLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${redesignFonts} landing`}>{children}</div>;
}
