import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Pencil, Plus } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, TD, TH, groupError } from "../Invoice/consolidation/consolidation";
import { BADGE, Partner, PartnerForm, PartnerLink, PartnerRequest, REQUEST_STATUS, partnersApi, px } from "../../platform/partnersApi";
import { Plan, plansApi } from "../../platform/plansApi";
import PartnerCommission from "./PartnerCommission";
import PartnerAddons from "./PartnerAddons";

interface Tenant {
  tenantId: string;
  tenantName: string | null;
}
type Draft = Omit<PartnerForm, "commissionFirstYear" | "commissionRenewal"> & { id: number | null; name: string; first: string; later: string };
interface Decision {
  request: PartnerRequest;
  companyName: string;
  planId: string;
  trialDays: string;
  billingCycle: string;
  answer: string;
}

const HEAD = "flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800";
const EMPTY_ROW = "px-3 py-8 text-center text-sm text-slate-400";

/** Platform → Partners (Super Admin; 7.3.1 step 1): who sells MyTrade, whose customers are whose, and the new customers they ask for. */
const PartnersPage: React.FC = () => {
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [requests, setRequests] = useState<PartnerRequest[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [adding, setAdding] = useState<{ partnerId: number; tenantId: string; since: string } | null>(null);
  const [ending, setEnding] = useState<{ partner: Partner; link: PartnerLink; endedOn: string } | null>(null);
  const [commissionOf, setCommissionOf] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [all, asked] = await Promise.all([partnersApi.all(), partnersApi.requests()]);
      setPartners(all);
      setRequests(asked);
    } catch (err) {
      setPartners((before) => before ?? []);
      ToasterService.error(px("The partners could not be loaded"), groupError(err, ""));
    }
  }, []);
  const loadTenants = useCallback(() => axios.get<Tenant[]>("/v1/api/user/platform/tenants")
    .then((r) => setTenants(Array.isArray(r.data) ? r.data : [])).catch(() => setTenants([])), []);

  useEffect(() => {
    load();
    loadTenants();
    plansApi.list().then(setPlans).catch(() => setPlans([]));
  }, [load, loadTenants]);

  const run = async (what: () => Promise<unknown>, done: string, failed: string, close: () => void) => {
    setBusy(true);
    try {
      await what();
      if (done) ToasterService.success(px(done));
      close();
      await load();
    } catch (err) {
      ToasterService.error(px(failed), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const edit = (p?: Partner) => setDraft({
    id: p?.id ?? null, name: p?.name ?? "", tenantId: p?.tenantId ?? "", contactName: p?.contactName ?? "", contactEmail: p?.contactEmail ?? "",
    contactPhone: p?.contactPhone ?? "", terms: p?.terms ?? "", status: p?.status ?? "ACTIVE", since: p?.since ?? null,
    first: p?.commissionFirstYear != null ? String(p.commissionFirstYear) : "", later: p?.commissionRenewal != null ? String(p.commissionRenewal) : "",
  });
  const save = () => {
    if (!draft) return;
    if (!draft.tenantId) return ToasterService.error(px("Choose the company."));
    const { id, first, later, tenantId, contactName, contactEmail, contactPhone, terms, status } = draft;
    const percent = (text: string) => (text.trim() ? Number(text) : null);
    const commissionFirstYear = percent(first);
    const commissionRenewal = percent(later);
    if ((commissionFirstYear === null) !== (commissionRenewal === null)) return ToasterService.error(px("Enter both percents (0 for none), or neither."));
    if ([commissionFirstYear, commissionRenewal].some((v) => v !== null && !(v >= 0 && v <= 100))) return ToasterService.error(px("A percent is from 0 to 100."));
    run(() => partnersApi.save(id, { tenantId, contactName, contactEmail, contactPhone, terms, status, since: draft.since || null, commissionFirstYear, commissionRenewal }), "Partner saved", "The partner could not be saved", () => setDraft(null));
  };

  const review = (request: PartnerRequest) => setDecision({
    request, companyName: request.companyName, planId: request.planId ? String(request.planId) : "",
    trialDays: request.trialDays ? String(request.trialDays) : "", billingCycle: "", answer: "",
  });
  const approve = () => {
    if (!decision) return;
    const days = decision.trialDays.trim() ? Number(decision.trialDays) : null;
    if (!decision.companyName.trim()) return ToasterService.error(px("Enter the company's name."));
    if (!decision.planId) return ToasterService.error(px("Choose a plan."));
    if (days !== null && !(Number.isInteger(days) && days >= 1 && days <= 365)) return ToasterService.error(px("A trial lasts 1 to 365 days."));
    run(async () => {
      const { inviteSent } = await partnersApi.approve(decision.request.id, {
        companyName: decision.companyName.trim(), planId: Number(decision.planId), trialDays: days,
        billingCycle: decision.billingCycle || null, answer: decision.answer.trim(),
      });
      if (inviteSent) ToasterService.success(px("Company created and its administrator invited"));
      else ToasterService.error(px("Company created, but the invitation could not be sent"), px("Send it again from Tenants & Modules."));
      loadTenants();
    }, "", "The request could not be answered", () => setDecision(null));
  };
  const refuse = () => {
    if (!decision) return;
    if (!decision.answer.trim()) return ToasterService.error(px("Tell the partner why."));
    run(() => partnersApi.refuse(decision.request.id, decision.answer.trim()), "Request refused", "The request could not be answered", () => setDecision(null));
  };

  // One partner at a time: a company that has one stays out of the picker
  const taken = new Set((partners ?? []).flatMap((p) => p.customers.filter((c) => !c.endedOn).map((c) => c.tenantId)));
  const partnerIds = new Set((partners ?? []).map((p) => p.tenantId));
  const pick = (id: string, value: string, options: Tenant[], onChange: (value: string) => void) => (
    <select id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{px("Choose a company")}</option>
      {options.map((o) => <option key={o.tenantId} value={o.tenantId}>{o.tenantName ?? o.tenantId} ({o.tenantId})</option>)}
    </select>
  );
  const field = (id: string, label: string, value: string, onChange: (value: string) => void, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={LABEL} htmlFor={id}>{px(label)}</label>
      <input id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} {...more} />
    </div>
  );
  const shown = requests.filter((r) => answered || r.status === "PENDING");

  return (
    <>
      <PageMeta title={px("Partners")} description="Companies that sell and support MyTrade" />
      <PageBreadcrumb pageTitle={px("Partners")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {px("A partner sells and supports MyTrade. It sees its customers' plan, status, renewal and number of users, and their data only while a customer lets one of its people in; it can ask for new customers, which are created only when you approve.")}
        </div>

        <section className={`${CARD} overflow-x-auto`}>
          <div className={HEAD}>
            <h2 className={CARD_TITLE}>{px("Requests for new customers")}</h2>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
              <input type="checkbox" checked={answered} onChange={(e) => setAnswered(e.target.checked)} /> {px("Show answered requests")}
            </label>
          </div>
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                {["New company", "Partner", "Administrator", "Plan", "Trial", "Asked", "Status"].map((h) => <th key={h} className={TH}>{px(h)}</th>)}
                <th className={TH} aria-label={px("Review")} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {shown.length === 0 ? (
                <tr><td colSpan={8} className={EMPTY_ROW}>{px(partners === null ? "Loading..." : "No requests are waiting")}</td></tr>
              ) : shown.map((r) => (
                <tr key={r.id}>
                  <td className={`${TD} font-semibold`}>{r.companyName}{(r.answer || r.note) && <span className="block text-xs font-normal text-slate-500">{r.answer || r.note}</span>}</td>
                  <td className={TD}>{r.partnerName}</td>
                  <td className={TD}>{r.adminEmail ? <>{r.adminFirstName} {r.adminLastName}<bdi dir="ltr" className="block text-xs text-slate-500">{r.adminEmail}{r.phone ? ` · ${r.phone}` : ""}</bdi></> : "—"}</td>
                  <td className={TD}>{r.planName ?? "—"}</td>
                  <td className={TD}>{r.trialDays ? px("{days} days", { days: r.trialDays }) : px("No trial")}</td>
                  <td className={TD}>{formatDateTime(`${r.askedAt}Z`)}</td>
                  <td className={TD}><span className={`${BADGE} ${REQUEST_STATUS[r.status].tone}`}>{px(REQUEST_STATUS[r.status].label)}</span></td>
                  <td className={`${TD} text-end`}>{r.status === "PENDING" && <button type="button" className={SECONDARY_BUTTON} onClick={() => review(r)}>{px("Review")}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {decision && (
            <div className="space-y-3 border-t border-slate-100 p-4 dark:border-gray-800">
              <h3 className={CARD_TITLE}>{decision.request.companyName} · {decision.request.partnerName}</h3>
              <div className="grid gap-3 md:grid-cols-4">
                {field("pr-company", "Company name", decision.companyName, (companyName) => setDecision({ ...decision, companyName }), { maxLength: 150 })}
                <div>
                  <label className={LABEL} htmlFor="pr-plan">{px("Plan")}</label>
                  <select id="pr-plan" className={INPUT} value={decision.planId} onChange={(e) => setDecision({ ...decision, planId: e.target.value })}>
                    <option value="">{px("Choose a plan")}</option>
                    {plans.filter((p) => p.active || String(p.id) === decision.planId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                {field("pr-trial", "Trial days", decision.trialDays, (trialDays) => setDecision({ ...decision, trialDays }), { inputMode: "numeric", dir: "ltr", placeholder: px("Empty: no trial") })}
                <div>
                  <label className={LABEL} htmlFor="pr-cycle">{px("Billing after that")}</label>
                  <select id="pr-cycle" className={INPUT} value={decision.billingCycle} onChange={(e) => setDecision({ ...decision, billingCycle: e.target.value })}>
                    <option value="">{px("Not set yet")}</option>
                    <option value="MONTHLY">{px("Monthly")}</option>
                    <option value="YEARLY">{px("Yearly")}</option>
                  </select>
                </div>
              </div>
              {field("pr-answer", "Answer to the partner", decision.answer, (answer) => setDecision({ ...decision, answer }), { maxLength: 500, placeholder: px("Needed when you refuse") })}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDecision(null)}>{px("Close")}</button>
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={refuse}>{px("Refuse")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={approve}>{px("Approve and create")}</button>
              </div>
            </div>
          )}
        </section>

        <PartnerAddons />

        {draft && (
          <section className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{px(draft.id ? "Edit partner" : "New partner")}{draft.id ? ` · ${draft.name}` : ""}</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {!draft.id && (
                <div>
                  <label className={LABEL} htmlFor="pa-company">{px("Company")}</label>
                  {pick("pa-company", draft.tenantId, tenants.filter((x) => !partnerIds.has(x.tenantId)), (tenantId) => setDraft({ ...draft, tenantId }))}
                </div>
              )}
              {field("pa-contact", "Contact person", draft.contactName, (contactName) => setDraft({ ...draft, contactName }), { maxLength: 150 })}
              {field("pa-email", "Email", draft.contactEmail, (contactEmail) => setDraft({ ...draft, contactEmail }), { type: "email", dir: "ltr", maxLength: 254 })}
              {field("pa-phone", "Phone", draft.contactPhone, (contactPhone) => setDraft({ ...draft, contactPhone }), { type: "tel", dir: "ltr", maxLength: 40 })}
              {field("pa-since", "Partner since", draft.since ?? "", (since) => setDraft({ ...draft, since }), { type: "date" })}
              <div>
                <label className={LABEL} htmlFor="pa-status">{px("Status")}</label>
                <select id="pa-status" className={INPUT} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                  <option value="ACTIVE">{px("Active")}</option>
                  <option value="PAUSED">{px("Paused")}</option>
                </select>
              </div>
              {field("pa-first", "Commission, first year (%)", draft.first, (first) => setDraft({ ...draft, first }), { inputMode: "decimal", dir: "ltr", placeholder: px("Empty: no commission") })}
              {field("pa-later", "Commission, renewals (%)", draft.later, (later) => setDraft({ ...draft, later }), { inputMode: "decimal", dir: "ltr", placeholder: px("Empty: no commission") })}
            </div>
            <div>
              <label className={LABEL} htmlFor="pa-terms">{px("Terms agreed")} ({px("The partner can read these")})</label>
              <textarea id="pa-terms" className={INPUT} rows={3} maxLength={2000} value={draft.terms} onChange={(e) => setDraft({ ...draft, terms: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{px("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{px("Save")}</button>
            </div>
          </section>
        )}

        <div className="flex items-center justify-between">
          <h2 className={CARD_TITLE}>{px("Partners")}</h2>
          <button type="button" className={PRIMARY_BUTTON} onClick={() => edit()}><Plus className="h-4 w-4" /> {px("New partner")}</button>
        </div>
        {(partners === null || partners.length === 0) && (
          <div className={`${CARD} ${EMPTY_ROW}`}>{px(partners === null ? "Loading..." : "No partners yet")}</div>
        )}
        {(partners ?? []).map((p) => (
          <section key={p.id} className={`${CARD} overflow-x-auto`}>
            <div className={HEAD}>
              <div>
                <h3 className={CARD_TITLE}>
                  {p.name} <span className={`${BADGE} ms-1 ${p.status === "ACTIVE" ? REQUEST_STATUS.APPROVED.tone : REQUEST_STATUS.WITHDRAWN.tone}`}>{px(p.status === "ACTIVE" ? "Active" : "Paused")}</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
                  {px("Partner since")} {formatDate(p.since)}{p.contactName && ` · ${p.contactName}`}
                  {p.contactEmail && <> · <bdi dir="ltr">{p.contactEmail}</bdi></>}{p.contactPhone && <> · <bdi dir="ltr">{p.contactPhone}</bdi></>}
                </p>
                {p.commissionFirstYear != null && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{px("Commission {first}% first year, {later}% renewals", { first: p.commissionFirstYear, later: p.commissionRenewal ?? 0 })}</p>}
                {p.terms && <p className="mt-1 whitespace-pre-line text-xs text-slate-600 dark:text-gray-300">{p.terms}</p>}
              </div>
              <span className="flex items-center gap-2">
                <button type="button" className={SECONDARY_BUTTON} aria-expanded={commissionOf === p.id} onClick={() => setCommissionOf(commissionOf === p.id ? null : p.id)}>{px("Commission")}</button>
                <button type="button" className={SECONDARY_BUTTON} onClick={() => { setEnding(null); setAdding({ partnerId: p.id, tenantId: "", since: "" }); }}><Plus className="h-4 w-4" /> {px("Add customer")}</button>
                <button type="button" className={ROW_ICON_BUTTON} title={px("Edit")} aria-label={`${px("Edit")} ${p.name}`} onClick={() => edit(p)}><Pencil className="h-4 w-4" /></button>
              </span>
            </div>
            {commissionOf === p.id && <PartnerCommission partner={p} onClose={() => setCommissionOf(null)} />}
            {adding?.partnerId === p.id && (
              <div className="grid items-end gap-3 border-b border-slate-100 p-4 md:grid-cols-[2fr_1fr_auto] dark:border-gray-800">
                <div>
                  <label className={LABEL} htmlFor="pc-company">{px("Company")}</label>
                  {pick("pc-company", adding.tenantId, tenants.filter((x) => x.tenantId !== p.tenantId && !taken.has(x.tenantId)), (tenantId) => setAdding({ ...adding, tenantId }))}
                </div>
                {field("pc-since", "Customer since", adding.since, (since) => setAdding({ ...adding, since }), { type: "date" })}
                <span className="flex gap-2">
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setAdding(null)}>{px("Close")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || !adding.tenantId}
                    onClick={() => run(() => partnersApi.addCustomer(p.id, adding.tenantId, adding.since || null), "Customer added", "The customer could not be added", () => setAdding(null))}>{px("Save")}</button>
                </span>
              </div>
            )}
            {ending?.partner.id === p.id && (
              <div className="space-y-2 border-b border-slate-100 p-4 dark:border-gray-800">
                <p className="text-sm text-slate-700 dark:text-gray-200">{px("End for {name}", { name: ending.link.name })}. {px("The company stays with MyTrade; {partner} no longer sees it.", { partner: p.name })}</p>
                <div className="flex flex-wrap items-end gap-3">
                  {field("pe-day", "Last day", ending.endedOn, (endedOn) => setEnding({ ...ending, endedOn }), { type: "date" })}
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setEnding(null)}>{px("Close")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy}
                    onClick={() => run(() => partnersApi.endCustomer(p.id, ending.link.id, ending.endedOn || null), "Customer ended", "The customer could not be ended", () => setEnding(null))}>{px("End")}</button>
                </div>
              </div>
            )}
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr><th className={TH}>{px("Customers")}</th><th className={TH}>{px("Customer since")}</th><th className={TH} aria-label={px("End")} /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {p.customers.length === 0 ? (
                  <tr><td colSpan={3} className={EMPTY_ROW}>{px("No customers yet")}</td></tr>
                ) : p.customers.map((c) => (
                  <tr key={c.id} className={c.endedOn ? "opacity-60" : ""}>
                    <td className={TD}>{c.name}</td>
                    <td className={TD}>{formatDate(c.since)}{c.endedOn && ` ${px("until {date}", { date: formatDate(c.endedOn) })}`}</td>
                    <td className={`${TD} text-end`}>{!c.endedOn && <button type="button" className={SECONDARY_BUTTON} onClick={() => { setAdding(null); setEnding({ partner: p, link: c, endedOn: "" }); }}>{px("End")}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </>
  );
};

export default PartnersPage;