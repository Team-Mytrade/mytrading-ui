import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { MapPinIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import { useUserDirectory } from "../../access/useUserDirectory";
import { countries } from "../../company/regional";
import { t } from "../../i18n/i18n";
import { loadCrmSettings, rememberCrmSettings } from "./crmOwnership";
import { CrmPicker } from "./crmPicker";
import { apiError, fieldErrorOf } from "./crmShared";
import { TERRITORIES_API, Territory, TerritoryArea, TerritoryPage, rememberTerritories } from "./crmTerritories";
<<<<<<< Updated upstream
=======
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
>>>>>>> Stashed changes

// CRM → Territories (backlog 8.4.10 / T1): which areas, reps and customers belong together. Everyone in the CRM reads
// them; CRM admins change them.

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};
const place = (area: TerritoryArea) => (area.city ? `${area.city}, ${area.country}` : area.country);

interface Draft {
  id?: number;
  name: string;
  areas: TerritoryArea[];
  members: string[];
  customerIds: number[];
}

function Editor({ draft, territories, saving, onChange, onCancel, onSave }: {
  draft: Draft; territories: Territory[]; saving: boolean; onChange: (draft: Draft) => void; onCancel: () => void; onSave: () => void;
}) {
  const { users } = useUserDirectory();
  const [customers, setCustomers] = useState<{ id: number; name: string }[]>([]);
  const names = useMemo(() => countries().map((c) => c.name), []);
  useEffect(() => {
    axios.get("/v1/api/common/customers")
      .then((res) => setCustomers((Array.isArray(res.data) ? res.data : []).map((c: { id: number; customerName?: string }) => ({ id: c.id, name: c.customerName ?? `#${c.id}` }))))
      .catch((err) => ToasterService.error(apiError(err, "The customers could not be loaded")));
  }, []);
  const own = territories.find((x) => x.id === draft.id);
  // Someone who has left the company, or a customer that couldn't be read, stays until it is taken out
  const people = [...users.map((u) => ({ id: u.username, name: u.fullName || u.username })),
    ...(own?.members ?? []).filter((m) => !users.some((u) => u.username === m.id))];
  // A customer belongs to one territory: those named in another aren't offered
  const taken = new Set(territories.filter((x) => x.id !== draft.id).flatMap((x) => x.customers.map((c) => c.id)));
  const offered = [...customers.filter((c) => !taken.has(c.id)), ...(own?.customers ?? []).filter((c) => !customers.some((x) => x.id === c.id))];
  const setArea = (i: number, change: Partial<TerritoryArea>) => onChange({ ...draft, areas: draft.areas.map((a, j) => (j === i ? { ...a, ...change } : a)) });

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="territory-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="territory-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{t(draft.id ? "Edit territory" : "New territory")}</h3>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <label className="block">
            <span className={LABEL}>{t("Territory name")} *</span>
            <input className={INPUT} maxLength={100} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder={t("e.g. Northern Emirates")} />
          </label>
          <div data-areas>
            <span className={LABEL}>{t("Areas")}</span>
            <div className="space-y-2">
              {draft.areas.map((area, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select className={INPUT} aria-label={t("Country")} value={area.country} onChange={(e) => setArea(i, { country: e.target.value })}>
                    <option value="">{t("Choose…")}</option>
                    {area.country && !names.includes(area.country) && <option value={area.country}>{area.country}</option>}
                    {names.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                  <input className={INPUT} maxLength={100} aria-label={t("City")} value={area.city ?? ""} onChange={(e) => setArea(i, { city: e.target.value })}
                    placeholder={t("City (empty = the whole country)")} />
                  <button type="button" aria-label={t("Remove area")} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => onChange({ ...draft, areas: draft.areas.filter((_a, j) => j !== i) })}>
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => onChange({ ...draft, areas: [...draft.areas, { country: "", city: "" }] })}
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-cyan-300 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-100">
              <PlusIcon className="h-3.5 w-3.5" /> {t("Add area")}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CrmPicker label="Reps" options={people} picked={draft.members} onChange={(members) => onChange({ ...draft, members })} />
            <CrmPicker label="Customers by name" options={offered} picked={draft.customerIds} onChange={(customerIds) => onChange({ ...draft, customerIds })} />
          </div>
          <p className="text-xs text-slate-500">
            {t("A lead falls in the territory of its city, or else of its country. A deal falls in its customer's: the one the customer is in by name, or else the one of its address.")}
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">
          <button type="button" onClick={onCancel} disabled={saving} className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">{t("Cancel")}</button>
          <button type="button" onClick={onSave} disabled={saving || !draft.name.trim() || draft.areas.some((a) => !a.country)}
            className="h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? t("Saving…") : t("Save")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function Territories() {
  const [page, setPage] = useState<TerritoryPage | null | "failed">(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Territory | null>(null);
  const [saving, setSaving] = useState(false);

  const show = useCallback((next: TerritoryPage) => {
    setPage(next);
    rememberTerritories(next);
  }, []);
  const load = useCallback(() => {
    axios.get<TerritoryPage>(TERRITORIES_API).then((res) => show(res.data)).catch(() => setPage("failed"));
  }, [show]);
  useEffect(load, [load]);

  const run = async (send: () => Promise<{ data: TerritoryPage }>, done: string, failed: string) => {
    try {
      setSaving(true);
      const { data } = await send();
      show(data);
      ToasterService.success(t(done));
      return true;
    } catch (err) {
      ToasterService.error(messageOf(err, failed));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const save = async () => {
    if (!draft) return;
    const body = { name: draft.name, areas: draft.areas.map((a) => ({ country: a.country, city: a.city || null })), members: draft.members, customerIds: draft.customerIds };
    const ok = await run(() => (draft.id ? axios.put<TerritoryPage>(`${TERRITORIES_API}/${draft.id}`, body) : axios.post<TerritoryPage>(TERRITORIES_API, body)),
      "Territory saved", "The territory could not be saved");
    if (ok) setDraft(null);
  };
  const setVisibility = async (on: boolean) => {
    const ok = await run(() => axios.put<TerritoryPage>(`${TERRITORIES_API}/visibility`, { on }),
      on ? "Reps now also see their territories' leads and deals" : "Reps no longer see their territories' leads and deals", "The setting could not be saved");
    // The note above the lists says what people see
    if (ok) loadCrmSettings().then((settings) => rememberCrmSettings({ ...settings, territoryVisibility: on }));
  };
  const refresh = async () => {
    try {
      setSaving(true);
      const { data } = await axios.post<{ changed: number }>(`${TERRITORIES_API}/refresh`);
      ToasterService.success(data.changed === 0 ? t("Everything was up to date") : t("{count} leads and deals moved", { count: String(data.changed) }));
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The territories could not be worked out again"));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    const territory = deleting;
    setDeleting(null);
    if (territory) await run(() => axios.delete<TerritoryPage>(`${TERRITORIES_API}/${territory.id}`), "Territory deleted", "The territory could not be deleted");
  };
  const edit = (x: Territory) => setDraft({ id: x.id, name: x.name, areas: x.areas.map((a) => ({ ...a })), members: x.members.map((m) => m.id), customerIds: x.customers.map((c) => c.id) });
  const canChange = page !== null && page !== "failed" && page.canChange;

  return (
    <>
      <PageMeta title={t("Territories")} description="Areas, reps and customers that belong together" />
      <PageBreadcrumb pageTitle="Territories" />
      <div className="w-full space-y-4 px-3 py-4">
        {page === null ? (
          <p className="text-sm text-gray-400">{t("Loading…")}</p>
        ) : page === "failed" ? (
          <LoadProblem message="The territories could not be loaded." onRetry={load} size="page" card />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
                {t("Each lead and deal falls in the territory of its place or its customer. Filter the lists by it, and compare territories in Report Center → Results by Territory.")}
              </p>
              {canChange && (
                <div className="flex gap-2">
                  {page.territories.length > 0 && (
                    <button type="button" disabled={saving} onClick={refresh} title={t("After customers' addresses have changed")}
                      className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">{t("Work out again")}</button>
                  )}
                  <button type="button" onClick={() => setDraft({ name: "", areas: [{ country: "", city: "" }], members: [], customerIds: [] })}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700">
                    <PlusIcon className="h-4 w-4" /> {t("Add territory")}
                  </button>
                </div>
              )}
            </div>

            {page.territories.length === 0 && (
              <div className={`${CARD} text-center`}>
                <MapPinIcon className="mx-auto mb-2 h-10 w-10 text-gray-300" />
                <p className="text-sm text-gray-500">{t("No territories yet.")}</p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
              {page.territories.map((x) => (
                <section key={x.id} className={CARD} data-territory={x.id}>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">{x.name}</h2>
                    {x.leads != null && <span className="shrink-0 text-xs text-gray-500">{t("{leads} leads, {deals} open deals", { leads: String(x.leads), deals: String(x.openDeals ?? 0) })}</span>}
                  </div>
                  <dl className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                    {([["Areas", x.areas.map(place)], ["Reps", x.members.map((m) => m.name)], ["Customers by name", x.customers.map((c) => c.name)]] as const).map(([label, items]) => (
                      <div key={label} className="flex gap-2">
                        <dt className="w-32 shrink-0 text-xs font-semibold text-gray-500">{t(label)}</dt>
                        <dd className="min-w-0 break-words">{items.length === 0 ? "—" : items.slice(0, 12).join(" · ") + (items.length > 12 ? ` ${t("and {count} more", { count: String(items.length - 12) })}` : "")}</dd>
                      </div>
                    ))}
                  </dl>
                  {canChange && (
                    <div className="mt-3 flex gap-3 text-xs font-semibold">
                      <button type="button" className="text-cyan-700 hover:underline" onClick={() => edit(x)}>{t("Edit")}</button>
                      <button type="button" className="text-red-700 hover:underline" onClick={() => setDeleting(x)}>{t("Delete")}</button>
                    </div>
                  )}
                </section>
              ))}
            </div>

            {canChange && page.uncovered.length > 0 && (
              <section className={CARD} data-uncovered>
                <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Places no territory covers")}</h2>
                <p className="mt-0.5 text-sm text-gray-500">{t("Where leads come from that fall in no territory. Click one to start a territory there.")}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {page.uncovered.map((u, i) => (
                    <button key={i} type="button" onClick={() => setDraft({ name: "", areas: [{ country: u.country, city: u.city ?? "" }], members: [], customerIds: [] })}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-cyan-50 hover:text-cyan-800 dark:bg-white/10 dark:text-gray-200">
                      {place(u)} · {u.leads}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className={`${CARD} max-w-3xl`} data-visibility>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Who sees a territory's leads and deals")}</h2>
              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                {t(page.ownRecordsOnly
                  ? "Your company shows sales people only their own leads and deals. Switch this on and a territory's reps also see, and can change, the leads and deals that fall in it, whoever owns them."
                  : "Everyone in your CRM sees all leads and deals, so this changes nothing now. It applies once CRM Settings shows sales people only their own.")}
              </p>
              <label className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-200">
                <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={page.visibility} disabled={!canChange || saving}
                  onChange={(e) => setVisibility(e.target.checked)} />
                {t("Reps also see their territories' leads and deals")}
              </label>
            </section>
          </>
        )}
      </div>
      {draft && page && page !== "failed" && (
        <Editor draft={draft} territories={page.territories} saving={saving} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />
      )}
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete the territory?")}
        subText={deleting ? t('"{name}" is deleted. Its leads, deals and customers stay; they fall in no territory, or in their country\'s.', { name: deleting.name }) : ""}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
}
