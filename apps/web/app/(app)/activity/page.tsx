import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { ActivityContent } from "./ActivityContent";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return (
    <PageShell maxWidth="md">
      <ActivityContent />
    </PageShell>
  );
}
