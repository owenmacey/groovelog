import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { redesignFonts } from "@/lib/fonts";
import { ActivityContent } from "./ActivityContent";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return (
    <div className={`${redesignFonts} landing`}>
      <PageShell maxWidth="md">
        <ActivityContent />
      </PageShell>
    </div>
  );
}
