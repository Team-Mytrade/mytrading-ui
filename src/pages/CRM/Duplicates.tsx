import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { DocumentDuplicateIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { usePermissions } from "../../access/usePermissions";
import { hasPermission } from "../../access/access";
import { t } from "../../i18n/i18n";
import { CrmMergeDialog, MERGE_MAX, MergeKind } from "./crmMerge";
import MergeRule, { mergeRuleLabel } from "./MergeRule";
import { LEAD_STATUS_OPTIONS, apiError, crmDate, fieldErrorOf } from "./crmShared";
import LoadProblem from "../../components/common/LoadProblem";

// CRM → Duplicates (backlog 8.4.12 / D3): leads and contacts that look alike, to merge or to leave as they are.

const API = "/v1/api/crm/duplicates";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";
const QUIET = "h-8 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200";
const REASONS: Record<string, string> = { EMAIL: "Same email", PHONE: "Same phone", NAME: "Same name" };

interface Member {
  id: number;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  status: string | null;
  owner: string | null;
  created: string | null;
  customerId: number | null;
  customerName: string | null;
}

interface CustomerLike {
  id: number;
  name: string;
  reasons: string[];
  // The leads that look like it and aren't linked to it
  leadIds: number[];
}

interface Group {
  reasons: string[];
  members: Member[];
  customers: CustomerLike[];
}

interface Found {
  groups: Group[];
  total: number;
  customersKnown: boolean;
}

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};
const statusLabel = (status: string | null) => (status ? t(String(LEAD_STATUS_OPTIONS.find((o) => o.id === status)?.name ?? status)) : "");
const Chips = ({ reasons }: { reasons: string[] }) => (
  <>
    {reasons.map((r) => (
      <span key={r} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-white/10 dark:text-gray-200">{t(REASONS[r] ?? r)}</span>
    ))}
  </>
);

function GroupCard({ kind, group, busy, canMerge, canUpdate, onMerge, onDismiss, onLink, onNotCustomer }: {
  kind: MergeKind; group: Group; busy: boolean; canMerge: boolean; canUpdate: boolean; onMerge: (ids: number[]) => void; onDismiss: (ids: number[]) => void;
  onLink: (lead: Member, customer: CustomerLike) => void; onNotCustomer: (customer: CustomerLike) => void;
}) {
  // More than can become one at a time: the first of them
  const [picked, setPicked] = useState<number[]>(group.members.slice(0, MERGE_MAX).map((m) => m.id));
  const several = group.members.length > 1;
  return (
    <section className={CARD} data-group={group.members[0].id}>
      {group.reasons.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5"><Chips reasons={group.reasons} /></div>}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {group.members.map((m) => (
          <li key={m.id} className="flex items-start gap-3 py-2" data-member={m.id}>
            {several && (canMerge || canUpdate) && (
              <input type="checkbox" aria-label={m.name} className="mt-0.5 h-4 w-4 rounded border-gray-300 text-cyan-600" checked={picked.includes(m.id)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, m.id] : picked.filter((id) => id !== m.id))} />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                {kind === "leads" ? <Link to={`/leads?show=${m.id}&tab=notes`} className="hover:underline"><bdi>{m.name}</bdi></Link> : <bdi>{m.name}</bdi>}
                {m.company && <span className="font-normal text-gray-500"> · <bdi>{m.company}</bdi></span>}
              </p>
              <p className="break-words text-xs text-gray-500">
                {[m.email, m.phone, statusLabel(m.status), kind === "leads" ? m.owner ?? t("Unassigned") : null, crmDate(m.created), kind === "leads" && m.customerName ? t("Customer: {name}", { name: m.customerName }) : null]
                  .filter(Boolean).join(" · ")}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {group.customers.map((c) => (
        <div key={c.id} className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-cyan-50 px-3 py-2 text-sm text-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-100" data-customer={c.id}>
          <span>{t("Looks like customer {name}", { name: c.name })}</span>
          <Chips reasons={c.reasons} />
          {canUpdate && (
            <span className="ms-auto flex flex-wrap gap-2">
              {group.members.filter((m) => c.leadIds.includes(m.id)).map((m) => (
                <button key={m.id} type="button" className={QUIET} disabled={busy} onClick={() => onLink(m, c)}>
                  {c.leadIds.length > 1 ? t("It is: link {name}", { name: m.name }) : t("It is: link them")}
                </button>
              ))}
              <button type="button" className={QUIET} disabled={busy} onClick={() => onNotCustomer(c)}>{t("It isn't")}</button>
            </span>
          )}
        </div>
      ))}
      {several && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canMerge && (
            <button type="button" disabled={busy || picked.length < 2 || picked.length > MERGE_MAX} onClick={() => onMerge(picked)}
              className="h-8 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
              {t("Compare and merge")}
            </button>
          )}
          {canUpdate && <button type="button" className={QUIET} disabled={busy || picked.length < 2 || picked.length > MERGE_MAX} onClick={() => onDismiss(picked)}>{t("Not the same")}</button>}
        </div>
      )}
    </section>
  );
}

