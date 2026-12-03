import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ToolbarSelect from "../../components/common/ToolbarSelect";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { apiError, dateLabel, money } from "./invoiceShared";
import { EWAY_API, EwayBill, EwayBillLine, te } from "./ewayBill";

const NEEDS = ["EXPIRING", "EXPIRED", "NO_VEHICLE", "PENDING", "REJECTED"];
const PAGE = 10;

/** India's e-way bills (TAX-4): what is on the road, what expires and what isn't finished. */
const EwayBills: React.FC = () => {
  const { canCreate } = usePermissions("INVOICE");
  const [bills, setBills] = useState<EwayBill[] | null>(null);
  const [show, setShow] = useState("IN_USE");
  const [page, setPage] = useState(0);

  useEffect(() => {
    axios.get<EwayBill[]>(EWAY_API).then((res) => setBills(Array.isArray(res.data) ? res.data : [])).catch((err) => {
      setBills([]);
      ToasterService.error(apiError(err, te("Could not load the e-way bills")));
    });
  }, []);

  const rows = useMemo(() => (bills ?? []).filter((b) => show === "ALL" || (show === "NEEDS" ? NEEDS.includes(b.state) : b.status === "GENERATED" && b.state !== "ARRIVED")), [bills, show]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const th = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
  const td = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

  return (
    <>
      <PageMeta title={te("E-way bills")} description="India e-way bills" />
      <PageBreadcrumb pageTitle={te("E-way bills")} actions={
        <ToolbarSelect aria-label={te("Status")} value={show} onChange={(e) => { setShow(e.target.value); setPage(0); }}>
          <option value="IN_USE">{te("In use")}</option>
          <option value="NEEDS">{te("Needs attention")}</option>
          <option value="ALL">{te("All")}</option>
        </ToolbarSelect>
      } />
      <div className="w-full max-w-none space-y-4 py-4">
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-300">
          {te("E-way bills of invoices and delivery challans, newest first. Goods over ₹50,000 travel with one; it is valid a day for every 200 km.")} {te("Expiry is India's time.")}
        </p>
        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-gray-800 dark:bg-[#191919]">
          {!bills ? <p className="p-4 text-sm text-slate-500">{te("Loading…")}</p> : rows.length === 0 ? <p className="p-4 text-sm text-slate-500">{te("No e-way bills here.")}</p> : (
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-gray-800">
                  <th className={`${th} w-[45%]`}>{te("E-way bill")}</th>
                  <th className={th}>{te("Document")}</th>
                  <th className={th}>{te("Customer")}</th>
                  <th className={`${th} text-end`}>{te("Value")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {rows.slice(at * PAGE, (at + 1) * PAGE).map((bill) => (
                  <tr key={bill.id}>
                    <td className={td}><EwayBillLine bill={bill} canEdit={canCreate} onChange={(next) => setBills((list) => (list ?? []).map((b) => (b.id === next.id ? next : b)))} /></td>
                    <td className={td}>
                      <Link to={bill.sourceType === "INVOICE" ? `/invoices?invoiceId=${bill.sourceId}` : "/delivery-note"} className="font-medium text-cyan-700 hover:underline">{bill.documentNumber}</Link>
                      <span className="block text-xs text-slate-500">{te(bill.sourceType === "INVOICE" ? "Invoice" : "Delivery challan")} · {bill.documentDate ? dateLabel(bill.documentDate) : "—"}</span>
                    </td>
                    <td className={td}>{bill.customerName ?? "—"}</td>
                    <td className={`${td} text-end`} dir="ltr">{money(bill.value, "INR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {pages > 1 && (
          <div className="flex items-center justify-end gap-3 text-sm text-slate-600 dark:text-gray-300">
            <button type="button" disabled={at === 0} onClick={() => setPage(at - 1)} className="disabled:opacity-40" aria-label={te("Previous")}>‹</button>
            <span>{at + 1} / {pages}</span>
            <button type="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} className="disabled:opacity-40" aria-label={te("Next")}>›</button>
          </div>
        )}
      </div>
    </>
  );
};

export default EwayBills;
