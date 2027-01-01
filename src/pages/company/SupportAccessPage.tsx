import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { SupportAccess, partnersApi, px } from "../../platform/partnersApi";
import { supportTabUrl } from "../../support/supportTab";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import { AccessTable } from "./partnerSupport";
import LoadProblem from "../../components/common/LoadProblem";

/** Support access (7.3.1 step 2): the companies that let the signed-in person in, each opened in a tab of its own. */
const SupportAccessPage: React.FC = () => {
  const [rows, setRows] = useState<SupportAccess[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [params] = useSearchParams();
  const load = useCallback(() => partnersApi.supportForMe().then((r) => { setRows(r); setState("ready"); }).catch(() => setState("failed")), []);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <PageMeta title={px("Support access")} description="Companies that let you in to help them" />
      <PageBreadcrumb pageTitle={px("Support access")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        {params.get("over") && (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {px("That support access is over: the company ended it, or its time ran out. You are back in your own company.")}
          </div>
        )}
        <section className={`${CARD} overflow-x-auto`}>
          <div className="border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{px("Companies that let you in")}</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{px("Each opens in a new tab with a yellow bar. Everything you do there is in that company's audit log under your name.")}</p>
          </div>
          {state === "failed" ? <LoadProblem message={px("The support access could not be loaded")} onRetry={load} /> : <AccessTable company rows={rows} empty={state === "ready" ? "Nobody has let you in at the moment" : "Loading..."}
            actions={(r) => <a className={PRIMARY_BUTTON} href={supportTabUrl(r.id)} target="_blank" rel="noopener">{px("Open")}</a>} />}
        </section>
      </div>
    </>
  );
};

export default SupportAccessPage;