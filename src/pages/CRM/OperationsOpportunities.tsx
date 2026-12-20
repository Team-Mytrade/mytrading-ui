import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router";
import { EyeOff, Handshake, ListTodo, Radar, RefreshCw, SlidersHorizontal, Undo2 } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PaginatedPopup from "../../components/common/unpopup";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatDate, formatDateTime, formatMoney } from "../../company/format";
import { PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { SelectField } from "../reports/center/reportKit";
import { DialogFooter } from "../Invoice/invoiceUi";
import { t, useLanguage } from "../../i18n/i18n";
import { apiError, CRM_API, fieldErrorOf } from "./crmShared";
import { tx } from "./operationsOpportunitiesText";

/**
 * CRM → Opportunities from operations (backlog 8.7.4 step 1): customers worth contacting because of something the system
 * already knows (a maintenance contract or a warranty ending). A person makes a deal or a task of it, or dismisses it.
 */
const API = `${CRM_API}/operation-signals`;

type Reason = "AMC_ENDING" | "WARRANTY_ENDING";
type Mode = "OFF" | "PROPOSE" | "TASK";
interface Item { productId: number | null; productName: string | null; quantity: number; serials: string | null }
interface Signal {
  id: number; reason: Reason; sourceId: number; customerId: number | null; customerName: string | null; reference: string | null; subject: string | null;
  dueOn: string; estimatedValue: number | null; owner: string | null; ownerName: string | null; status: "OPEN" | "DEAL" | "TASK" | "DISMISSED";
  foundOn: string; dealId: number | null; activityId: number | null; dismissReason: string | null; decidedBy: string | null; decidedOn: string | null; items: Item[];
}
interface Rules { enabled: boolean; daysAhead: number; modes: Record<Reason, Mode>; lastLookedAt: string | null }
interface Listing { today: string; rules: Rules; canSetUp: boolean; canSeeValue: boolean; signals: Signal[] }

const REASONS: Record<Reason, string> = { AMC_ENDING: "Maintenance contract ending", WARRANTY_ENDING: "Warranty ending" };
const MODES: { mode: Mode; label: string }[] = [{ mode: "OFF", label: "Off" }, { mode: "PROPOSE", label: "Suggest" }, { mode: "TASK", label: "Make a task by itself" }];
const INPUT = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const SMALL = "block text-xs text-slate-500 dark:text-gray-400";

const message = (err: unknown, fallback: string) => {
  const text = apiError(err, fallback);
  return t(Object.values(fieldErrorOf(text))[0] || text);
};

/** Keeps a code or a Latin name in its own order inside an Arabic sentence. */
const apart = (text?: string | null) => `\u2068${text ?? ""}\u2069`;

const why = (s: Signal, today: string) => {
  const over = s.dueOn < today;
  const vars = { number: apart(s.reference), date: apart(formatDate(s.dueOn)) };
  if (s.reason === "AMC_ENDING") {
    return tx(over ? "{number} ({name}) ended on {date} and wasn't renewed." : "{number} ({name}) ends on {date} and isn't renewed.", { ...vars, name: apart(s.subject) });
  }
  const n = s.items.reduce((sum, i) => sum + i.quantity, 0);
  return tx(over ? "The warranty on {n} units of invoice {number} ended from {date}; no maintenance contract covers them."
    : "The warranty on {n} units of invoice {number} ends from {date}; no maintenance contract covers them.", { ...vars, n });
};

const DismissDialog: React.FC<{ signal: Signal | null; onClose: () => void; onDone: () => void }> = ({ signal, onClose, onDone }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(""); }, [signal]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!signal) return;
    setBusy(true);
    try {
      await axios.put(`${API}/${signal.id}/dismiss`, { reason }, { quiet: true } as object);
      onDone();
    } catch (err) {
      ToasterService.error(message(err, tx("It could not be done")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PaginatedPopup isOpen={!!signal} title={tx("Dismiss")} subtitle={signal?.customerName ?? ""} onClose={onClose} maxWidthClassName="max-w-lg"
      content={
        <form onSubmit={save} className="flex flex-col">
          <label className="block px-4 py-3 text-sm text-slate-700 sm:px-5 dark:text-gray-200">
            {tx("Why isn't it an opportunity?")}
            <textarea required maxLength={300} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`mt-1 w-full ${INPUT}`} />
            <span className={`mt-1 ${SMALL}`}>{tx("It isn't suggested again for the same contract or invoice. You can put it back.")}</span>
          </label>
          <DialogFooter onCancel={onClose} submitLabel={tx("Dismiss")} busy={busy} />
        </form>
      }
    />
  );
};

