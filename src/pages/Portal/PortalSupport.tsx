import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Check, LifeBuoy, Plus, Send } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDate, formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

// Customer portal → Support (backlog 8.5.7, step 2): the customer's service requests. They open one, follow it and
// write on it; the company's answers come back here (or by email / WhatsApp when the ticket came that way). They see
// what was said to them and the resolution, never the company's own comments, who works on it or its priority.

const API = "/v1/api/crm/portal/tickets";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;

interface PortalEvent { id: number; kind: string; newStatus: string | null; text: string | null; byName: string | null; fromCustomer: boolean; channel: string | null; at: string | null }
interface PortalTicket {
  id: number; ticketNumber: string; subject: string; description: string | null; status: string; category: string; channel: string;
  productName: string | null; serialNumber: string | null; invoiceNumber: string | null; createdDate: string | null;
  resolvedAt: string | null; closedAt: string | null; resolution: string | null; events: PortalEvent[] | null;
  // Resolved, and the company lets its customers close such a request themselves (short path C4)
  canConfirm?: boolean;
}
interface Draft { subject: string; description: string; category: string; productName: string; serialNumber: string; invoiceNumber: string }

// In the customer's words, not the company's
const STATUS: Record<string, string> = { OPEN: "Received by us", IN_PROGRESS: "We're working on it", WAITING: "Waiting for your answer", RESOLVED: "Resolved", CLOSED: "Closed" };
const STATUS_COLORS: Record<string, string> = {
  OPEN: "bg-cyan-50 text-cyan-700", IN_PROGRESS: "bg-amber-50 text-amber-700", WAITING: "bg-violet-50 text-violet-700",
  RESOLVED: "bg-emerald-50 text-emerald-700", CLOSED: "bg-gray-100 text-gray-600",
};
const CATEGORY: Record<string, string> = { COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", QUESTION: "Question", RETURN: "Return", OTHER: "Other" };
const BLANK: Draft = { subject: "", description: "", category: "QUESTION", productName: "", serialNumber: "", invoiceNumber: "" };

// "subject: Write what you need help with" → the sentence
const said = (err: unknown, fallback: string) => t(errorText(err, fallback).replace(/^[a-zA-Z]+: /, ""));
const Status = ({ status }: { status: string }) => (
  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"}`}>{t(STATUS[status] ?? status)}</span>
);

function NewRequest({ invoices, onCancel, onOpened }: { invoices: string[]; onCancel: () => void; onOpened: (x: PortalTicket) => void }) {
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [categories, setCategories] = useState<string[]>(Object.keys(CATEGORY));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  useEffect(() => {
    axios.get<{ categories: string[] }>(`${API}/choices`).then((r) => r.data?.categories?.length && setCategories(r.data.categories)).catch(() => undefined);
  }, []);
  const send = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post<PortalTicket>(API, draft);
      ToasterService.success(t("Request sent: {number}", { number: data.ticketNumber }));
      onOpened(data);
    } catch (err) {
      ToasterService.error(t("Your request could not be sent"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`${CARD} space-y-4 p-4`} data-portal-new-ticket>
      <div className={CARD_TITLE}>{t("New request")}</div>
      <label className="block">
        <span className={LABEL}>{t("What do you need help with?")} *</span>
        <input className={INPUT} maxLength={200} dir="auto" value={draft.subject} onChange={(e) => set({ subject: e.target.value })} placeholder={t("e.g. Split AC not cooling")} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>{t("Kind of request")}</span>
          <select className={INPUT} value={draft.category} onChange={(e) => set({ category: e.target.value })}>
            {categories.map((c) => <option key={c} value={c}>{t(CATEGORY[c] ?? c)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Invoice")}</span>
          <select className={INPUT} value={draft.invoiceNumber} onChange={(e) => set({ invoiceNumber: e.target.value })}>
            <option value="">{t("None")}</option>
            {invoices.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Product")}</span>
          <input className={INPUT} maxLength={200} dir="auto" value={draft.productName} onChange={(e) => set({ productName: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Serial number")}</span>
          <input className={INPUT} maxLength={100} dir="ltr" value={draft.serialNumber} onChange={(e) => set({ serialNumber: e.target.value })} />
        </label>
      </div>
      <label className="block">
        <span className={LABEL}>{t("Tell us more")}</span>
        <textarea className={INPUT} rows={5} maxLength={10000} dir="auto" value={draft.description} onChange={(e) => set({ description: e.target.value })} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || !draft.subject.trim()} onClick={send}><Send className="h-4 w-4" /> {t(busy ? "Sending…" : "Send request")}</button>
      </div>
    </div>
  );
}

function eventLine(e: PortalEvent) {
  if (e.kind === "OPENED") return t("Request opened");
  if (e.kind === "STATUS") return e.newStatus === "RESOLVED" ? t("Resolved") : t("Now: {status}", { status: t(STATUS[e.newStatus ?? ""] ?? e.newStatus ?? "") });
  if (e.fromCustomer) return t("You wrote");
  return t("Our answer");
}

function RequestDetail({ ticket, onBack, onChanged }: { ticket: PortalTicket; onBack: () => void; onChanged: (x: PortalTicket) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = ticket.status === "CLOSED";
  const write = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post<PortalTicket>(`${API}/${ticket.id}/messages`, { text });
      setText("");
      onChanged(data);
      ToasterService.success(t("Message sent"));
    } catch (err) {
      ToasterService.error(t("Your message could not be sent"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const solved = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post<PortalTicket>(`${API}/${ticket.id}/solved`, {});
      onChanged(data);
      ToasterService.success(t("Thank you. The request is closed."));
    } catch (err) {
      ToasterService.error(t("The request could not be closed"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const row = (name: string, value: string | null) => value ? <div><dt className="text-xs text-slate-500">{t(name)}</dt><dd className="text-sm text-slate-800 dark:text-gray-100" dir="auto">{value}</dd></div> : null;
  return (
    <div className={`${CARD} space-y-4 p-4`} data-portal-ticket={ticket.ticketNumber}>
      <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={onBack}>
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t("All requests")}
      </button>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-slate-900 dark:text-white" dir="auto">{ticket.subject}</div>
          <div className="text-xs text-slate-500">{ticket.ticketNumber} · {t(CATEGORY[ticket.category] ?? ticket.category)} · {formatDate(ticket.createdDate)}</div>
        </div>
        <Status status={ticket.status} />
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {row("Product", ticket.productName)}
        {row("Serial number", ticket.serialNumber)}
        {row("Invoice", ticket.invoiceNumber)}
      </dl>
      {ticket.description && <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-white/5 dark:text-gray-200" dir="auto">{ticket.description}</p>}
      {ticket.resolution && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          <div className="text-xs font-semibold">{t("How it was resolved")}</div>
          <div className="whitespace-pre-wrap" dir="auto">{ticket.resolution}</div>
        </div>
      )}
      {ticket.canConfirm && (
        <div className="flex flex-wrap items-center gap-3" data-portal-confirm>
          <span className="text-sm text-slate-700 dark:text-gray-200">{t("Did this solve it? If not, write to us below.")}</span>
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={solved}><Check className="h-4 w-4" /> {t("It's solved")}</button>
        </div>
      )}
      <ol className="space-y-2" data-portal-events>
        {(ticket.events ?? []).map((e) => (
          <li key={e.id} className={`flex ${e.fromCustomer ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[88%] rounded-xl px-3 py-2 text-sm ${e.fromCustomer ? "bg-cyan-50 dark:bg-cyan-900/40" : e.kind === "REPLY" ? "bg-slate-100 dark:bg-white/10" : "bg-transparent text-xs text-slate-500"}`}>
              <div className="text-[11px] text-slate-500 dark:text-gray-400">
                {[eventLine(e), e.kind === "REPLY" ? e.byName : null, formatDateTime(e.at)].filter(Boolean).join(" · ")}
              </div>
              {e.text && <div className="mt-1 whitespace-pre-wrap break-words text-slate-800 dark:text-gray-100" dir="auto">{e.text}</div>}
            </div>
          </li>
        ))}
      </ol>
      {closed ? (
        <p className="text-xs text-slate-500">{t("This request is closed. If you still need help, please open a new one.")}</p>
      ) : (
        <div className="space-y-2">
          <textarea className={INPUT} rows={3} maxLength={10000} dir="auto" value={text} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder={t("Write to us…")} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">{ticket.status === "RESOLVED" ? t("Writing again reopens the request.") : ""}</span>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !text.trim()} onClick={write}><Send className="h-4 w-4" /> {t(busy ? "Sending…" : "Send")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The Support tab: the customer's requests, a new one, and one request's conversation. */
export default function PortalSupport({ invoices }: { invoices: string[] }) {
  const [list, setList] = useState<PortalTicket[] | null>(null);
  const [open, setOpen] = useState<PortalTicket | null>(null);
  const [writing, setWriting] = useState(false);

  const load = useCallback(() => {
    axios.get<PortalTicket[]>(API).then((r) => setList(r.data || []))
      .catch((err) => {
        setList([]);
        ToasterService.error(t("Your requests could not be loaded"), said(err, "Please try again."));
      });
  }, []);
  useEffect(load, [load]);

  const show = (x: PortalTicket) => axios.get<PortalTicket>(`${API}/${x.id}`).then((r) => setOpen(r.data))
    .catch((err) => ToasterService.error(t("The request could not be opened"), said(err, "Please try again.")));
  const changed = (x: PortalTicket) => {
    setOpen(x);
    load();
  };

  if (writing) return <NewRequest invoices={invoices} onCancel={() => setWriting(false)} onOpened={(x) => { setWriting(false); changed(x); }} />;
  if (open) return <RequestDetail ticket={open} onBack={() => setOpen(null)} onChanged={changed} />;
  return (
    <div className={`${CARD} overflow-x-auto`} data-portal-support>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3 dark:border-gray-800">
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-gray-300"><LifeBuoy className="h-4 w-4 text-cyan-600" /> {t("A complaint, a repair or a question? Write to us here and follow the answer.")}</div>
        <button type="button" className={PRIMARY_BUTTON} onClick={() => setWriting(true)}><Plus className="h-4 w-4" /> {t("New request")}</button>
      </div>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
          <th className={TH}>{t("Request")}</th><th className={TH}>{t("Subject")}</th><th className={TH}>{t("Opened")}</th><th className={TH}>{t("Status")}</th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {list === null ? (
            <tr><td colSpan={4} className="px-3 py-8 text-center text-sm text-slate-400">{t("Loading...")}</td></tr>
          ) : list.length === 0 ? (
            <tr><td colSpan={4} className="px-3 py-8 text-center text-sm text-slate-400">{t("No requests yet.")}</td></tr>
          ) : list.map((x) => (
            <tr key={x.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => void show(x)}>
              <td className={`${CELL} font-medium text-cyan-700 dark:text-cyan-300`}>{x.ticketNumber}</td>
              <td className={TD} dir="auto">{x.subject}</td>
              <td className={`${TD} whitespace-nowrap`}>{formatDate(x.createdDate)}</td>
              <td className={TD}><Status status={x.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
