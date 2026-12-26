import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { DraftsContent } from "./DraftsContent";

export const metadata: Metadata = { title: "Drafts" };

export default function DraftsPage() {
  return (
    <PageShell maxWidth="md">
      <DraftsContent />
    </PageShell>
  );
}
