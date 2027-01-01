import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon, UserGroupIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import { useUserDirectory } from "../../access/useUserDirectory";
import { WEEK_DAYS, countries, dayLabel } from "../../company/regional";
import { t } from "../../i18n/i18n";
import { useCrmSettings } from "./crmOwnership";
import { CrmPicker } from "./crmPicker";
import { useTeams } from "./crmTeams";
import { apiError, fieldErrorOf } from "./crmShared";
import { Territory, territoryName, useTerritories } from "./crmTerritories";
<<<<<<< Updated upstream
=======
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
>>>>>>> Stashed changes

// CRM → Lead Assignment (backlog 8.4.9 / D1): who a lead that arrives without an owner goes to, and what happens when
// nobody follows it up. CRM admins only, reading too.

const API = "/v1/api/crm/assignment";
const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";
// What switching the hand-over on starts with
const FIRST_HOURS = 8;

interface Person {
  username: string;
  name: string;
}

interface Rule {
  id: number;
  name: string;
  active: boolean;
  // All of them must hold; an empty one always does
  sources: string[];
  territoryIds: number[];
  words: string[];
  // To the reps of the lead's territory, the members of a team, else to these people; always in turn
  byTerritory: boolean;
  teamId: number | null;
  people: Person[];
}

interface HandOver {
  // null: leads are never handed on
  noTouchHours: number | null;
  maxHandOvers: number;
  workDays: string[];
  // Minutes of the day
  workFrom: number;
  workTo: number;
}

interface Page {
  rules: Rule[];
  handOver: HandOver;
}

interface Tried {
  rule: string | null;
  person: Person | null;
  territory: string | null;
}

