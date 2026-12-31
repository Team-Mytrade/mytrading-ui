import { useEffect, useState } from "react";
import axios from "axios";
import { NOTE } from "./FoldBox";
import { formatDate } from "../company/format";
import { language, t } from "../i18n/i18n";
import { ToasterService } from "../Services/ToasterService";

/**
 * CRM → Service Tickets (smart check service.ticket-fields): the serial number, product and problem the customer's message
 * names, for fields still empty; on a ticket, and on the form of a new one. A person fills them in. Read with AI (one AI use,
 * when the company has AI on): the product as the customer described it in their own words, checked against the catalogue
 * and what they bought; serials only when the message holds them; a type or priority only with the customer's own words.
 */

interface Serial { serial: string; state: string; productId: number | null; productName: string | null; invoiceNumber: string | null; soldOn: string | null }
interface Product { id: number; code: string | null; name: string }
interface View { on: boolean; serials: Serial[]; products: Product[]; subject: string | null; category: string | null; priority: string | null }
interface AiStatus { on: boolean; configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Reading {
  said: { product: string; brand: string; model: string } | null; serials: Serial[]; serialsLeftOut: number; products: (Product & { boughtOn: string | null })[];
  productsFit: number; productsLooked: boolean; subject: string | null; category: string | null; categoryWords: string | null; priority: string | null;
  priorityWords: string | null; usedThisMonth: number; monthlyLimit: number | null;
}
export interface FormFields { subject: string; description: string; customerId: string; productName: string; serialNumber: string; category: string; priority: string }
type Patch = Partial<Omit<FormFields, "customerId" | "description">> & { productId?: number };

const API = "/v1/api/crm/tickets";
const CATEGORY: Record<string, string> = { COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", MAINTENANCE: "Maintenance", QUESTION: "Question", RETURN: "Return", OTHER: "Other" };
const PRIORITY: Record<string, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" };
const STATE: Record<string, string> = {
  OTHER: "Sold to another customer: ask before you use it.", STOCK: "Known in your records, but no sale to this customer was found.",
  NOT_FOUND: "Not in your records: check it with the customer.", UNCHECKED: "Your records could not be read just now, so it is not checked.",
};

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Found in the message": "وُجد في الرسالة",
  "For fields that are empty or say little. Check before you fill them in.": "للحقول الفارغة أو التي لا تقول الكثير. تحقق قبل ملئها.",
  "Serial number": "الرقم التسلسلي",
  "Product": "المنتج",
  "Subject": "الموضوع",
  "Category": "الفئة",
  "Priority": "الأولوية",
  "Sold to this customer on {date}, invoice {number}.": "بيع لهذا العميل في {date}، الفاتورة {number}.",
  "Sold to another customer: ask before you use it.": "بيع لعميل آخر: اسأل قبل استخدامه.",
  "Known in your records, but no sale to this customer was found.": "معروف في سجلاتكم، لكن لم يُعثر على بيعه لهذا العميل.",
  "Not in your records: check it with the customer.": "غير موجود في سجلاتكم: تحقق منه مع العميل.",
  "Your records could not be read just now, so it is not checked.": "تعذرت قراءة سجلاتكم الآن، لذلك لم يُتحقق منه.",
  "Fill in": "املأ",
  "Filled in": "تم الملء",
  "The ticket could not be changed": "تعذّر تغيير التذكرة",
  "Find the details in this text": "ابحث عن التفاصيل في هذا النص",
  "Looking…": "جارٍ البحث…",
  "Nothing to fill in was found.": "لم يُعثر على ما يمكن ملؤه.",
  "Choose the customer first: serial numbers are checked against what they bought.": "اختر العميل أولًا: تُقارن الأرقام التسلسلية بما اشتراه.",
  "The text could not be read": "تعذرت قراءة النص",
  "Read with AI": "اقرأ بالذكاء الاصطناعي",
  "Reading…": "جارٍ القراءة…",
  "Read by AI": "قرأه الذكاء الاصطناعي",
  "For a product the customer described in their own words, or a message the rules can't read. Uses one AI use.": "لمنتج وصفه العميل بكلماته، أو رسالة لا تستطيع القواعد قراءتها. يستهلك استخدامًا واحدًا للذكاء الاصطناعي.",
  "The AI read the message and each part was checked against your records. Check before you fill them in.": "قرأ الذكاء الاصطناعي الرسالة وتمت مقارنة كل جزء بسجلاتكم. تحقق قبل ملئها.",
  "Bought by this customer on {date}.": "اشتراه هذا العميل في {date}.",
  "The customer wrote: “{words}”": "كتب العميل: «{words}»",
  "{count} products in your catalogue fit “{product}”: choose it yourself.": "{count} منتجات في كتالوجكم تطابق «{product}»: اختره بنفسك.",
  "“{product}” was not found in your catalogue.": "لم يُعثر على «{product}» في كتالوجكم.",
  "A number the AI gave is not in the message, so it is left out.": "رقم أعطاه الذكاء الاصطناعي غير موجود في الرسالة، لذلك استُبعد.",
  "{count} numbers the AI gave are not in the message, so they are left out.": "{count} أرقام أعطاها الذكاء الاصطناعي غير موجودة في الرسالة، لذلك استُبعدت.",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "AI uses this month: {used}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used}",
  "The message could not be read with AI": "تعذرت قراءة الرسالة بالذكاء الاصطناعي",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const LINK = "text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
const errorOf = (err: unknown, fallback: string) => {
  const said = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
  return said ? t(said) : tr(fallback);
};

interface Row { key: string; what: string; value: string; note?: string; patch: Patch }
function rowsOf(v: View): Row[] {
  return [
    ...(v.subject ? [{ key: "subject", what: "Subject", value: v.subject, patch: { subject: v.subject } }] : []),
    ...v.serials.map((s) => ({
      key: `serial-${s.serial}`, what: "Serial number", value: s.productName ? `${s.serial} · ${s.productName}` : s.serial,
      note: s.state === "SOLD" ? tr("Sold to this customer on {date}, invoice {number}.", { date: s.soldOn ? formatDate(s.soldOn) : "—", number: s.invoiceNumber ?? "—" }) : tr(STATE[s.state] ?? s.state),
      patch: { serialNumber: s.serial, ...(s.productName && { productName: s.productName, ...(s.productId && { productId: s.productId }) }) },
    })),
    ...v.products.map((p) => ({ key: `product-${p.id}`, what: "Product", value: p.code ? `${p.name} · ${p.code}` : p.name, patch: { productId: p.id, productName: p.name } })),
    ...(v.category ? [{ key: "category", what: "Category", value: t(CATEGORY[v.category] ?? v.category), patch: { category: v.category } }] : []),
    ...(v.priority ? [{ key: "priority", what: "Priority", value: t(PRIORITY[v.priority] ?? v.priority), patch: { priority: v.priority } }] : []),
  ];
}

// What the AI read, as rows like the rules' ones: each with why it is offered
function aiRowsOf(r: Reading): Row[] {
  const wrote = (words: string | null) => (words ? tr("The customer wrote: “{words}”", { words }) : undefined);
  return rowsOf({ on: true, serials: r.serials, products: r.products, subject: r.subject, category: r.category, priority: r.priority }).map((row) => {
    if (row.what === "Product") {
      const p = r.products.find((x) => row.key === `product-${x.id}`);
      return p?.boughtOn ? { ...row, note: tr("Bought by this customer on {date}.", { date: formatDate(p.boughtOn) }) } : row;
    }
    if (row.what === "Category") return { ...row, note: wrote(r.categoryWords) };
    if (row.what === "Priority") return { ...row, note: wrote(r.priorityWords) };
    return row;
  });
}

function aiNotes(r: Reading): string[] {
  const out: string[] = [];
  const product = r.said?.product.trim() || [r.said?.brand, r.said?.model].filter(Boolean).join(" ").trim();
  if (r.productsFit > 0) out.push(tr("{count} products in your catalogue fit “{product}”: choose it yourself.", { count: r.productsFit, product: product || "—" }));
  else if (product && r.productsLooked && !r.products.length) out.push(tr("“{product}” was not found in your catalogue.", { product }));
  if (r.serialsLeftOut === 1) out.push(tr("A number the AI gave is not in the message, so it is left out."));
  else if (r.serialsLeftOut > 1) out.push(tr("{count} numbers the AI gave are not in the message, so they are left out.", { count: r.serialsLeftOut }));
  out.push(r.monthlyLimit != null ? tr("AI uses this month: {used} of {limit}", { used: r.usedThisMonth, limit: r.monthlyLimit }) : tr("AI uses this month: {used}", { used: r.usedThisMonth }));
  return out;
}

// Whether Read with AI is offered: the check on, AI set up and on for the company, uses left
function useAiStatus(wanted: boolean) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    axios.get<AiStatus>(`${API}/fields/reading`).then((r) => { if (current) setStatus(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [wanted]);
  return wanted && !!status && status.on && status.configured && status.enabled && !status.message;
}

interface AiFound { rows: Row[]; notes: string[] }

function AiButton({ busy, onRead }: { busy: boolean; onRead: () => void }) {
  return (
    <button type="button" data-ticket-ai-read className={LINK} disabled={busy} onClick={onRead}
      title={tr("For a product the customer described in their own words, or a message the rules can't read. Uses one AI use.")}>
      {busy ? tr("Reading…") : tr("Read with AI")}
    </button>
  );
}

function Found({ rows, busy, onUse, ai }: { rows: Row[]; busy: boolean; onUse?: (row: Row) => void; ai?: AiFound }) {
  const title = ai ? "Read by AI" : "Found in the message";
  return (
    <section data-smart-check={ai ? "ticket-fields-ai" : "ticket-fields"} aria-label={tr(title)} className="rounded-lg border border-slate-200 p-3 dark:border-gray-700">
      <h4 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{tr(title)}</h4>
      <p className={NOTE}>{tr(ai ? "The AI read the message and each part was checked against your records. Check before you fill them in." : "For fields that are empty or say little. Check before you fill them in.")}</p>
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
        {rows.map((r) => (
          <li key={r.key} data-found={r.key} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300">
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span>{tr(r.what)}: <b className="font-medium text-slate-800 dark:text-white"><bdi>{r.value}</bdi></b></span>
              {onUse && <button type="button" className={LINK} disabled={busy} aria-label={`${tr("Fill in")}: ${tr(r.what)} ${r.value}`} onClick={() => onUse(r)}>{tr("Fill in")}</button>}
            </span>
            {r.note && <span className={NOTE}>{r.note}</span>}
          </li>
        ))}
      </ul>
      {ai && !rows.length && <p className={NOTE}>{tr("Nothing to fill in was found.")}</p>}
      {ai?.notes.map((n) => <p key={n} data-ai-note className={NOTE}>{n}</p>)}
    </section>
  );
}

/** On a ticket. version: changes when the ticket did. open: not solved or closed (Read with AI is only offered then). */
export default function TicketFields<T>({ ticketId, version, canUpdate, open = true, onChanged }: {
  ticketId: number; version: unknown; canUpdate: boolean; open?: boolean; onChanged: (ticket: T) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<AiFound | null>(null);
  useEffect(() => {
    let current = true;
    axios.get<View>(`${API}/${ticketId}/fields`).then((r) => { if (current) setView(r.data); }).catch(() => { if (current) setView(null); });
    return () => { current = false; };
  }, [ticketId, version]);
  // Another ticket: what the AI read was about the last one
  useEffect(() => setAi(null), [ticketId]);
  const canRead = useAiStatus(!!view?.on && open && canUpdate);
  const rows = view?.on ? rowsOf(view) : [];
  if (!rows.length && !canRead && !ai) return null;
  const use = async (row: Row) => {
    try {
      setBusy(true);
      // The serial brings its own product and invoice when the ticket is saved
      const { data } = await axios.put<T>(`${API}/${ticketId}`, row.patch.serialNumber ? { serialNumber: row.patch.serialNumber } : row.patch);
      ToasterService.success(tr("Filled in"));
      // The other serials or products the AI offered were for the same field
      setAi((now) => (now ? { ...now, rows: now.rows.filter((r) => r.what !== row.what) } : now));
      onChanged(data);
    } catch (err) {
      ToasterService.error(errorOf(err, "The ticket could not be changed"));
    } finally {
      setBusy(false);
    }
  };
  const read = async () => {
    try {
      setBusy(true);
      // Nothing is saved: no "Saved successfully" (AuthContext)
      const { data } = await axios.post<Reading>(`${API}/${ticketId}/fields/read`, null, { quiet: true } as object);
      setAi({ rows: aiRowsOf(data), notes: aiNotes(data) });
    } catch (err) {
      ToasterService.error(errorOf(err, "The message could not be read with AI"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-ticket-fields className="space-y-2">
      {rows.length > 0 && <Found rows={rows} busy={busy} onUse={canUpdate ? use : undefined} />}
      {canRead && <AiButton busy={busy} onRead={read} />}
      {ai && <Found rows={ai.rows} ai={ai} busy={busy} onUse={canUpdate ? use : undefined} />}
    </div>
  );
}

/** On the form of a new ticket: reads what the customer reported when asked to. */
export function FormReader({ form, onFill }: { form: FormFields; onFill: (patch: Partial<FormFields>) => void }) {
  const [on, setOn] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ai, setAi] = useState<AiFound | null>(null);
  const [readFrom, setReadFrom] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    axios.get<{ on: boolean }>(`${API}/fields`).then((r) => { if (current) setOn(r.data.on); }).catch(() => undefined);
    return () => { current = false; };
  }, []);
  const canRead = useAiStatus(on);
  if (!on || !form.description.trim()) return null;
  // Another text or customer: what was found no longer holds
  const from = `${form.customerId}|${form.description}`;
  const shown = readFrom === from ? rows : null;
  const body = {
    subject: form.subject, text: form.description, customerId: form.customerId ? Number(form.customerId) : null, productName: form.productName,
    serialNumber: form.serialNumber, category: form.category, priority: form.priority,
  };
  const read = async (withAi: boolean) => {
    try {
      setBusy(true);
      // Nothing is saved: no "Saved successfully" (AuthContext)
      if (withAi) {
        const { data } = await axios.post<Reading>(`${API}/fields/read`, body, { quiet: true } as object);
        const found = { rows: aiRowsOf(data), notes: aiNotes(data) };
        setAi(found);
        setRows(found.rows);
      } else {
        const { data } = await axios.post<View>(`${API}/fields`, body, { quiet: true } as object);
        setAi(null);
        setRows(rowsOf(data));
      }
      setReadFrom(from);
    } catch (err) {
      ToasterService.error(errorOf(err, withAi ? "The message could not be read with AI" : "The text could not be read"));
    } finally {
      setBusy(false);
    }
  };
  const use = (row: Row) => {
    const fields = { ...row.patch };
    delete fields.productId; // the form goes by the name
    onFill(row.what === "Serial number" && form.productName.trim() ? { serialNumber: row.patch.serialNumber } : fields);
    // The other serials or products were for the same field
    setRows((now) => { const left = now?.filter((r) => r.what !== row.what); return left?.length || ai ? left ?? [] : null; });
  };
  return (
    <div data-ticket-form-reader className="space-y-2">
      <span className="flex flex-wrap items-baseline gap-x-4">
        <button type="button" className={LINK} disabled={busy} onClick={() => read(false)}>{busy ? tr("Looking…") : tr("Find the details in this text")}</button>
        {canRead && <AiButton busy={busy} onRead={() => read(true)} />}
      </span>
      {shown && !form.customerId && <p className={NOTE}>{tr("Choose the customer first: serial numbers are checked against what they bought.")}</p>}
      {shown && ai && <Found rows={shown} ai={ai} busy={busy} onUse={use} />}
      {shown && !ai && (shown.length ? <Found rows={shown} busy={busy} onUse={use} /> : <p className={NOTE}>{tr("Nothing to fill in was found.")}</p>)}
    </div>
  );
}
