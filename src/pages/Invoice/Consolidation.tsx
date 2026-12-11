import React, { useContext, useEffect, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { CARD, PAGE_BODY } from "../Payroll/hrmsUi";
import GroupAccounts from "./consolidation/GroupAccounts";
import GroupBetween from "./consolidation/GroupBetween";
import GroupEntries from "./consolidation/GroupEntries";
import GroupJournals from "./consolidation/GroupJournals";
import GroupStatements from "./consolidation/GroupStatements";
import { tb } from "./consolidation/between";
import { tj } from "./consolidation/step3";
import { GROUP_API, GroupStatus, groupError, tx } from "./consolidation/consolidation";

const TABS = [
  { id: "profit", label: "Profit & loss" },
  { id: "sheet", label: "Balance sheet" },
  { id: "accounts", label: "Accounts" },
  { id: "between", label: "Between companies" },
  { id: "journals", label: "Journals" },
  { id: "entries", label: "Entries" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/**
 * Consolidated statements of a group of companies (FIN-3, backlog 9.3.1): for the parent's people with INVOICE:APPROVE in
 * every branch. Account choices and entries are INVOICE:ADMIN's.
 */
const Consolidation: React.FC = () => {
  const { access } = useContext(AuthContext);
  const editable = hasPermission(access, "INVOICE:ADMIN");
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => TABS.find((x) => x.id === params.get("tab"))?.id ?? "profit");
  const [status, setStatus] = useState<GroupStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios.get<GroupStatus>(GROUP_API).then((r) => setStatus(r.data))
      .catch((err) => setError(groupError(err, tx("The consolidated statements could not be loaded"))));
  }, []);

  const open = (next: Tab) => {
    setTab(next);
    const keep = new URLSearchParams(params);
    if (next === "profit") keep.delete("tab");
    else keep.set("tab", next);
    setParams(keep, { replace: true });
  };

  const note = (title: string, text: string) => (
    <div className={`${CARD} p-8 text-center`}>
      <p className="font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-gray-300">{text}</p>
    </div>
  );

  return (
    <>
      <PageMeta title={tx("Consolidation")} description="Consolidated statements of a group of companies" />
      <PageBreadcrumb pageTitle={tx("Consolidation")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        {error ? note(tx("The consolidated statements could not be loaded"), error)
          : !status ? <p className="py-10 text-center text-sm text-slate-400">{tx("Loading...")}</p>
            : status.role === "NONE" ? note(tx("This company isn't in a group"), tx("Consolidated statements add up the books of a parent company and the companies it owns. The platform team sets up groups: ask them to add yours."))
              : status.role === "MEMBER" ? note(tx("This company is part of {group}", { group: status.groupName ?? "" }), tx("Only the parent company, {parent}, sees the consolidated statements.", { parent: status.parentName ?? "" }))
                : (
                  <>
                    <div role="tablist" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-gray-800">
                      {TABS.map((x) => (
                        <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onClick={() => open(x.id)}
                          className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === x.id ? "border-cyan-600 text-cyan-700 dark:text-cyan-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:text-gray-400 dark:hover:text-white"}`}>
                          {x.id === "journals" ? tj(x.label) : tb(x.label)}
                        </button>
                      ))}
                      <span className="ms-auto self-center px-2 text-sm text-slate-500 dark:text-gray-400">{status.groupName} · {status.currency}</span>
                    </div>
                    {(tab === "profit" || tab === "sheet") && <GroupStatements view={tab} tab={tab} />}
                    {tab === "accounts" && <GroupAccounts editable={editable} />}
                    {tab === "between" && <GroupBetween members={status.members} editable={editable} />}
                    {tab === "journals" && <GroupJournals editable={editable} members={status.members} />}
                    {tab === "entries" && <GroupEntries editable={editable} currency={status.currency} members={status.members} />}
                  </>
                )}
      </div>
    </>
  );
};

export default Consolidation;
