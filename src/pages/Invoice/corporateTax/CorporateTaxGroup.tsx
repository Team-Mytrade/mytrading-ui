import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { Pencil } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { formatAmount, formatDate } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { apiError } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import { CT_API, QUIET, percentText, periodText } from "./corporateTaxShared";
import { CELL, INPUT, LABEL, NOTE, PLAIN, TD, TH } from "./corporateTaxUi";
import { GroupAuditorCard, GroupBooksCards, TopUpCard } from "./CorporateTaxGroupBooks";
import { GroupAdjustment, GroupAdjustments, GroupChoicesCard, GroupReturnInfo, GroupReturnStatus } from "./CorporateTaxGroupReturn";
import { askConfirm } from "../../../Services/dialogs";

/* ================= The tax group (LEAD-30): what the service answers ================= */

type Answer = "votesAndProfits" | "residentCompany" | "notExempt" | "sameStandards";

interface GroupCompany extends Record<Answer, boolean | null> {
  tenantId: string;
  name: string;
  parent: boolean;
  ownershipPercent: number | null;
  groupSince: string | null;
  problem: "SHARE" | "CURRENCY" | "GONE" | null;
  included: boolean;
  joinedOn: string | null;
  leftOn: string | null;
}

export interface TaxGroupSetup {
  role: "NONE" | "MEMBER" | "PARENT";
  groupName: string | null;
  startsOn: string | null;
  periods: { from: string; to: string }[];
  companies: GroupCompany[];
  returns: { id: number; from: string; to: string; status: "DRAFT" | "FILED" }[];
}

interface Note { kind: string; company: string | null; detail: string | null }

interface GroupMember {
  tenantId: string; name: string; parent: boolean; joinedOn: string; accountingIncome: number; adjustments: number; groupAdjustments: number; revenue: number; groupSales: number;
  attributable: number; broughtLossUsed: number; broughtLossLeft: number; broughtInterestUsed: number; aloneTaxable: number; alone: number; aloneRelief: boolean;
}

export interface GroupPeriod {
  from: string;
  to: string;
  dueDate: string;
  members: GroupMember[];
  figures: {
    income: number; netInterest: number; interestCap: number; interestDisallowed: number; interestUsed: number; incomeBeforeLosses: number; mostLosses: number;
    broughtLossesUsed: number; groupLossesUsed: number; lossCreated: number; taxableIncome: number; atZero: number; atNine: number; tax: number; credits: number;
    payable: number; lossesLeft: number; interestLeft: number;
  } | null;
  relief: { revenue: number; allowed: boolean; reasons: string[]; elected: boolean; applied: boolean } | null;
  apart: number | null;
  saving: number | null;
  problems: Note[];
  notes: Note[];
  groupReturn: GroupReturnInfo | null;
  adjustments: GroupAdjustment[];
}

const QUESTIONS: { key: Answer; label: string; hint: string }[] = [
  { key: "votesAndProfits", label: "95% of votes and profits", hint: "The parent has at least 95% of the voting rights, and of the profits and net assets" },
  { key: "residentCompany", label: "Resident company", hint: "A company (not a natural person) resident in the UAE for tax, and not in another country under a treaty" },
  { key: "notExempt", label: "Not exempt", hint: "It isn't an exempt person, such as a government entity or a qualifying investment fund" },
  { key: "sameStandards", label: "Same accounting standards", hint: "It prepares its financial statements with the same accounting standards as the others" },
];

const RELIEF_REASONS: Record<string, string> = {
  OVER: "the group's revenue is over AED 3,000,000",
  OVER_BEFORE: "its revenue was over AED 3,000,000 in an earlier period",
  DATE: "the period ends after 31 December 2029",
  MULTINATIONAL: "a company belongs to a multinational group that files a Country-by-Country Report",
};

