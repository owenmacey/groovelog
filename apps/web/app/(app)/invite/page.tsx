import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { InviteContent } from "./InviteContent";

export const metadata: Metadata = { title: "Invite friends", robots: { index: false } };

export default function InvitePage() {
  return (
    <PageShell maxWidth="sm">
      <InviteContent />
    </PageShell>
  );
}
