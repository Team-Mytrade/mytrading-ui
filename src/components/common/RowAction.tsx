import type { ComponentType, MouseEvent } from "react";

const TONE = {
  plain: "text-slate-400 hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400",
  next: "text-cyan-600 hover:bg-cyan-50 hover:text-cyan-700 dark:text-cyan-400 dark:hover:bg-cyan-950/40",
  good: "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-950/40",
  bad: "text-red-500 hover:bg-red-50 hover:text-red-600 dark:text-red-400 dark:hover:bg-red-950/40",
};

/**
 * An action in a table row: an icon only, with its words as the tooltip (and for screen readers). Every row action in the
 * app looks like this; no text buttons in rows. label and hint come translated. "good" and "bad" are for decisions
 * (approve, reject), "next" for the step a row waits for.
 */
export function RowAction({ icon: Icon, label, hint, tone = "plain", disabled, onClick }: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  /** More about it, after the label in the tooltip. */
  hint?: string;
  tone?: keyof typeof TONE;
  disabled?: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" disabled={disabled} title={hint ? `${label}: ${hint}` : label} aria-label={label}
      onClick={(event) => { event.stopPropagation(); onClick(event); }}
      className={`rounded-lg p-1.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${TONE[tone]}`}>
      <Icon className="h-4 w-4" />
    </button>
  );
}
