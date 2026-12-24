import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { redesignFonts } from "@/lib/fonts";
import { InviteContent } from "./InviteContent";

export const metadata: Metadata = { title: "Invite friends", robots: { index: false } };

export default function InvitePage() {
  return (
    <div className={`${redesignFonts} landing`}>
      <PageShell maxWidth="sm">
        <InviteContent />
      </PageShell>
    </div>
  );
}
