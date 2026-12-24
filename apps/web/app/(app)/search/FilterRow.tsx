import { cn } from "@/lib/utils";

/** A row of choices: scrolls sideways on phones, wraps on wider screens. */
export function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

export function FilterButton({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-10 shrink-0 whitespace-nowrap rounded-sm border px-3.5 text-sm font-medium transition-colors sm:h-9",
        selected
          ? "border-text-primary bg-text-primary text-text-inverse"
          : "border-border-default text-text-secondary hover:border-border-strong hover:text-text-primary"
      )}
    >
      {children}
    </button>
  );
}
