import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { INPUT, LABEL } from "../../messages/messageUi";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { RequestTable, RequestView } from "../company/supportRequestParts";
import { useSaving } from "../company/useSaving";
import { SupportRequest, reason, su, supportApi } from "../company/supportRequests";
import SupportTriage, { SortChips } from "./SupportTriage";
import { useSorts } from "./triageParts";

const EMPTY = "px-4 py-10 text-center text-sm text-slate-500 dark:text-gray-400";

function Opened({ id, onBack }: { id: string; onBack: () => void }) {
  const [request, setRequest] = useState<SupportRequest | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const { busy, run } = useSaving();
  useEffect(() => {
    let left = false;
    supportApi.any(id).then((r) => !left && setRequest(r)).catch((err) => !left && setFailed(reason(err)));
    return () => { left = true; };
  }, [id]);
  if (!request) {
    return (
      <section className={`${CARD} ${EMPTY}`}>
        <p>{failed ? `${su("This request couldn't be opened")}. ${failed}` : su("Loading…")}</p>
        {failed && <button type="button" className={`${SECONDARY_BUTTON} mt-3`} onClick={onBack}>{su("All requests")}</button>}
      </section>
    );
  }
  const answer = (resolve: boolean) => run(async () => {
    setRequest(await supportApi.answer(request.id, text, resolve));
    setText("");
  }, (err) => ToasterService.error(su("The message couldn't be sent"), reason(err)));
  return (
    <RequestView ours request={request} onBack={onBack}>
      <SupportTriage request={request} />
      <div className="space-y-2">
        <label className={LABEL} htmlFor="support-answer">{su("Your answer")}</label>
        <textarea id="support-answer" className={INPUT} rows={5} maxLength={5000} dir="auto" disabled={busy} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-gray-400">{su("The person who asked reads this and is told in the bell.")}</span>
          <span className="flex gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy || !text.trim()} onClick={() => answer(true)}>{su("Answer and close")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !text.trim()} onClick={() => answer(false)}>{su("Answer")}</button>
          </span>
        </div>
      </div>
    </RequestView>
  );
}

function List({ resolved, onResolved, onOpen }: { resolved: boolean; onResolved: (resolved: boolean) => void; onOpen: (id: number) => void }) {
  const [rows, setRows] = useState<SupportRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Only the last list asked for is shown
  const asked = useRef(0);
  const load = useCallback(() => {
    const turn = ++asked.current;
    setRows(null);
    setFailed(false);
    supportApi.all(resolved).then((r) => turn === asked.current && setRows(r)).catch(() => turn === asked.current && setFailed(true));
  }, [resolved]);
  useEffect(() => { load(); }, [load]);
  const sorts = useSorts(rows);
  const waiting = rows?.filter((r) => r.status === "OPEN").length ?? 0;
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{su("Support requests")}{waiting > 0 && ` · ${su("{count} to answer", { count: waiting })}`}</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{su("What companies asked MyTrade. Those who can't work come first, then whoever has waited longest.")}</p>
        </div>
        <select aria-label={su("Status")} className={`${INPUT} !w-44`} value={resolved ? "1" : ""} onChange={(e) => onResolved(!!e.target.value)}>
          <option value="">{su("Waiting")}</option>
          <option value="1">{su("Solved")}</option>
        </select>
      </div>
      {rows?.length ? <RequestTable ours rows={rows} onOpen={onOpen} extra={(r) => <SortChips sort={sorts.get(r.id)} />} /> : (
        <div className={EMPTY}>
          <p>{su(failed ? "The requests couldn't be loaded" : !rows ? "Loading…" : resolved ? "Nothing is solved yet" : "Nothing is waiting")}</p>
          {failed && <button type="button" className={`${SECONDARY_BUTTON} mt-3`} onClick={load}>{su("Try again")}</button>}
        </div>
      )}
    </section>
  );
}

/** Platform → Support requests: what companies asked MyTrade, answered here (Super Admin). */
const PlatformSupportPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [resolved, setResolved] = useState(false);
  const show = params.get("show");
  return (
    <>
      <PageMeta title={su("Support requests")} description="What companies asked MyTrade" />
      <PageBreadcrumb pageTitle={su("Support requests")} />
      <div className={PAGE_BODY}>
        {show ? <Opened key={show} id={show} onBack={() => setParams({})} />
          : <List resolved={resolved} onResolved={setResolved} onOpen={(id) => setParams({ show: String(id) })} />}
      </div>
    </>
  );
};

export default PlatformSupportPage;
