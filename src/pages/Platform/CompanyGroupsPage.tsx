import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Pencil, Plus, Trash2 } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, TD, TH, groupError, tx } from "../Invoice/consolidation/consolidation";

const API = "/v1/api/user/platform/groups";

interface Member {
  tenantId: string;
  name: string;
  currency: string;
  ownershipPercent: number;
  joinedOn: string | null;
  parent: boolean;
}
interface Group {
  id: number;
  name: string;
  parentTenantId: string;
  members: Member[];
}
interface Tenant {
  tenantId: string;
  tenantName: string | null;
}
interface DraftMember {
  id: number;
  tenantId: string;
  share: string;
  joinedOn: string;
}
interface Draft {
  id: number | null;
  name: string;
  parent: string;
  members: DraftMember[];
}

/** Platform → Company Groups (Super Admin; FIN-3, backlog 9.3.1): which companies a parent reads as one. */
const CompanyGroupsPage: React.FC = () => {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = useRef(0);

  const load = useCallback(() => axios.get<Group[]>(API).then((r) => setGroups(Array.isArray(r.data) ? r.data : [])).catch((err) => {
    setGroups((before) => before ?? []);
    ToasterService.error(tx("The groups could not be loaded"), groupError(err, ""));
  }), []);

  useEffect(() => {
    load();
    axios.get<Tenant[]>("/v1/api/user/platform/tenants").then((r) => setTenants(Array.isArray(r.data) ? r.data : [])).catch(() => setTenants([]));
  }, [load]);

  const newMember = (tenantId = "", share = "100", joinedOn = ""): DraftMember => ({ id: ++ids.current, tenantId, share, joinedOn });
  const start = (group?: Group) => setDraft(group
    ? {
        id: group.id, name: group.name, parent: group.parentTenantId,
        members: group.members.filter((m) => !m.parent).map((m) => newMember(m.tenantId, String(Number(m.ownershipPercent)), m.joinedOn ?? "")),
      }
    : { id: null, name: "", parent: "", members: [newMember()] });
  const change = (id: number, part: Partial<DraftMember>) =>
    setDraft((d) => d && { ...d, members: d.members.map((m) => (m.id === id ? { ...m, ...part } : m)) });

  const problem = (d: Draft): string | null => {
    const members = d.members.filter((m) => m.tenantId);
    if (!d.name.trim()) return tx("Enter the group's name.");
    if (!d.parent) return tx("Choose the parent company.");
    if (members.length === 0) return tx("Add at least one company.");
    if (members.some((m) => !(Number(m.share) > 50 && Number(m.share) <= 100))) return tx("The share must be more than 50 and at most 100.");
    const listed = [d.parent, ...members.map((m) => m.tenantId)];
    return new Set(listed).size < listed.length ? tx("A company can be listed once.") : null;
  };

  const save = async () => {
    if (!draft) return;
    const wrong = problem(draft);
    if (wrong) {
      ToasterService.error(wrong);
      return;
    }
    setBusy(true);
    try {
      const body = {
        name: draft.name.trim(), parentTenantId: draft.parent,
        members: draft.members.filter((m) => m.tenantId).map((m) => ({ tenantId: m.tenantId, ownershipPercent: Number(m.share), joinedOn: m.joinedOn || null })),
      };
      await (draft.id ? axios.put(`${API}/${draft.id}`, body) : axios.post(API, body));
      ToasterService.success(tx("Group saved"));
      setDraft(null);
      await load();
    } catch (err) {
      ToasterService.error(tx("The group could not be saved"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const group = deleting;
    setDeleting(null);
    if (!group) return;
    try {
      await axios.delete(`${API}/${group.id}`);
      ToasterService.success(tx("Group deleted"));
      if (draft?.id === group.id) setDraft(null);
    } catch (err) {
      ToasterService.error(tx("The group could not be deleted"), groupError(err, ""));
    }
    await load();
  };

  // The companies already in a group stay out of the pickers (their own draft's are kept)
  const taken = new Set((groups ?? []).filter((g) => g.id !== draft?.id).flatMap((g) => g.members.map((m) => m.tenantId)));
  const options = tenants.filter((x) => !taken.has(x.tenantId));
  // A company that is no longer listed (closed) still shows its name
  const nameOf = (tenantId: string) => (groups ?? []).flatMap((g) => g.members).find((m) => m.tenantId === tenantId)?.name ?? tenantId;
  const pick = (value: string, others: string[], onChange: (value: string) => void, label: string) => (
    <select className={INPUT} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{tx("Choose a company")}</option>
      {value && !options.some((o) => o.tenantId === value) && <option value={value}>{nameOf(value)}</option>}
      {options.filter((o) => o.tenantId === value || !others.includes(o.tenantId)).map((o) => <option key={o.tenantId} value={o.tenantId}>{o.tenantName ?? o.tenantId} ({o.tenantId})</option>)}
    </select>
  );

  return (
    <>
      <PageMeta title={tx("Company Groups")} description="Groups of companies with consolidated statements" />
      <PageBreadcrumb pageTitle={tx("Company Groups")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {tx("A group is a parent company and the companies it owns more than half of. People of the parent with finance approval rights in every branch then read the books of every company in it as consolidated statements, so set one up only when all of them agree.")}
        </div>

        {draft && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{tx(draft.id ? "Edit group" : "New group")}</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className={LABEL} htmlFor="cg-name">{tx("Group name")}</label>
                <input id="cg-name" className={INPUT} maxLength={150} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div>
                <span className={LABEL}>{tx("Parent company")}</span>
                {pick(draft.parent, draft.members.map((m) => m.tenantId), (parent) => setDraft({ ...draft, parent }), tx("Parent company"))}
              </div>
            </div>
            <h3 className={LABEL}>{tx("Companies it owns")}</h3>
            {draft.members.map((m) => (
              <div key={m.id} className="grid items-end gap-3 md:grid-cols-[2fr_1fr_1fr_auto]">
                <div>
                  <span className={LABEL}>{tx("Company")}</span>
                  {pick(m.tenantId, [draft.parent, ...draft.members.map((x) => x.tenantId)], (tenantId) => change(m.id, { tenantId }), tx("Company"))}
                </div>
                <div>
                  <label className={LABEL} htmlFor={`cg-share-${m.id}`}>{tx("Share owned (%)")}</label>
                  <input id={`cg-share-${m.id}`} className={INPUT} dir="ltr" inputMode="decimal" value={m.share} onChange={(e) => change(m.id, { share: e.target.value })} />
                </div>
                <div>
                  <label className={LABEL} htmlFor={`cg-joined-${m.id}`}>{tx("In the group since")} ({tx("Empty: always")})</label>
                  <input id={`cg-joined-${m.id}`} type="date" className={INPUT} value={m.joinedOn} onChange={(e) => change(m.id, { joinedOn: e.target.value })} />
                </div>
                <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove company")} aria-label={tx("Remove company")} disabled={draft.members.length <= 1}
                  onClick={() => setDraft({ ...draft, members: draft.members.filter((x) => x.id !== m.id) })}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setDraft({ ...draft, members: [...draft.members, newMember()] })}>
                <Plus className="h-4 w-4" /> {tx("Add company")}
              </button>
              <span className="flex gap-2">
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{tx("Close")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{tx("Save")}</button>
              </span>
            </div>
          </div>
        )}

        <div className={`${CARD} overflow-x-auto`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{tx("Company Groups")}</h2>
            <button type="button" className={PRIMARY_BUTTON} onClick={() => start()}><Plus className="h-4 w-4" /> {tx("New group")}</button>
          </div>
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tx("Group")}</th>
                <th className={TH}>{tx("Company")}</th>
                <th className={TH}>{tx("Share")}</th>
                <th className={TH}>{tx("In the group since")}</th>
                <th className={TH}>{tx("Currency")}</th>
                <th className={TH} aria-label={tx("Edit")} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {groups === null ? (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{tx("Loading...")}</td></tr>
              ) : groups.length === 0 ? (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{tx("No groups yet")}</td></tr>
              ) : groups.map((g) => g.members.map((m, i) => (
                <tr key={`${g.id}-${m.tenantId}`}>
                  <td className={`${TD} font-semibold`}>{i === 0 ? g.name : ""}</td>
                  <td className={TD}>{m.name}</td>
                  <td className={TD}>{m.parent ? tx("Parent") : <bdi dir="ltr">{Number(m.ownershipPercent)}%</bdi>}</td>
                  <td className={TD}>{m.parent ? "—" : m.joinedOn ? formatDate(m.joinedOn) : tx("Always")}</td>
                  <td className={TD}>{m.currency}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}>
                    {i === 0 && (
                      <>
                        <button type="button" className={ROW_ICON_BUTTON} title={tx("Edit")} aria-label={tx("Edit")} onClick={() => start(g)}><Pencil className="h-4 w-4" /></button>
                        <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Delete")} aria-label={tx("Delete")} onClick={() => setDeleting(g)}><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>
      <ConfirmDialog isOpen={deleting !== null} title={tx("Delete this group?")} confirmLabel={tx("Delete")} cancelLabel={tx("Close")}
        message={`${deleting?.name ?? ""} — ${tx("Its consolidated statements can no longer be read. The entries made on them are kept, and come back if the same parent has a group again.")}`}
        onConfirm={remove} onCancel={() => setDeleting(null)} />
    </>
  );
};

export default CompanyGroupsPage;
