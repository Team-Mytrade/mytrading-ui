import { useNavigate } from "react-router-dom";
import { t } from "../../../i18n/i18n";
import type { PurchaseRecord, StatusActionField } from "./types";

// The app's base path ("/myTrading/"), so "Open in new tab" works
const APP_BASE = String(import.meta.env.BASE_URL || "/").replace(/\/$/, "");

const TONES: Array<{ values: string[]; className: string }> = [
  {
    values: ["active", "approved"],
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 focus:border-emerald-300 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  {
    values: ["inactive", "rejected"],
    className: "border-rose-200 bg-rose-50 text-red-600 focus:border-rose-300 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300",
  },
  {
    values: ["pending"],
    className: "border-amber-200 bg-amber-50 text-amber-700 focus:border-amber-300 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
];
const PLAIN_TONE = "border-slate-200 bg-slate-50 text-slate-700 focus:border-cyan-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
const toneOf = (value: string) => TONES.find((tone) => tone.values.includes(value.toLowerCase()))?.className ?? PLAIN_TONE;

const BUTTON_TONES = {
  success: "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700",
  danger: "border-red-300 bg-white text-red-600 hover:bg-red-50 dark:border-red-800 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-950/40",
};

export const StatusPill = ({ active }: { active: boolean }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>
    {t(active ? "Active" : "Inactive")}
  </span>
);

export const RecordLink = ({ to, title, text }: { to: string; title: string; text: string | number }) => {
  const navigate = useNavigate();
  return (
    <a
      href={`${APP_BASE}${to}`}
      title={title}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        navigate(to);
      }}
      className="block max-w-[220px] truncate text-sm text-gray-700 transition-colors hover:text-cyan-700 hover:underline focus:outline-none focus-visible:underline dark:text-gray-300 dark:hover:text-cyan-300"
    >
      {text}
    </a>
  );
};

export const ActiveSelect = ({ active, disabled, onChange }: { active: boolean; disabled: boolean; onChange: (active: boolean) => void }) => (
  <select
    value={active ? "ACTIVE" : "INACTIVE"}
    aria-label={t("Status")}
    disabled={disabled}
    onChange={(event) => onChange(event.target.value === "ACTIVE")}
    className={`w-24 rounded-xl border px-2.5 py-2 text-xs font-normal outline-none transition focus:ring-2 focus:ring-cyan-100 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-cyan-900 ${toneOf(active ? "active" : "inactive")}`}
  >
    <option value="ACTIVE">{t("Active")}</option>
    <option value="INACTIVE">{t("Inactive")}</option>
  </select>
);

type StatusActionsProps = {
  field: StatusActionField;
  row: PurchaseRecord;
  value: string;
  allowed: boolean;
  busy: boolean;
  onChoose: (button: StatusActionField["buttons"][number]) => void;
};

export const StatusActions = ({ field, row, value, allowed, busy, onChoose }: StatusActionsProps) => {
  const locked = field.canChangeRow ? !field.canChangeRow(row) : false;
  const label = field.options.find((option) => String(option.value) === value)?.label ?? value;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span
        title={locked && field.lockedTitle ? t(field.lockedTitle) : undefined}
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneOf(value)}`}
      >
        {t(label)}
      </span>
      {allowed && !locked && (
        <span className="flex gap-1">
          {field.buttons.filter((button) => button.value !== value).map((button) => (
            <button
              key={button.value}
              type="button"
              disabled={busy}
              onClick={(event) => {
                event.stopPropagation();
                onChoose(button);
              }}
              className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${BUTTON_TONES[button.tone]}`}
            >
              {t(button.label)}
            </button>
          ))}
        </span>
      )}
    </div>
  );
};
