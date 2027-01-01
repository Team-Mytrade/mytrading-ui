import React, { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, TD, TH, groupError } from "../Invoice/consolidation/consolidation";
import { BADGE, Mine, MyCustomer, PartnerRequest, PlanChoice, CommissionStatement, REQUEST_STATUS, partnersApi, px } from "../../platform/partnersApi";
import { SUBSCRIPTION_TONE } from "../../platform/plansApi";
import PartnerCustomerSupport from "./PartnerCustomerSupport";
import { StatementView, monthName } from "./partnerStatement";
import LoadProblem from "../../components/common/LoadProblem";

const EMPTY = { companyName: "", adminFirstName: "", adminLastName: "", adminEmail: "", phone: "", planId: "", trialDays: "", note: "" };
const EMAIL = /^[^\s@]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/;
const HEAD = "flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800";
const EMPTY_ROW = "px-3 py-8 text-center text-sm text-slate-400";
const ACCOUNT: Record<string, string> = { ACTIVE: "Active", INACTIVE: "Inactive", SUSPENDED: "Suspended" };

const renewal = (c: MyCustomer): string => {
  if (!c.subscriptionState || !c.periodEnd) return "—";
  if (c.subscriptionState === "TRIAL") return px("Trial until {date}", { date: formatDate(c.periodEnd) });
  if (c.subscriptionState === "ACTIVE") return px("Renews {date}", { date: formatDate(c.renewalDate ?? c.periodEnd) });
  return px("Ended {date}", { date: formatDate(c.periodEnd) });
};

