import React, { useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { FilePlus2 } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission, pageDenied } from "../../access/access";
import { formatDate, todayIso } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, money } from "./invoiceShared";
import { INPUT, LABEL, TD, TH, groupError } from "./consolidation/consolidation";
import { Incoming, IncomingRow, tj } from "./consolidation/step3";
import GroupInvoiceBills from "./GroupInvoiceBills";

interface Vendor { id: number; name: string; active?: boolean }

interface Making {
  row: IncomingRow;
  vendorId: string;
  invoiceDate: string;
  dueDate: string;
  notes: string;
}

const firstOfYear = () => `${new Date().getFullYear()}-01-01`;

/**
 * Bills from group companies (FIN-3 step 3, backlog 9.3.1): invoices another company of the group made out to this
 * one that have no bill here yet. Making the bill saves an ordinary bill with the seller's number and amounts.
 */
const GroupBills: React.FC = () => {
  const { access } = useContext(AuthContext);
  const navigate = useNavigate();
  const canCreate = hasPermission(access, "INVOICE:CREATE") && !pageDenied(access, "/group-bills", "CREATE");
  const [from, setFrom] = useState(firstOfYear);
  const [to, setTo] = useState(todayIso);
  const [data, setData] = useState<Incoming | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [making, setMaking] = useState<Making | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!from || !to || from > to) return Promise.resolve();
    return axios.get<Incoming>(`${INVOICE_API}/group-bills`, { params: { from, to } }).then((r) => setData(r.data)).catch((err) => {
      setData((before) => before ?? { inGroup: true, groupName: null, invoices: [] });
      ToasterService.error(tj("The invoices could not be loaded"), groupError(err, ""));
    });
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!canCreate) return;
    axios.get("/v1/api/common/vendors").then((r) => {
      const rows: Vendor[] = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.content) ? r.data.content : [];
      setVendors(rows.filter((v) => v.active !== false));
    }).catch(() => setVendors([]));
  }, [canCreate]);

  const start = (row: IncomingRow) => setMaking({
    row, vendorId: row.vendorId ? String(row.vendorId) : "", invoiceDate: row.invoiceDate, dueDate: row.dueDate ?? "", notes: "",
  });

  const make = async () => {
    if (!making) return;
    if (!making.vendorId) {
      ToasterService.error(tj("Choose the vendor"));
      return;
    }
    setBusy(true);
    try {
      const r = await axios.post<{ billId: number; billNumber: string }>(`${INVOICE_API}/group-bills`, {
        seller: making.row.seller, invoiceId: making.row.invoiceId, vendorId: Number(making.vendorId),
        invoiceDate: making.invoiceDate || null, dueDate: making.dueDate || null, notes: making.notes.trim() || null,
      });
      ToasterService.success(tj("Bill {number} saved", { number: r.data.billNumber }));
      setMaking(null);
      await load();
    } catch (err) {
      ToasterService.error(tj("The bill could not be saved"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const rows = data?.invoices ?? [];

  return (
    <>
      <PageMeta title={tj("Bills from group companies")} description="Invoices from the group's companies that have no bill here yet" />
      <PageBreadcrumb pageTitle={tj("Bills from group companies")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {tj("Invoices other companies of your group made out to this company that have no bill here yet, from the day both were in the group. Making the bill saves an ordinary bill with the seller's number, so both books agree.")}
          <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{tj("Only invoices to a customer the parent marked as this company (Consolidation → Between companies) are listed.")}</span>
        </div>

        {making && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{tj("Make the bill")}: <bdi dir="ltr">{making.row.invoiceNumber}</bdi> · {making.row.sellerName}</h2>
            <p className="text-sm text-slate-600 dark:text-gray-300">
              {tj("Total")}: <bdi dir="ltr">{money(making.row.totalAmount, making.row.currency)}</bdi> · {tj("Tax")}: <bdi dir="ltr">{money(making.row.taxAmount, making.row.currency)}</bdi>
            </p>
            <div className="grid gap-3 md:grid-cols-4">
              <div>
                <label className={LABEL} htmlFor="gb-vendor">{tj("Vendor")}</label>
                <select id="gb-vendor" className={INPUT} value={making.vendorId} onChange={(e) => setMaking({ ...making, vendorId: e.target.value })}>
                  <option value="">{tj("Choose the vendor")}</option>
                  {making.row.vendorId && !vendors.some((v) => v.id === making.row.vendorId) && (
                    <option value={making.row.vendorId}>{making.row.vendorName ?? making.row.vendorId}</option>
                  )}
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL} htmlFor="gb-date">{tj("Bill date")}</label>
                <input id="gb-date" type="date" className={INPUT} value={making.invoiceDate} onChange={(e) => setMaking({ ...making, invoiceDate: e.target.value })} />
              </div>
              <div>
                <label className={LABEL} htmlFor="gb-due">{tj("Due date")}</label>
                <input id="gb-due" type="date" className={INPUT} value={making.dueDate} onChange={(e) => setMaking({ ...making, dueDate: e.target.value })} />
              </div>
              <div>
                <label className={LABEL} htmlFor="gb-notes">{tj("Notes")}</label>
                <input id="gb-notes" className={INPUT} maxLength={500} value={making.notes} onChange={(e) => setMaking({ ...making, notes: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setMaking(null)}>{tj("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={make}>{tj("Make the bill")}</button>
            </div>
          </div>
        )}

        <div className={`${CARD} overflow-x-auto`}>
          <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={`${CARD_TITLE} me-auto`}>{tj("Bills from group companies")}</h2>
            <div>
              <label className={LABEL} htmlFor="gb-from">{tj("From")}</label>
              <input id="gb-from" type="date" className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className={LABEL} htmlFor="gb-to">{tj("To")}</label>
              <input id="gb-to" type="date" className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {data?.inGroup && <GroupInvoiceBills onOpenBill={() => navigate("/purchaseInvoices")} onClosed={load} />}
          </div>
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tj("Seller")}</th>
                <th className={TH}>{tj("Invoice")}</th>
                <th className={TH}>{tj("Invoice date")}</th>
                <th className={TH}>{tj("Due date")}</th>
                <th className={`${TH} text-end`}>{tj("Tax")}</th>
                <th className={`${TH} text-end`}>{tj("Total")}</th>
                <th className={TH}>{tj("Vendor")}</th>
                <th className={TH} aria-label={tj("Make the bill")} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {data === null ? (
                <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-400">{tj("Loading...")}</td></tr>
              ) : !data.inGroup ? (
                <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">{tj("This company isn't in a group, so there are no invoices from group companies.")}</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">{tj("Nothing to bill: every invoice from the group's companies in this period has a bill.")}</td></tr>
              ) : rows.map((r) => (
                <tr key={`${r.seller}-${r.invoiceId}`}>
                  <td className={TD}>{r.sellerName}</td>
                  <td className={TD}><bdi dir="ltr">{r.invoiceNumber}</bdi></td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(r.invoiceDate)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{r.dueDate ? formatDate(r.dueDate) : ""}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}><bdi dir="ltr">{money(r.taxAmount, r.currency)}</bdi></td>
                  <td className={`${TD} whitespace-nowrap text-end`}><bdi dir="ltr">{money(r.totalAmount, r.currency)}</bdi></td>
                  <td className={TD}>
                    {r.vendorName}
                    {r.vendorId && !r.vendorChosen && <span className="block text-xs text-slate-500 dark:text-gray-400">{tj("Suggested by name")}</span>}
                  </td>
                  <td className={`${TD} text-end`}>
                    {canCreate && (
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => start(r)}><FilePlus2 className="h-4 w-4" /> {tj("Make the bill")}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default GroupBills;
