// FIN-8: the one-off mark as a badge, a checkbox on forms and a button in lists.
import { FlagIcon } from "@heroicons/react/24/outline";
import { FlagIcon as FlagSolid } from "@heroicons/react/24/solid";
import { t } from "../../i18n/i18n";

export const OneOffBadge = () => (
  <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">{t("One-off")}</span>
);

export const OneOffField = ({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) => (
  <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-gray-300">
    <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>
      <span className="font-medium text-slate-700 dark:text-gray-200">{t("One-off item")}</span>
      <span className="block">{t("A large repair, a settlement, a fine: the profit can be shown with and without it. No amount changes.")}</span>
    </span>
  </label>
);

export const OneOffButton = ({ marked, onClick, disabled }: { marked: boolean; onClick: () => void; disabled?: boolean }) => {
  const Icon = marked ? FlagSolid : FlagIcon;
  const label = t(marked ? "Take the one-off mark off" : "Mark as one-off");
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={marked}
      className={`rounded-lg p-1.5 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-40 ${marked ? "text-violet-700" : "text-slate-400"}`}>
      <Icon className="h-4 w-4" />
    </button>
  );
};
