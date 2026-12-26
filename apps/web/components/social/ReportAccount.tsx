"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportReason } from "@groovelog/validators";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { useDialog } from "@/lib/use-dialog";

/** "Report" on someone's profile. It goes to the owner's Reports page; the person isn't told. */
export function ReportAccountButton({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Report ${name}’s account`}
        className="inline-flex h-9 items-center rounded-sm px-2 text-sm text-text-secondary underline-offset-4 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
      >
        Report
      </button>
      {open && <ReportDialog userId={userId} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function ReportDialog({ userId, name, onClose }: { userId: string; name: string; onClose: () => void }) {
  const panelRef = useDialog(onClose);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const report = trpc.user.report.useMutation({
    onSuccess: () => {
      toast.success("Thanks. Your report has been sent.");
      onClose();
    },
  });
  const ready = reason !== null && (reason !== "other" || note.trim() !== "");

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="sheet-backdrop absolute inset-0 cursor-default bg-[rgba(13,12,10,0.8)]" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-panel relative max-h-[90dvh] w-full overflow-y-auto border border-border-default bg-bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 focus:outline-none sm:max-w-[28rem]"
      >
        <div className="-mr-2 flex items-center justify-between gap-4">
          <h2 id="report-title" className="min-w-0 break-words font-display text-xl font-bold tracking-[-0.01em] text-text-primary">
            Report {name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <p className="mt-1 text-sm text-text-secondary">Only the person who runs Groovelog sees this. {name} won’t be told.</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reason && ready) report.mutate({ userId, reason, note: note.trim() || undefined });
          }}
        >
          <fieldset className="mt-4">
            <legend className="sr-only">What’s wrong?</legend>
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map((key) => (
              <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-text-primary">
                <input type="radio" name="reason" checked={reason === key} onChange={() => setReason(key)} className="h-4 w-4 shrink-0 accent-[var(--accent-gold)]" />
                {REPORT_REASONS[key]}
              </label>
            ))}
          </fieldset>
          <label className="mt-3 flex flex-col gap-2">
            <span className="text-[15px] font-semibold text-text-primary">
              Anything else? <span className="font-normal text-text-secondary">{reason === "other" ? "tell us what’s wrong" : "if it helps"}</span>
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={REPORT_NOTE_MAX}
              rows={3}
              className="w-full resize-y rounded-sm border border-border-default bg-bg-elevated px-3 py-2.5 text-[16px] leading-relaxed text-text-primary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold sm:text-[15px]"
            />
          </label>
          {report.error && (
            <p role="alert" className="mt-3 text-sm text-error">
              {report.error.data && report.error.data.code !== "INTERNAL_SERVER_ERROR" ? report.error.message : "That report didn’t send. Try again in a minute."}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" className="h-11 rounded-sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="h-11 rounded-sm px-6 font-semibold" disabled={!ready} loading={report.isPending}>
              Send report
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