/** Settings → My customers (7.3.1 step 1): what a partner sees of the companies it brought, and the new ones it asks for. */
const MyCustomersPage: React.FC = () => {
  const [mine, setMine] = useState<Mine | null>(null);
  const [customers, setCustomers] = useState<MyCustomer[] | null>(null);
  const [requests, setRequests] = useState<PartnerRequest[]>([]);
  const [plans, setPlans] = useState<PlanChoice[]>([]);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [statements, setStatements] = useState<CommissionStatement[]>([]);
  const [month, setMonth] = useState("");

  const load = useCallback(async () => {
    try {
      const me = await partnersApi.mine();
      setMine(me);
      if (me.own) partnersApi.myStatements().then(setStatements).catch(() => setStatements([]));
      if (me.own?.status !== "ACTIVE") return;
      const [all, asked, offered] = await Promise.all([partnersApi.customers(), partnersApi.myRequests(), partnersApi.plans()]);
      setCustomers(all);
      setRequests(asked);
      setPlans(offered);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const problem = (f: typeof EMPTY): string | null => {
    const days = f.trialDays.trim() ? Number(f.trialDays) : null;
    if (!f.companyName.trim()) return "Enter the company's name.";
    if (!f.adminFirstName.trim() || !f.adminLastName.trim()) return "Enter the administrator's first and last name.";
    if (!EMAIL.test(f.adminEmail.trim())) return "Enter the administrator's email address.";
    if (!f.planId) return "Choose a plan.";
    return days !== null && !(Number.isInteger(days) && days >= 1 && days <= 365) ? "A trial lasts 1 to 365 days." : null;
  };
  const send = async () => {
    if (!form) return;
    const wrong = problem(form);
    if (wrong) {
      ToasterService.error(px(wrong));
      return;
    }
    setBusy(true);
    try {
      await partnersApi.ask({ ...form, planId: Number(form.planId), trialDays: form.trialDays.trim() ? Number(form.trialDays) : null });
      ToasterService.success(px("Request sent"));
      setForm(null);
      await load();
    } catch (err) {
      ToasterService.error(px("The request could not be sent"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async (id: number) => {
    setBusy(true);
    try {
      await partnersApi.withdraw(id);
      ToasterService.success(px("Request withdrawn"));
    } catch (err) {
      ToasterService.error(px("The request could not be withdrawn"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };

  const field = (key: keyof typeof EMPTY, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => form && (
    <div>
      <label className={LABEL} htmlFor={`mc-${key}`}>{px(label)}</label>
      <input id={`mc-${key}`} className={INPUT} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...more} />
    </div>
  );
  const own = mine?.own;
  const statement = statements.find((s) => s.month === month) ?? statements[0];
  // Also while the partnership is paused: what was earned stays theirs to see
  const commission = own && (own.commissionFirstYear != null || statements.length > 0) && (
    <section className={CARD}>
      <div className={HEAD}>
        <div>
          <h2 className={CARD_TITLE}>{px("Your commission")}</h2>
          {own.commissionFirstYear != null && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              {px("First year {first}%, renewals {later}% of the agreed plan price. A month appears once MyTrade has approved it.", { first: own.commissionFirstYear, later: own.commissionRenewal ?? 0 })}
            </p>
          )}
        </div>
        {statements.length > 1 && (
          <select aria-label={px("Month")} className={`${INPUT} !w-auto`} value={statement?.month} onChange={(e) => setMonth(e.target.value)}>
            {statements.map((s) => <option key={s.month} value={s.month}>{monthName(s.month)}</option>)}
          </select>
        )}
      </div>
      {statement ? <StatementView statement={statement} modules={["USERS"]} /> : <p className={EMPTY_ROW}>{px("No statement yet")}</p>}
    </section>
  );

  return (
    <>
      <PageMeta title={px("My customers")} description="The companies this partner brought to MyTrade" />
      <PageBreadcrumb pageTitle={px("My customers")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        {own?.status !== "ACTIVE" ? (<>
          {!mine && failed ? <LoadProblem message={px("Your customers could not be loaded")} onRetry={load} size="page" card /> : <div className={`${CARD} p-6 text-sm text-slate-600 dark:text-gray-300`}>
            {px(!mine ? "Loading..." : !own ? "This company isn't a MyTrade partner. To sell and support MyTrade, ask us to become one."
              : "Your partnership is paused, so your customers are not shown. Ask MyTrade.")}
          </div>}
          {commission}
        </>) : (
          <>
            {form && (
              <section className={`${CARD} space-y-3 p-4`}>
                <h2 className={CARD_TITLE}>{px("Ask for a new customer")}</h2>
                <p className="text-xs text-slate-500 dark:text-gray-400">{px("MyTrade checks the request. The company is created only when it is approved, and its administrator then gets an email to choose a password.")}</p>
                <div className="grid gap-3 md:grid-cols-4">
                  {field("companyName", "Company name", { maxLength: 150 })}
                  {field("adminFirstName", "Administrator's first name", { maxLength: 100 })}
                  {field("adminLastName", "Administrator's last name", { maxLength: 100 })}
                  {field("adminEmail", "Administrator's email", { type: "email", dir: "ltr", maxLength: 254 })}
                  {field("phone", "Phone", { type: "tel", dir: "ltr", maxLength: 40 })}
                  <div>
                    <label className={LABEL} htmlFor="mc-plan">{px("Plan")}</label>
                    <select id="mc-plan" className={INPUT} value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
                      <option value="">{px("Choose a plan")}</option>
                      {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  {field("trialDays", "Trial days", { inputMode: "numeric", dir: "ltr", placeholder: px("Empty: no trial") })}
                  {field("note", "Note to MyTrade", { maxLength: 1000 })}
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setForm(null)}>{px("Close")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={send}>{px("Send request")}</button>
                </div>
              </section>
            )}

            <section className={`${CARD} overflow-x-auto`}>
              <div className={HEAD}>
                <div>
                  <h2 className={CARD_TITLE}>{px("My customers")}</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{px("The companies you brought to MyTrade: their plan, renewal and users. You see their data only while they let you in.")}</p>
                </div>
                <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm(form ?? EMPTY)}><Plus className="h-4 w-4" /> {px("Ask for a new customer")}</button>
              </div>
              <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr>{["Company", "Status", "Plan", "Renewal", "Users", "Customer since"].map((h) => <th key={h} className={TH}>{px(h)}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {!customers || customers.length === 0 ? (
                    <tr><td colSpan={6} className={EMPTY_ROW}>{!customers && failed ? <LoadProblem message={px("Your customers could not be loaded")} onRetry={load} /> : px(customers ? "No customers yet" : "Loading...")}</td></tr>
                  ) : customers.map((c) => (
                    <tr key={c.id}>
                      <td className={`${TD} font-semibold`}>{c.name}</td>
                      <td className={TD}><span className={`${BADGE} ${c.status === "ACTIVE" ? REQUEST_STATUS.APPROVED.tone : REQUEST_STATUS.REFUSED.tone}`}>{px(ACCOUNT[c.status] ?? c.status)}</span></td>
                      <td className={TD}>{c.planName ?? "—"}</td>
                      <td className={TD}>{c.subscriptionState ? <span className={`${BADGE} ${SUBSCRIPTION_TONE[c.subscriptionState]}`}>{renewal(c)}</span> : "—"}</td>
                      <td className={TD}>
                        <bdi dir="ltr" className={c.maxUsers != null && c.users >= c.maxUsers ? "font-semibold text-red-600" : ""}>{c.maxUsers != null ? `${c.users} / ${c.maxUsers}` : c.users}</bdi>
                      </td>
                      <td className={TD}>{formatDate(c.since)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className={`${CARD} overflow-x-auto`}>
              <div className={HEAD}><h2 className={CARD_TITLE}>{px("Your requests")}</h2></div>
              <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr>{["New company", "Plan", "Trial", "Asked", "Status", "Answer"].map((h) => <th key={h} className={TH}>{px(h)}</th>)}<th className={TH} aria-label={px("Withdraw")} /></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {requests.length === 0 ? (
                    <tr><td colSpan={7} className={EMPTY_ROW}>{px("No requests yet")}</td></tr>
                  ) : requests.map((r) => (
                    <tr key={r.id}>
                      <td className={`${TD} font-semibold`}>{r.companyName}</td>
                      <td className={TD}>{r.planName ?? "—"}</td>
                      <td className={TD}>{r.trialDays ? px("{days} days", { days: r.trialDays }) : px("No trial")}</td>
                      <td className={TD}>{formatDateTime(`${r.askedAt}Z`)}</td>
                      <td className={TD}><span className={`${BADGE} ${REQUEST_STATUS[r.status].tone}`}>{px(REQUEST_STATUS[r.status].label)}</span></td>
                      <td className={TD}>{r.answer ?? "—"}</td>
                      <td className={`${TD} text-end`}>{r.status === "PENDING" && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => withdraw(r.id)}>{px("Withdraw")}</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <PartnerCustomerSupport customers={customers ?? []} />
            {commission}

            {own.terms && (
              <section className={`${CARD} p-4`}>
                <h2 className={CARD_TITLE}>{px("What we agreed")}</h2>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-600 dark:text-gray-300">{own.terms}</p>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default MyCustomersPage;