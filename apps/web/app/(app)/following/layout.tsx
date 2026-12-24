import { redesignFonts } from "@/lib/fonts";

/** Puts the list of people you follow on the redesign fonts. */
export default function FollowingLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${redesignFonts} landing`}>{children}</div>;
}
