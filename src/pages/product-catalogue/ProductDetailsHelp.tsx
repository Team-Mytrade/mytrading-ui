import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";
import axios from "axios";
import { CheckIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { errorText } from "../../access/accessApi";
import { usePermissions } from "../../access/usePermissions";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import type { PurchaseRecord, SelectOption } from "../Purchase/PurchaseResourcePage";
import { pd } from "./productDetailsWords";

/**
 * In the product form (master.product-helper): what the product still lacks, proposed from the company's own products with a
 * similar name, and the rest by AI when the person asks for it (one AI use). Nothing fills itself in: each value has its own
 * Use, and it is saved with the form like anything typed.
 */

type Field = "CATEGORY" | "UNIT" | "TAX_CODE" | "HS_CODE" | "NAME_ARABIC";
interface Found { field: Field; value: string; label: string; like: string; others: number }
interface Suggestion { field: Field; value: string; label: string; sure: boolean; about: string | null }
interface View { found: Found[]; ai: { ready: boolean } | null }
interface Suggestions { found: Suggestion[]; usedThisMonth: number; monthlyLimit: number | null }
interface Line { field: Field; value: string | number; label: string; why: string; check: boolean }

const FIELDS: Field[] = ["CATEGORY", "NAME_ARABIC", "UNIT", "TAX_CODE", "HS_CODE"];
const FORM_NAME: Record<Field, string> = { CATEGORY: "categoryId", UNIT: "uom", TAX_CODE: "taxCode", HS_CODE: "hsCode", NAME_ARABIC: "nameArabic" };
const fieldLabel = (field: Field): string => {
  switch (field) {
    case "CATEGORY": return t("Category");
    case "UNIT": return t("UOM");
    case "TAX_CODE": return t("Tax Code");
    case "HS_CODE": return t("HS code");
    case "NAME_ARABIC": return t("Name in Arabic");
  }
};
const URL = "/v1/api/common/products/details-help";
const FIRST_UNIT = "PIECES";
/** As many as the server takes. */
const MOST_CATEGORIES = 300;
const MOST_TAX_CODES = 40;

interface Props {
  form: PurchaseRecord;
  setForm: Dispatch<SetStateAction<PurchaseRecord>>;
  /** The product being edited; null for a new one. */
  productId: number | null;
  /** Only those a product may be put in. */
  categories: SelectOption[];
  taxCodes: SelectOption[];
  country: string;
  asksHsCode: boolean;
  asksArabic: boolean;
}

export default function ProductDetailsHelp({ form, setForm, productId, categories, taxCodes, country, asksHsCode, asksArabic }: Props) {
  const { canCreate } = usePermissions();
  const name = String(form.productName ?? "").replace(/\s+/g, " ").trim();
  const brand = String(form.brand ?? "").trim();
  const [found, setFound] = useState<Found[]>([]);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [suggested, setSuggested] = useState<Suggestion[]>([]);
  /** Asked for this name already: not asked, or paid for, again. */
  const [asked, setAsked] = useState<Field[]>([]);
  const [used, setUsed] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [uses, setUses] = useState<{ used: number; limit: number } | null>(null);
  const nameNow = useRef(name);
  nameNow.current = name;
  const askAi = canCreate && aiReady === null;

  // What was found for another name says nothing about this one
  useEffect(() => {
    setSuggested([]);
    setAsked([]);
    setMessage(null);
  }, [name]);

  useEffect(() => {
    if (name.length < 3) {
      setFound([]);
      return;
    }
    let stopped = false;
    const wait = window.setTimeout(async () => {
      try {
        const { data } = await axios.get<View>(URL, { params: { name, brand: brand || undefined, except: productId ?? undefined, withAi: askAi || undefined }, quiet: true } as object);
        if (stopped) return;
        setFound(data.found);
        if (data.ai) setAiReady(data.ai.ready);
      } catch {
        // Only a help: the form works without it
        if (!stopped) setFound([]);
      }
    }, 500);
    return () => { stopped = true; window.clearTimeout(wait); };
  }, [name, brand, productId, askAi]);

  const now = (field: Field) => String(form[FORM_NAME[field]] ?? "");
  const lacks = (field: Field): boolean => {
    switch (field) {
      // A new product starts with this unit; an existing one has the unit its stock is counted in
      case "UNIT": return productId === null && ["", FIRST_UNIT].includes(now(field));
      case "HS_CODE": return asksHsCode && !now(field).trim();
      case "NAME_ARABIC": return asksArabic && !now(field).trim();
      default: return !now(field).trim();
    }
  };

  /** As the form's own list has it; null when the company has no such category or tax code (any more). */
  const known = (field: Field, value: string, label: string): Pick<Line, "value" | "label"> | null => {
    if (field !== "CATEGORY" && field !== "TAX_CODE") return { value, label };
    const option = (field === "CATEGORY" ? categories : taxCodes).find((o) => String(o.value) === value);
    return option ? { value: option.value, label: String(option.label) } : null;
  };

  const lineOf = (field: Field): Line | null => {
    const like = found.find((f) => f.field === field);
    const own = like && known(field, like.value, like.label);
    if (like && own) {
      return { field, ...own, check: false, why: like.others > 0 ? pd("as {name} and {n} more", { name: like.like, n: formatNumber(like.others, 0) }) : pd("as {name}", { name: like.like }) };
    }
    if (field === "TAX_CODE" && taxCodes.length === 1) {
      return { field, value: taxCodes[0].value, label: String(taxCodes[0].label), check: false, why: pd("the only tax code your company has") };
    }
    const ai = suggested.find((s) => s.field === field);
    const its = ai && known(field, ai.value, ai.label);
    if (!ai || !its) return null;
    const why = field === "HS_CODE"
      ? `${ai.about ? pd("AI: {about}.", { about: ai.about }) : pd("Suggested by AI.")} ${pd("Check the code: it decides the duty.")}`
      : ai.sure ? pd("Suggested by AI") : pd("Suggested by AI: check it");
    return { field, ...its, check: !ai.sure, why };
  };

  const all = FIELDS.map((field) => ({ field, line: lineOf(field) }));
  const isUsed = (line: Line) => used[line.field] === String(line.value) && now(line.field) === String(line.value);
  const lines = name.length < 3 ? [] : all.flatMap(({ field, line }) =>
    line && (isUsed(line) || (lacks(field) && now(field) !== String(line.value))) ? [line] : []);
  const open = lines.filter((line) => !isUsed(line) && !line.check);
  const left = all.filter(({ field, line }) => !line && lacks(field) && !asked.includes(field)
    && (field !== "CATEGORY" || categories.length > 0) && (field !== "TAX_CODE" || taxCodes.length > 0)
    // Only a name with a word in Latin letters can be put in Arabic
    && (field !== "NAME_ARABIC" || (/[a-z]{2}/i.test(name) && !/[\u0600-\u06FF]/.test(name)))).map(({ field }) => field);
  const canAsk = canCreate && aiReady === true && left.length > 0 && /\p{L}{2}/u.test(name);

  const use = (taken: Line[]) => {
    setForm((current) => ({ ...current, ...Object.fromEntries(taken.map((line) => [FORM_NAME[line.field], line.value])) }));
    setUsed((current) => ({ ...current, ...Object.fromEntries(taken.map((line) => [line.field, String(line.value)])) }));
  };

  const suggest = async () => {
    const want = left;
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await axios.post<Suggestions>(URL, {
        name, brand, description: String(form.description ?? "").slice(0, 500), service: Boolean(form.serviceItem), country, want,
        categories: want.includes("CATEGORY") ? categories.slice(0, MOST_CATEGORIES).map((o) => ({
          id: o.value, name: o.raw?.parentName ? `${o.raw.parentName} / ${o.label}` : String(o.label),
        })) : [],
        taxCodes: want.includes("TAX_CODE") ? taxCodes.slice(0, MOST_TAX_CODES).map((o) => ({ code: String(o.value), rate: o.raw?.taxRate ?? null, description: o.raw?.description ?? (o.raw ? null : String(o.label)) })) : [],
      }, { quiet: true } as object);
      setUses(data.monthlyLimit ? { used: data.usedThisMonth, limit: data.monthlyLimit } : null);
      // The name was changed while waiting
      if (nameNow.current !== name) return;
      setSuggested((current) => [...current, ...data.found]);
      setAsked((current) => [...current, ...want]);
      const none = want.filter((field) => !data.found.some((s) => s.field === field));
      const same = data.found.some((s) => s.field === "UNIT" && s.value === FIRST_UNIT);
      const said = [none.length > 0 && pd("AI had no suggestion for: {fields}.", { fields: none.map(fieldLabel).join(", ") }), same && pd("The unit PIECES fits.")].filter(Boolean).join(" ");
      setMessage(said ? { text: said } : null);
    } catch (err) {
      if (nameNow.current === name) setMessage({ text: errorText(err, pd("AI couldn't be asked. Try again.")), bad: true });
    } finally {
      setBusy(false);
    }
  };

  if (lines.length === 0 && !canAsk && !busy && !message) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-product-details-help aria-label={pd("Suggested details")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-white">{pd("Suggested details")}</h3>
        {open.length > 1 && (
          <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" onClick={() => use(open)}>
            {pd("Use all {n}", { n: formatNumber(open.length, 0) })}
          </button>
        )}
      </div>
      {lines.length > 0 && (
        <ul className="mt-1">
          {lines.map((line) => (
            <li key={line.field} className="flex items-start gap-3 border-t border-slate-200 py-2 first:border-t-0 dark:border-gray-800" data-suggested={line.field}>
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm text-slate-800 dark:text-white">
                  <span className="text-slate-500 dark:text-gray-400">{fieldLabel(line.field)}: </span>
                  <bdi className="font-medium">{line.label}</bdi>
                </p>
                <p className={`text-xs ${line.check ? "text-amber-700 dark:text-amber-300" : "text-slate-500 dark:text-gray-400"}`}>{line.why}</p>
              </div>
              {isUsed(line) ? (
                <span className="inline-flex h-8 shrink-0 items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300"><CheckIcon className="h-4 w-4" />{pd("Filled in")}</span>
              ) : (
                <button type="button" onClick={() => use([line])} aria-label={pd("Use {value} for {field}", { value: line.label, field: fieldLabel(line.field) })}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
                  {pd("Use")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && <p role={message.bad ? "alert" : "status"} className={`mt-1 text-xs ${message.bad ? "text-rose-700 dark:text-rose-300" : "text-slate-600 dark:text-gray-300"}`}>{message.text}</p>}
      {(canAsk || busy) && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => void suggest()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
            <SparklesIcon className="h-4 w-4" />
            {busy ? pd("Asking AI…") : lines.length > 0 ? pd("Suggest the rest with AI") : pd("Suggest with AI")}
          </button>
          <span className="min-w-0 flex-1 text-xs text-slate-500 dark:text-gray-400">
            {left.length > 0 && `${left.map(fieldLabel).join(", ")}. `}
            {left.includes("CATEGORY") || left.includes("TAX_CODE")
              ? pd("One AI use. The name, brand and description go to the AI, with your lists of categories and tax codes; never prices.")
              : pd("One AI use. Only the name, brand and description go to the AI.")}
          </span>
        </div>
      )}
      {uses && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{pd("AI uses this month: {used} of {limit}.", { used: formatNumber(uses.used, 0), limit: formatNumber(uses.limit, 0) })}</p>}
    </section>
  );
}