interface Draft {
  id?: number;
  name: string;
  active: boolean;
  sources: string[];
  territoryIds: number[];
  words: string;
  to: "people" | "team" | "territory";
  teamId: number | null;
  people: string[];
}

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};
const wordsOf = (text: string) => text.split(/[,،\n]/).map((w) => w.trim()).filter(Boolean);
const clock = (minutes: number) => `${String(Math.floor((minutes % 1440) / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : 0;
};
const placeName = (territories: Territory[], id: number) => territoryName(territories, id) || t("a deleted territory");

/** Whose turn comes after whose; numbered, since an arrow would point the wrong way in Arabic. */
function Turns({ names }: { names: { name: string; gone?: boolean }[] }) {
  return (
    <span className="inline-flex flex-wrap gap-x-4" data-turns>
      {names.map((n, i) => (
        <span key={i}>
          {names.length > 1 ? `${i + 1}. ` : ""}
          <bdi className={n.gone ? "text-gray-400 line-through" : undefined} title={n.gone ? t("No longer a user") : undefined}>{n.name}</bdi>
        </span>
      ))}
    </span>
  );
}

function RuleEditor({ draft, rule, saving, onChange, onCancel, onSave }: {
  draft: Draft; rule?: Rule; saving: boolean; onChange: (draft: Draft) => void; onCancel: () => void; onSave: () => void;
}) {
  const { users } = useUserDirectory();
  const { settings } = useCrmSettings();
  const territories = useTerritories();
  // What the rule has and isn't there any more (a source, a territory, someone who left) stays until it is taken out
  const sources = [...new Set([...settings.leadSources, ...(rule?.sources ?? [])])].map((s) => ({ id: s, name: s }));
  const places = [...territories.map((x) => ({ id: x.id, name: x.name })),
    ...(rule?.territoryIds ?? []).filter((id) => !territories.some((x) => x.id === id)).map((id) => ({ id, name: t("a deleted territory") }))];
  const people = [...users.map((u) => ({ id: u.username, name: u.fullName || u.username })),
    ...(rule?.people ?? []).filter((p) => !users.some((u) => u.username === p.username)).map((p) => ({ id: p.username, name: p.name }))];
  const { teams } = useTeams();
  const teamOptions = [...teams.map((x) => ({ id: x.id, name: x.name })),
    ...(rule?.teamId && !teams.some((x) => x.id === rule.teamId) ? [{ id: rule.teamId, name: t("a deleted team") }] : [])];
  const ready = draft.name.trim() && (draft.to === "territory" || (draft.to === "team" ? draft.teamId !== null : draft.people.length > 0));

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="assignment-rule-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="assignment-rule-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{t(draft.id ? "Edit rule" : "New rule")}</h3>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <label className="block">
            <span className={LABEL}>{t("Rule name")} *</span>
            <input className={`${INPUT} w-full`} maxLength={100} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder={t("e.g. Racking enquiries")} />
          </label>
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-gray-400">{t("Takes a lead when all of these hold. Leave them empty to take every lead.")}</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CrmPicker label="The lead comes from" options={sources} picked={draft.sources} onChange={(next) => onChange({ ...draft, sources: next })} />
              {places.length > 0 && (
                <CrmPicker label="It falls in" options={places} picked={draft.territoryIds} onChange={(next) => onChange({ ...draft, territoryIds: next })} />
              )}
            </div>
            <label className="block">
              <span className={LABEL}>{t("Its Interest or Notes mention")}</span>
              <input className={`${INPUT} w-full`} value={draft.words} onChange={(e) => onChange({ ...draft, words: e.target.value })} placeholder={t("e.g. racking, cold room")} />
              <span className="mt-1 block text-xs text-slate-500">{t("A product or a word; put commas between several, and one of them is enough. What people write in your website form is in the Notes.")}</span>
            </label>
          </div>
          <fieldset className="space-y-2">
            <legend className={LABEL}>{t("Gives it to")}</legend>
            {([["people", "These people, in turn"], ...(teamOptions.length > 0 ? [["team", "The members of a team, in turn"]] : []), ["territory", "The reps of the lead's territory, in turn"]] as [Draft["to"], string][]).map(([value, label]) => (
              <label key={label} className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                <input type="radio" name="assignment-to" className="h-4 w-4 border-gray-300 text-cyan-600" checked={draft.to === value}
                  onChange={() => onChange({ ...draft, to: value })} />
                {t(label)}
              </label>
            ))}
            {draft.to === "team" ? (
              <label className="block">
                <span className={LABEL}>{t("Team")}</span>
                <select className={`${INPUT} w-full`} value={draft.teamId ?? ""} onChange={(e) => onChange({ ...draft, teamId: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">{t("Choose…")}</option>
                  {teamOptions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <span className="mt-1 block text-xs text-slate-500">{t("Its members, not its managers or the teams under it. While nobody in it can get leads, the lead goes on to the next rule.")}</span>
              </label>
            ) : draft.to === "territory" ? (
              <p className="text-xs text-slate-500">{t("A lead in no territory, or in one without reps, goes on to the next rule.")}</p>
            ) : (
              <>
                <CrmPicker label="People" options={people} picked={draft.people} onChange={(next) => onChange({ ...draft, people: next })} />
                {draft.people.length > 1 && (
                  <div className="flex flex-wrap gap-x-2 text-xs text-slate-500">
                    {t("The turn goes round in this order:")}
                    <Turns names={draft.people.map((id) => ({ name: people.find((p) => p.id === id)?.name ?? id }))} />
                  </div>
                )}
              </>
            )}
          </fieldset>
          <p className="text-xs text-slate-500">{t("Only people who can sign in and use the CRM get leads. Others are passed over.")}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">
          <button type="button" onClick={onCancel} disabled={saving} className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">{t("Cancel")}</button>
          <button type="button" onClick={onSave} disabled={saving || !ready} className={PRIMARY}>{saving ? t("Saving…") : t("Save")}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** What the rules would do with such a lead now; nobody's turn moves on. */
function TryOut({ rules }: { rules: Rule[] }) {
  const { settings } = useCrmSettings();
  const [sample, setSample] = useState({ source: "", country: "", city: "", interest: "" });
  const [tried, setTried] = useState<Tried | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<typeof sample>) => {
    setSample({ ...sample, ...change });
    setTried(null);
  };
  // What it said may not hold any more
  useEffect(() => setTried(null), [rules]);
  const run = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post<Tried>(`${API}/try`, sample);
      setTried(data);
    } catch (err) {
      ToasterService.error(messageOf(err, "The rules could not be tried"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={CARD} data-try>
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Try the rules")}</h2>
      <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{t("See who such a lead would go to now. Nothing is saved, and nobody's turn is used.")}</p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>{t("Source")}</span>
          <select className={`${INPUT} w-full`} value={sample.source} onChange={(e) => set({ source: e.target.value })}>
            <option value="">—</option>
            {settings.leadSources.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Interest or message")}</span>
          <input className={`${INPUT} w-full`} value={sample.interest} onChange={(e) => set({ interest: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Country")}</span>
          <select className={`${INPUT} w-full`} value={sample.country} onChange={(e) => set({ country: e.target.value })}>
            <option value="">—</option>
            {countries().map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("City")}</span>
          <input className={`${INPUT} w-full`} value={sample.city} onChange={(e) => set({ city: e.target.value })} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={busy} className={PRIMARY}>{t("Try")}</button>
        {tried && (
          <p className="text-sm text-gray-800 dark:text-gray-200" role="status" data-tried>
            {tried.rule === null ? t("No rule takes it: it stays unassigned.")
              : tried.person === null ? t('Rule "{rule}" takes it, but who may have it can\'t be checked right now.', { rule: tried.rule })
                : t('It goes to {name}, by rule "{rule}".', { name: tried.person.name, rule: tried.rule })}
            {tried.territory && <span className="block text-xs text-gray-500">{t("It falls in territory {name}.", { name: tried.territory })}</span>}
          </p>
        )}
      </div>
    </section>
  );
}

function HandOverCard({ value, saving, onSave }: { value: HandOver; saving: boolean; onSave: (next: HandOver) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const on = draft.noTouchHours !== null;
  const changed = JSON.stringify(draft) !== JSON.stringify(value);
  const whole = (n: number | null, max: number) => n !== null && Number.isInteger(n) && n >= 1 && n <= max;
  const ready = draft.workDays.length > 0 && draft.workFrom < draft.workTo && (!on || whole(draft.noTouchHours, 200)) && whole(draft.maxHandOvers, 10);
  return (
    <section className={CARD} data-hand-over>
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("When nobody follows a lead up")}</h2>
      <label className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-200">
        <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={on} disabled={saving}
          onChange={(e) => setDraft({ ...draft, noTouchHours: e.target.checked ? value.noTouchHours ?? FIRST_HOURS : null })} />
        {t("Give it to the next person of its rule")}
      </label>
      {on && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-3">
            <label className="block">
              <span className={LABEL}>{t("After working hours")}</span>
              <input type="number" min={1} max={200} className={`${INPUT} w-32`} value={draft.noTouchHours || ""} disabled={saving}
                onChange={(e) => setDraft({ ...draft, noTouchHours: Number(e.target.value) })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("At most, times")}</span>
              <input type="number" min={1} max={10} className={`${INPUT} w-32`} value={draft.maxHandOvers || ""} disabled={saving}
                onChange={(e) => setDraft({ ...draft, maxHandOvers: Number(e.target.value) })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Work starts")}</span>
              <input type="time" className={`${INPUT} w-32`} value={clock(draft.workFrom)} disabled={saving}
                onChange={(e) => setDraft({ ...draft, workFrom: minutesOf(e.target.value) })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Work ends")}</span>
              {/* 00:00 is the end of the day */}
              <input type="time" className={`${INPUT} w-32`} value={clock(draft.workTo)} disabled={saving}
                onChange={(e) => setDraft({ ...draft, workTo: minutesOf(e.target.value) || 1440 })} />
            </label>
          </div>
          <div>
            <span className={LABEL}>{t("Working days")}</span>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {WEEK_DAYS.map((day) => (
                <label key={day} className="inline-flex items-center gap-1.5 text-sm text-gray-800 dark:text-gray-200">
                  <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={draft.workDays.includes(day)} disabled={saving}
                    onChange={(e) => setDraft({ ...draft, workDays: WEEK_DAYS.filter((d) => (d === day ? e.target.checked : draft.workDays.includes(d))) })} />
                  {dayLabel(day)}
                </label>
              ))}
            </div>
          </div>
          {!ready && <p className="text-xs text-rose-600">{t("Enter 1 to 200 working hours, 1 to 10 times, at least one working day, and an end after the start.")}</p>}
          <ul className="list-disc space-y-1 ps-5 text-xs text-gray-500 dark:text-gray-400">
            <li>{t("A change to the lead, a task, an interaction or a note counts as a follow-up, and so does a task still planned ahead.")}</li>
            <li>{t("After the last time it stays where it is, and the CRM admins get an alert.")}</li>
            <li>{t("Only leads the rules gave out are handed on, and only while the owner they got is still the owner.")}</li>
          </ul>
        </div>
      )}
      <div className="mt-4">
        <button type="button" disabled={saving || !changed || !ready} onClick={() => onSave(draft)} className={PRIMARY}>{saving ? t("Saving…") : t("Save")}</button>
      </div>
    </section>
  );
}

export default function LeadAssignment() {
  const { users, loading: usersLoading } = useUserDirectory();
  const territories = useTerritories();
  const { teams } = useTeams();
  const [page, setPage] = useState<Page | null | "failed">(null);
  const [formOwner, setFormOwner] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Rule | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    axios.get<Page>(API).then((res) => setPage(res.data)).catch(() => setPage("failed"));
  }, []);
  useEffect(load, [load]);
  // A website form with its own owner never asks the rules
  useEffect(() => {
    axios.get<{ enabled: boolean; owner: string | null; ownerName: string | null }>("/v1/api/crm/settings/web-form")
      .then((res) => setFormOwner(res.data?.enabled && res.data.owner ? res.data.ownerName || res.data.owner : ""))
      .catch(() => setFormOwner(""));
  }, []);

  const run = async (send: () => Promise<{ data: Page }>, done: string, failed: string) => {
    try {
      setSaving(true);
      const { data } = await send();
      setPage(data);
      ToasterService.success(t(done));
      return true;
    } catch (err) {
      ToasterService.error(t(messageOf(err, failed)));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const bodyOf = (rule: Rule, active: boolean) => ({
    name: rule.name, active, sources: rule.sources, territoryIds: rule.territoryIds, words: rule.words, byTerritory: rule.byTerritory,
    teamId: rule.teamId ?? null, people: rule.people.map((p) => p.username),
  });
  const save = async () => {
    if (!draft) return;
    const { id, words, to, ...rest } = draft;
    const body = { ...rest, words: wordsOf(words), byTerritory: to === "territory", teamId: to === "team" ? draft.teamId : null, people: to === "people" ? draft.people : [] };
    const ok = await run(() => (id ? axios.put<Page>(`${API}/rules/${id}`, body) : axios.post<Page>(`${API}/rules`, body)), "Rule saved", "The rule could not be saved");
    if (ok) setDraft(null);
  };
  const move = async (rules: Rule[], at: number, by: number) => {
    const ids = rules.map((r) => r.id);
    [ids[at], ids[at + by]] = [ids[at + by], ids[at]];
    const ok = await run(() => axios.put<Page>(`${API}/order`, { ids }), "Order saved", "The order could not be saved");
    if (!ok) load(); // someone else has changed the rules meanwhile
  };
  const remove = async () => {
    const rule = deleting;
    setDeleting(null);
    if (rule) await run(() => axios.delete<Page>(`${API}/rules/${rule.id}`), "Rule deleted", "The rule could not be deleted");
  };
  const edit = (rule: Rule) => setDraft({
    id: rule.id, name: rule.name, active: rule.active, sources: rule.sources, territoryIds: rule.territoryIds, words: rule.words.join(", "),
    to: rule.byTerritory ? "territory" : rule.teamId ? "team" : "people", teamId: rule.teamId ?? null, people: rule.people.map((p) => p.username),
  });
  const conditions = (rule: Rule): [string, string][] => [
    ...(rule.sources.length > 0 ? [["The lead comes from", rule.sources.join(` ${t("or")} `)] as [string, string]] : []),
    ...(rule.territoryIds.length > 0 ? [["It falls in", rule.territoryIds.map((id) => placeName(territories, id)).join(` ${t("or")} `)] as [string, string]] : []),
    ...(rule.words.length > 0 ? [["Its Interest or Notes mention", rule.words.join(` ${t("or")} `)] as [string, string]] : []),
  ];
  const gone = (p: Person) => !usersLoading && users.length > 0 && !users.some((u) => u.username.toLowerCase() === p.username.toLowerCase());

  return (
    <>
      <PageMeta title={t("Lead Assignment")} description="Who new leads go to" />
      <PageBreadcrumb pageTitle="Lead Assignment" />
      <div className="w-full space-y-4 px-3 py-4">
        {page === null ? (
          <p className="text-sm text-gray-400">{t("Loading…")}</p>
        ) : page === "failed" ? (
          <LoadProblem message="The rules could not be loaded." onRetry={load} size="page" card />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
                {t("A lead that arrives without an owner (from the website form, Data Import or a connected app) goes to the first rule that takes it. A lead someone adds by hand is theirs.")}
              </p>
              <button type="button" onClick={() => setDraft({ name: "", active: true, sources: [], territoryIds: [], words: "", to: "people", teamId: null, people: [] })}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700">
                <PlusIcon className="h-4 w-4" /> {t("Add rule")}
              </button>
            </div>
            {formOwner && page.rules.length > 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100" data-form-owner>
                {t("Leads from your website form go to {name}, not by these rules. Set the form to Unassigned in CRM Settings to use them.", { name: formOwner })}
              </p>
            )}

            {page.rules.length === 0 && (
              <div className={`${CARD} text-center`}>
                <UserGroupIcon className="mx-auto mb-2 h-10 w-10 text-gray-300" />
                <p className="text-sm text-gray-500">{t("No rules yet: leads that arrive without an owner stay unassigned.")}</p>
              </div>
            )}
            <ol className="space-y-3">
              {page.rules.map((rule, i) => (
                <li key={rule.id} className={`${CARD} ${rule.active ? "" : "opacity-60"}`} data-rule={rule.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">{i + 1}. <bdi>{rule.name}</bdi></h2>
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label={t("Move up")} disabled={saving || i === 0} onClick={() => move(page.rules, i, -1)}
                        className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-white/10"><ArrowUpIcon className="h-4 w-4" /></button>
                      <button type="button" aria-label={t("Move down")} disabled={saving || i === page.rules.length - 1} onClick={() => move(page.rules, i, 1)}
                        className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-white/10"><ArrowDownIcon className="h-4 w-4" /></button>
                      <label className="ms-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-200">
                        <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={rule.active} disabled={saving}
                          onChange={(e) => run(() => axios.put<Page>(`${API}/rules/${rule.id}`, bodyOf(rule, e.target.checked)), "Rule saved", "The rule could not be saved")} />
                        {t("In use")}
                      </label>
                    </div>
                  </div>
                  <dl className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                    {conditions(rule).map(([label, value]) => (
                      <div key={label} className="flex gap-2">
                        <dt className="w-44 shrink-0 text-xs font-semibold text-gray-500">{t(label)}</dt>
                        <dd className="min-w-0 break-words">{value}</dd>
                      </div>
                    ))}
                    {conditions(rule).length === 0 && <p className="text-sm text-gray-500">{t(rule.byTerritory ? "Takes every lead in a territory that has reps." : "Takes every lead.")}</p>}
                    <div className="flex gap-2">
                      <dt className="w-44 shrink-0 text-xs font-semibold text-gray-500">{t("Gives it to")}</dt>
                      <dd className="min-w-0 break-words">
                        {rule.byTerritory ? t("The reps of the lead's territory, in turn")
                          : rule.teamId ? t("The members of team {name}, in turn", { name: teams.find((x) => x.id === rule.teamId)?.name ?? t("a deleted team") }) : <Turns names={rule.people.map((p) => ({ name: p.name, gone: gone(p) }))} />}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex gap-3 text-xs font-semibold">
                    <button type="button" className="text-cyan-700 hover:underline" onClick={() => edit(rule)}>{t("Edit")}</button>
                    <button type="button" className="text-red-700 hover:underline" onClick={() => setDeleting(rule)}>{t("Delete")}</button>
                  </div>
                </li>
              ))}
            </ol>

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
              <HandOverCard value={page.handOver} saving={saving}
                onSave={(next) => run(() => axios.put<Page>(`${API}/hand-over`, next), "Hand-over saved", "The hand-over could not be saved")} />
              {page.rules.length > 0 && <TryOut rules={page.rules} />}
            </div>
          </>
        )}
      </div>
      {draft && page && page !== "failed" && (
        <RuleEditor draft={draft} rule={page.rules.find((r) => r.id === draft.id)} saving={saving} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />
      )}
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete the rule?")}
        subText={deleting ? t('"{name}" is deleted. The leads it gave out stay with their owners, and are no longer handed on.', { name: deleting.name }) : ""}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
}
