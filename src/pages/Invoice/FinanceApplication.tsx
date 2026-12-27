import { useState } from "react";
import axios from "axios";
import { Check, FileSpreadsheet, FileText, RefreshCw, Send } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money } from "./invoiceShared";
import { FINANCE_API, HINT, ONLINE_STATUS, TD, TH, type FinancePack, type FinanceRequest, type OnlineFinance } from "./invoiceFinanceShared";
import { apart, tx } from "./invoiceFinanceText";
import { askConfirm } from "../../Services/dialogs";

const AGES = ["Not due", "1-30 days", "31-60 days", "61-90 days", "Over 90 days"];

/** The application for the partner (read, approve, download) and, for a partner connected online, sending it and its offer. */
export default function FinanceApplication({ request: r, online, canApprove, onOnline, onChanged }: {
  request: FinanceRequest; online: OnlineFinance | null; canApprove: boolean; onOnline: (online: OnlineFinance) => void; onChanged: () => void;
}) {
  const [pack, setPack] = useState<FinancePack | null>(null);
  const [busy, setBusy] = useState(false);
  const api = `${FINANCE_API}/requests/${r.id}`;
  const now = online?.current ?? null;
  const last = now ?? online?.earlier[0] ?? null;
  const waiting = r.status === "DRAFT" || r.status === "SENT";
  const cash = (value: number) => money(value, r.currency);

  const run = async (work: () => Promise<void>) => {
    try {
      setBusy(true);
      await work();
    } catch (err) {
      ToasterService.error(tx("That could not be done"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  const show = () => run(async () => setPack((await axios.get<FinancePack>(`${api}/pack`)).data));
  const approve = () => run(async () => {
    try {
      setPack((await axios.post<FinancePack>(`${api}/pack/approve`, { hash: pack?.hash })).data);
      ToasterService.success(tx("Application approved"));
    } catch (err) {
      // The figures moved: show them again before anything is approved
      setPack((await axios.get<FinancePack>(`${api}/pack`)).data);
      throw err;
    }
  });
  const download = (format: "pdf" | "xlsx") => run(async () => {
    const url = URL.createObjectURL((await axios.get<Blob>(`${api}/pack/${format}`, { responseType: "blob" })).data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${r.requestNumber}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  });
  const act = (path: "send" | "check" | "accept" | "withdraw", body?: object) => run(async () => {
    const answer = (await axios.post<OnlineFinance>(`${api}/online/${path}`, body ?? {})).data;
    onOnline(answer);
    onChanged();
  });

  const c = pack?.content;
  const base = (value: number) => money(value, c?.baseCurrency ?? r.currency);
  const canSend = waiting && canApprove && online?.platform && (!now || now.status === "SENDING");
  const right = `${TD} whitespace-nowrap text-end tabular-nums`;

  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-gray-700 dark:bg-[#272727]" data-finance-application>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={`${CARD_TITLE} me-auto`}>{tx("Application for the partner")}</h3>
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => (pack ? setPack(null) : void show())}>{tx(pack ? "Hide the application" : "Read the application")}</button>
        {canSend && (
          <button type="button" className={PRIMARY_BUTTON} disabled={busy}
            onClick={async () => { if (await askConfirm(tx("Send the approved application of {number} to {partner} now?", { number: apart(r.requestNumber), partner: apart(r.partnerName) }))) void act("send"); }}>
            <Send className="h-4 w-4" /> {tx(now ? "Send again" : "Send online")}
          </button>
        )}
      </div>

      {online?.platform?.test && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:!border-amber-700 dark:!text-amber-300">{tx("This partner is connected to a made-up test partner: nothing leaves the server and no money comes.")}</p>}
      {last && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-gray-200" data-finance-online={last.status}>
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${ONLINE_STATUS[last.status]?.tone ?? ""}`}>{tx(ONLINE_STATUS[last.status]?.label ?? last.status)}</span>
          {last.offerAdvance != null && last.offerFee != null && (
            <span>{tx("Offer: {advance}, fee {fee}, {net} into your bank", { advance: apart(cash(last.offerAdvance)), fee: apart(cash(last.offerFee)), net: apart(cash(last.offerAdvance - last.offerFee)) })}</span>
          )}
          {now?.status === "OFFERED" && now.offerExpires && <span className="font-semibold">{tx("Open until {date}", { date: apart(dateLabel(now.offerExpires)) })}</span>}
          {last.paidOn && <span>{tx("Paid on {date}", { date: apart(dateLabel(last.paidOn)) })}{last.paymentReference ? ` · ${last.paymentReference}` : ""}</span>}
          <span className={HINT}>{[last.reference, last.sentAt && `${tx("Sent")} ${formatDateTime(last.sentAt)}`, last.sentBy].filter(Boolean).join(" · ")}</span>
          {last.problem && <span className="basis-full text-sm text-rose-600 dark:text-rose-400">{last.problem}</span>}
          {now?.status === "SENDING" && <span className={`basis-full ${HINT}`}>{tx("Nobody knows if it arrived. Send it again: the partner counts it once.")}</span>}
          {now?.status === "PAID" && waiting && <span className="basis-full">{tx("Check that the money is in your bank, then click Partner paid the advance.")}</span>}
          {now && (
            <div className="flex basis-full flex-wrap gap-2">
              {canApprove && (now.status === "OFFERED" || now.status === "ACCEPTING") && (
                <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={async () => {
                  if (await askConfirm(tx("Accept {advance} for a fee of {fee}? The offer can't be given back after this.", { advance: apart(cash(now.offerAdvance ?? 0)), fee: apart(cash(now.offerFee ?? 0)) })))
                    void act("accept", { advanceAmount: now.offerAdvance, feeAmount: now.offerFee });
                }}><Check className="h-4 w-4" /> {tx("Accept the offer")}</button>
              )}
              {["WAITING", "OFFERED", "ACCEPTED"].includes(now.status) && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => act("check")}><RefreshCw className="h-4 w-4" /> {tx("Check now")}</button>}
              {canApprove && ["SENDING", "WAITING", "OFFERED"].includes(now.status) && (
                <button type="button" className={SECONDARY_BUTTON} disabled={busy}
                  onClick={async () => { if (await askConfirm(tx("Withdraw {number} from the partner? It is a draft again.", { number: apart(r.requestNumber) }))) void act("withdraw"); }}>{tx("Withdraw")}</button>
              )}
            </div>
          )}
        </div>
      )}

      {pack && c && (
        <div className="space-y-4" data-finance-pack>
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-60 flex-1 text-sm text-slate-600 dark:text-gray-300">
              {pack.approvedAt ? tx("Approved by {name} on {date}. This is what the partner gets.", { name: apart(pack.approvedBy || "—"), date: apart(formatDateTime(pack.approvedAt)) })
                : pack.again ? tx("The request has changed since the application was approved. Read it and approve it again.")
                  : tx("Read it before it leaves the company: it tells the partner how your customers pay. It can be downloaded or sent once a finance manager approves it.")}
            </p>
            {!pack.approvedAt && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={approve}><Check className="h-4 w-4" /> {tx("Approve")}</button>}
            {pack.approvedAt && (<>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => download("pdf")}><FileText className="h-4 w-4" /> PDF</button>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => download("xlsx")}><FileSpreadsheet className="h-4 w-4" /> Excel</button>
            </>)}
          </div>
          <p className="text-sm text-slate-700 dark:text-gray-200">
            <strong>{c.company.name}</strong>{[c.company.address, c.company.taxNumber, c.company.tradeLicence, c.company.phone, c.company.email].filter(Boolean).map((x) => ` · ${x}`).join("")}
          </p>
          <div className="overflow-x-auto">
            <h4 className={CARD_TITLE}>{tx("Invoices")}</h4>
            <table className="min-w-full"><thead><tr><th className={TH}>{tx("Invoice")}</th><th className={TH}>{tx("Customer")}</th><th className={TH}>{tx("Due")}</th><th className={`${TH} text-end`}>{tx("Total")}</th><th className={`${TH} text-end`}>{tx("Open")}</th></tr></thead>
              <tbody>{c.invoices.map((i) => (
                <tr key={i.number}><td className={`${TD} whitespace-nowrap font-semibold`}>{i.number}</td><td className={TD}>{i.customer}</td><td className={`${TD} whitespace-nowrap`}>{dateLabel(i.due)}</td>
                  <td className={right}>{money(i.total, c.currency)}</td><td className={right}>{money(i.open, c.currency)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <h4 className={CARD_TITLE}>{tx("How these customers have paid")}</h4>
            <table className="min-w-full"><thead><tr><th className={TH}>{tx("Customer")}</th><th className={`${TH} text-end`}>{tx("Billed in 12 months")}</th><th className={`${TH} text-end`}>{tx("Paid invoices")}</th>
              <th className={`${TH} text-end`}>{tx("Days late on average")}</th><th className={`${TH} text-end`}>{tx("Paid late")}</th><th className={`${TH} text-end`}>{tx("Overdue")}</th><th className={`${TH} text-end`}>{tx("Bounced cheques")}</th></tr></thead>
              <tbody>{c.customers.map((k) => (
                <tr key={k.customer}><td className={TD}>{k.customer}</td><td className={right}>{base(k.billed12m)}</td><td className={right}>{k.paidInvoices} / {k.invoices}</td><td className={right}>{k.daysLate ?? "—"}</td>
                  <td className={right}>{k.paidLate == null ? "—" : `${k.paidLate}%`}</td><td className={right}>{base(k.overdue)}</td><td className={right}>{k.bouncedCheques}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <h4 className={CARD_TITLE}>{tx("Receivables by age")}</h4>
            <table className="min-w-full"><thead><tr><th className={TH}>{tx("Customer")}</th>{AGES.map((a) => <th key={a} className={`${TH} text-end`}>{tx(a)}</th>)}<th className={`${TH} text-end`}>{tx("Total")}</th></tr></thead>
              <tbody>{c.ageing.map((a) => (
                <tr key={a.customer ?? ""} className={a.customer ? "" : "font-semibold"}><td className={TD}>{a.customer ?? tx("All customers")}</td>{a.amounts.map((x, i) => <td key={AGES[i]} className={right}>{base(x)}</td>)}<td className={right}>{base(a.total)}</td></tr>
              ))}</tbody>
            </table>
            <p className={HINT}>{tx("Other customers are only in the total; their names don't leave the company.")}</p>
          </div>
        </div>
      )}
    </section>
  );
}