import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { FollowingContent } from "./FollowingContent";

export const metadata: Metadata = { title: "People you follow" };

export default function FollowingPage() {
  return (
    <PageShell maxWidth="md">
      <FollowingContent />
    </PageShell>
  );
}
