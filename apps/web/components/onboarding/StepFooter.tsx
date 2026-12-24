"use client";

import { Button } from "@/components/ui/Button";

/** Sticky bar at the foot of each choice step: what you've picked so far, and the way on. */
export function StepFooter({
  children,
  onBack,
  onSkip,
  continueLabel,
  canContinue,
  loading,
  onContinue,
}: {
  children: React.ReactNode;
  onBack?: () => void;
  onSkip?: () => void;
  continueLabel: string;
  canContinue: boolean;
  loading?: boolean;
  onContinue: () => void;
}) {
  const link =
    "rounded-sm text-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold disabled:opacity-60";
  return (
    <div className="sticky bottom-0 z-30 border-t border-border-default bg-bg-base">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3.5 sm:px-8">
        <div className="min-w-0 flex-1" aria-live="polite">
          {children}
        </div>
        <div className="flex items-center gap-5">
          {onBack && (
            <button type="button" onClick={onBack} disabled={loading} className={link}>
              Back
            </button>
          )}
          {onSkip && (
            <button type="button" onClick={onSkip} disabled={loading} className={link}>
              Skip
            </button>
          )}
          <Button size="lg" className="rounded-sm" onClick={onContinue} disabled={!canContinue} loading={loading}>
            {continueLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