export default function Duplicates() {
  const { canUpdate, canDelete } = usePermissions();
  const { access } = useContext(AuthContext);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [kind, setKind] = useState<MergeKind>("leads");
  const [found, setFound] = useState<Found | null | "failed">(null);
  const [merging, setMerging] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    let live = true;
    axios.get<Found>(`${API}/${kind}`)
      .then((res) => live && setFound(res.data))
      .catch(() => live && setFound("failed"));
    return () => {
      live = false;
    };
  }, [kind]);
  useEffect(() => {
    setFound(null);
    return load();
  }, [load]);

  const run = async (send: () => Promise<unknown>, done: string, failed: string) => {
    try {
      setBusy(true);
      await send();
      ToasterService.success(t(done));
      load();
    } catch (err) {
      ToasterService.error(t(messageOf(err, failed)));
    } finally {
      setBusy(false);
    }
  };
  const tab = (value: MergeKind, label: string) => (
    <button type="button" aria-pressed={kind === value} onClick={() => setKind(value)}
      className={`rounded-md px-3 py-1.5 text-xs font-semibold ${kind === value ? "bg-cyan-600 text-white shadow-sm" : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10"}`}>
      {t(label)}
    </button>
  );

  return (
    <>
      <PageMeta title={t("Duplicates")} description="Leads and contacts that look alike" />
      <PageBreadcrumb pageTitle="Duplicates" />
      <div className="w-full space-y-4 px-3 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
            {t(kind === "leads"
              ? "Leads with the same email, phone or name, however they are written, and leads that look like a customer."
              : "Contacts of one customer with the same email, phone or name, however they are written.")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission(access, "CRM:ADMIN") && <button type="button" className={QUIET} onClick={() => setRuleOpen(true)}>{mergeRuleLabel()}</button>}
            <div role="group" aria-label={t("Show")} className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 dark:border-gray-700 dark:bg-transparent">
              {tab("leads", "Leads")}
              {tab("contacts", "Contacts")}
            </div>
          </div>
        </div>
        {found === null && <p className="text-sm text-gray-400">{t("Loading…")}</p>}
        {found === "failed" && <LoadProblem message="The duplicates could not be looked for." onRetry={load} size="page" card />}
        {found && found !== "failed" && (
          <>
            {!found.customersKnown && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100" data-no-customers>
                {t("The customers can't be read right now, so leads that look like one are missing here.")}
              </p>
            )}
            {found.total > found.groups.length && (
              <p className="text-xs text-gray-500" data-more>{t("The first {shown} of {total}: the surest and latest. Work through them to see more.", { shown: String(found.groups.length), total: String(found.total) })}</p>
            )}
            {found.groups.length === 0 && (
              <div className={`${CARD} text-center`}>
                <DocumentDuplicateIcon className="mx-auto mb-2 h-10 w-10 text-gray-300" />
                <p className="text-sm text-gray-500">{t("No duplicates found.")}</p>
              </div>
            )}
            <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
              {found.groups.map((group) => (
                <GroupCard key={`${kind}-${group.members.map((m) => m.id).join("-")}`} kind={kind} group={group} busy={busy} canMerge={canUpdate && canDelete} canUpdate={canUpdate}
                  onMerge={setMerging}
                  onDismiss={(ids) => run(() => axios.post(`${API}/dismiss`, { kind: kind === "leads" ? "LEAD" : "CONTACT", ids }), "Not shown together again", "That could not be saved")}
                  onLink={(lead, customer) => run(() => axios.post(`/v1/api/crm/leads/${lead.id}/customer/${customer.id}`), "Lead linked to the customer", "The lead could not be linked")}
                  onNotCustomer={(customer) => run(() => axios.post(`${API}/dismiss`, { kind: "CUSTOMER", ids: customer.leadIds, customerId: customer.id }), "Not shown together again", "That could not be saved")} />
              ))}
            </div>
          </>
        )}
      </div>
      {ruleOpen && <MergeRule onClose={() => { setRuleOpen(false); load(); }} />}
      {merging && (
        <CrmMergeDialog kind={kind} ids={merging} onClose={() => setMerging(null)} onDone={() => {
          setMerging(null);
          load();
        }} />
      )}
    </>
  );
}
