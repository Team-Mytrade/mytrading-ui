import { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { CheckCircle2, Sparkles, X } from "lucide-react";
import { errorText } from "../../access/accessApi";
import { formatDate, formatMoney } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { RFQ_BASE } from "../../purchase/rfqApi";
import { tu } from "../product-catalogue/productUnits";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";

// Do it for me (assistant.multi-step): a request in plain words becomes several proposed drafts, purchase orders and
// requests for quotation. Nothing is saved until the person makes each one, through the same calls as the pages themselves.

const REORDER_BASE = "/v1/api/purchase/reorder";
const MAX_TEXT = 1000;
const DEFAULT_COVER = 30;

interface Issue { code: string; about: string | null; names: string[] }
interface Line {
  productId: number; productCode: string; productName: string; uom: string | null; quantity: number | null; unit: string | null;
  unitPrice: number | null; currency: string | null; vendorId: number | null; vendorName: string | null; status: string; stockOutDate: string | null;
}
interface Step { kind: "ORDER" | "QUOTES"; items: string; coverDays: number; date: string | null; vendors: { id: number; name: string }[]; lines: Line[]; issues: Issue[] }
interface Plan { steps: Step[]; notDone: string[] }

interface Row extends Line { pick: boolean; qty: string; price: string }
interface Made { label: string; to: string }
interface Card { step: Step; rows: Row[]; ask: number[]; date: string; busy: boolean; error: string | null; made: Made[] | null }

const AR: Record<string, string> = {
  "Do it for me": "نفّذها عني",
  "Write what you want bought. You get the drafts to check; nothing is saved until you create each one.": "اكتب ما تريد شراءه. تظهر لك المسودات لتراجعها؛ ولا يُحفظ شيء حتى تنشئ كل واحدة منها.",
  "What do you want done?": "ماذا تريد أن يُنجز؟",
  "Order the urgent items from Gulf Steel, and ask Delta and Noor for quotes on the rest": "اطلب الأصناف العاجلة من الخليج للحديد، واطلب عروض أسعار للباقي من دلتا ونور",
  "Prepare": "حضّر",
  "Preparing…": "جارٍ التحضير…",
  "Only these words are sent to the AI. Vendors, quantities and prices are looked up here.": "لا يُرسل إلى الذكاء الاصطناعي سوى هذه الكلمات. أما الموردون والكميات والأسعار فتُستخرج هنا.",
  "The request could not be prepared": "تعذّر تحضير الطلب",
  "Nothing here to draft. Name what to order or which prices to ask for.": "لا يوجد ما يمكن تحضيره. اذكر ما تريد طلبه أو الأسعار التي تريد السؤال عنها.",
  "Not done, do these yourself:": "لم يُنفّذ، قم به بنفسك:",
  "Draft purchase orders": "مسودات أوامر شراء",
  "Request for quotation": "طلب عرض سعر",
  "Step {n}": "الخطوة {n}",
  "enough for {n} days of sales": "تكفي {n} يومًا من المبيعات",
  "Include {name}": "تضمين {name}",
  "Product": "المنتج",
  "Vendor": "المورّد",
  "Quantity": "الكمية",
  "Unit price": "سعر الوحدة",
  "Quantity of {name}": "كمية {name}",
  "Unit price of {name}": "سعر وحدة {name}",
  "runs out {date}": "ينفد في {date}",
  "Ask these vendors": "اطلب من هؤلاء الموردين",
  "Goods wanted by (optional)": "موعد وصول البضاعة (اختياري)",
  "Quotes due by (optional)": "آخر موعد للعروض (اختياري)",
  "Before tax: {total}": "قبل الضريبة: {total}",
  "Create {n} draft order(s)": "إنشاء {n} من مسودات الأوامر",
  "Create the request": "إنشاء الطلب",
  "Creating…": "جارٍ الإنشاء…",
  "Orders wait for approval as usual.": "تنتظر الأوامر الاعتماد كالمعتاد.",
  "Nothing is sent to the vendors: email them from the request.": "لا يُرسل شيء إلى الموردين: راسلهم من صفحة الطلب.",
  "Created as drafts, waiting for approval:": "أُنشئت كمسودات بانتظار الاعتماد:",
  "Created. Open it to email the vendors:": "أُنشئ. افتحه لمراسلة الموردين:",
  "{name} needs a whole quantity of at least 1.": "يحتاج {name} إلى كمية صحيحة لا تقل عن 1.",
  "{name} needs a unit price.": "يحتاج {name} إلى سعر وحدة.",
  "Choose at least one product.": "اختر منتجًا واحدًا على الأقل.",
  "Choose at least one vendor to ask.": "اختر موردًا واحدًا على الأقل.",
  "It could not be created": "تعذّر الإنشاء",
  "Leave this step out": "استبعد هذه الخطوة",
  "Reorder from sales": "إعادة الطلب من المبيعات",
  "No vendor called {about} was found.": "لم يُعثر على مورّد باسم {about}.",
  "{about} could be more than one vendor: {names}. Write the full name.": "قد يكون {about} أكثر من مورّد: {names}. اكتب الاسم الكامل.",
  "An order goes to one vendor. Say what to order from each: {names}.": "يذهب الأمر إلى مورّد واحد. حدّد ما تطلبه من كل منهم: {names}.",
  "No vendor sold these before. Name the vendors to ask.": "لم يسبق شراء هذه من أي مورّد. اذكر الموردين الذين تريد سؤالهم.",
  "No product matches {about}.": "لا يوجد منتج يطابق {about}.",
  "{about} could be: {names}. Write the full name or the code.": "قد يكون {about}: {names}. اكتب الاسم الكامل أو الرمز.",
  "{names} isn't kept in {about}. Enter the quantity.": "لا يُحسب {names} بوحدة {about}. أدخل الكمية.",
  "Check the quantity {about} for {names}: it isn't written as a number in your request.": "تحقّق من الكمية {about} لـ {names}: لم تُكتب رقمًا في طلبك.",
  "Left out, never bought from {about}: {names}.": "استُبعد لأنه لم يُشترَ قط من {about}: {names}.",
  "Left out, never bought before: {names}. Name a vendor for them, or ask for quotes.": "استُبعد لأنه لم يُشترَ من قبل: {names}. اذكر موردًا له أو اطلب عروض أسعار.",
  "{about} is already in this plan.": "{about} موجود بالفعل في هذه الخطة.",
  "The date {about} has passed or can't be read, so it was left out.": "التاريخ {about} مضى أو تتعذّر قراءته، فلم يُستخدم.",
  "Nothing to order in this step.": "لا يوجد ما يُطلب في هذه الخطوة.",
};

const tw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const ISSUES: Record<string, string> = {
  VENDOR_UNKNOWN: "No vendor called {about} was found.",
  VENDOR_UNCLEAR: "{about} could be more than one vendor: {names}. Write the full name.",
  NO_VENDOR: "No vendor sold these before. Name the vendors to ask.",
  PRODUCT_UNKNOWN: "No product matches {about}.",
  PRODUCT_UNCLEAR: "{about} could be: {names}. Write the full name or the code.",
  UNIT_UNKNOWN: "{names} isn't kept in {about}. Enter the quantity.",
  NUMBER_CHECK: "Check the quantity {about} for {names}: it isn't written as a number in your request.",
  NOT_FROM_VENDOR: "Left out, never bought from {about}: {names}.",
  NEVER_BOUGHT: "Left out, never bought before: {names}. Name a vendor for them, or ask for quotes.",
  ALREADY: "{about} is already in this plan.",
  DATE_PASSED: "The date {about} has passed or can't be read, so it was left out.",
  NOTHING: "Nothing to order in this step.",
};

function issueText(i: Issue): string {
  const text = i.code === "VENDOR_UNCLEAR" && !i.about ? "An order goes to one vendor. Say what to order from each: {names}." : ISSUES[i.code];
  // A long list is cut: these are on the reorder list below
  const more = i.names.length > 8 ? " …" : "";
  return text ? tw(text, { about: i.about ?? "", names: i.names.slice(0, 8).join(language() === "ar" ? "، " : ", ") + more }) : i.code;
}

const toCard = (step: Step): Card => ({
  step, ask: step.vendors.map((v) => v.id), date: step.date ?? "", busy: false, error: null, made: null,
  rows: step.lines.map((l) => ({ ...l, pick: true, qty: l.quantity != null ? String(l.quantity) : "", price: l.unitPrice != null ? String(l.unitPrice) : "" })),
});

const FIELD = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const CELL = "w-28 rounded-md border border-slate-200 bg-white px-2 py-1 text-end text-sm text-slate-800 outline-none focus:border-cyan-500 disabled:opacity-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-sm text-slate-700 dark:text-gray-200";

/** onMade: something was created, so the reorder list below is worked out again. Shown to whoever may raise orders. */
export default function DoItForMe({ onMade }: { onMade: () => void }) {
  const [text, setText] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notDone, setNotDone] = useState<string[]>([]);
  const [cards, setCards] = useState<Card[] | null>(null);

  const change = (index: number, part: Partial<Card>) => setCards((all) => all && all.map((c, i) => (i === index ? { ...c, ...part } : c)));
  const changeRow = (index: number, productId: number, part: Partial<Row>) => setCards((all) => all && all.map((c, i) => (i === index
    ? { ...c, error: null, rows: c.rows.map((r) => (r.productId === productId ? { ...r, ...part } : r)) } : c)));
  const creating = cards?.some((c) => c.busy) ?? false;

  const prepare = async () => {
    setPreparing(true);
    setError(null);
    setCards(null);
    setNotDone([]);
    try {
      const { data } = await axios.post<Plan>(`${REORDER_BASE}/plan`, { text: text.trim() }, { quiet: true } as object);
      setCards((data.steps ?? []).map(toCard));
      setNotDone(data.notDone ?? []);
    } catch (err) {
      setError(errorText(err, tw("The request could not be prepared")));
    } finally {
      setPreparing(false);
    }
  };

  const create = async (index: number, card: Card) => {
    const order = card.step.kind === "ORDER";
    const rows = card.rows.filter((r) => r.pick);
    const noQuantity = rows.find((r) => !(Number.isInteger(Number(r.qty)) && Number(r.qty) >= 1));
    const noPrice = order ? rows.find((r) => !(Number(r.price) > 0)) : undefined;
    const problem = rows.length === 0 ? tw("Choose at least one product.")
      : noQuantity ? tw("{name} needs a whole quantity of at least 1.", { name: noQuantity.productName })
      : noPrice ? tw("{name} needs a unit price.", { name: noPrice.productName })
      : !order && card.ask.length === 0 ? tw("Choose at least one vendor to ask.") : null;
    if (problem) {
      change(index, { error: problem });
      return;
    }
    change(index, { busy: true, error: null });
    try {
      let made: Made[];
      if (order) {
        const { data } = await axios.post<{ id: number; poNumber: string; vendorName: string | null; currency: string | null; totalAmount: number }[]>(
          `${REORDER_BASE}/orders`, {
            lines: rows.map((r) => ({ productId: r.productId, vendorId: r.vendorId, quantity: Number(r.qty), unitPrice: Number(r.price), currency: r.currency, unitCode: r.unit })),
            expectedDeliveryDate: card.date || null,
          });
        made = data.map((o) => ({
          label: `${o.poNumber} · ${o.vendorName ?? ""} · ${formatMoney(o.totalAmount, { currency: o.currency ?? undefined })}`,
          to: `/purchase-service/orders?purchaseOrderId=${o.id}&poNumber=${encodeURIComponent(o.poNumber)}`,
        }));
      } else {
        const { data } = await axios.post<{ id: number; rfqNumber: string }>(RFQ_BASE, {
          title: tw("Reorder from sales"), responseDueDate: card.date || null, vendorIds: card.ask,
          lines: rows.map((r) => ({ productId: r.productId, quantity: Number(r.qty), remarks: null })),
        });
        made = [{ label: data.rfqNumber, to: `/purchase-service/rfqs/${data.id}` }];
      }
      change(index, { busy: false, made });
      onMade();
    } catch (err) {
      change(index, { busy: false, error: errorText(err, tw("It could not be created")) });
    }
  };

  return (
    <section className={`${CARD} space-y-3 p-4`} data-do-it>
      <div>
        <h2 className={CARD_TITLE}>{tw("Do it for me")}</h2>
        <p className="text-xs text-slate-500 dark:text-gray-400">{tw("Write what you want bought. You get the drafts to check; nothing is saved until you create each one.")}</p>
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !preparing && !creating) void prepare(); }}>
        <div className="min-w-60 flex-1">
          <label className={LABEL} htmlFor="do-it-text">{tw("What do you want done?")}</label>
          <textarea id="do-it-text" rows={2} dir="auto" className={FIELD} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={tw("Order the urgent items from Gulf Steel, and ask Delta and Noor for quotes on the rest")} />
        </div>
        <button type="submit" className={SECONDARY_BUTTON} disabled={preparing || creating || !text.trim()}>
          <Sparkles className="h-4 w-4" /> {tw(preparing ? "Preparing…" : "Prepare")}
        </button>
      </form>
      <p className="text-xs text-slate-500 dark:text-gray-400">{tw("Only these words are sent to the AI. Vendors, quantities and prices are looked up here.")}</p>
      {error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      {cards && cards.length === 0 && <p className="text-sm text-slate-600 dark:text-gray-300" role="status">{tw("Nothing here to draft. Name what to order or which prices to ask for.")}</p>}
      {notDone.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-300">{tw("Not done, do these yourself:")} <bdi>{notDone.join(" · ")}</bdi></p>
      )}
      {cards?.map((card, index) => {
        const { step } = card;
        const order = step.kind === "ORDER";
        const picked = card.rows.filter((r) => r.pick);
        const orders = new Set(picked.map((r) => `${r.vendorId}|${r.currency ?? ""}`)).size;
        const totals = new Map<string, number>();
        picked.forEach((r) => totals.set(r.currency ?? "", (totals.get(r.currency ?? "") ?? 0) + (Number(r.qty) || 0) * (Number(r.price) || 0)));
        const total = [...totals].filter(([, sum]) => sum > 0).map(([currency, sum]) => formatMoney(sum, currency ? { currency } : undefined)).join(" + ");
        const locked = card.busy || !!card.made;
        return (
          <div key={index} className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-step={index + 1}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                {tw("Step {n}", { n: index + 1 })}: {tw(order ? "Draft purchase orders" : "Request for quotation")}
                {step.coverDays !== DEFAULT_COVER && step.lines.length > 0 && <span className="font-normal text-slate-500 dark:text-gray-400"> · {tw("enough for {n} days of sales", { n: step.coverDays })}</span>}
              </h3>
              {!locked && !creating && (
                <button type="button" className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white" title={tw("Leave this step out")} aria-label={tw("Leave this step out")}
                  onClick={() => setCards(cards.filter((c) => c !== card))}><X className="h-4 w-4" /></button>
              )}
            </div>
            {!card.made && step.issues.length > 0 && (
              <ul className="space-y-0.5 text-sm text-amber-700 dark:text-amber-300">
                {step.issues.map((issue, i) => <li key={i}>{issueText(issue)}</li>)}
              </ul>
            )}
            {!card.made && card.rows.length > 0 && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={`${TH} w-8`} />
                        <th className={TH}>{tw("Product")}</th>
                        {order && <th className={TH}>{tw("Vendor")}</th>}
                        <th className={TH}>{tw("Quantity")}</th>
                        {order && <th className={TH}>{tw("Unit price")}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                      {card.rows.map((r) => (
                        <tr key={r.productId}>
                          <td className={TD}>
                            <input type="checkbox" aria-label={tw("Include {name}", { name: r.productName })} checked={r.pick} disabled={locked}
                              onChange={(e) => changeRow(index, r.productId, { pick: e.target.checked })} />
                          </td>
                          <td className={TD}>
                            {r.productName}
                            <span className="block text-xs text-slate-500 dark:text-gray-400">
                              <bdi>{r.productCode}</bdi>{r.stockOutDate && <> · {tw("runs out {date}", { date: formatDate(r.stockOutDate) })}</>}
                            </span>
                          </td>
                          {order && <td className={TD}>{r.vendorName}</td>}
                          <td className={TD}>
                            <input type="number" min={1} step={1} className={CELL} aria-label={tw("Quantity of {name}", { name: r.productName })} value={r.qty} disabled={locked || !r.pick}
                              onChange={(e) => changeRow(index, r.productId, { qty: e.target.value })} />{" "}
                            <span className="text-xs text-slate-500 dark:text-gray-400">{tu(r.unit ?? r.uom ?? "")}</span>
                          </td>
                          {order && (
                            <td className={TD}>
                              <input type="number" min={0} step="any" className={CELL} aria-label={tw("Unit price of {name}", { name: r.productName })} value={r.price} disabled={locked || !r.pick}
                                onChange={(e) => changeRow(index, r.productId, { price: e.target.value })} />{" "}
                              <span className="text-xs text-slate-500 dark:text-gray-400">{r.currency}</span>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!order && step.vendors.length > 0 && (
                  <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700 dark:text-gray-200">
                    <legend className={LABEL}>{tw("Ask these vendors")}</legend>
                    {step.vendors.map((v) => (
                      <label key={v.id} className="inline-flex items-center gap-1.5">
                        <input type="checkbox" checked={card.ask.includes(v.id)} disabled={locked}
                          onChange={(e) => change(index, { error: null, ask: e.target.checked ? [...card.ask, v.id] : card.ask.filter((id) => id !== v.id) })} />
                        {v.name}
                      </label>
                    ))}
                  </fieldset>
                )}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <label className={LABEL} htmlFor={`do-it-date-${index}`}>{tw(order ? "Goods wanted by (optional)" : "Quotes due by (optional)")}</label>
                    <input id={`do-it-date-${index}`} type="date" className={FIELD} value={card.date} disabled={locked} onChange={(e) => change(index, { date: e.target.value })} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {order && total && <span className="block text-sm font-medium text-slate-700 dark:text-gray-200">{tw("Before tax: {total}", { total })}</span>}
                      {tw(order ? "Orders wait for approval as usual." : "Nothing is sent to the vendors: email them from the request.")}
                    </p>
                    <button type="button" className={PRIMARY_BUTTON} disabled={locked || creating || (!order && step.vendors.length === 0)} onClick={() => void create(index, card)}>
                      {card.busy ? tw("Creating…") : order ? tw("Create {n} draft order(s)", { n: orders }) : tw("Create the request")}
                    </button>
                  </div>
                </div>
              </>
            )}
            {card.error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{card.error}</p>}
            {card.made && (
              <div className="text-sm" role="status">
                <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> {tw(order ? "Created as drafts, waiting for approval:" : "Created. Open it to email the vendors:")}
                </p>
                <ul>{card.made.map((m) => <li key={m.to}><Link className="text-cyan-700 underline dark:text-cyan-300" to={m.to}><bdi>{m.label}</bdi></Link></li>)}</ul>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
