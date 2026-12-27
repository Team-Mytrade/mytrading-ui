import { useEffect, useState } from "react";
import axios from "axios";
import { NOTE } from "./FoldBox";
import { formatDate } from "../company/format";
import { language, t } from "../i18n/i18n";
import { ToasterService } from "../Services/ToasterService";

/**
 * CRM → Service Tickets (smart check service.ticket-fields): the serial number, product and problem the customer's message
 * names, for fields still empty; on a ticket, and on the form of a new one. A person fills them in.
 */

interface Serial { serial: string; state: string; productId: number | null; productName: string | null; invoiceNumber: string | null; soldOn: string | null }
interface Product { id: number; code: string | null; name: string }
interface View { on: boolean; serials: Serial[]; products: Product[]; subject: string | null; category: string | null; priority: string | null }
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

function Found({ rows, busy, onUse }: { rows: Row[]; busy: boolean; onUse?: (row: Row) => void }) {
  return (
    <section data-smart-check="ticket-fields" aria-label={tr("Found in the message")} className="rounded-lg border border-slate-200 p-3 dark:border-gray-700">
      <h4 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{tr("Found in the message")}</h4>
      <p className={NOTE}>{tr("For fields that are empty or say little. Check before you fill them in.")}</p>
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
    </section>
  );
}

/** On a ticket. version: changes when the ticket did. */
export default function TicketFields<T>({ ticketId, version, canUpdate, onChanged }: { ticketId: number; version: unknown; canUpdate: boolean; onChanged: (ticket: T) => void }) {
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    axios.get<View>(`${API}/${ticketId}/fields`).then((r) => { if (current) setView(r.data); }).catch(() => { if (current) setView(null); });
    return () => { current = false; };
  }, [ticketId, version]);
  const rows = view?.on ? rowsOf(view) : [];
  if (!rows.length) return null;
  const use = async (row: Row) => {
    try {
      setBusy(true);
      // The serial brings its own product and invoice when the ticket is saved
      const { data } = await axios.put<T>(`${API}/${ticketId}`, row.patch.serialNumber ? { serialNumber: row.patch.serialNumber } : row.patch);
      ToasterService.success(tr("Filled in"));
      onChanged(data);
    } catch (err) {
      ToasterService.error(errorOf(err, "The ticket could not be changed"));
    } finally {
      setBusy(false);
    }
  };
  return <Found rows={rows} busy={busy} onUse={canUpdate ? use : undefined} />;
}

/** On the form of a new ticket: reads what the customer reported when asked to. */
export function FormReader({ form, onFill }: { form: FormFields; onFill: (patch: Partial<FormFields>) => void }) {
  const [on, setOn] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [readFrom, setReadFrom] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    axios.get<{ on: boolean }>(`${API}/fields`).then((r) => { if (current) setOn(r.data.on); }).catch(() => undefined);
    return () => { current = false; };
  }, []);
  if (!on || !form.description.trim()) return null;
  // Another text or customer: what was found no longer holds
  const from = `${form.customerId}|${form.description}`;
  const shown = readFrom === from ? rows : null;
  const read = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post<View>(`${API}/fields`, {
        subject: form.subject, text: form.description, customerId: form.customerId ? Number(form.customerId) : null, productName: form.productName,
        serialNumber: form.serialNumber, category: form.category, priority: form.priority,
        // Nothing is saved: no "Saved successfully" (AuthContext)
      }, { quiet: true } as object);
      setRows(rowsOf(data));
      setReadFrom(from);
    } catch (err) {
      ToasterService.error(errorOf(err, "The text could not be read"));
    } finally {
      setBusy(false);
    }
  };
  const use = (row: Row) => {
    const fields = { ...row.patch };
    delete fields.productId; // the form goes by the name
    onFill(row.what === "Serial number" && form.productName.trim() ? { serialNumber: row.patch.serialNumber } : fields);
    // The other serials or products were for the same field
    setRows((now) => { const left = now?.filter((r) => r.what !== row.what); return left?.length ? left : null; });
  };
  return (
    <div className="space-y-2">
      <button type="button" className={LINK} disabled={busy} onClick={read}>{busy ? tr("Looking…") : tr("Find the details in this text")}</button>
      {shown && !form.customerId && <p className={NOTE}>{tr("Choose the customer first: serial numbers are checked against what they bought.")}</p>}
      {shown && (shown.length ? <Found rows={shown} busy={busy} onUse={use} /> : <p className={NOTE}>{tr("Nothing to fill in was found.")}</p>)}
    </div>
  );
}
