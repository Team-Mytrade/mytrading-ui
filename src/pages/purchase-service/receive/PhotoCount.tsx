// Smart check inventory.photo-receiving: goods received counted from a photo by AI and put to the order's lines. The person
// corrects the count beside the photo and adds it to the receipt; nothing is saved here and the photo isn't kept
// (purchase-service ReceivingPhotoService).
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { CameraIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { formatNumber } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";
import { usePwa } from "../../../pwa/pwa";
import { useCheck } from "../../../smartchecks/SmartCheckPanels";
import { apiError } from "../../../utils/apiError";
import { smallerPhoto } from "../../product-catalogue/smallerPhoto";
import { canUse, CountLine, CountRow, notSeen, over, rowsOf, Seen, totals, withLine, withQuantity } from "./photoCountRules";

const URL_COUNT = "/v1/api/purchase/grns/photo-count";
/** The most the AI looks at; larger is only slower to send. */
const LONGEST_SIDE = 2576;
const MOST_NAMED = 5;

const AR: Record<string, string> = {
  "Count from a photo": "العدّ من صورة",
  "AI counts the cartons it can see and puts them to the lines of this order. You check every number before it goes on the receipt.":
    "يعدّ الذكاء الاصطناعي الكراتين الظاهرة ويضعها على بنود هذا الطلب. تراجع كل رقم قبل إضافته إلى الإيصال.",
  "Take a photo": "التقط صورة",
  "Choose a photo": "اختر صورة",
  "Take another photo": "التقط صورة أخرى",
  "Choose another photo": "اختر صورة أخرى",
  "Photograph each stack once, from the side with the labels. Goods on two photos are counted twice.": "صوّر كل كومة مرة واحدة من جهة الملصقات. ما يظهر في صورتين يُعدّ مرتين.",
  "One AI use for each photo. The photo and the names of the products on this order go to Anthropic's AI; MyTrade doesn't keep the photo.":
    "استخدام واحد للذكاء الاصطناعي لكل صورة. تُرسل الصورة وأسماء منتجات هذا الطلب إلى الذكاء الاصطناعي من Anthropic، ولا يحتفظ MyTrade بالصورة.",
  "Count the goods": "عدّ البضاعة",
  "Counting…": "جارٍ العدّ…",
  "The photo of the goods": "صورة البضاعة",
  "The photo couldn't be read; choose a JPG, PNG or WebP photo": "تعذّرت قراءة الصورة؛ اختر صورة JPG أو PNG أو WebP",
  "The photo couldn't be counted; try again, or count by hand": "تعذّر العدّ من الصورة؛ حاول مرة أخرى أو عدّ يدويًا",
  "No goods could be made out. Try a sharper photo, closer to the stack.": "لم تتضح أي بضاعة. جرّب صورة أوضح وأقرب إلى الكومة.",
  "The photo is hard to read, so the count may be wrong. Take a sharper one or count by hand.": "الصورة غير واضحة، وقد يكون العدّ خاطئًا. التقط صورة أوضح أو عدّ يدويًا.",
  "Counted by AI, which can miscount. Check each number against the goods.": "عدّه الذكاء الاصطناعي وقد يخطئ. راجع كل رقم على البضاعة نفسها.",
  "{n} carton(s) seen": "كراتين ظاهرة: {n}",
  "{n} bag(s) seen": "أكياس ظاهرة: {n}",
  "{n} drum(s) seen": "براميل ظاهرة: {n}",
  "{n} piece(s) seen": "قطع ظاهرة: {n}",
  "{n} seen": "ظاهر: {n}",
  "{n} in each": "{n} في كل واحد",
  "Product on the order": "المنتج في الطلب",
  "Not on this order": "ليس في هذا الطلب",
  "Quantity": "الكمية",
  "Quantity in {unit}": "الكمية بوحدة {unit}",
  "Add this to the receipt": "أضِف هذا إلى الإيصال",
  "The print doesn't name the product: check which one it is, then tick it.": "المطبوع لا يذكر المنتج: تحقق أيها هو ثم ضع علامة.",
  "The photo doesn't say how many {unit} this is: type the quantity.": "لا توضح الصورة كم يساوي هذا بوحدة {unit}: اكتب الكمية.",
  "More may stand behind or below: count those too.": "قد يوجد المزيد خلفها أو أسفلها: عدّه أيضًا.",
  "Looks damaged: {n}. Look at them, and enter what you refuse as rejected.": "يبدو التلف على {n}: افحصها وأدخل ما ترفضه ككمية مرفوضة.",
  "{name}: only {n} {unit} still to come, with what is already entered.": "{name}: المتبقي {n} {unit} فقط بعد ما أُدخل.",
  "On the order but not on the photo: {names}": "في الطلب وليس في الصورة: {names}",
  "Add {n} line(s) to the receipt": "أضِف إلى الإيصال (البنود: {n})",
  "Added to the receipt. Check the quantities below, then save it as usual.": "أُضيفت إلى الإيصال. راجع الكميات أدناه ثم احفظه كالمعتاد.",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "This month's AI uses are used up.": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "Your plan doesn't include AI features.": "لا تشمل باقتك ميزات الذكاء الاصطناعي.",
  "AI features are off for your company. An administrator can turn them on in Company Settings.": "ميزات الذكاء الاصطناعي متوقفة لشركتك. يمكن لمسؤول تشغيلها من إعدادات الشركة.",
  "Your company's AI settings can't be read right now; try again shortly.": "تتعذّر قراءة إعدادات الذكاء الاصطناعي لشركتك الآن؛ حاول بعد قليل.",
  "Your company's AI allowance can't be checked right now; try again shortly": "يتعذّر التحقق من رصيد الذكاء الاصطناعي لشركتك الآن؛ حاول بعد قليل",
  "AI isn't set up on this server yet: an administrator adds an Anthropic API key": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic API",
};
const ct = (text: string, vars?: Record<string, string | number>) => {
  const own = (language() === "ar" ? AR[text] : undefined) ?? t(text);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const SEEN: Record<Seen["kind"], string> = {
  CARTON: "{n} carton(s) seen", BAG: "{n} bag(s) seen", DRUM: "{n} drum(s) seen", PIECE: "{n} piece(s) seen", OTHER: "{n} seen",
};
const NOTE = "text-xs text-slate-500 dark:text-gray-400";
const WARN = "text-xs font-medium text-amber-800 dark:text-amber-200";
const FIELD = "w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-base text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";
const PLAIN = "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 focus-within:ring-2 focus-within:ring-cyan-500 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";
const MAIN = "inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50";

// The goods receipt form's own CSS makes every label a block and every input a full-width box; inline styles win over it
const FLEX = { display: "flex" } as const;
const INLINE_FLEX = { display: "inline-flex" } as const;
const TICK = { display: "block", width: 20, height: 20, margin: 0, padding: 0, flexShrink: 0, borderRadius: 4 } as const;
const UNSEEN = { width: 1, height: 1, margin: -1, padding: 0, border: 0 } as const;

interface Answer { clear: boolean; rows: Seen[]; usedThisMonth: number; monthlyLimit: number | null }
interface Props {
  orderId: number;
  lines: CountLine[];
  /** By order line: how many more came, in the line's unit. */
  onAdd: (quantities: Map<number, number>) => void;
}

/** Shown only when the company turned the check on, and with a connection. */
export default function PhotoCount(props: Props) {
  const { offline } = usePwa();
  const status = useCheck<{ on: boolean; message: string | null }>(offline ? null : `${URL_COUNT}/status`);
  if (!status?.on) return null;
  return <Counter key={props.orderId} {...props} message={status.message} />;
}

function Counter({ orderId, lines, onAdd, message }: Props & { message: string | null }) {
  const [photo, setPhoto] = useState<File | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [rows, setRows] = useState<CountRow[]>([]);
  const [added, setAdded] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  useEffect(() => {
    if (!photo) {
      setShown(null);
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setShown(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const choose = (file: File | undefined) => {
    if (!file) return;
    setPhoto(file);
    setAnswer(null);
    setRows([]);
    setError(null);
    setAdded(false);
  };

  const count = async () => {
    if (!photo || busy) return;
    setBusy(true);
    setError(null);
    try {
      let sent: Blob;
      try {
        sent = await smallerPhoto(photo, LONGEST_SIDE);
      } catch {
        if (live.current) setError(ct("The photo couldn't be read; choose a JPG, PNG or WebP photo"));
        return;
      }
      const form = new FormData();
      form.append("photo", sent, "photo.jpg");
      form.append("purchaseOrderId", String(orderId));
      form.append("language", language());
      // quiet: nothing is saved, so the app's own "Saved successfully" would be wrong
      const { data } = await axios.post<Answer>(URL_COUNT, form, { quiet: true } as object);
      if (!live.current) return;
      setAnswer(data);
      setRows(rowsOf(data.rows, lines));
    } catch (e) {
      if (live.current) setError(ct(apiError(e, "The photo couldn't be counted; try again, or count by hand").replace(/^photo: /, "")));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const change = (key: number, to: (row: CountRow) => CountRow) => setRows((all) => all.map((r) => (r.key === key ? to(r) : r)));
  const n = (value: number) => formatNumber(value, 3);
  const sum = totals(rows);
  const tooMany = over(rows, lines);
  const missing = answer && rows.length > 0 ? notSeen(rows, lines) : [];
  const add = () => {
    onAdd(sum);
    setPhoto(null);
    setAnswer(null);
    setRows([]);
    setAdded(true);
  };

  const picker = (camera: boolean, words: string) => (
    <label style={INLINE_FLEX} className={`${PLAIN} ${busy ? "pointer-events-none opacity-50" : ""}`}>
      {camera && <CameraIcon className="h-5 w-5" aria-hidden="true" />} {ct(words)}
      <input type="file" accept="image/*" capture={camera ? "environment" : undefined} disabled={busy} className="sr-only" style={UNSEEN}
        onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900" aria-label={ct("Count from a photo")} data-smart-check="inventory.photo-receiving">
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-gray-100"><SparklesIcon className="h-4 w-4 text-cyan-600" aria-hidden="true" /> {ct("Count from a photo")}</h3>
        <p className={`mt-1 ${NOTE}`}>{ct(message ?? "AI counts the cartons it can see and puts them to the lines of this order. You check every number before it goes on the receipt.")}</p>
      </div>
      {!message && (
        <>
          <div className="flex flex-wrap gap-2">
            {picker(true, photo ? "Take another photo" : "Take a photo")}
            {picker(false, photo ? "Choose another photo" : "Choose a photo")}
          </div>
          <p className={NOTE}>{ct("Photograph each stack once, from the side with the labels. Goods on two photos are counted twice.")}</p>
        </>
      )}
      {shown && <img src={shown} alt={ct("The photo of the goods")} className="max-h-80 w-full rounded-lg bg-slate-100 object-contain dark:bg-gray-800" />}
      {photo && !answer && (
        <div className="space-y-2">
          <button type="button" className={MAIN} disabled={busy} onClick={() => void count()}>{ct(busy ? "Counting…" : "Count the goods")}</button>
          <p className={NOTE}>{ct("One AI use for each photo. The photo and the names of the products on this order go to Anthropic's AI; MyTrade doesn't keep the photo.")}</p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div aria-live="polite" className="space-y-3">
        {added && <p className="text-sm text-emerald-700 dark:text-emerald-300">{ct("Added to the receipt. Check the quantities below, then save it as usual.")}</p>}
        {answer && rows.length === 0 && <p className="text-sm text-slate-700 dark:text-gray-200">{ct("No goods could be made out. Try a sharper photo, closer to the stack.")}</p>}
        {answer && rows.length > 0 && (
          <>
            <p className={answer.clear ? NOTE : WARN}>{ct(answer.clear ? "Counted by AI, which can miscount. Check each number against the goods."
              : "The photo is hard to read, so the count may be wrong. Take a sharper one or count by hand.")}</p>
            <ul className="space-y-3">
              {rows.map((row) => {
                const line = lines.find((l) => l.id === row.lineId);
                const { seen } = row;
                return (
                  <li key={row.key} className="space-y-2 border-t border-slate-200 pt-3 dark:border-gray-800">
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-gray-100">
                        {ct(SEEN[seen.kind], { n: n(seen.count) })}{seen.each !== null && ` · ${ct("{n} in each", { n: n(seen.each) })}`}{seen.how && <span className="font-normal"> · <bdi>{seen.how}</bdi></span>}
                      </p>
                      {seen.seen && <p dir="auto" className={NOTE}>{seen.seen}</p>}
                    </div>
                    <div className="grid items-end gap-2 sm:grid-cols-[1fr_8.5rem]">
                      <label className={NOTE}>
                        {ct("Product on the order")}
                        <select value={row.lineId ?? ""} className={`${FIELD} truncate`} style={{ paddingInlineEnd: 36 }} onChange={(e) => change(row.key, (r) => withLine(r, lines.find((l) => l.id === Number(e.target.value))))}>
                          <option value="">{ct("Not on this order")}</option>
                          {lines.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.code} · {l.unit}</option>)}
                        </select>
                      </label>
                      <label className={NOTE}>
                        {line?.unit ? ct("Quantity in {unit}", { unit: line.unit }) : ct("Quantity")}
                        <input type="number" inputMode="numeric" min={0} disabled={!line} value={row.quantity} className={`${FIELD} text-center disabled:opacity-50`}
                          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                          onChange={(e) => change(row.key, (r) => withQuantity(r, e.target.value))} />
                      </label>
                    </div>
                    {line && !seen.sure && !row.use && <p className={WARN}>{ct("The print doesn't name the product: check which one it is, then tick it.")}</p>}
                    {line && row.quantity === "" && <p className={WARN}>{ct("The photo doesn't say how many {unit} this is: type the quantity.", { unit: line.unit })}</p>}
                    {seen.hidden && <p className={WARN}>{ct("More may stand behind or below: count those too.")}</p>}
                    {seen.damaged > 0 && <p className={WARN}>{ct("Looks damaged: {n}. Look at them, and enter what you refuse as rejected.", { n: n(seen.damaged) })}</p>}
                    <label style={FLEX} className="flex min-h-8 items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                      <input type="checkbox" style={row.use ? { ...TICK, backgroundColor: "#0891b2" } : TICK} className="accent-cyan-600" checked={row.use} disabled={!canUse(row)} onChange={(e) => change(row.key, (r) => ({ ...r, use: e.target.checked }))} />
                      {ct("Add this to the receipt")}
                    </label>
                  </li>
                );
              })}
            </ul>
            {tooMany.map((l) => (
              <p key={l.id} role="alert" className="text-sm text-rose-700 dark:text-rose-300">{ct("{name}: only {n} {unit} still to come, with what is already entered.", { name: l.name, n: n(l.left), unit: l.unit })}</p>
            ))}
            {missing.length > 0 && (
              <p className={NOTE}>{ct("On the order but not on the photo: {names}", { names: missing.slice(0, MOST_NAMED).map((l) => l.name).join(" · ") + (missing.length > MOST_NAMED ? ` +${missing.length - MOST_NAMED}` : "") })}</p>
            )}
            <button type="button" className={MAIN} disabled={sum.size === 0 || tooMany.length > 0} onClick={add}>{ct("Add {n} line(s) to the receipt", { n: n(sum.size) })}</button>
          </>
        )}
        {answer && answer.monthlyLimit !== null && <p className={NOTE}>{ct("AI uses this month: {used} of {limit}", { used: n(answer.usedThisMonth), limit: n(answer.monthlyLimit) })}</p>}
      </div>
    </section>
  );
}
