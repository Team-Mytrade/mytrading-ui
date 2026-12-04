import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { PencilSquareIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { AddButton } from "../../components/common/AddButton";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError, contactsOfCustomers, fieldErrorOf } from "./crmShared";
import { useMyUsername } from "./crmOwnership";

// CRM → Service tickets (backlog 8.5.7, step 1): complaints, repairs and questions after the sale, opened by staff.
// Nothing is deleted: a ticket opened by mistake is closed.

const API = "/v1/api/crm/tickets";
const LEADS_API = "/v1/api/crm/leads";
const CUSTOMERS_API = "/v1/api/common/customers";

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const AREA =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const STATUS_LABELS: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", WAITING: "Waiting on customer", RESOLVED: "Resolved", CLOSED: "Closed" };
const PRIORITY_LABELS: Record<string, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" };
const CATEGORY_LABELS: Record<string, string> = { COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", QUESTION: "Question", RETURN: "Return", OTHER: "Other" };
const CHANNEL_LABELS: Record<string, string> = { PHONE: "Phone", EMAIL: "Email", WHATSAPP: "WhatsApp", WALK_IN: "In person", PORTAL: "Portal", OTHER: "Other" };
const STATUS_COLORS: Record<string, string> = {
  OPEN: "bg-cyan-50 text-cyan-700", IN_PROGRESS: "bg-amber-50 text-amber-700", WAITING: "bg-violet-50 text-violet-700",
  RESOLVED: "bg-emerald-50 text-emerald-700", CLOSED: "bg-gray-100 text-gray-600",
};
const PRIORITY_COLORS: Record<string, string> = { LOW: "text-gray-500", MEDIUM: "text-slate-700", HIGH: "text-orange-600", URGENT: "font-semibold text-red-600" };
const FILTERS = ["ACTIVE", "OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED", "ALL"];
const DONE = new Set(["RESOLVED", "CLOSED"]);

interface TicketEvent { id: number; kind: string; newStatus?: string | null; text?: string | null; byName?: string | null; at?: string | null }
interface Ticket {
  id: number; ticketNumber: string; subject: string; description?: string | null; status: string; priority: string; category: string; channel: string;
  customerId?: number | null; customerName?: string | null; leadId?: number | null; leadName?: string | null; contactId?: number | null; contactName?: string | null;
  productId?: number | null; productName?: string | null; serialNumber?: string | null; invoiceId?: number | null; invoiceNumber?: string | null;
  assignedTo?: string | null; assignedToName?: string | null; createdDate?: string | null; resolvedAt?: string | null; closedAt?: string | null;
  resolution?: string | null; events?: TicketEvent[];
}
interface Customer { id: number; customerName?: string; contacts?: { id: number; fullName: string }[] }
interface Lead { id: number; name?: string; companyName?: string; status?: string }

interface Draft {
  id?: number; subject: string; description: string; priority: string; category: string; channel: string;
  forWho: "customer" | "lead"; customerId: string; leadId: string; contactId: string;
  productName: string; serialNumber: string; invoiceNumber: string; assignedTo: string;
}

const label = (labels: Record<string, string>, value?: string | null) => (value ? t(labels[value] ?? value) : "—");
const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};
const StatusPill = ({ status }: { status: string }) => (
  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"}`}>{label(STATUS_LABELS, status)}</span>
);

