import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { canAccessPath } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney } from "../../company/format";
import { PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY, Sheet } from "../../components/phone/PhoneUi";
import { AuthContext } from "../../context/AuthContext";
import { t } from "../../i18n/i18n";
import { ToasterService } from "../../Services/ToasterService";
import { useMyUsername } from "./crmOwnership";
import { ACTIVITY_TYPE_OPTIONS, apiError, crmDateTime, dayAtInput, toDateTimeInput, withZoneOffset } from "./crmShared";
import { openTasksOf } from "./FollowUpOffer";
import { nt, NoteView, titleOf } from "./noteText";

// After a visit or an interaction is saved (smart check crm.call-notes): what its note says to do next, to check, change and
// save, the open tasks it may have finished, and what it says about their deal. The note is saved already; closing this loses nothing of it.

interface Step {
  key: number;
  what: "task" | "promise";
  on: boolean;
  editing: boolean;
  title: string;
  type: string;
  when: string;
  amount: string;
  day: string;
  sentence?: string;
  // Beside the time: how sure the day is
  hint?: string;
}

const TICK = "mt-1 h-5 w-5 shrink-0 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500";
const HEAD = "mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const ACTIVITIES = "/v1/api/crm/activities";

const stepsOf = (view: NoteView, subject: string | undefined, planAnyway: boolean): Step[] => {
  const blank = { amount: "", day: "", editing: false };
  const steps: Step[] = view.tasks.map((task, i) => ({
    ...blank, key: i + 1, what: "task", on: !task.planned, title: titleOf(task, view), type: task.type, when: toDateTimeInput(task.at), sentence: task.sentence,
    hint: task.planned ? "Already planned" : task.noDay ? "No day in the note" : task.about ? "About this day" : undefined,
  }));
  if (view.promise) {
    const p = view.promise;
    steps.push({
      key: 50, what: "promise", on: p.amount != null, editing: false, title: "", type: "", when: "", amount: p.amount != null ? String(p.amount) : "", day: p.day,
      sentence: p.sentence, hint: p.amount == null ? (p.otherCurrency ? "In another currency" : "No amount written") : p.about ? "About this day" : undefined,
    });
  }
  if (steps.length === 0) {
    steps.push({ ...blank, key: 60, what: "task", on: planAnyway, title: subject ? `${t("Follow up:")} ${subject}` : t("Follow up"), type: "CALL", when: dayAtInput(7, "10:00") });
  }
  return steps;
};

