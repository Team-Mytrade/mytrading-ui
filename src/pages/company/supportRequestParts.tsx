import React from "react";
import { ArrowLeft } from "lucide-react";
import { Chip } from "../../messages/messageUi";
import { CARD } from "../Payroll/hrmsUi";
import { KINDS, SupportRequest, su, when } from "./supportRequests";

const TH = "px-4 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-4 py-3 text-sm text-slate-700 dark:text-gray-200";

function Status({ request, ours }: { request: SupportRequest; ours?: boolean }) {
  if (request.status === "RESOLVED") return <Chip tone="green" text={su("Solved")} />;
  if (request.status === "ANSWERED") return <Chip tone={ours ? "grey" : "amber"} text={su(ours ? "Waiting for them" : "MyTrade answered")} />;
  return <Chip tone={ours ? "amber" : "grey"} text={su(ours ? "To answer" : "With MyTrade")} />;
}

/** The requests; ours: as MyTrade sees them; extra: more beside a request's kind. */
export function RequestTable({ rows, ours, onOpen, extra }: { rows: SupportRequest[]; ours?: boolean; onOpen: (id: number) => void; extra?: (request: SupportRequest) => React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>{["Number", "Subject", "From", "Status", "Last change"].map((h) => <th key={h} className={TH}>{su(h)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={`${TD} whitespace-nowrap`} dir="ltr">{r.number}</td>
              <td className={TD}>
                <button type="button" className="text-start font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => onOpen(r.id)}><bdi>{r.subject}</bdi></button>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-gray-400">
                  {su(KINDS[r.kind] ?? r.kind)}
                  {r.blocked && r.status !== "RESOLVED" && <Chip tone="red" text={su("Can't work")} />}
                  {extra?.(r)}
                </div>
              </td>
              <td className={TD}><bdi>{r.personName}</bdi>{ours && <div className="text-xs text-slate-500 dark:text-gray-400"><bdi>{r.companyName}</bdi></div>}</td>
              <td className={TD}><Status request={r} ours={ours} /></td>
              <td className={`${TD} whitespace-nowrap`}>{when(r.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One request with what was written; children: where to write next. */
export function RequestView({ request, ours, onBack, children }: { request: SupportRequest; ours?: boolean; onBack: () => void; children: React.ReactNode }) {
  return (
    <section className={`${CARD} space-y-4 p-4`}>
      <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={onBack}>
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" /> {su("All requests")}
      </button>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold text-slate-900 dark:text-white" dir="auto">{request.subject}</h2>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-gray-400">
            <bdi>{request.number}</bdi>
            <span>{su(KINDS[request.kind] ?? request.kind)}</span>
            {ours && <bdi>{request.companyName}</bdi>}
            <bdi>{request.personName}</bdi>
            {request.email && <bdi>{request.email}</bdi>}
            {request.page && <span>{su("Page: {page}", { page: `\u2066${request.page}\u2069` })}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {request.blocked && <Chip tone="red" text={su("Can't work")} />}
          <Status request={request} ours={ours} />
        </div>
      </div>
      <ol className="space-y-2">
        {(request.messages ?? []).map((m) => (
          <li key={m.id} className={`flex ${m.fromSupport === !!ours ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[88%] rounded-xl px-3 py-2 text-sm ${m.fromSupport === !!ours ? "bg-cyan-50 dark:bg-cyan-900/40" : "bg-slate-100 dark:bg-white/10"}`}>
              <div className="text-[11px] text-slate-500 dark:text-gray-400"><bdi>{m.fromSupport ? (m.author ? `MyTrade (${m.author})` : "MyTrade") : m.author}</bdi> · {when(m.writtenAt)}</div>
              <div className="mt-1 whitespace-pre-wrap break-words text-slate-800 dark:text-gray-100" dir="auto">{m.text}</div>
            </div>
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