function Dialog({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="ticket-dialog-title"
        className={`flex max-h-[calc(100dvh-2rem)] w-full ${wide ? "max-w-3xl" : "max-w-2xl"} flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900`}>
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="ticket-dialog-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

const Select = ({ title, value, labels, onChange }: { title: string; value: string; labels: Record<string, string>; onChange: (v: string) => void }) => (
  <label className="block">
    <span className={LABEL}>{t(title)}</span>
    <select className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
      {Object.entries(labels).map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
    </select>
  </label>
);

function Editor({ draft, customers, leads, saving, onChange, onCancel, onSave }: {
  draft: Draft; customers: Customer[]; leads: Lead[]; saving: boolean; onChange: (d: Draft) => void; onCancel: () => void; onSave: () => void;
}) {
  const { users } = useUserDirectory();
  const contacts = useMemo(() => contactsOfCustomers(customers).filter((c) => String(c.customerId) === draft.customerId), [customers, draft.customerId]);
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const who = draft.forWho === "customer" ? draft.customerId : draft.leadId;
  return (
    <Dialog title={t(draft.id ? "Edit ticket" : "New ticket")} onClose={onCancel}
      footer={<>
        <button type="button" onClick={onCancel} disabled={saving} className={BUTTON}>{t("Cancel")}</button>
        <button type="button" onClick={onSave} disabled={saving || !draft.subject.trim() || !who} className={PRIMARY}>{saving ? t("Saving…") : t("Save")}</button>
      </>}>
      <label className="block">
        <span className={LABEL}>{t("Subject")} *</span>
        <input className={INPUT} maxLength={200} value={draft.subject} onChange={(e) => set({ subject: e.target.value })} placeholder={t("e.g. Split AC not cooling")} />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="block">
          <span className={LABEL}>{t("For")}</span>
          <select className={INPUT} value={draft.forWho} onChange={(e) => set({ forWho: e.target.value as Draft["forWho"], customerId: "", leadId: "", contactId: "" })}>
            <option value="customer">{t("Customer")}</option>
            <option value="lead">{t("Lead")}</option>
          </select>
        </label>
        {draft.forWho === "customer" ? (
          <>
            <label className="block">
              <span className={LABEL}>{t("Customer")} *</span>
              <select className={INPUT} value={draft.customerId} onChange={(e) => set({ customerId: e.target.value, contactId: "" })}>
                <option value="">{t("Choose…")}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.customerName}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>{t("Contact")}</span>
              <select className={INPUT} value={draft.contactId} disabled={!contacts.length} onChange={(e) => set({ contactId: e.target.value })}>
                <option value="">{t("None")}</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </select>
            </label>
          </>
        ) : (
          <label className="block sm:col-span-2">
            <span className={LABEL}>{t("Lead")} *</span>
            <select className={INPUT} value={draft.leadId} onChange={(e) => set({ leadId: e.target.value })}>
              <option value="">{t("Choose…")}</option>
              {leads.map((l) => <option key={l.id} value={l.id}>{l.name}{l.companyName ? ` · ${l.companyName}` : ""}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Select title="Category" value={draft.category} labels={CATEGORY_LABELS} onChange={(category) => set({ category })} />
        <Select title="Priority" value={draft.priority} labels={PRIORITY_LABELS} onChange={(priority) => set({ priority })} />
        <Select title="Came in by" value={draft.channel} labels={CHANNEL_LABELS} onChange={(channel) => set({ channel })} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="block">
          <span className={LABEL}>{t("Product")}</span>
          <input className={INPUT} maxLength={200} value={draft.productName} onChange={(e) => set({ productName: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Serial number")}</span>
          <input className={INPUT} maxLength={100} value={draft.serialNumber} onChange={(e) => set({ serialNumber: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Invoice number")}</span>
          <input className={INPUT} maxLength={50} value={draft.invoiceNumber} onChange={(e) => set({ invoiceNumber: e.target.value })} />
        </label>
      </div>
      <label className="block">
        <span className={LABEL}>{t("Assigned to")}</span>
        <select className={INPUT} value={draft.assignedTo} onChange={(e) => set({ assignedTo: e.target.value })}>
          {userOptions(users, draft.assignedTo).map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={LABEL}>{t("What the customer reported")}</span>
        <textarea className={AREA} rows={4} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
      </label>
    </Dialog>
  );
}

const EVENT_TEXT: Record<string, string> = { OPENED: "Opened the ticket", COMMENT: "Comment", STATUS: "Moved to", ASSIGNED: "Assigned", CHANGED: "Changed" };

function Detail({ ticket, canCreate, canUpdate, onClose, onEdit, onChanged }: {
  ticket: Ticket; canCreate: boolean; canUpdate: boolean; onClose: () => void; onEdit: () => void; onChanged: (t: Ticket) => void;
}) {
  const [comment, setComment] = useState("");
  const [move, setMove] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const done = DONE.has(ticket.status);
  // Resolving needs what was done; reopening a finished ticket needs why
  const needsNote = move === "RESOLVED" || (done && move !== null && !DONE.has(move));

  const send = async (call: () => Promise<{ data: Ticket }>, ok: string, failed: string) => {
    try {
      setBusy(true);
      const { data } = await call();
      onChanged(data);
      ToasterService.success(t(ok));
      return true;
    } catch (err) {
      ToasterService.error(t(messageOf(err, failed)));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const addComment = async () => {
    if (await send(() => axios.post<Ticket>(`${API}/${ticket.id}/comments`, { text: comment }), "Comment added", "The comment could not be added")) setComment("");
  };
  const moveTo = async () => {
    if (!move) return;
    if (await send(() => axios.put<Ticket>(`${API}/${ticket.id}/status`, { status: move, note: note || null }), "Ticket updated", "The ticket could not be updated")) {
      setMove(null);
      setNote("");
    }
  };
  const moves = done ? ["IN_PROGRESS", ...(ticket.status === "RESOLVED" ? ["CLOSED"] : [])]
    : Object.keys(STATUS_LABELS).filter((s) => s !== ticket.status);
  const row = (name: string, value?: React.ReactNode) => (
    <div><dt className="text-xs text-slate-500">{t(name)}</dt><dd className="text-sm text-gray-800 dark:text-gray-100">{value || "—"}</dd></div>
  );

  return (
    <Dialog wide title={`${ticket.ticketNumber} · ${ticket.subject}`} onClose={onClose}
      footer={canUpdate ? <button type="button" onClick={onEdit} className={`${BUTTON} inline-flex items-center gap-1`}><PencilSquareIcon className="h-4 w-4" />{t("Edit")}</button> : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={ticket.status} />
        <span className={`text-xs ${PRIORITY_COLORS[ticket.priority] ?? ""}`}>{label(PRIORITY_LABELS, ticket.priority)}</span>
        <span className="text-xs text-slate-500">{label(CATEGORY_LABELS, ticket.category)} · {label(CHANNEL_LABELS, ticket.channel)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {row(ticket.customerId ? "Customer" : "Lead", ticket.customerName || ticket.leadName)}
        {row("Contact", ticket.contactName)}
        {row("Assigned to", ticket.assignedToName || ticket.assignedTo)}
        {row("Product", ticket.productName)}
        {row("Serial number", ticket.serialNumber)}
        {row("Invoice number", ticket.invoiceNumber)}
        {row("Opened", formatDateTime(ticket.createdDate))}
        {ticket.resolvedAt && row("Resolved", formatDateTime(ticket.resolvedAt))}
        {ticket.closedAt && row("Closed", formatDateTime(ticket.closedAt))}
      </dl>
      {ticket.description && <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-200">{ticket.description}</p>}
      {ticket.resolution && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <div className="text-xs font-semibold">{t("Resolution")}</div>
          <div className="whitespace-pre-wrap">{ticket.resolution}</div>
        </div>
      )}

      {canUpdate && (
        <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
          <div className="mb-2 text-xs font-semibold text-slate-600">{t(done ? "Reopen or close" : "Move to")}</div>
          <div className="flex flex-wrap gap-2">
            {moves.map((s) => (
              <button key={s} type="button" disabled={busy} onClick={() => setMove(move === s ? null : s)}
                className={`h-8 rounded-lg border px-3 text-xs font-medium ${move === s ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-gray-200 text-gray-700 hover:bg-gray-50"}`}>
                {done && s === "IN_PROGRESS" ? t("Reopen") : label(STATUS_LABELS, s)}
              </button>
            ))}
          </div>
          {move && (
            <div className="mt-3 space-y-2">
              <textarea className={AREA} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={t(move === "RESOLVED" ? "What was done to resolve it *" : needsNote ? "Why it is reopened *" : "Note (optional)")} />
              <div className="flex justify-end">
                <button type="button" disabled={busy || (needsNote && !note.trim())} onClick={moveTo} className={PRIMARY}>{t("Save")}</button>
              </div>
            </div>
          )}
        </div>
      )}

      <div>
        <div className="mb-2 text-xs font-semibold text-slate-600">{t("History")}</div>
        <ol className="space-y-2">
          {(ticket.events ?? []).map((e) => (
            <li key={e.id} className="rounded-lg border border-gray-100 p-2 text-sm dark:border-gray-800">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                <span>
                  <span className="font-medium text-slate-700 dark:text-gray-200">{e.byName || "—"}</span> · {t(EVENT_TEXT[e.kind] ?? e.kind)}
                  {e.kind === "STATUS" && e.newStatus ? ` ${label(STATUS_LABELS, e.newStatus)}` : ""}
                </span>
                <span>{formatDateTime(e.at)}</span>
              </div>
              {e.text && <div className="mt-1 whitespace-pre-wrap text-gray-800 dark:text-gray-100">{e.text}</div>}
            </li>
          ))}
        </ol>
        {canCreate && (
          <div className="mt-3 space-y-2">
            <textarea className={AREA} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("Add a comment")} />
            <div className="flex justify-end">
              <button type="button" disabled={busy || !comment.trim()} onClick={addComment} className={PRIMARY}>{t("Add comment")}</button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

const blank = (me: string | null): Draft => ({
  subject: "", description: "", priority: "MEDIUM", category: "QUESTION", channel: "PHONE", forWho: "customer", customerId: "", leadId: "", contactId: "",
  productName: "", serialNumber: "", invoiceNumber: "", assignedTo: me || "",
});
const draftOf = (x: Ticket): Draft => ({
  id: x.id, subject: x.subject, description: x.description || "", priority: x.priority, category: x.category, channel: x.channel,
  forWho: x.customerId ? "customer" : "lead", customerId: x.customerId ? String(x.customerId) : "", leadId: x.leadId ? String(x.leadId) : "",
  contactId: x.contactId ? String(x.contactId) : "", productName: x.productName || "", serialNumber: x.serialNumber || "",
  invoiceNumber: x.invoiceNumber || "", assignedTo: x.assignedTo || "",
});

export default function Tickets() {
  const { canCreate, canUpdate } = usePermissions();
  const me = useMyUsername();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("ACTIVE");
  const [mine, setMine] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [open, setOpen] = useState<Ticket | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const query: Record<string, string> = {};
    if (filter !== "ALL") query.status = filter;
    if (mine && me) query.assignedTo = me;
    axios.get<Ticket[]>(API, { params: query })
      .then((res) => setTickets(res.data || []))
      .catch((err) => ToasterService.error(t(apiError(err, "Tickets could not be loaded"))))
      .finally(() => setLoading(false));
  }, [filter, mine, me]);
  useEffect(load, [load]);

  useEffect(() => {
    Promise.allSettled([axios.get(CUSTOMERS_API), axios.get(LEADS_API)]).then(([c, l]) => {
      if (c.status === "fulfilled") setCustomers(c.value.data || []);
      if (l.status === "fulfilled") setLeads((l.value.data || []).filter((x: Lead) => x.status !== "CONVERTED"));
    });
  }, []);

  // A bell alert links to /tickets?show=<id>
  const showId = params.get("show");
  useEffect(() => {
    if (!showId) return;
    axios.get<Ticket>(`${API}/${showId}`).then((res) => setOpen(res.data))
      .catch((err) => ToasterService.error(t(apiError(err, "The ticket could not be opened"))));
  }, [showId]);
  const closeDetail = () => {
    setOpen(null);
    if (showId) {
      params.delete("show");
      setParams(params, { replace: true });
    }
  };
  const openTicket = (row: Ticket) => axios.get<Ticket>(`${API}/${row.id}`).then((res) => setOpen(res.data))
    .catch((err) => ToasterService.error(t(apiError(err, "The ticket could not be opened"))));
  const changed = (x: Ticket) => {
    setOpen(x);
    load();
  };

  const save = async () => {
    if (!draft) return;
    const body = {
      subject: draft.subject.trim(), description: draft.description, priority: draft.priority, category: draft.category, channel: draft.channel,
      customerId: draft.forWho === "customer" && draft.customerId ? Number(draft.customerId) : null,
      leadId: draft.forWho === "lead" && draft.leadId ? Number(draft.leadId) : null,
      contactId: draft.forWho === "customer" && draft.contactId ? Number(draft.contactId) : null,
      productName: draft.productName, serialNumber: draft.serialNumber, invoiceNumber: draft.invoiceNumber, assignedTo: draft.assignedTo,
    };
    try {
      setSaving(true);
      const { data } = draft.id ? await axios.put<Ticket>(`${API}/${draft.id}`, body) : await axios.post<Ticket>(API, body);
      ToasterService.success(draft.id ? t("Ticket saved") : `${t("Ticket opened")}: ${data.ticketNumber}`);
      setDraft(null);
      setOpen(data);
      load();
    } catch (err) {
      ToasterService.error(t(messageOf(err, "The ticket could not be saved")));
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Ticket>[] = [
    { key: "ticketNumber", label: t("Ticket"), sortable: true, render: (r) => <span className="font-medium text-cyan-700">{r.ticketNumber}</span> },
    { key: "subject", label: t("Subject"), sortable: true },
    { key: "customerName", label: t("Customer / lead"), sortable: true, sortValueGetter: (r) => r.customerName || r.leadName || "", render: (r) => r.customerName || r.leadName || "—" },
    { key: "category", label: t("Category"), sortable: true, render: (r) => label(CATEGORY_LABELS, r.category) },
    { key: "priority", label: t("Priority"), sortable: true, render: (r) => <span className={PRIORITY_COLORS[r.priority] ?? ""}>{label(PRIORITY_LABELS, r.priority)}</span> },
    { key: "status", label: t("Status"), sortable: true, render: (r) => <StatusPill status={r.status} /> },
    { key: "assignedToName", label: t("Assigned to"), sortable: true, render: (r) => r.assignedToName || r.assignedTo || t("Unassigned") },
    { key: "createdDate", label: t("Opened"), sortable: true, render: (r) => formatDateTime(r.createdDate) },
  ];

  return (
    <>
      <PageMeta title={t("Service tickets")} description="Complaints, repairs and questions after the sale" />
      <PageBreadcrumb pageTitle="Service tickets" />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)}
                className={`h-8 rounded-lg px-3 text-xs font-medium ${filter === f ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`}>
                {f === "ACTIVE" ? t("Not finished") : f === "ALL" ? t("All") : label(STATUS_LABELS, f)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
              {t("Only mine")}
            </label>
            {canCreate && <AddButton label={t("New ticket")} onClick={() => setDraft(blank(me))} />}
          </div>
        </div>
        <ReusableTable
          data={tickets}
          columns={columns}
          pageSize={10}
          defaultSortKey="createdDate"
          defaultSortOrder="desc"
          loading={loading}
          searchFields={["ticketNumber", "subject", "customerName", "leadName", "serialNumber", "invoiceNumber"]}
          onRowClick={openTicket}
          emptyState={<div className="py-12 text-center text-sm text-slate-500">{t("No tickets here.")}</div>}
        />
      </div>
      {open && !draft && (
        <Detail ticket={open} canCreate={canCreate} canUpdate={canUpdate} onClose={closeDetail} onEdit={() => setDraft(draftOf(open))} onChanged={changed} />
      )}
      {draft && <Editor draft={draft} customers={customers} leads={leads} saving={saving} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />}
    </>
  );
}