const noteText = ({ kind, company, detail }: Note) => {
  const of = { company: company ?? "", detail: detail ?? "" };
  switch (kind) {
    case "ENDED": return t("Only the parent is left in this period, so there is no tax group. Its own return counts again.");
    case "LEFT": return t("{company} isn't in the group of companies any more. Choose the tax period it is out from; the group's returns of the periods it was in must be filed first.", of);
    case "BEFORE_OPEN": return t("The group's return of {detail} isn't filed yet: what it carries forward can still change.", { ...of, detail: shownPeriod(detail) });
    case "NO_RELIEF": return t("Small Business Relief was chosen but isn't possible: the tax is worked out without it.");
    case "LEFT_NOW": return t("{company} left the tax group with this period: tell the Federal Tax Authority within 20 business days. Add the gain on what it and the others moved between them in the two years before.", of);
    case "LEFT_LOSS": return t("{company} takes {detail} of losses with it that it had brought in. What the group lost stays with the group.", { ...of, detail: formatAmount(Number(detail)) });
    case "SHARE": return t("{company}: the parent owns {detail}% of it, and a tax group needs at least 95%.", of);
    case "SINCE": return t("{company} came to the group of companies on {detail}, after the period it joins in began.", { ...of, detail: formatDate(detail) });
    case "CURRENCY": return t("{company}: its books are in {detail}, not in AED.", of);
    case "FREE_ZONE": return t("{company} is a Qualifying Free Zone Person in {detail}: such a company can't be in a tax group.", { ...of, detail: shownPeriod(detail) });
    case "UNANSWERED": return t("{company}: not every condition has been answered yet.", of);
    case "OTHER_YEAR": return t("{company}: its first tax period began on {detail}. Every company needs the same financial year as the group.", { ...of, detail: formatDate(detail) });
    case "OWN_RETURN": return t("{company} has a return of its own for {detail}, which overlaps with other dates. It isn't used here.", { ...of, detail: shownPeriod(detail) });
    case "FILED": return t("{company} has filed a return of its own for {detail}. In a tax group only the parent files.", { ...of, detail: shownPeriod(detail) });
    case "UNREVIEWED": return t("{company}: accounts to be checked under Account treatment: {detail}.", of);
    case "NO_PARTNERS": return t("Nobody has said which customers and vendors are companies of the group, so sales between them still count in the revenue. Choose them on the Consolidated Statements page.");
    case "TRADE_DIFFERS": return t("{company}: the two books differ by {detail} on sales between them, so the group's income is off by as much.", { ...of, detail: formatAmount(Number(detail)) });
    case "TRADE": return t("Sales of {detail} between the companies cancel out. If goods of them were still in stock on the last day, deduct the profit on them in the group's return.", { ...of, detail: formatAmount(Number(detail)) });
    case "NOT_OVER": return t("This period isn't over: the figures are those of the books so far.");
    default: return detail ?? kind;
  }
};
// "2024-01-01 – 2024-12-31", in the company's format
const shownPeriod = (text: string | null) => (text ?? "").replace(/\d{4}-\d{2}-\d{2}/g, (iso) => formatDate(iso));

const some = (v: number) => Math.abs(Number(v)) > 0.004;
const Money = ({ value }: { value: number }) => <bdi dir="ltr">{formatAmount(value)}</bdi>;

/* ================= Who is in it ================= */

