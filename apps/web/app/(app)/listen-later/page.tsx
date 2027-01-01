import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { ListenLaterContent } from "./ListenLaterContent";

export const metadata: Metadata = { title: "Listen later" };

export default function ListenLaterPage() {
  return (
    <PageShell maxWidth="lg">
      <ListenLaterContent />
    </PageShell>
  );
}
