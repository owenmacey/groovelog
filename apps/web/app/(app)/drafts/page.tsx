import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { redesignFonts } from "@/lib/fonts";
import { DraftsContent } from "./DraftsContent";

export const metadata: Metadata = { title: "Drafts" };

export default function DraftsPage() {
  return (
    <div className={`${redesignFonts} landing`}>
      <PageShell maxWidth="md">
        <DraftsContent />
      </PageShell>
    </div>
  );
}
