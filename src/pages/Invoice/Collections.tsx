import React, { Fragment, useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { CalendarClock, HandCoins, RefreshCw, Send } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission, pageDenied } from "../../access/access";
import { formatDate, formatMoney } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, apiError } from "./invoiceShared";
import { Action, Mode, NEXT_LABEL, Plan, Row, Settings, Worklist, tc } from "./collectionsShared";
import { PlanForm, PlansCard } from "./CollectionsPlans";
import ReminderWords from "./ReminderWords";
import CallList from "../../smartchecks/CallList";
import PromisesFound from "../../smartchecks/PromisesFound";
import ShortPayments from "../../smartchecks/ShortPayments";
import DisputeFinder from "../../smartchecks/DisputeSummary";

const API = `${INVOICE_API}/collections`;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 align-top text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;

interface PromiseDraft { customerId: number; amount: string; date: string; note: string }

const STATUS_LABEL: Record<Action["status"], string> = { PROPOSED: "Proposed", SENT: "Sent", SKIPPED: "Skipped", FAILED: "Failed" };
const NEXT_TONE: Partial<Record<Row["next"], string>> = {
  SEND: "text-cyan-700 dark:text-cyan-400",
  FIX: "text-rose-600 dark:text-rose-400",
  CALL_BROKEN_PROMISE: "text-rose-600 dark:text-rose-400",
  CALL_BROKEN_PLAN: "text-rose-600 dark:text-rose-400",
  CALL: "text-amber-700 dark:text-amber-300",
  ADD_CONTACT: "text-amber-700 dark:text-amber-300",
};

/**
 * Collections (LEAD-2, backlog 10.1 steps 1–2): customers with overdue money, the collections agent's reminders and
 * payment plans. INVOICE:VIEW reads; INVOICE:UPDATE sends, skips, logs promises and sends plans; INVOICE:APPROVE
 * switches the agent and agrees or cancels plans.
 */