/** subject: the interaction's. communicationId: the interaction the tasks came from. planAnyway: a follow-up is ticked when the note says nothing. */
export default function NoteNextSteps({ view, subject, communicationId, planAnyway = false, onClose }: {
  view: NoteView; subject?: string; communicationId?: number; planAnyway?: boolean; onClose: () => void;
}) {
  const me = useMyUsername();
  const { canCreate, canUpdate } = usePermissions("CRM");
  const [steps, setSteps] = useState<Step[]>(() => (canCreate ? stepsOf(view, subject, planAnyway) : []));
  const [open, setOpen] = useState<Awaited<ReturnType<typeof openTasksOf>>>([]);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  // Their deal: picked by the person when it may be one of several, and its changes are never ticked beforehand
  const { access } = useContext(AuthContext);
  const about = view.deal;
  const [dealId, setDealId] = useState<number | null>(about?.deals.length === 1 ? about.deals[0].id : null);
  const [dealTicks, setDealTicks] = useState<Set<"closes" | "amount">>(new Set());
  const [dealSaved, setDealSaved] = useState<Set<"closes" | "amount">>(new Set());
  const deal = about?.deals.find((d) => d.id === dealId) ?? null;
  const lead = view.partyType === "LEAD";
  const partyId = view.partyId;

  useEffect(() => {
    if (!canUpdate) return undefined;
    let live = true;
    void openTasksOf({ leadId: lead ? partyId : null, customerId: lead ? null : partyId, name: "", subject: "" }).then((tasks) => {
      if (!live) return;
      setOpen(tasks);
      setDone(new Set(tasks.map((task) => task.id).filter((id) => view.finished.includes(id))));
    });
    return () => { live = false; };
  }, [canUpdate, lead, partyId, view]);

  const change = (key: number, to: Partial<Step>) => setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...to } : s)));
  const addTask = () => setSteps((all) => [...all, {
    key: Math.max(100, ...all.map((s) => s.key)) + 1, what: "task", on: true, editing: true, title: "", type: "CALL", when: dayAtInput(1, "10:00"), amount: "", day: "",
  }]);
  const tick = (id: number) => setDone((now) => {
    const next = new Set(now);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const dealRows = !deal || !about ? [] : ([
    { what: "closes", label: "Expected close date", was: deal.closes ? formatDate(deal.closes) : nt("none"), to: deal.newCloses ? formatDate(deal.newCloses) : null, hint: about.about, sentence: about.closesSentence },
    { what: "amount", label: "Deal value", was: deal.amount != null ? formatMoney(deal.amount, deal.currency || companyCurrency()) : nt("none"),
      to: deal.newAmount != null ? formatMoney(deal.newAmount, deal.currency || companyCurrency()) : null, hint: false, sentence: about.valueSentence },
  ] as const).filter((r) => r.to && !dealSaved.has(r.what));
  const tickDeal = (what: "closes" | "amount") => setDealTicks((now) => {
    const next = new Set(now);
    if (!next.delete(what)) next.add(what);
    return next;
  });

  const chosen = steps.filter((s) => s.on);
  const dealChosen = dealRows.filter((r) => dealTicks.has(r.what));
  const count = chosen.length + done.size + dealChosen.length;

  const save = async () => {
    const bad = chosen.find((s) => (s.what === "task" ? !s.title.trim() || !s.when : !(Number(s.amount.replace(/,/g, "")) > 0) || !s.day));
    if (bad) {
      change(bad.key, { editing: true });
      ToasterService.warning(nt(bad.what === "task" ? "Enter a title and a time for each task." : "Enter the amount and the day of the promise."));
      return;
    }
    setBusy(true);
    const params = lead ? { leadId: partyId } : { customerId: partyId, ...(view.contactId ? { contactId: view.contactId } : {}) };
    let saved = 0;
    let reason = "";
    const attempt = async (work: () => Promise<unknown>, after: () => void) => {
      try {
        await work();
        saved++;
        // Off the list, so saving again doesn't make it twice
        after();
      } catch (err) {
        reason ||= nt(apiError(err, nt("It couldn't be saved. Try again.")));
      }
    };
    for (const s of chosen) {
      await attempt(() => (s.what === "task"
        ? axios.post(ACTIVITIES, {
            title: s.title.trim(), description: s.sentence, activityType: s.type, priority: "MEDIUM", status: "PENDING",
            scheduledTime: withZoneOffset(`${s.when.slice(0, 16)}:00`), assignedTo: me || undefined, communicationId,
          }, { params })
        : axios.post("/v1/api/crm/communications", {
            type: view.saidIn, subject: nt("Promise to pay"), notes: s.sentence, communicationTime: view.saidAt,
            promisedAmount: Number(s.amount.replace(/,/g, "")), promisedDate: s.day,
          }, { params })), () => setSteps((all) => all.filter((x) => x.key !== s.key)));
    }
    for (const id of done) {
      await attempt(() => axios.put(`${ACTIVITIES}/${id}/done?done=true`, null), () => {
        setOpen((all) => all.filter((task) => task.id !== id));
        setDone((now) => new Set([...now].filter((x) => x !== id)));
      });
    }
    for (const { what } of dealChosen) {
      if (!deal) break;
      // With what the person saw, so a colleague's change isn't undone
      await attempt(() => axios.put(`/v1/api/crm/deals/${deal.id}/close-and-value`, what === "closes"
        ? { expectedCloseDate: deal.newCloses, closesSeen: deal.closes } : { amount: deal.newAmount, amountSeen: deal.amount }), () => {
        setDealSaved((now) => new Set(now).add(what));
        setDealTicks((now) => new Set([...now].filter((x) => x !== what)));
      });
    }
    setBusy(false);
    if (reason) {
      ToasterService.error(nt("Saved {n} of {m}. {reason}", { n: saved, m: count, reason }));
      return;
    }
    ToasterService.success(nt("Next steps saved"));
    onClose();
  };

  return (
    <Sheet title={nt("Next steps")} onClose={onClose}>
      <div className="space-y-5" data-note-steps>
        {view.partyName && <p className="text-sm text-slate-500 dark:text-gray-400">{view.partyName}</p>}
        {canCreate && (
          <section>
            <h3 className={HEAD}>{nt("From your note")}</h3>
            {view.tasks.length === 0 && !view.promise && <p className="mb-2 text-sm text-slate-500 dark:text-gray-400">{nt("Nothing to plan was found in the note.")}</p>}
            <ul className="space-y-2">
              {steps.map((s) => {
                const name = s.what === "promise" ? nt("Promise to pay") : s.title || nt("Another task");
                const amount = Number(s.amount.replace(/,/g, ""));
                return (
                  <li key={s.key} className="rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-note-step={s.what}>
                    <div className="flex items-start gap-3">
                      <input type="checkbox" className={TICK} checked={s.on} disabled={busy} aria-label={name} onChange={() => change(s.key, { on: !s.on })} />
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-medium">{name}</p>
                        <p className="text-sm text-slate-600 dark:text-gray-300">
                          {s.what === "task"
                            ? `${t(String(ACTIVITY_TYPE_OPTIONS.find((o) => o.id === s.type)?.name ?? s.type))}${s.when ? ` · ${crmDateTime(withZoneOffset(s.when))}` : ""}`
                            : <>{amount > 0 && <><bdi dir="ltr">{formatMoney(amount, companyCurrency())}</bdi> · </>}{nt("by {date}", { date: s.day ? formatDate(s.day) : "…" })}</>}
                        </p>
                        {s.hint && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{nt(s.hint)}</p>}
                        {s.sentence && <p className="break-words text-xs text-slate-500 dark:text-gray-400"><bdi>“{s.sentence}”</bdi></p>}
                      </div>
                      <button type="button" disabled={busy} aria-expanded={s.editing} aria-label={`${nt("Change")}: ${name}`} title={nt("Change")} data-note-edit
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-800" onClick={() => change(s.key, { editing: !s.editing })}>
                        <PencilSquareIcon className="h-5 w-5" />
                      </button>
                    </div>
                    {s.editing && (s.what === "task" ? (
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="sm:col-span-2"><span className={PHONE_LABEL}>{nt("Title")}</span>
                          <input className={PHONE_INPUT} maxLength={255} value={s.title} onChange={(e) => change(s.key, { title: e.target.value })} /></label>
                        <label><span className={PHONE_LABEL}>{nt("Type")}</span>
                          <select className={PHONE_INPUT} value={s.type} onChange={(e) => change(s.key, { type: e.target.value })}>
                            {ACTIVITY_TYPE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                          </select></label>
                        <label><span className={PHONE_LABEL}>{nt("When")}</span>
                          <input type="datetime-local" className={PHONE_INPUT} value={s.when} onChange={(e) => change(s.key, { when: e.target.value, hint: undefined })} /></label>
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label><span className={PHONE_LABEL}>{`${nt("Amount")} (${companyCurrency()})`}</span>
                          <input className={`${PHONE_INPUT} text-end`} dir="ltr" inputMode="decimal" value={s.amount}
                            onChange={(e) => change(s.key, { amount: e.target.value, hint: undefined, on: true })} /></label>
                        <label><span className={PHONE_LABEL}>{nt("Will pay by")}</span>
                          <input type="date" className={PHONE_INPUT} min={view.saidAt.slice(0, 10)} value={s.day} onChange={(e) => change(s.key, { day: e.target.value })} /></label>
                      </div>
                    ))}
                    {s.key > 100 && (
                      <button type="button" disabled={busy} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-rose-600"
                        onClick={() => setSteps((all) => all.filter((x) => x.key !== s.key))}><TrashIcon className="h-4 w-4" />{nt("Remove")}</button>
                    )}
                  </li>
                );
              })}
            </ul>
            <button type="button" disabled={busy} className="mt-2 inline-flex items-center gap-1 py-1 text-sm font-semibold text-cyan-700 dark:text-cyan-300" onClick={addTask} data-note-add>
              <PlusIcon className="h-4 w-4" />{nt("Another task")}
            </button>
          </section>
        )}
        {about && (
          <section data-note-deal>
            <h3 className={HEAD}>{nt("Their deal")}</h3>
            {about.deals.length === 1 ? <p className="mb-2 break-words text-sm font-medium">{about.deals[0].name}</p> : (
              <label className="mb-2 block"><span className={PHONE_LABEL}>{nt("Which deal is it about?")}</span>
                <select className={PHONE_INPUT} value={dealId ?? ""} disabled={busy || dealSaved.size > 0}
                  onChange={(e) => { setDealId(Number(e.target.value) || null); setDealTicks(new Set()); }}>
                  <option value="">{nt("Choose…")}</option>
                  {about.deals.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select></label>
            )}
            {deal && about.lostSentence && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-note-lost>
                <p className="font-medium">{nt("Did you lose this deal?")}</p>
                <p className="break-words text-xs text-slate-500 dark:text-gray-400"><bdi>“{about.lostSentence}”</bdi></p>
                {/* Beside this window, so what is ticked here isn't lost */}
                {canAccessPath(access, "/opportunities") && (
                  <Link to={`/opportunities?editId=${deal.id}`} target="_blank" rel="noopener" className="mt-1 inline-block text-sm font-semibold text-cyan-700 dark:text-cyan-300">{nt("Open the deal")}</Link>
                )}
              </div>
            )}
            <ul className="space-y-2">
              {dealRows.map((r) => (
                <li key={r.what}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-note-deal-change={r.what}>
                    <input type="checkbox" className={TICK} checked={dealTicks.has(r.what)} disabled={busy} onChange={() => tickDeal(r.what)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{nt(r.label)}</span>
                      <span className="block text-sm text-slate-600 dark:text-gray-300">
                        <bdi>{r.was}</bdi> <span className="inline-block rtl:rotate-180" aria-hidden>→</span> <bdi className="font-semibold">{r.to}</bdi>
                      </span>
                      {r.hint && <span className="block text-xs font-medium text-amber-700 dark:text-amber-300">{nt("About this day")}</span>}
                      {r.sentence && <span className="block break-words text-xs text-slate-500 dark:text-gray-400"><bdi>“{r.sentence}”</bdi></span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}
        {open.length > 0 && (
          <section>
            <h3 className={HEAD}>{nt("Open tasks: done now?")}</h3>
            <ul className="space-y-2">
              {open.map((task) => (
                <li key={task.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-note-open>
                    <input type="checkbox" className={TICK} checked={done.has(task.id)} disabled={busy} onChange={() => tick(task.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">{task.title}</span>
                      <span className="block text-xs text-slate-500 dark:text-gray-400">{task.scheduledTime ? crmDateTime(task.scheduledTime) : t("No date")}{task.assignedTo ? ` · ${task.assignedTo}` : ""}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="space-y-2">
          <button type="button" className={PHONE_PRIMARY} disabled={busy || count === 0} onClick={() => void save()} data-note-save>{busy ? t("Saving...") : nt("Save {n}", { n: count })}</button>
          <button type="button" className={PHONE_PLAIN} disabled={busy} onClick={onClose} data-note-skip>{nt("Skip")}</button>
        </div>
      </div>
    </Sheet>
  );
}
