import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { PlusIcon, TrashIcon, UserGroupIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import { useUserDirectory } from "../../access/useUserDirectory";
import { t } from "../../i18n/i18n";
import { CrmPicker } from "./crmPicker";
import { apiError, fieldErrorOf } from "./crmShared";
import { TEAMS_API, Team, TeamPage, TeamPerson, rememberTeams, withTeamsBelow } from "./crmTeams";
<<<<<<< Updated upstream
=======
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
>>>>>>> Stashed changes

// CRM → Teams (backlog 8.4.11 / X3): who manages whom. Everyone in the CRM reads them; CRM admins change them.

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};

interface Draft {
  id?: number;
  name: string;
  parentId: number | null;
  managers: string[];
  members: string[];
}

function Editor({ draft, teams, saving, onChange, onCancel, onSave }: {
  draft: Draft; teams: Team[]; saving: boolean; onChange: (draft: Draft) => void; onCancel: () => void; onSave: () => void;
}) {
  const { users } = useUserDirectory();
  const own = teams.find((x) => x.id === draft.id);
  // A team can't be under itself or under one below it
  const below = draft.id ? withTeamsBelow(teams, draft.id) : new Set<number>();
  const parents = teams.filter((x) => !below.has(x.id));
  // Someone who has left the company stays until taken out
  const options = (current: TeamPerson[]) => [...users.map((u) => ({ id: u.username, name: u.fullName || u.username })),
    ...current.filter((p) => !users.some((u) => u.username === p.username)).map((p) => ({ id: p.username, name: p.name }))];
  // A person is a member of one team: those in another aren't offered
  const taken = new Set(teams.filter((x) => x.id !== draft.id).flatMap((x) => x.members.map((m) => m.username.toLowerCase())));

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="team-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="team-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{t(draft.id ? "Edit team" : "New team")}</h3>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <label className="block">
            <span className={LABEL}>{t("Team name")} *</span>
            <input className={INPUT} maxLength={100} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder={t("e.g. Dubai sales")} />
          </label>
          {parents.length > 0 && (
            <label className="block">
              <span className={LABEL}>{t("Under")}</span>
              <select className={INPUT} value={draft.parentId ?? ""} onChange={(e) => onChange({ ...draft, parentId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">{t("No team: at the top")}</option>
                {parents.map((x) => <option key={x.id} value={x.id}>{`${"– ".repeat(x.level)}${x.name}`}</option>)}
              </select>
            </label>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CrmPicker label="Managers" options={options(own?.managers ?? [])} picked={draft.managers} onChange={(managers) => onChange({ ...draft, managers })} />
            <CrmPicker label="Members" options={options(own?.members ?? []).filter((o) => !taken.has(o.id.toLowerCase()))} picked={draft.members}
              onChange={(members) => onChange({ ...draft, members })} />
          </div>
          <p className="text-xs text-slate-500">
            {t("A person is a member of one team. Results count in the team someone is a member of, or else in the one they manage.")}
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">
          <button type="button" onClick={onCancel} disabled={saving} className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">{t("Cancel")}</button>
          <button type="button" onClick={onSave} disabled={saving || !draft.name.trim()}
            className="h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? t("Saving…") : t("Save")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function Teams() {
  const [page, setPage] = useState<TeamPage | null | "failed">(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Team | null>(null);
  const [saving, setSaving] = useState(false);

  const show = useCallback((next: TeamPage) => {
    setPage(next);
    rememberTeams(next);
  }, []);
  const load = useCallback(() => {
    axios.get<TeamPage>(TEAMS_API).then((res) => show(res.data)).catch(() => setPage("failed"));
  }, [show]);
  useEffect(load, [load]);

  const run = async (send: () => Promise<{ data: TeamPage }>, done: string, failed: string) => {
    try {
      setSaving(true);
      const { data } = await send();
      show(data);
      ToasterService.success(t(done));
      return true;
    } catch (err) {
      ToasterService.error(t(messageOf(err, failed)));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const save = async () => {
    if (!draft) return;
    const body = { name: draft.name, parentId: draft.parentId, managers: draft.managers, members: draft.members };
    const ok = await run(() => (draft.id ? axios.put<TeamPage>(`${TEAMS_API}/${draft.id}`, body) : axios.post<TeamPage>(TEAMS_API, body)),
      "Team saved", "The team could not be saved");
    if (ok) setDraft(null);
  };
  const remove = async () => {
    const team = deleting;
    setDeleting(null);
    if (team) await run(() => axios.delete<TeamPage>(`${TEAMS_API}/${team.id}`), "Team deleted", "The team could not be deleted");
  };
  const blank = (parentId: number | null): Draft => ({ name: "", parentId, managers: [], members: [] });
  const edit = (x: Team) => setDraft({ id: x.id, name: x.name, parentId: x.parentId, managers: x.managers.map((p) => p.username), members: x.members.map((p) => p.username) });

  return (
    <>
      <PageMeta title={t("Teams")} description="Who manages whom in sales" />
      <PageBreadcrumb pageTitle="Teams" />
      <div className="w-full space-y-4 px-3 py-4">
        {page === null ? (
          <p className="text-sm text-gray-400">{t("Loading…")}</p>
        ) : page === "failed" ? (
          <LoadProblem message="The teams could not be loaded." onRetry={load} size="page" card />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400" data-visibility>
                {t(page.ownRecordsOnly
                  ? "Your company shows sales people only their own leads and deals. A team's managers also see, and can change, what the people of their team and of the teams under it own."
                  : "Everyone in your CRM sees all leads and deals, so teams change nothing about that now. They add up results in Report Center → Results by Team, and lead assignment can give leads to a team.")}
              </p>
              {page.canChange && (
                <button type="button" onClick={() => setDraft(blank(null))}
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700">
                  <PlusIcon className="h-4 w-4" /> {t("Add team")}
                </button>
              )}
            </div>
            {page.teams.length === 0 && (
              <div className={`${CARD} text-center`}>
                <UserGroupIcon className="mx-auto mb-2 h-10 w-10 text-gray-300" />
                <p className="text-sm text-gray-500">{t("No teams yet.")}</p>
              </div>
            )}
            <div className="space-y-3">
              {page.teams.map((x) => (
                <section key={x.id} className={CARD} data-team={x.id} style={{ marginInlineStart: `${Math.min(x.level, 6) * 1.5}rem` }}>
                  <h2 className="text-base font-semibold text-gray-900 dark:text-white"><bdi>{x.name}</bdi></h2>
                  <dl className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                    {([["Managers", x.managers], ["Members", x.members]] as const).map(([label, people]) => (
                      <div key={label} className="flex gap-2">
                        <dt className="w-24 shrink-0 text-xs font-semibold text-gray-500">{t(label)}</dt>
                        <dd className="min-w-0 break-words">{people.length === 0 ? "—" : people.map((p) => p.name).join(" · ")}</dd>
                      </div>
                    ))}
                  </dl>
                  {page.canChange && (
                    <div className="mt-3 flex gap-3 text-xs font-semibold">
                      <button type="button" className="text-cyan-700 hover:underline" onClick={() => edit(x)}>{t("Edit")}</button>
                      <button type="button" className="text-cyan-700 hover:underline" onClick={() => setDraft(blank(x.id))}>{t("Add a team under it")}</button>
                      <button type="button" className="text-red-700 hover:underline" onClick={() => setDeleting(x)}>{t("Delete")}</button>
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
      {draft && page && page !== "failed" && (
        <Editor draft={draft} teams={page.teams} saving={saving} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />
      )}
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete the team?")}
        subText={deleting ? t('"{name}" is deleted. Its people\'s leads and deals stay theirs, and the teams under it move up. Its managers no longer see them because of it.', { name: deleting.name }) : ""}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
}
