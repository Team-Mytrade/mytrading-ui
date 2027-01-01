import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { formatDate } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import { ExportButtons, FilterBar, Period, PeriodPicker, initialPeriod, num, useSyncedParams } from "../../reports/center/reportKit";
import { CARD, CARD_TITLE, PRIMARY_BUTTON } from "../../Payroll/hrmsUi";
import { money } from "../invoiceShared";
import { Amount } from "./GroupStatements";
import { GROUP_API, GroupStatus, INPUT, TD, TH, groupError, tx } from "./consolidation";
import { Between, DocumentView, MATCH_LABEL, Match, PROBLEM_LABEL, PartnerView, openSuggestions, tb } from "./between";
import LoadProblem from "../../../components/common/LoadProblem";

type Members = GroupStatus["members"];

const Reconciliation: React.FC<{ members: Members }> = ({ members }) => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [data, setData] = useState<Between | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  useSyncedParams(setParams, { tab: "between", from: period.from, to: period.to });

  useEffect(() => {
    let current = true;
    setData(null);
    setError(null);
    axios.get<Between>(`${GROUP_API}/between`, { params: { from: period.from, to: period.to } })
      .then((r) => current && setData(r.data))
      .catch((err) => current && setError(groupError(err, tb("The reconciliation could not be loaded"))));
    return () => {
      current = false;
    };
  }, [period.from, period.to, again]);

  const name = (tenantId: string) => members.find((m) => m.tenantId === tenantId)?.name ?? tenantId;
  const documentTotal = (total: number | null, currency: string | null) =>
    total == null ? "—" : <bdi dir="ltr">{money(total, currency)}</bdi>;

  return (
    <div className="space-y-4">
      <FilterBar actions={data && (
        <ExportButtons<Match> modules={["INVOICE"]} report={{
          title: "Between companies", period, rows: data.matches, details: [{ label: "Currency", value: data.currency }],
          columns: [
            { label: tb("Seller"), value: (m) => name(m.seller) },
            { label: tb("Buyer"), value: (m) => name(m.buyer) },
            { label: tb("What"), value: (m) => tb(MATCH_LABEL[m.kind]) },
            { label: tb("Seller's books"), value: (m) => num(m.sellerAmount), format: "money" },
            { label: tb("Buyer's books"), value: (m) => num(m.buyerAmount), format: "money" },
            { label: tb("Taken out"), value: (m) => num(m.eliminated), format: "money" },
            { label: tb("Difference"), value: (m) => num(m.difference), format: "money" },
          ],
        }} />
      )}>
        <PeriodPicker value={period} onChange={setPeriod} />
      </FilterBar>

      {error && (
        <LoadProblem message={error} onRetry={() => setAgain((n) => n + 1)} size="page" card>
          {/ rate/.test(error) && <Link to="/exchangeRates" className="text-sm font-semibold text-cyan-700 underline dark:text-cyan-400">{tx("Exchange Rates")}</Link>}
        </LoadProblem>
      )}
      {!data && !error && <p className="py-10 text-center text-sm text-slate-400">{tx("Loading...")}</p>}

      {data && (
        <>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {tb("What the companies owe and sold each other, as each one's books have it, in {currency}. What both agree on is taken out of the consolidated statements by itself; the difference stays in the figures until the books agree. Sales go against the buyer's purchases, or its cost of sales for goods that went into stock; profit still in stock is taken out by an entry (Entries, Profit in stock).", { currency: data.currency })}
          </p>
          <div className={`${CARD} overflow-x-auto`}>
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{tb("Seller")}</th>
                  <th className={TH}>{tb("Buyer")}</th>
                  <th className={TH}>{tb("What")}</th>
                  <th className={`${TH} text-end`}>{tb("Seller's books")}</th>
                  <th className={`${TH} text-end`}>{tb("Buyer's books")}</th>
                  <th className={`${TH} text-end`}>{tb("Taken out")}</th>
                  <th className={`${TH} text-end`}>{tb("Difference")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {data.matches.length === 0 ? (
                  <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">
                    {data.anyPartners ? tb("Nothing between the companies in this period") : tb("Choose which customers and vendors are companies of the group under Customers and vendors first.")}
                  </td></tr>
                ) : data.matches.map((m) => (
                  <tr key={`${m.seller}|${m.buyer}|${m.kind}`} className={num(m.difference) !== 0 ? "bg-amber-50 dark:bg-amber-500/10" : ""}>
                    <td className={TD}>{name(m.seller)}</td>
                    <td className={TD}>{name(m.buyer)}</td>
                    <td className={TD}>{tb(MATCH_LABEL[m.kind])}</td>
                    <td className={`${TD} whitespace-nowrap text-end`}><Amount value={m.sellerAmount} currency={data.currency} dash /></td>
                    <td className={`${TD} whitespace-nowrap text-end`}><Amount value={m.buyerAmount} currency={data.currency} dash /></td>
                    <td className={`${TD} whitespace-nowrap text-end`}><Amount value={m.eliminated} currency={data.currency} dash /></td>
                    <td className={`${TD} whitespace-nowrap text-end font-semibold`}><Amount value={m.difference} currency={data.currency} dash /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.anyPartners && (
            <div className={`${CARD} overflow-x-auto`}>
              <div className="space-y-1 px-4 py-3">
                <h2 className={CARD_TITLE}>{tb("Documents that don't meet")}</h2>
                <p className="text-xs text-slate-500 dark:text-gray-400">{tb("Invoices of the period whose number is on no bill (as its number or reference), bills of no invoice, and those whose totals differ. Credit notes and payments are not listed.")}</p>
              </div>
              <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr>
                    <th className={TH}>{tx("Date")}</th>
                    <th className={TH}>{tb("Number")}</th>
                    <th className={TH}>{tb("Seller")}</th>
                    <th className={TH}>{tb("Buyer")}</th>
                    <th className={TH}>{tb("Problem")}</th>
                    <th className={`${TH} text-end`}>{tb("Invoice")}</th>
                    <th className={`${TH} text-end`}>{tb("Bill")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {data.documents.length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">{tb("All documents meet")}</td></tr>
                  ) : data.documents.map((d: DocumentView, i) => (
                    <tr key={i}>
                      <td className={`${TD} whitespace-nowrap`}>{formatDate(d.date)}</td>
                      <td className={TD}><bdi>{d.number ?? "—"}</bdi></td>
                      <td className={TD}>{name(d.seller)}</td>
                      <td className={TD}>{name(d.buyer)}</td>
                      <td className={TD}>{tb(PROBLEM_LABEL[d.problem])}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{documentTotal(d.invoiceTotal, d.invoiceCurrency)}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{documentTotal(d.billTotal, d.billCurrency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const Partners: React.FC<{ members: Members; editable: boolean }> = ({ members, editable }) => {
  const [partners, setPartners] = useState<PartnerView[] | null>(null);
  const [onlyOurs, setOnlyOurs] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => axios.get<PartnerView[]>(`${GROUP_API}/partners`).then((r) => setPartners(Array.isArray(r.data) ? r.data : [])).catch((err) => {
    setPartners((before) => before ?? []);
    ToasterService.error(tb("The customers and vendors could not be loaded"), groupError(err, ""));
  }), []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (changes: { row: PartnerView; partner: string | null }[]) => {
    setSaving(true);
    try {
      for (const { row, partner } of changes) {
        await axios.put(`${GROUP_API}/partners`, { company: row.company, kind: row.kind, recordId: row.recordId, partner });
      }
      ToasterService.success(tb("Partner saved"));
    } catch (err) {
      ToasterService.error(tb("The partner could not be saved"), groupError(err, ""));
    } finally {
      await load();
      setSaving(false);
    }
  };

  const suggestions = useMemo(() => openSuggestions(partners ?? []), [partners]);
  const rows = useMemo(() => (partners ?? []).filter((p) => !onlyOurs || p.partner || p.suggested)
    .map((p) => ({ ...p, id: `${p.company}|${p.kind}|${p.recordId}` })), [partners, onlyOurs]);
  const name = (tenantId: string | null) => members.find((m) => m.tenantId === tenantId)?.name ?? "";

  const columns: ColumnDef<PartnerView & { id: string }>[] = [
    { key: "companyName", label: tx("Company"), sortable: true, render: (r) => <span className="text-sm">{r.companyName}</span> },
    { key: "kind", label: tb("Kind"), sortable: true, render: (r) => <span className="text-sm">{tb(r.kind === "CUSTOMER" ? "Customer" : "Vendor")}</span> },
    { key: "name", label: t("Name"), sortable: true, render: (r) => <span className="text-sm font-medium">{r.name ?? `#${r.recordId}`}</span> },
    {
      key: "partner", label: tb("Company of the group"), sortable: true, sortValueGetter: (r) => name(r.partner),
      render: (r) => !editable ? <span className="text-sm">{name(r.partner) || tb("Outside the group")}</span> : (
        <span>
          <select className={`${INPUT} min-w-[14rem]`} aria-label={`${tb("Company of the group")}: ${r.name}`} disabled={saving}
            value={r.partner ?? ""} onChange={(e) => save([{ row: r, partner: e.target.value || null }])}>
            <option value="">{tb("Outside the group")}</option>
            {members.filter((m) => m.tenantId !== r.company).map((m) => <option key={m.tenantId} value={m.tenantId}>{m.name}</option>)}
          </select>
          {r.suggested && !r.partner && <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">{tb("Suggested: {company}", { company: name(r.suggested) })}</span>}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
        {tb("Customers and vendors found on each company's documents. Choose the company of the group each one is; leave outsiders as they are. A suggestion has the same name as a company.")}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" checked={onlyOurs} onChange={(e) => setOnlyOurs(e.target.checked)} />
          {tb("Only those in the group or suggested")}
        </label>
        {editable && suggestions.length > 0 && (
          <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={() => save(suggestions.map((row) => ({ row, partner: row.suggested })))}>
            {tb("Accept all suggestions ({n})", { n: suggestions.length })}
          </button>
        )}
      </div>
      <ReusableTable data={rows} columns={columns} pageSize={25} loading={partners === null} searchable searchFields={["name", "companyName"]}
        searchPlaceholder={t("Search")} emptyState={<p className="py-8 text-center text-sm text-slate-500">{t("Nothing to show")}</p>} />
    </div>
  );
};

/** Between companies: the reconciliation, and which customers and vendors are companies of the group. */
const GroupBetween: React.FC<{ members: Members; editable: boolean }> = ({ members, editable }) => {
  const [view, setView] = useState<"reconciliation" | "partners">("reconciliation");
  const button = (id: typeof view, label: string) => (
    <button type="button" aria-pressed={view === id} onClick={() => setView(id)}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${view === id ? "bg-cyan-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-[#222222]"}`}>
      {tb(label)}
    </button>
  );
  return (
    <div className="space-y-4">
      <div className="flex gap-2">{button("reconciliation", "Reconciliation")}{button("partners", "Customers and vendors")}</div>
      {view === "reconciliation" ? <Reconciliation members={members} /> : <Partners members={members} editable={editable} />}
    </div>
  );
};

export default GroupBetween;
