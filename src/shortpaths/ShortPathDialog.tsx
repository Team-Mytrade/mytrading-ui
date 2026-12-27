// The switch of one short path (Off, Try, On), its limits, and the list of what the rule did (docs/SHORT-PATHS-BY-MODULE.md).
// Each path brings its own words and its Arabic: InvoiceOnDispatch.tsx (S5), AcceptToOrder.tsx (S2).
import { ReactNode, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { CheckIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../components/common/unpopup";
import { ToasterService } from "../Services/ToasterService";
import { companyCurrency, formatDateTime } from "../company/format";
import { language, t } from "../i18n/i18n";
import { apiError, money } from "../pages/Invoice/invoiceShared";
import { ActionButton } from "../pages/Invoice/invoiceUi";
import { askConfirm } from "../Services/dialogs";

const PAGE = 10;

export type Mode = "OFF" | "TRY" | "ON";
export interface ShortPathSettings {
  mode: Mode; maxValue?: number | null; maxPerDay: number; sampleEvery: number; ownerName: string | null; stoppedReason: string | null; currency?: string | null;
}
export interface ShortPathRun {
  id: number; customerName: string | null; amount?: number | null; currency?: string | null; outcome: "WOULD" | "DONE" | "LEFT" | "WAITING";
  reason: string | null; decidedAt: string; toCheck: boolean; checkedBy: string | null;
}
interface Runs<R> { would: number; done: number; left: number; waiting: number; toCheck: number; total: number; rows: R[] }

// The Arabic every path shares (the big dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Off": "إيقاف",
  "Try": "تجربة",
  "On": "تشغيل",
  "Pick one in every … to look at": "اختيار واحدة من كل … للمراجعة",
  "The rule uses the right of {name}, who last switched it.": "تستخدم القاعدة صلاحية {name}، آخر من شغّلها.",
  "It switched itself off:": "أوقفت نفسها:",
  "Save": "حفظ",
  "Saved.": "تم الحفظ.",
  "It could not be saved": "تعذّر الحفظ",
  "It could not be read": "تعذّرت القراءة",
  "What the rule did (counts: last 30 days)": "ما فعلته القاعدة (الأعداد: آخر 30 يومًا)",
  "All": "الكل",
  "Would make": "كانت ستُنشأ",
  "Made": "أُنشئت",
  "Left to a person": "تُركت لشخص",
  "Trying again": "إعادة المحاولة",
  "To look at": "للمراجعة",
  "Nothing here.": "لا شيء هنا.",
  "Looked at": "تمت المراجعة",
  "Looked at by {name}": "راجعها {name}",
  "Previous": "السابق",
  "Next": "التالي",
  // Sales orders (S1, S2)
  "Take the goods from": "تؤخذ البضاعة من",
  "The one warehouse that has everything": "المستودع الوحيد الذي لديه كل شيء",
  "No warehouse has all of it": "لا يوجد مستودع لديه كل البضاعة",
  "Several warehouses have all of it, so someone chooses": "لدى عدة مستودعات كل البضاعة، فيختار شخص",
  "The rule's warehouse doesn't have all of it": "ليست كل البضاعة في مستودع القاعدة",
  "Above the rule's largest order": "أكبر من الحد الأقصى للقاعدة",
  "The customer isn't active, or is blocked or on credit hold": "العميل غير نشط أو محظور أو موقوف ائتمانيًا",
  "Over the customer's available credit": "يتجاوز الائتمان المتاح للعميل",
  "The customer's credit limit is in another currency": "حد ائتمان العميل بعملة أخرى",
  "The order would be for nothing": "ستكون قيمة الأمر صفرًا",
  "Someone took the order over before it was confirmed": "تولّى شخص الأمر قبل تأكيده",
  "Someone deleted the order before it was confirmed": "حذف شخص الأمر قبل تأكيده",
};

/** The words of a path: its own Arabic first, then the shared one, then the app's dictionary. */
export const pathWords = (own: Record<string, string>) => (text: string, vars?: Record<string, string | number>): string => {
  const arabic = language() === "ar" ? own[text] ?? AR[text] : undefined;
  if (!arabic) return t(text, vars);
  return vars ? arabic.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : arabic;
};
export type Words = ReturnType<typeof pathWords>;

const MODES: { id: Mode; label: string }[] = [{ id: "OFF", label: "Off" }, { id: "TRY", label: "Try" }, { id: "ON", label: "On" }];
const OUTCOMES: Record<ShortPathRun["outcome"], { label: string; tone: string }> = {
  WOULD: { label: "Would make", tone: "border-cyan-200 bg-cyan-50 text-cyan-700" },
  DONE: { label: "Made", tone: "border-green-200 bg-green-50 text-green-700" },
  LEFT: { label: "Left to a person", tone: "border-amber-200 bg-amber-50 text-amber-700" },
  WAITING: { label: "Trying again", tone: "border-slate-200 bg-slate-50 text-slate-600" },
};
export const PATH_INPUT = "mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 disabled:bg-slate-50 disabled:text-slate-500";

/** The mark on a document nobody looked at before the rule made it. */
export const RuleMark = ({ label }: { label: string }) => (
  <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-700">{label}</span>
);

/** English texts, shown through the path's words. */
export interface PathTexts {
  title: string; intro: string; modes: Record<Mode, string>;
  /** Left out by a path whose documents have no amount (deliveries). */
  max?: string;
  /** Left out by a path that acts a few times a month at most (payroll runs). */
  perDay?: string;
  always: string; noRight: string; empty: string;
  /** Other words for "Would make" and "Made". */
  outcomes?: Partial<Record<ShortPathRun["outcome"], string>>;
  /** A person approves everything it makes, so nothing is picked to look at afterwards. */
  noSample?: boolean;
  /** Asked before switching on; {amount}: the largest document. */
  confirm: string;
}

export default function ShortPathDialog<S extends ShortPathSettings, R extends ShortPathRun>({ open, canChange, onClose, api, texts, td, onSettings, extra, extraBody, describe, onOpenDocument }: {
  open: boolean; canChange: boolean; onClose: () => void; api: string; texts: PathTexts; td: Words;
  /** Called with the saved settings, for the path's own fields (keep it stable). */
  onSettings: (settings: S) => void;
  extra: (editable: boolean) => ReactNode;
  extraBody: () => Record<string, unknown>;
  /** who: shown in place of the customer's name; null shows nothing. */
  describe: (run: R) => { source: string | null; who?: string | null; document: string | null; notes: (string | null | undefined | false)[] };
  onOpenDocument: (run: R) => void;
}) {
  const [saved, setSaved] = useState<S | null>(null);
  const [form, setForm] = useState({ mode: "OFF" as Mode, maxValue: "", maxPerDay: "50", sampleEvery: "20" });
  const [runs, setRuns] = useState<Runs<R> | null>(null);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);

  const show = useCallback((s: S) => {
    setSaved(s);
    setForm({ mode: s.mode, maxValue: s.maxValue == null ? "" : String(s.maxValue), maxPerDay: String(s.maxPerDay), sampleEvery: String(s.sampleEvery) });
    onSettings(s);
  }, [onSettings]);

  const loadRuns = useCallback(() => {
    const params = { ...(filter === "CHECK" ? { toCheck: true } : filter ? { outcome: filter } : {}), page, size: PAGE };
    return axios.get<Runs<R>>(`${api}/runs`, { params }).then((r) => setRuns(r.data));
  }, [api, filter, page]);

  useEffect(() => {
    if (!open) return;
    axios.get<S>(`${api}/settings`).then((r) => show(r.data))
      .catch((err) => { setSaved(null); ToasterService.error(td("It could not be read"), apiError(err, t("Please try again."))); });
  }, [open, api, show, td]);

  useEffect(() => {
    if (open) loadRuns().catch(() => setRuns(null));
  }, [open, loadRuns]);

  const currency = saved?.currency || companyCurrency();
  const save = async () => {
    if (form.mode === "ON" && saved?.mode !== "ON" && (!texts.max || Number(form.maxValue) > 0)
      && !await askConfirm(td(texts.confirm, { amount: money(form.maxValue, currency) }))) return;
    setBusy(true);
    try {
      const { data } = await axios.put<S>(`${api}/settings`, {
        mode: form.mode, ...(texts.max ? { maxValue: form.maxValue === "" ? null : Number(form.maxValue) } : {}), ...(texts.perDay ? { maxPerDay: Number(form.maxPerDay) } : {}), sampleEvery: Number(form.sampleEvery), ...extraBody(),
      });
      show(data);
      ToasterService.success(td("Saved."));
      loadRuns().catch(() => undefined);
    } catch (err) {
      ToasterService.error(td("It could not be saved"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const checked = async (id: number) => {
    setBusy(true);
    try {
      await axios.post(`${api}/runs/${id}/checked`, {});
      await loadRuns();
    } catch (err) {
      ToasterService.error(td("It could not be saved"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const name = (outcome: ShortPathRun["outcome"]) => texts.outcomes?.[outcome] ?? OUTCOMES[outcome].label;
  const chips: [string, string, number | null][] = [
    ["", "All", null], ["WOULD", name("WOULD"), runs?.would ?? 0], ["DONE", name("DONE"), runs?.done ?? 0], ["LEFT", name("LEFT"), runs?.left ?? 0],
    ["WAITING", name("WAITING"), runs?.waiting ?? 0],
  ];
  if (!texts.noSample) chips.push(["CHECK", "To look at", runs?.toCheck ?? 0]);
  const editable = canChange && saved !== null;

  return (
    <PaginatedPopup isOpen={open} title={td(texts.title)} onClose={onClose} maxWidthClassName="max-w-4xl" content={
      <div className="max-h-[calc(100dvh-10rem)] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        <p className="text-sm text-slate-600">{td(texts.intro)}</p>
        {saved?.stoppedReason && (
          <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"><strong>{td("It switched itself off:")}</strong> {saved.stoppedReason}</p>
        )}
        <div role="radiogroup" aria-label={td(texts.title)} className="grid gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <label key={m.id} className={`flex gap-2 rounded-xl border p-3 text-sm ${editable ? "cursor-pointer" : ""} ${form.mode === m.id ? "border-cyan-500 bg-cyan-50" : "border-slate-200 bg-white"}`}>
              <input type="radio" name="short-path-mode" className="mt-0.5" checked={form.mode === m.id} disabled={!editable} onChange={() => setForm({ ...form, mode: m.id })} />
              <span><span className="font-semibold text-slate-800">{td(m.label)}</span><span className="block text-xs text-slate-600">{td(texts.modes[m.id])}</span></span>
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {texts.max && <label className="text-xs text-slate-600">{td(texts.max, { currency })}
            <input type="number" min={0} step="any" className={PATH_INPUT} value={form.maxValue} disabled={!editable} onChange={(e) => setForm({ ...form, maxValue: e.target.value })} />
          </label>}
          {texts.perDay && <label className="text-xs text-slate-600">{td(texts.perDay)}
            <input type="number" min={1} max={1000} className={PATH_INPUT} value={form.maxPerDay} disabled={!editable} onChange={(e) => setForm({ ...form, maxPerDay: e.target.value })} />
          </label>}
          {!texts.noSample && <label className="text-xs text-slate-600">{td("Pick one in every … to look at")}
            <input type="number" min={1} max={1000} className={PATH_INPUT} value={form.sampleEvery} disabled={!editable} onChange={(e) => setForm({ ...form, sampleEvery: e.target.value })} />
          </label>}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          {extra(editable)}
          {canChange && <ActionButton tone="primary" icon={CheckIcon} label={td("Save")} disabled={busy || !saved} onClick={() => void save()} />}
        </div>
        <p className="text-xs text-slate-500">
          {td(texts.always)}{" "}
          {saved && saved.mode !== "OFF" && saved.ownerName && td("The rule uses the right of {name}, who last switched it.", { name: saved.ownerName })}{" "}
          {!canChange && td(texts.noRight)}
        </p>

        <section className="border-t border-slate-200 pt-4">
          <h4 className="mb-2 text-sm font-semibold text-slate-800">{td("What the rule did (counts: last 30 days)")}</h4>
          <div className="mb-3 flex flex-wrap gap-2">
            {chips.map(([id, label, count]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setFilter(id); setPage(0); }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filter === id ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                {td(label)}{count === null ? "" : ` (${count})`}
              </button>
            ))}
          </div>
          {!runs || runs.rows.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">{td(filter ? "Nothing here." : texts.empty)}</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {runs.rows.map((r) => {
                const about = describe(r);
                const who = about.who === undefined ? r.customerName ?? "—" : about.who;
                const notes = [formatDateTime(r.decidedAt), r.reason && td(r.reason), ...about.notes, r.checkedBy && td("Looked at by {name}", { name: r.checkedBy })];
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${OUTCOMES[r.outcome].tone}`}>{td(name(r.outcome))}</span>
                    <span className="min-w-48 flex-1">
                      <span className="font-medium text-slate-800">{about.source ?? "—"}</span>
                      {who !== null && <span className="text-slate-600"> · {who}</span>}
                      {about.document && (
                        <> · <button type="button" className="font-medium text-cyan-700 hover:underline" onClick={() => onOpenDocument(r)}>{about.document}</button></>
                      )}
                      <span className="block text-xs text-slate-500">{notes.filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="font-medium text-slate-800">{r.amount == null ? "" : money(r.amount, r.currency ?? null)}</span>
                    {r.toCheck && !r.checkedBy && canChange && <ActionButton icon={CheckIcon} label={td("Looked at")} disabled={busy} onClick={() => void checked(r.id)} />}
                  </li>
                );
              })}
            </ul>
          )}
          {runs && runs.total > PAGE && (
            <div className="mt-3 flex items-center justify-end gap-2 text-xs text-slate-600">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-50">{td("Previous")}</button>
              <span>{page + 1} / {Math.ceil(runs.total / PAGE)}</span>
              <button type="button" disabled={(page + 1) * PAGE >= runs.total} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-50">{td("Next")}</button>
            </div>
          )}
        </section>
      </div>
    } />
  );
}