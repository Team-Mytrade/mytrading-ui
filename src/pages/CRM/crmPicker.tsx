import { useMemo, useState } from "react";
import { t } from "../../i18n/i18n";
import { useTextMatch } from "../../names/arabicNames";

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

/** Tick the ones that belong, found by typing; the ticked ones come first. Newly ticked ones are added at the end. */
export function CrmPicker<T extends string | number>({ label, options, picked, onChange }: {
  label: string; options: { id: T; name: string }[]; picked: T[]; onChange: (ids: T[]) => void;
}) {
  const [search, setSearch] = useState("");
  const matches = useTextMatch(search);
  const shown = useMemo(() => {
    return options
      .filter((o) => matches(o.name))
      .sort((a, b) => Number(picked.includes(b.id)) - Number(picked.includes(a.id)))
      .slice(0, 50);
  }, [options, picked, matches]);
  return (
    <div data-picker={label}>
      <span className={LABEL}>{t(label)}{picked.length > 0 ? ` (${picked.length})` : ""}</span>
      <input className={INPUT} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search")} aria-label={`${t("Search")} ${t(label)}`} />
      <ul className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-gray-200 p-1 dark:border-gray-700">
        {shown.map((option) => (
          <li key={option.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-gray-700 hover:bg-slate-50 dark:text-gray-200 dark:hover:bg-white/5">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={picked.includes(option.id)}
                onChange={(e) => onChange(e.target.checked ? [...picked, option.id] : picked.filter((id) => id !== option.id))} />
              {option.name}
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-1 text-xs text-gray-400">{t("Nothing found")}</li>}
      </ul>
    </div>
  );
}