const Collections: React.FC = () => {
  const { access } = useContext(AuthContext);
  const canWork = hasPermission(access, "INVOICE:UPDATE") && !pageDenied(access, "/collections", "UPDATE");
  const canSetUp = hasPermission(access, "INVOICE:APPROVE") && !pageDenied(access, "/collections", "UPDATE");
  const [data, setData] = useState<Worklist | null>(null);
  const [history, setHistory] = useState<Action[]>([]);
  const [settings, setSettings] = useState<Pick<Settings, "mode" | "language"> | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [promise, setPromise] = useState<PromiseDraft | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planFor, setPlanFor] = useState<Row | null>(null);
  // Words typed for a reminder and not saved yet, by reminder; sending waits for them
  const [words, setWords] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => Promise.all([
    axios.get<Worklist>(API).then((r) => {
      setData(r.data);
      setSettings({ mode: r.data.settings.mode, language: r.data.settings.language });
    }),
    axios.get<Action[]>(`${API}/history`, { params: { days: 30 } }).then((r) => setHistory(Array.isArray(r.data) ? r.data : [])),
    axios.get<Plan[]>(`${API}/plans`).then((r) => setPlans(Array.isArray(r.data) ? r.data : [])),
  ]).catch((err) => {
    setData((before) => before ?? null);
    ToasterService.error(tc("The collections could not be loaded"), apiError(err, ""));
  }), []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (work: () => Promise<string | null>, failed = "The reminder could not be sent") => {
    setBusy(true);
    try {
      const done = await work();
      if (done) ToasterService.success(done);
      await load();
    } catch (err) {
      ToasterService.error(tc(failed), apiError(err, ""));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = () => settings && act(async () => {
    await axios.put(`${API}/settings`, settings);
    return tc("Saved");
  });
  const prepare = () => act(async () => {
    const r = await axios.post<Worklist>(`${API}/prepare`);
    return tc("{n} reminders prepared", { n: r.data.proposed });
  });
  const sendAll = () => act(async () => {
    const r = await axios.post<{ sent: number; failed: number; skipped: number }>(`${API}/send-all`);
    return tc("{sent} sent, {failed} not sent, {skipped} no longer needed", r.data);
  });
  const send = (a: Action) => act(async () => {
    await axios.post(`${API}/actions/${a.id}/send`);
    return tc("Reminder sent");
  });
  const skip = (a: Action) => act(async () => {
    await axios.post(`${API}/actions/${a.id}/skip`);
    return tc("Reminder skipped");
  });
  const setDraft = (id: number, text: string | undefined) => setWords((all) => {
    const rest = { ...all };
    if (text === undefined) delete rest[id];
    else rest[id] = text;
    return rest;
  });
  const saveWords = (a: Action, text: string) => act(async () => {
    await axios.put(`${API}/actions/${a.id}/wording`, { wording: text }, { quiet: true } as object);
    setDraft(a.id, undefined);
    return tc("Words saved");
  }, "The words could not be saved");
  const setLanguage = (row: Row, value: string) => act(async () => {
    await axios.put(`${API}/customers/${row.customerId}/language`, { language: value });
    return null;
  });

  const savePromise = async () => {
    if (!promise) return;
    const amount = Number(promise.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !promise.date) {
      ToasterService.error(tc("Enter the amount and the day."));
      return;
    }
    setBusy(true);
    try {
      await axios.post(`/v1/api/crm/communications`, {
        type: "CALL", subject: tc("Promise to pay"), notes: promise.note.trim() || null, promisedAmount: amount, promisedDate: promise.date,
      }, { params: { customerId: promise.customerId } });
      ToasterService.success(tc("Promise to pay logged"));
      setPromise(null);
      await load();
    } catch (err) {
      ToasterService.error(tc("The promise could not be logged"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const nextText = (r: Row) => tc(NEXT_LABEL[r.next], { date: r.nextOn ? formatDate(r.nextOn) : "" });
  const s = data?.settings;
  const unsaved = (data?.rows ?? []).some((r) => r.today && r.today.status === "PROPOSED" && words[r.today.id] !== undefined);

  return (
    <>
      <PageMeta title={tc("Collections")} description="Customers with overdue money and the collections agent's reminders" />
      <PageBreadcrumb pageTitle={tc("Collections")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} space-y-3 p-4`}>
          <p className="text-sm text-slate-600 dark:text-gray-300">
            {tc("Customers with overdue money, longest late first. Each morning the collections agent prepares at most one reminder per customer: the stage its invoices reached, in the customer's language, by WhatsApp / SMS where the company sends reminders by text and the customer has a phone, else by email, with pay-online links. It waits while a promise to pay is running and never writes to someone who opted out.")}
          </p>
          {settings && s && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[16rem]">
                <label className={LABEL} htmlFor="co-mode">{tc("Collections agent")}</label>
                <select id="co-mode" className={INPUT} value={settings.mode} disabled={!canSetUp}
                  onChange={(e) => setSettings({ ...settings, mode: e.target.value as Mode })}>
                  <option value="OFF">{tc("Off (payment reminders as before)")}</option>
                  <option value="PROPOSE">{tc("Prepare, finance sends")}</option>
                  <option value="AUTO">{tc("Send by itself")}</option>
                </select>
              </div>
              <div>
                <label className={LABEL} htmlFor="co-lang">{tc("Default language")}</label>
                <select id="co-lang" className={INPUT} value={settings.language} disabled={!canSetUp}
                  onChange={(e) => setSettings({ ...settings, language: e.target.value as Settings["language"] })}>
                  <option value="EN">{tc("English")}</option>
                  <option value="AR">{tc("Arabic")}</option>
                </select>
              </div>
              {canSetUp && (settings.mode !== s.mode || settings.language !== s.language) && (
                <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveSettings}>{tc("Save")}</button>
              )}
              <span className="ms-auto flex flex-wrap gap-2">
                {canWork && s.mode !== "OFF" && (
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={prepare}><RefreshCw className="h-4 w-4" /> {tc("Prepare now")}</button>
                )}
                {canWork && (data?.proposed ?? 0) > 0 && (
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || unsaved} title={unsaved ? tc("Save or undo the words you added first.") : undefined} onClick={sendAll}><Send className="h-4 w-4" /> {tc("Send all ({n})", { n: data?.proposed ?? 0 })}</button>
                )}
              </span>
            </div>
          )}
          {s && (
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {tc("Reminder stages: {n} (Notification Settings). Texts: {texts}.", { n: s.stages || tc("single overdue reminder"), texts: tc(s.texts ? "on" : "off") })}{" "}
              {tc("Each customer is written to in their Message language, unless you choose another below; the default is for those with none. Emails use the reminder templates in Notification Settings.")}
              {!canSetUp && <> {tc("Only those who approve invoices can change the agent.")}</>}
            </p>
          )}
        </div>

        <PromisesFound refresh={data} canLog={canWork && hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/communication-history", "CREATE")}
          owed={(id) => data?.rows.find((r) => r.customerId === id)?.owed ?? null} onLogged={load} />

        <CallList refresh={data} canLog={canWork} onLogged={load} />

        <ShortPayments refresh={data} canGive={canWork} />

        <DisputeFinder />

        {promise && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{tc("Log a promise")}: {data?.rows.find((r) => r.customerId === promise.customerId)?.customerName}</h2>
            <div className="grid gap-3 md:grid-cols-4">
              <div>
                <label className={LABEL} htmlFor="co-p-amount">{tc("Amount")}</label>
                <input id="co-p-amount" className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" value={promise.amount} onChange={(e) => setPromise({ ...promise, amount: e.target.value })} />
              </div>
              <div>
                <label className={LABEL} htmlFor="co-p-date">{tc("By")}</label>
                <input id="co-p-date" type="date" className={INPUT} value={promise.date} onChange={(e) => setPromise({ ...promise, date: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <label className={LABEL} htmlFor="co-p-note">{tc("Note")}</label>
                <input id="co-p-note" className={INPUT} maxLength={500} value={promise.note} onChange={(e) => setPromise({ ...promise, note: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setPromise(null)}>{tc("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={savePromise}>{tc("Log a promise")}</button>
            </div>
          </div>
        )}

        {planFor && data && (
          <PlanForm key={planFor.customerId} row={planFor} today={data.today} onClose={() => setPlanFor(null)}
            onSaved={() => { setPlanFor(null); load(); }} />
        )}

        <div className={`${CARD} overflow-x-auto`}>
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tc("Customer")}</th>
                <th className={`${TH} text-end`}>{tc("Overdue")}</th>
                <th className={`${TH} text-end`}>{tc("Days late")}</th>
                <th className={TH}>{tc("Stage")}</th>
                <th className={TH}>{tc("Last reminder")}</th>
                <th className={TH}>{tc("Promise to pay")}</th>
                <th className={TH}>{tc("Language")}</th>
                <th className={TH}>{tc("Next step")}</th>
                <th className={TH} aria-label={tc("Send")} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {data === null ? (
                <tr><td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-400">{tc("Loading...")}</td></tr>
              ) : data.rows.length === 0 ? (
                <tr><td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-500">{tc("Nothing is overdue.")}</td></tr>
              ) : data.rows.map((r) => {
                const a = r.today;
                const pending = a && (a.status === "PROPOSED" || a.status === "FAILED");
                return (
                  <Fragment key={r.customerId}>
                    <tr>
                      <td className={TD}>{r.customerName}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>
                        <bdi dir="ltr">{r.owed}</bdi>
                        <span className="block text-xs text-slate-500 dark:text-gray-400">{r.invoices === 1 ? tc("1 invoice") : tc("{n} invoices", { n: r.invoices })}</span>
                      </td>
                      <td className={`${TD} text-end`}>{r.daysLate}</td>
                      <td className={`${TD} whitespace-nowrap`}>{r.stage === 0 ? tc("None yet") : r.stages > 0 ? tc("{stage} of {stages}", { stage: r.stage, stages: r.stages }) : r.stage}</td>
                      <td className={`${TD} whitespace-nowrap`}>{r.lastReminderOn ? formatDate(r.lastReminderOn) : "—"}</td>
                      <td className={TD}>
                        {r.promiseDate ? (
                          <span className={r.promiseState === "PASSED" ? "text-rose-600 dark:text-rose-400" : ""}>
                            {tc("{amount} by {date}", { amount: r.promiseAmount != null ? formatMoney(r.promiseAmount) : "", date: formatDate(r.promiseDate) })}
                            {r.promiseState === "PASSED" && <span className="block text-xs">{tc("promised day passed")}</span>}
                          </span>
                        ) : "—"}
                      </td>
                      <td className={TD}>
                        <select className={`${INPUT} w-28 py-1`} aria-label={tc("Language")} value={r.language} disabled={!canWork || busy}
                          onChange={(e) => setLanguage(r, e.target.value)}>
                          <option value="EN">{tc("English")}</option>
                          <option value="AR">{tc("Arabic")}</option>
                        </select>
                      </td>
                      <td className={`${CELL} ${NEXT_TONE[r.next] ?? PLAIN}`}>
                        {nextText(r)}
                        {a?.status === "FAILED" && a.failure && <span className="block text-xs">{a.failure}</span>}
                        {a && (
                          <button type="button" className="block text-xs text-cyan-700 underline dark:text-cyan-400" onClick={() => setOpen(open === a.id ? null : a.id)}>
                            {tc(open === a.id ? "Hide the message" : "Show the message")}
                          </button>
                        )}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-end`}>
                        {canWork && pending && (
                          <span className="inline-flex gap-1">
                            <button type="button" className={PRIMARY_BUTTON} disabled={busy || words[a.id] !== undefined}
                              title={words[a.id] !== undefined ? tc("Save or undo the words you added first.") : undefined} onClick={() => send(a)}>{tc("Send")}</button>
                            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => skip(a)}>{tc("Skip")}</button>
                          </span>
                        )}
                        {canWork && (
                          <button type="button" className={`${SECONDARY_BUTTON} ms-1`} disabled={busy} title={tc("Log a promise")} aria-label={tc("Log a promise")}
                            onClick={() => setPromise({ customerId: r.customerId, amount: "", date: "", note: "" })}>
                            <HandCoins className="h-4 w-4" />
                          </button>
                        )}
                        {canSetUp && r.plan?.status !== "ACTIVE" && r.overdue.length > 0 && (
                          <button type="button" className={`${SECONDARY_BUTTON} ms-1`} disabled={busy} title={tc("Agree a payment plan")} aria-label={tc("Agree a payment plan")}
                            onClick={() => setPlanFor(r)}>
                            <CalendarClock className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                    {a && open === a.id && (
                      <tr className="bg-slate-50 dark:bg-[#222222]">
                        <td colSpan={9} className="px-4 py-3 text-sm text-slate-700 dark:text-gray-200">
                          <p className="text-xs text-slate-500 dark:text-gray-400">{tc(a.channel === "TEXT" ? "By WhatsApp / SMS" : "By email")}</p>
                          <p className="font-semibold" dir={a.language === "AR" ? "rtl" : "ltr"}>{a.title}</p>
                          <p className="whitespace-pre-wrap" dir={a.language === "AR" ? "rtl" : "ltr"}>{a.message}</p>
                          {a.status === "PROPOSED" && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{tc("Pay-online links are added when it is sent.")}</p>}
                          {canWork && pending && a.planId == null && (
                            <ReminderWords key={`${a.id}-${a.language}`} action={a} draft={words[a.id]} disabled={busy} onDraft={(text) => setDraft(a.id, text)} onSave={(text) => saveWords(a, text)} />
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <PlansCard plans={plans} canWork={canWork} canSetUp={canSetUp} onChanged={load} />

        <div className={`${CARD} overflow-x-auto`}>
          <h2 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{tc("Sent and skipped (last 30 days)")}</h2>
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tc("Date")}</th>
                <th className={TH}>{tc("Customer")}</th>
                <th className={TH}>{tc("Overdue")}</th>
                <th className={TH}>{tc("How")}</th>
                <th className={TH}>{tc("Status")}</th>
                <th className={TH}>{tc("Who")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {history.length === 0 ? (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-slate-400">{tc("Nothing yet")}</td></tr>
              ) : history.map((h) => (
                <tr key={h.id}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(h.date)}</td>
                  <td className={TD}>{h.customerName}</td>
                  <td className={`${TD} whitespace-nowrap`}><bdi dir="ltr">{h.owed}</bdi></td>
                  <td className={TD}>
                    {tc(h.channel === "TEXT" ? "By WhatsApp / SMS" : "By email")}
                    {h.instalmentNo != null && <span className="block text-xs text-slate-500 dark:text-gray-400">{tc("Payment plan")} · {tc("Instalment {n}", { n: h.instalmentNo })}</span>}
                  </td>
                  <td className={`${CELL} ${h.status === "FAILED" ? "text-rose-600 dark:text-rose-400" : PLAIN}`}>
                    {tc(STATUS_LABEL[h.status])}
                    {h.failure && <span className="block text-xs">{h.failure}</span>}
                  </td>
                  <td className={TD}>{h.decidedBy === "AGENT" ? tc("Agent") : h.decidedBy ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default Collections;