const Companies: React.FC<{ setup: TaxGroupSetup; onSaved: (s: TaxGroupSetup) => void; onClose?: () => void }> = ({ setup, onSaved, onClose }) => {
  const [startsOn, setStartsOn] = useState(setup.startsOn ?? `${new Date().getFullYear()}-01-01`);
  const [rows, setRows] = useState(setup.companies.map((c) => ({ ...c, included: c.parent || c.included })));
  const [busy, setBusy] = useState(false);
  const change = (id: string, patch: Partial<GroupCompany>) => setRows((list) => list.map((r) => (r.tenantId === id ? { ...r, ...patch } : r)));
  // The first days a company can join on: each of the group's periods, up to the one after now
  const [year, rest] = [Number(startsOn.slice(0, 4)), startsOn.slice(4)];
  const firstDays = startsOn ? Array.from({ length: Math.max(1, Math.min(30, new Date().getFullYear() + 2 - year)) }, (_, i) => `${year + i}${rest}`) : [];

  const send = async (members: object[]) => {
    try {
      setBusy(true);
      const { data } = await axios.put<TaxGroupSetup>(`${CT_API}/group`, { startsOn: startsOn || null, members }, QUIET);
      ToasterService.success(t(members.length ? "Tax group saved" : "Tax group removed"));
      onSaved(data);
    } catch (err) {
      ToasterService.error(t("The tax group could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  const save = () => send(rows.filter((r) => r.included).map((r) => ({
    tenantId: r.tenantId, joinedOn: r.parent || !firstDays.includes(r.joinedOn ?? "") ? null : r.joinedOn, leftOn: r.leftOn, votesAndProfits: r.parent ? null : r.votesAndProfits,
    residentCompany: r.residentCompany, notExempt: r.notExempt, sameStandards: r.sameStandards,
  })));

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <h2 className={CARD_TITLE}>{t("Companies in the tax group")}</h2>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("A tax group is one taxpayer: the parent files one return and pays for all. The Federal Tax Authority must approve it; apply in EmaraTax before the first period ends.")}
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <label><span className={LABEL}>{t("First day of the group's first tax period")}</span>
          <input type="date" className={INPUT} value={startsOn} min="2023-06-01" onChange={(e) => setStartsOn(e.target.value)} /></label>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{t("Company")}</th><th className={`${TH} text-end`}>{t("Owned")}</th><th className={TH}>{t("In the group from")}</th><th className={TH}>{t("Out from")}</th>
              {QUESTIONS.map((q) => <th key={q.key} className={TH} title={t(q.hint)}>{t(q.label)}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rows.map((r) => (
              <tr key={r.tenantId} className={r.problem && !r.included ? "opacity-60" : ""}>
                <td className={TD}>
                  <label className="flex min-w-40 items-start gap-2">
                    <input type="checkbox" className="mt-0.5" checked={r.included} disabled={r.parent || (!!r.problem && !r.included)} onChange={(e) => change(r.tenantId, { included: e.target.checked })} />
                    <span>{r.name}
                      {r.parent && <span className="block text-[11px] text-slate-400">{t("Parent company")}</span>}
                      {r.problem && <span className="block text-[11px] text-rose-600">{t(r.problem === "SHARE" ? "Less than 95% owned" : r.problem === "GONE" ? "Not in the group of companies any more" : "Books not in AED")}</span>}
                    </span>
                  </label>
                </td>
                <td className={`${TD} text-end tabular-nums`}>{r.parent || r.ownershipPercent === null ? "–" : percentText(Number(r.ownershipPercent))}</td>
                <td className={TD}>
                  {r.included && (r.parent ? formatDate(startsOn) : (
                    <select className={`${INPUT} min-w-36 pe-8`} aria-label={t("In the group from")} value={firstDays.includes(r.joinedOn ?? "") ? r.joinedOn ?? "" : startsOn}
                      onChange={(e) => change(r.tenantId, { joinedOn: e.target.value })}>
                      {firstDays.map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
                    </select>
                  ))}
                </td>
                <td className={TD}>
                  {r.included && !r.parent && (
                    <select className={`${INPUT} min-w-36 pe-8`} aria-label={`${r.name}: ${t("Out from")}`} value={r.leftOn ?? ""} onChange={(e) => change(r.tenantId, { leftOn: e.target.value || null })}>
                      <option value="">{t("Still in")}</option>
                      {firstDays.filter((d) => d > (r.joinedOn ?? startsOn) || d === r.leftOn).map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
                    </select>
                  )}
                </td>
                {QUESTIONS.map((q) => (
                  <td key={q.key} className={TD}>
                    {r.included && !(r.parent && q.key === "votesAndProfits") && (
                      <select className={`${INPUT} min-w-24 pe-8`} aria-label={`${r.name}: ${t(q.label)}`} title={t(q.hint)} value={r[q.key] === null ? "" : String(r[q.key])}
                        onChange={(e) => change(r.tenantId, { [q.key]: e.target.value === "" ? null : e.target.value === "true" })}>
                        <option value="">–</option><option value="true">{t("Yes")}</option><option value="false">{t("No")}</option>
                      </select>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("A company is in the group for whole tax periods and must meet every condition all that time. With No to any of them it can't join; one that stops meeting them, or is sold, is out from the first day of that tax period. All companies answer for the group's tax together.")}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {setup.startsOn && setup.returns.length === 0 && (
          <button type="button" className={`${SECONDARY_BUTTON} me-auto`} disabled={busy} onClick={async () => await askConfirm(t("Remove the tax group? The companies' own returns stay as they are."), "Remove") && send([])}>{t("Remove the tax group")}</button>
        )}
        {onClose && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{t("Cancel")}</button>}
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || !startsOn || rows.filter((r) => r.included).length < 2} onClick={save}>{busy ? t("Saving…") : t("Save the tax group")}</button>
      </div>
    </div>
  );
};

/* ================= A period ================= */

const PeriodFigures: React.FC<{ view: GroupPeriod; canEdit: boolean; onView: (v: GroupPeriod) => void }> = ({ view, canEdit, onView }) => {
  const { figures: f, relief, members } = view;
  const notes = (list: Note[]) => list.map((n, i) => <li key={i}>{noteText(n)}</li>);
  if (!f || !relief) {
    return (
      <div className={NOTE}>
        <p className="font-semibold">{t("The group's tax can't be worked out for this period:")}</p>
        <ul className="mt-1 list-disc space-y-1 ps-5">{notes(view.problems)}</ul>
      </div>
    );
  }
  const saving = Number(view.saving);
  const tiles = [
    { label: t("Tax of the group"), value: f.payable, hint: t("Return and payment due {date}", { date: formatDate(view.dueDate) }), tone: "text-slate-900 dark:text-white" },
    { label: t("If each company paid alone"), value: Number(view.apart), hint: t("Each from its own books, losses and reliefs"), tone: "text-slate-900 dark:text-white" },
    saving >= 0
      ? { label: t("Less tax as a group"), value: saving, hint: t("This period alone; joining has other effects too"), tone: "text-emerald-600" }
      : { label: t("More tax as a group"), value: -saving, hint: t("One 0% band and one relief test for all"), tone: "text-rose-600" },
  ];
  const rows: { label: string; hint?: string; amount: number; strong?: boolean }[] = [
    { label: t("Income of the companies together"), hint: t("After their adjustments and the group's"), amount: f.income },
    ...(some(f.interestDisallowed) ? [{ label: t("Net interest above the limit"), hint: t("One limit for the group: {amount}", { amount: formatAmount(f.interestCap) }), amount: f.interestDisallowed }] : []),
    ...(some(f.interestUsed) ? [{ label: t("Interest brought forward, deducted now"), amount: -f.interestUsed }] : []),
    { label: t("Taxable income before losses"), amount: f.incomeBeforeLosses, strong: true },
    ...(some(f.broughtLossesUsed) ? [{ label: t("Losses the companies brought in"), hint: t("Each against its own part of the income"), amount: -f.broughtLossesUsed }] : []),
    ...(some(f.groupLossesUsed) ? [{ label: t("The group's losses of earlier periods"), hint: t("All losses together: at most {amount}, 75% of the income", { amount: formatAmount(f.mostLosses) }), amount: -f.groupLossesUsed }] : []),
    ...(relief.applied ? [{ label: t("Small Business Relief"), hint: t("No taxable income in this period"), amount: -Math.max(0, f.incomeBeforeLosses) }] : []),
    { label: t("Taxable income"), amount: f.taxableIncome, strong: true },
    { label: t("Taxed at 0% (one band for the group)"), amount: f.atZero },
    { label: t("Taxed at 9%"), amount: f.atNine },
    ...(some(f.credits) ? [{ label: t("Credits"), amount: -f.credits }] : []),
    { label: t("Corporate Tax payable"), amount: f.payable, strong: true },
    ...(some(f.lossesLeft) ? [{ label: t("The group's losses to the next period"), amount: f.lossesLeft }] : []),
    ...(some(f.interestLeft) ? [{ label: t("Interest to the next period"), amount: f.interestLeft }] : []),
  ];
  return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {tiles.map((x) => (
          <div key={x.label} className={`${CARD} p-4`}>
            <p className="text-xs font-semibold text-slate-500 dark:text-gray-400">{x.label}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${x.tone}`}><Money value={x.value} /> <span className="text-xs font-medium text-slate-400">AED</span></p>
            <p className="mt-1 text-[11px] text-slate-400">{x.hint}</p>
          </div>
        ))}
      </div>
      {view.notes.length > 0 && <div className={NOTE}><ul className="list-disc space-y-1 ps-5">{notes(view.notes)}</ul></div>}
      <div className={`${CARD} overflow-hidden`}>
        <h2 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{t("What each company brings (AED)")}</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{t("Company")}</th>
                {["Accounting income", "Adjustments", "Group's adjustments", "Part of the group's income", "Own losses used", "Own losses left", "Taxable income alone", "Tax alone"].map((h) => <th key={h} className={`${TH} text-end`}>{t(h)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {members.map((m) => (
                <tr key={m.tenantId}>
                  <td className={TD}>{m.name}{m.parent && <span className="block text-[11px] text-slate-400">{t("Parent company")}</span>}</td>
                  {[m.accountingIncome, m.adjustments, m.groupAdjustments, m.attributable, m.broughtLossUsed, m.broughtLossLeft, m.aloneTaxable].map((v, i) => (
                    <td key={i} className={`${CELL} text-end tabular-nums ${Number(v) < 0 ? "text-rose-600" : PLAIN}`}><Money value={v} /></td>
                  ))}
                  <td className={`${TD} text-end font-semibold tabular-nums`}><Money value={m.alone} />{m.aloneRelief && <span className="block text-[11px] font-normal text-slate-400">{t("Small Business Relief")}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <GroupAdjustments key={`adjustments-${view.groupReturn?.id}-${view.groupReturn?.status}`} view={view} canEdit={canEdit} onView={onView} />
      <GroupChoicesCard key={`choices-${view.groupReturn?.id}-${view.groupReturn?.status}`} view={view} canEdit={canEdit} onView={onView} />
      <div className={`${CARD} overflow-hidden`}>
        <h2 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{t("The group's tax (AED)")}</h2>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rows.map((r) => (
              <tr key={r.label} className={r.strong ? "bg-slate-50 font-semibold dark:bg-[#222222]" : ""}>
                <td className={TD}>{r.label}{r.hint && <span className="block text-[11px] font-normal text-slate-400">{r.hint}</span>}</td>
                <td className={`${TD} text-end tabular-nums`}><Money value={r.amount} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("Revenue of the group without sales between its companies: {amount}.", { amount: formatAmount(relief.revenue) })}{" "}
        {relief.applied ? t("Small Business Relief is chosen: no tax for this period, and nothing of it is carried forward.") : relief.allowed
          ? t("Small Business Relief can be chosen in the group's return.")
          : t("No Small Business Relief for the group: {why}.", { why: relief.reasons.map((r) => t(RELIEF_REASONS[r] ?? r)).join("; ") })}
      </p>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("The law asks a tax group for financial statements of the whole group. These figures are for its accountant or tax agent to check, not tax advice.")}
      </p>
    </>
  );
};

/** Corporate Tax → Tax group: the parent's companies taxed as one, next to what they would pay alone. */
const CorporateTaxGroup: React.FC<{ setup: TaxGroupSetup; canEdit: boolean; onSaved: (s: TaxGroupSetup) => void }> = ({ setup, canEdit, onSaved }) => {
  const [editing, setEditing] = useState(false);
  const [params] = useSearchParams();
  // A reminder opens its period
  const [start, setStart] = useState<string | null>(() => setup.periods.find((p) => p.from === params.get("start"))?.from ?? null);
  const [again, setAgain] = useState(0);
  // With a return the group can't be taken away any more
  const [returns, setReturns] = useState(setup.returns);
  const [view, setView] = useState<GroupPeriod | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!setup.startsOn) return;
    let current = true;
    setView(null);
    setProblem("");
    axios.get<GroupPeriod>(`${CT_API}/group/period`, { params: start ? { start } : {} })
      .then(({ data }) => current && setView(data))
      .catch((err) => current && setProblem(apiError(err, t("The group's tax could not be worked out"))));
    return () => { current = false; };
  }, [setup, start, again]);

  const changed = (v: GroupPeriod) => {
    setView(v);
    const its = v.groupReturn;
    setReturns((list) => [...list.filter((r) => r.from !== v.from), ...(its ? [{ id: its.id, from: v.from, to: v.to, status: its.status }] : [])]);
  };
  const saved = (s: TaxGroupSetup) => { setEditing(false); setStart(null); setReturns(s.returns); onSaved(s); };
  if (!setup.startsOn && !canEdit) return <p className={NOTE}>{t("No tax group yet. A finance administrator can set it up here.")}</p>;
  if (!setup.startsOn || editing) return <Companies setup={{ ...setup, returns }} onSaved={saved} onClose={setup.startsOn ? () => setEditing(false) : undefined} />;

  const included = setup.companies.filter((c) => c.included);
  return (
    <>
      <div className={`${CARD} flex flex-wrap items-end justify-between gap-3 p-4`}>
        <div className="min-w-0">
          <h2 className={CARD_TITLE}>{t("Tax group of {name}", { name: setup.groupName ?? "" })}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">
            {included.map((c) => (c.leftOn ? t("{name} (out from {date})", { name: c.name, date: formatDate(c.leftOn) })
              : c.joinedOn === setup.startsOn ? c.name : t("{name} (from {date})", { name: c.name, date: formatDate(c.joinedOn) }))).join(" · ")}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <label><span className={LABEL}>{t("Tax period")}</span>
            <select className={`${INPUT} min-w-60 pe-8`} value={start ?? view?.from ?? ""} onChange={(e) => setStart(e.target.value)}>
              {!start && !view && <option value="">{t("Loading…")}</option>}
              {[...setup.periods].reverse().map((p) => <option key={p.from} value={p.from}>{periodText({ periodStart: p.from, periodEnd: p.to })}</option>)}
            </select></label>
          {canEdit && <button type="button" className={SECONDARY_BUTTON} onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> {t("Change the group")}</button>}
        </div>
      </div>
      {problem && <p className={NOTE}>{problem}</p>}
      {!view && !problem && <p className="text-sm text-slate-500">{t("Reading the companies' books…")}</p>}
      {view && <GroupReturnStatus key={view.from} view={view} canEdit={canEdit} onView={changed} onDeleted={() => { setReturns((list) => list.filter((r) => r.from !== view.from)); setStart(view.from); setAgain((n) => n + 1); }} />}
      {view && <PeriodFigures view={view} canEdit={canEdit} onView={changed} />}
      {view?.groupReturn && <GroupBooksCards key={`books-${view.groupReturn.id}`} view={view} canEdit={canEdit} />}
      {view && <GroupAuditorCard view={view} />}
      {view && <TopUpCard key={`top-up-${view.from}`} view={view} canEdit={canEdit} />}
    </>
  );
};

export default CorporateTaxGroup;