const SettingsDialog: React.FC<{ rules: Rules | null; onClose: () => void; onSaved: (rules: Rules) => void }> = ({ rules, onClose, onSaved }) => {
  const [draft, setDraft] = useState<Rules | null>(rules);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDraft(rules); }, [rules]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    try {
      const { data } = await axios.put<Rules>(`${API}/settings`, { enabled: draft.enabled, daysAhead: draft.daysAhead, modes: draft.modes }, { quiet: true } as object);
      ToasterService.success(tx("Settings saved"));
      onSaved(data);
    } catch (err) {
      ToasterService.error(message(err, tx("The settings could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PaginatedPopup isOpen={!!rules} title={tx("What to look for")} onClose={onClose} maxWidthClassName="max-w-lg"
      content={draft && (
        <form onSubmit={save} className="flex flex-col">
          <div className="space-y-4 px-4 py-3 text-sm text-slate-700 sm:px-5 dark:text-gray-200">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} />
              {tx("Look for opportunities in operations")}
            </label>
            <label className="block">
              {tx("Days before something ends")}
              <input type="number" min={7} max={180} required value={draft.daysAhead || ""} onChange={(e) => setDraft({ ...draft, daysAhead: Number(e.target.value) })}
                className={`mt-1 block w-28 ${INPUT}`} />
            </label>
            {(Object.keys(REASONS) as Reason[]).map((reason) => (
              <label key={reason} className="block">
                {tx(REASONS[reason])}
                <select value={draft.modes[reason]} onChange={(e) => setDraft({ ...draft, modes: { ...draft.modes, [reason]: e.target.value as Mode } })}
                  className={`mt-1 block w-full ${INPUT}`}>
                  {MODES.map((m) => <option key={m.mode} value={m.mode}>{tx(m.label)}</option>)}
                </select>
              </label>
            ))}
            <p className={SMALL}>{tx("A deal is always a person's decision.")} {tx("Warranties need serial numbers on the invoice, and a warranty term in CRM Settings or a warranty date on the serial.")}</p>
          </div>
          <DialogFooter onCancel={onClose} submitLabel={t("Save")} busy={busy} />
        </form>
      )}
    />
  );
};

export default function OperationsOpportunities() {
  useLanguage();
  const { canCreate, canUpdate } = usePermissions();
  const [data, setData] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState("");
  const [show, setShow] = useState("OPEN");
  const [busy, setBusy] = useState(false);
  const [dismissing, setDismissing] = useState<Signal | null>(null);
  const [setUp, setSetUp] = useState<Rules | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    return axios.get<Listing>(API, { quiet: true } as object)
      .then((r) => setData(r.data && Array.isArray(r.data.signals) ? r.data : null))
      .catch((e) => { setData(null); ToasterService.error(message(e, tx("The opportunities could not be loaded"))); })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await work();
      if (done) ToasterService.success(done);
    } catch (e) {
      ToasterService.error(message(e, tx("It could not be done")));
    } finally {
      setBusy(false);
      load();
    }
  };
  const look = () => act(async () => {
    const { data: r } = await axios.post<{ found: number; gone: number; notRead: Reason[] }>(`${API}/look`, null, { quiet: true } as object);
    ToasterService.success(tx("New: {found}. No longer apply: {gone}.", { found: r.found, gone: r.gone }));
    if (r.notRead.length > 0) {
      ToasterService.error(tx("Could not be read just now: {reasons}. What was listed stays.", { reasons: r.notRead.map((x) => tx(REASONS[x])).join(", ") }));
    }
  });
  const decide = (s: Signal, what: "deal" | "task") =>
    act(() => axios.post(`${API}/${s.id}/${what}`, null, { quiet: true } as object), tx(what === "deal" ? "Deal made for {name}" : "Task made for {name}", { name: s.customerName ?? "" }));

  const rules = data?.rules;
  const today = data?.today ?? "";
  const rows = useMemo(() => (data?.signals ?? []).filter((s) => (show === "OPEN") === (s.status === "OPEN") && (!reason || s.reason === reason)), [data, show, reason]);

  const columns: ColumnDef<Signal>[] = [
    {
      key: "customerName", label: t("Customer"), sortable: true, minWidth: 120,
      render: (s) => <Link className="text-sm font-semibold text-slate-900 hover:underline dark:text-white" to={`/crm-view/customers/${s.customerId}`}>{s.customerName}</Link>,
    },
    {
      key: "reason", label: tx("Why"), sortable: true, minWidth: 210,
      render: (s) => (
        <span className="text-sm">
          <span className="font-medium text-amber-700 dark:text-amber-400">{tx(REASONS[s.reason])}</span>
          <span className={SMALL}>{why(s, today)}</span>
        </span>
      ),
    },
    {
      key: "items", label: tx("Products"), minWidth: 130, exportValueGetter: (s) => s.items.map((i) => `${i.productName ?? ""} × ${i.quantity}`).join(", "),
      render: (s) => (
        <span className="text-sm">
          {s.items.length === 0 && tx("Everything of the customer's")}
          {s.items.slice(0, 3).map((i, n) => (
            <span key={n} className="block">
              {i.productName ?? "—"}{i.quantity > 1 && ` × ${i.quantity}`}
              {i.serials && <span className={`${SMALL} truncate`} title={i.serials}><bdi dir="ltr">{i.serials}</bdi></span>}
            </span>
          ))}
          {s.items.length > 3 && <span className={SMALL}>+{s.items.length - 3}</span>}
        </span>
      ),
    },
    { key: "dueOn", label: tx("Date"), sortable: true, minWidth: 85, render: (s) => <span className="text-sm">{formatDate(s.dueOn)}</span> },
    ...(data?.canSeeValue ? [{
      key: "estimatedValue", label: tx("Value"), sortable: true, minWidth: 85, headerClassName: "text-right", className: "text-right",
      render: (s: Signal) => <span className="text-sm">{s.estimatedValue == null ? "—" : formatMoney(s.estimatedValue)}</span>,
    } as ColumnDef<Signal>] : []),
    {
      key: "ownerName", label: tx("Looked after by"), sortable: true, minWidth: 95, sortValueGetter: (s) => s.ownerName ?? s.owner ?? "",
      render: (s) => <span className="text-sm">{s.ownerName ?? s.owner ?? tx("Nobody yet")}</span>,
    },
    show === "OPEN" ? {
      key: "actions", label: t("Actions"), minWidth: 115,
      render: (s) => (
        <span className="inline-flex gap-1">
          {canCreate && <button type="button" disabled={busy} className={ROW_ICON_BUTTON} title={tx("Make a deal")} aria-label={tx("Make a deal")} onClick={() => decide(s, "deal")}><Handshake size={16} /></button>}
          {canCreate && <button type="button" disabled={busy} className={ROW_ICON_BUTTON} title={tx("Make a task")} aria-label={tx("Make a task")} onClick={() => decide(s, "task")}><ListTodo size={16} /></button>}
          {canUpdate && <button type="button" disabled={busy} className={ROW_ICON_BUTTON} title={tx("Dismiss")} aria-label={tx("Dismiss")} onClick={() => setDismissing(s)}><EyeOff size={16} /></button>}
        </span>
      ),
    } : {
      key: "status", label: t("Status"), sortable: true, minWidth: 190,
      render: (s) => (
        <span className="text-sm">
          {tx(s.status === "DEAL" ? "Deal made" : s.status === "TASK" ? "Task made" : "Dismissed")}
          <span className={SMALL}>{formatDate(s.decidedOn)} · {s.decidedBy ?? tx("by a rule")}</span>
          {s.dismissReason && <span className={SMALL}>{s.dismissReason}</span>}
          {s.dealId && <Link className="text-xs text-cyan-700 hover:underline dark:text-cyan-400" to={`/opportunities?editId=${s.dealId}`}>{tx("Open the deal")}</Link>}
          {s.status === "DISMISSED" && canUpdate && (
            <button type="button" disabled={busy} className="inline-flex items-center gap-1 text-xs text-cyan-700 hover:underline dark:text-cyan-400"
              onClick={() => act(() => axios.put(`${API}/${s.id}/put-back`, null, { quiet: true } as object), tx("{name} is back on the list", { name: s.customerName ?? "" }))}>
              <Undo2 size={12} /> {tx("Put back")}
            </button>
          )}
        </span>
      ),
    },
  ];

  const off = !!rules && !rules.enabled;
  return (
    <>
      <PageMeta title={tx("Opportunities from operations")} description="Customers worth contacting because of something in operations" />
      <PageBreadcrumb pageTitle="Opportunities from operations" />
      <div className={`${PAGE_BODY} space-y-4`}>
        {off && data.signals.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-transparent dark:bg-[#191919]">
            <Radar className="h-12 w-12 text-gray-400" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx("Opportunities from operations are switched off")}</p>
            <p className="max-w-xl text-sm text-slate-500 dark:text-gray-400">{tx("Turned on, this page lists customers whose maintenance contract or warranty is about to end, so someone can offer a renewal or a contract. Nothing is sent to customers.")}</p>
            {data.canSetUp && canUpdate
              ? <button type="button" className={PRIMARY_BUTTON} onClick={() => setSetUp({ ...rules, enabled: true })}>{tx("Turn on")}</button>
              : <p className="text-sm text-slate-500 dark:text-gray-400">{tx("Ask a CRM admin to turn it on.")}</p>}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap gap-3">
                <SelectField label={tx("Reason")} value={reason} allLabel={tx("All reasons")} onChange={setReason}
                  options={(Object.keys(REASONS) as Reason[]).map((r) => ({ value: r, label: tx(REASONS[r]) }))} />
                <label className="text-xs text-slate-600 dark:text-gray-300">
                  {tx("Show")}
                  <select value={show} onChange={(e) => setShow(e.target.value)} className={`mt-1 block w-64 max-w-full ${INPUT}`}>
                    <option value="OPEN">{tx("Waiting for a decision")}</option>
                    <option value="DECIDED">{tx("Decided in the last 90 days")}</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {data?.canSetUp && canUpdate && rules && (
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setSetUp(rules)}><SlidersHorizontal size={16} /> {tx("Settings")}</button>
                )}
                {canCreate && !off && (
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy || loading} onClick={look}>
                    <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> {tx("Look now")}
                  </button>
                )}
              </div>
            </div>
            <p className={SMALL}>
              {off ? tx("Opportunities from operations are switched off") : tx("Looked every morning.")}
              {rules?.lastLookedAt && ` ${tx("Last looked {when}", { when: formatDateTime(rules.lastLookedAt) })}`}
            </p>
            <ReusableTable data={rows} columns={columns} pageSize={25} loading={loading} defaultSortKey="dueOn" defaultSortOrder={show === "OPEN" ? "asc" : "desc"}
              searchable searchFields={["customerName", "reference", "subject"]} searchPlaceholder={tx("Search customers, contracts and invoices")}
              emptyState={
                <div className="flex flex-col items-center justify-center py-8">
                  <Radar className="mb-3 h-12 w-12 text-gray-400" />
                  <p className="text-sm text-gray-500">{tx(show === "OPEN" ? "Nothing is waiting. New ones are looked for every morning." : "Nothing was decided in the last 90 days.")}</p>
                </div>
              } />
          </>
        )}
      </div>
      <DismissDialog signal={dismissing} onClose={() => setDismissing(null)} onDone={() => { setDismissing(null); load(); }} />
      <SettingsDialog rules={setUp} onClose={() => setSetUp(null)} onSaved={(saved) => { setSetUp(null); if (saved.enabled && canCreate) look(); else load(); }} />
    </>
  );
}
