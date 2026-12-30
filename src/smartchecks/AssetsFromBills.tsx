import { useState } from "react";
import { formatDate, formatMoney } from "../company/format";
import { FoldBox, Group, Name, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

export interface AssetSuggestion {
  billId: number; billNumber: string; vendor: string | null; date: string; text: string | null; word: string | null; name: string; category: string;
  cost: number; salvageValue: number; usefulLifeMonths: number; depreciationMethod: string; annualRate: number | null; depreciationStart: string;
  costCentreId: number | null; lifeFrom: "OWN" | "INDIA" | "USUAL"; units: number; closed: boolean; small: boolean;
}
interface View { on: boolean; suggestions: AssetSuggestion[]; more: number }

const ltr = (v: string) => `\u2066${v}\u2069`;
const HIDDEN = "assets-from-bills-hidden";
const key = (s: AssetSuggestion) => `${s.billId}:${s.billNumber}`;
const readHidden = (): string[] => {
  try {
    const value = JSON.parse(localStorage.getItem(HIDDEN) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

/**
 * Smart check assets.from-bill: bills that bought an asset which isn't in the register. `use` opens the asset form filled
 * in (absent for people who can't add assets); `version` changes after a save, so that a registered bill leaves the list.
 */
export default function AssetsFromBills({ version, use }: { version: number; use?: (s: AssetSuggestion) => void }) {
  const view = useCheck<View>(`/v1/api/invoice/fixed-assets/from-bills?v=${version}`);
  const [hidden, setHidden] = useState(readHidden);
  if (!view?.on || !view.suggestions.length) return null;
  const store = (next: string[]) => {
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN, JSON.stringify(next.slice(-500)));
    } catch { /* hidden until the page is left */ }
  };
  const shown = view.suggestions.filter((s) => !hidden.includes(key(s)));
  const away = view.suggestions.length - shown.length;
  const m = (v: number) => ltr(formatMoney(v));
  const life = (s: AssetSuggestion) => {
    const months = ltr(String(s.usefulLifeMonths));
    if (s.lifeFrom === "OWN") return st("{n} months, as for your other assets like it", { n: months });
    return s.lifeFrom === "INDIA" ? st("{n} months, the life in Schedule II of the Companies Act", { n: months })
      : st("{n} months, a usual life: check it with your accountant", { n: months });
  };

  return (
    <FoldBox name="assets-from-bills" title={st("Bills that look like assets")}
      summary={shown.length ? st("Bills in purchases and expenses: {n}, {amount}", { n: `${shown.length + view.more}`, amount: m(shown.reduce((sum, s) => sum + Number(s.cost), 0)) + (view.more ? "+" : "") })
        : st("All hidden on this device")}>
      <Group items={shown.map((s) => ({
        key: s.billId,
        node: (
          <div className="flex flex-wrap items-start justify-between gap-2" data-asset-bill={s.billNumber}>
            <div className="min-w-0 space-y-0.5">
              <div><Name>{s.name}</Name> · {m(s.cost)}</div>
              <div><bdi>{s.billNumber}</bdi>{s.vendor && <> · <bdi>{s.vendor}</bdi></>} · {formatDate(s.date)}</div>
              <div><bdi>{s.category}</bdi> · {life(s)}</div>
              <div className={NOTE}>{s.word ? <>{st("The bill says")}: <bdi>{s.word}</bdi></> : st("Most of this vendor's bills were assets.")}</div>
              {s.units > 1 && <div className={WARN}>{st("The bill is for {n}: register them one by one if they may be sold or replaced separately.", { n: s.units })}</div>}
              {s.closed && <div className={WARN}>{st("The bill's month is closed, so use an acquisition date in an open month.")}</div>}
              {s.small && <div className={NOTE}>{st("It costs less than any asset registered from a bill so far.")}</div>}
            </div>
            <div className="flex shrink-0 gap-3">
              {use && <button type="button" className="text-xs font-medium text-cyan-700 underline dark:text-cyan-400" onClick={() => use(s)}>{st("Fill in the form")}</button>}
              <button type="button" className="text-xs text-slate-500 underline dark:text-gray-400" onClick={() => store([...hidden, key(s)])}>{st("Not an asset")}</button>
            </div>
          </div>
        ),
      }))} />
      <p className={`mt-2 ${NOTE}`}>
        {st("From the words on bills of the last 12 months. Nothing is registered until you save the form.")}
        {view.more > 0 && <> {st("{n} more, smaller ones, show as these are dealt with.", { n: view.more })}</>}
        {away > 0 && <> {st("{n} hidden on this device.", { n: away })} <button type="button" className="underline" onClick={() => store([])}>{st("Show them again")}</button></>}
      </p>
    </FoldBox>
  );
}
