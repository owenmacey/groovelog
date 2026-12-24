export type SaveStatus = "idle" | "saving" | "saved" | "error";

const LABELS: Record<SaveStatus, string> = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved" };

export function AutoSaveIndicator({ status }: { status: SaveStatus }) {
  return (
    <span role="status" className={status === "error" ? "text-sm text-error" : "text-sm text-text-secondary"}>
      {LABELS[status]}
    </span>
  );
}
