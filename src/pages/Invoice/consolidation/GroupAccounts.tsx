import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { CARD } from "../../Payroll/hrmsUi";
import { AccountView, Accounts, GROUP_API, INPUT, groupError, tx } from "./consolidation";
import { t } from "../../../i18n/i18n";

const HOW: Record<AccountView["how"], string> = { CHOSEN: "Chosen", ROLE: "Same use", CODE: "Same code", NONE: "Line of its own" };
const PILL: Record<AccountView["how"], string> = {
  CHOSEN: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300",
  ROLE: "bg-slate-100 text-slate-700 dark:bg-gray-700/50 dark:text-gray-300",
  CODE: "bg-slate-100 text-slate-700 dark:bg-gray-700/50 dark:text-gray-300",
  NONE: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
};

/** Where the companies' accounts go on the parent's chart of accounts. */
const GroupAccounts: React.FC<{ editable: boolean }> = ({ editable }) => {
  const [listError, setListError] = useState<unknown>(null);
  const [data, setData] = useState<Accounts | null>(null);
  const [company, setCompany] = useState("");
  const [onlyOwn, setOnlyOwn] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(() => { setListError(null); return axios.get<Accounts>(`${GROUP_API}/accounts`).then((r) => setData(r.data)).catch((err) => {
    setListError(err);
    setData((before) => before ?? { accounts: [], lines: [] });
    ToasterService.error(tx("The accounts could not be loaded"), groupError(err, ""));
  }); }, []);

  useEffect(() => {
    load();
  }, [load]);

  const companies = useMemo(() => [...new Map((data?.accounts ?? []).map((a) => [a.company, a.companyName]))], [data]);
  const rows = useMemo(() => (data?.accounts ?? [])
    .filter((a) => (!company || a.company === company) && (!onlyOwn || a.how === "NONE"))
    .map((a) => ({ ...a, id: `${a.company}:${a.accountId}` })), [data, company, onlyOwn]);
  const targets = useMemo(() => (data?.lines ?? []).filter((l) => l.parentAccountId != null), [data]);
  const nameOf = useMemo(() => new Map(targets.map((l) => [l.parentAccountId, `${l.code} ${l.name}`])), [targets]);

  const save = async (row: AccountView, value: string) => {
    setSaving(`${row.company}:${row.accountId}`);
    try {
      await axios.put(`${GROUP_API}/accounts`, { company: row.company, accountId: row.accountId, parentAccountId: value ? Number(value) : null });
      ToasterService.success(tx("Account saved"));
      await load();
    } catch (err) {
      ToasterService.error(tx("The account could not be saved"), groupError(err, ""));
    } finally {
      setSaving(null);
    }
  };

  const columns: ColumnDef<AccountView & { id: string }>[] = [
    { key: "companyName", label: tx("Company"), sortable: true, render: (r) => <span className="text-sm">{r.companyName}</span> },
    {
      key: "code", label: tx("Account"), sortable: true,
      render: (r) => <span className="text-sm"><bdi><span className="text-slate-400">{r.code}</span>{" "}{r.name}</bdi><span className="block text-xs text-slate-500 dark:text-gray-400">{t(r.type.charAt(0) + r.type.slice(1).toLowerCase())}</span></span>,
    },
    {
      key: "how", label: tx("How"), sortable: true,
      render: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${PILL[r.how]}`}>{tx(HOW[r.how])}</span>,
    },
    {
      key: "parentAccountId", label: tx("Goes to"),
      render: (r) => {
        const worked = r.parentAccountId == null ? tx("Line of its own") : nameOf.get(r.parentAccountId) ?? "";
        if (!editable) return <span className="text-sm">{worked}</span>;
        return (
          <select className={`${INPUT} min-w-[15rem]`} aria-label={`${tx("Goes to")}: ${r.code} ${r.name}`} disabled={saving !== null}
            value={r.how === "CHOSEN" ? String(r.parentAccountId) : ""} onChange={(e) => save(r, e.target.value)}>
            <option value="">{r.how === "CHOSEN" ? tx("Work out") : r.how === "NONE" ? tx("Line of its own") : tx("Worked out: {account}", { account: worked })}</option>
            {targets.filter((l) => l.type === r.type).map((l) => <option key={l.key} value={String(l.parentAccountId)}>{l.code} {l.name}</option>)}
          </select>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
        {tx("Where each account of the group's companies goes on the parent's statements: the account you choose, else the one automatic postings use for the same thing, else the one with the same code and type. Choose an account for those on a line of their own.")}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <select className={`${INPUT} !w-auto min-w-[12rem]`} aria-label={tx("Company")} value={company} onChange={(e) => setCompany(e.target.value)}>
          <option value="">{tx("All companies")}</option>
          {companies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" checked={onlyOwn} onChange={(e) => setOnlyOwn(e.target.checked)} />
          {tx("Only those on a line of their own")}
        </label>
      </div>
      <ReusableTable data={rows} loadError={listError} onRetry={load} columns={columns} pageSize={25} loading={data === null} searchable searchFields={["code", "name", "companyName"]}
        searchPlaceholder={t("Search")} emptyState={<p className="py-8 text-center text-sm text-slate-500">{tx("No accounts")}</p>} />
    </div>
  );
};

export default GroupAccounts;
