import { useCallback, useContext, useEffect, useState } from "react";
import { Navigate } from "react-router";
import axios from "axios";
import { ArrowLeft, CheckCircle2, Download, LogOut, XCircle } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import SignIn from "../AuthPages/SignIn";
import PageLoading from "../../components/common/PageLoading";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { useCompany, useRegionalVersion } from "../../company/companyApi";
import { formatDate, formatDateTime, formatMoney, formatNumber, todayIso } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { purchaseOrderPdf } from "../purchase-service/purchaseOrderPdf";
import { PortalAccountSettings, tv } from "./portalShared";
import { VendorBills, VendorDeliveries, VendorPayments, VendorStatement } from "./VendorPortalMoney";
import { VendorDetails, VendorInvoiceUploads, VendorRfqs, VendorShippingNotices, wv } from "./VendorPortalWork";

const PORTAL = "/v1/api/purchase/portal";
const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";

type Answer = "ACCEPTED" | "DECLINED";
interface OrderRow {
  id: number; poNumber: string; orderDate: string; expectedDeliveryDate: string | null; status: string; currency: string | null;
  totalAmount: number; sentAt: string | null; answer: Answer | null; answeredAt: string | null; answerable: boolean;
}
interface Line {
  id: number; productCode: string | null; productName: string | null; unitOfMeasure: string | null; quantity: number; unitPrice: number;
  discountAmount: number; taxAmount: number; totalPrice: number; remarks: string | null; receivedQuantity: number; promisedDate: string | null;
}
interface Order {
  id: number; poNumber: string; orderDate: string; expectedDeliveryDate: string | null; status: string; vendorName: string | null;
  vendorCode: string | null; currency: string | null; paymentTerms: string | null; shippingAddress: string | null; notes: string | null;
  subtotal: number; discountAmount: number; taxAmount: number; totalAmount: number; termsTitle: string | null; termsContent: string | null;
  approvedBy: string | null; sentAt: string | null; answer: Answer | null; answerNote: string | null; answeredBy: string | null;
  answeredAt: string | null; answerable: boolean; items: Line[];
}
type Tab = "ORDERS" | "RFQS" | "SHIPPING" | "DELIVERIES" | "UPLOAD" | "BILLS" | "PAYMENTS" | "STATEMENT" | "DETAILS" | "ACCOUNT";
const TABS: [Tab, string][] = [["ORDERS", "Orders"], ["RFQS", "Requests for quotation"], ["SHIPPING", "Shipping notices"],
  ["DELIVERIES", "Deliveries"], ["UPLOAD", "Send an invoice"], ["BILLS", "Bills"], ["PAYMENTS", "Payments"], ["STATEMENT", "Statement"],
  ["DETAILS", "Our details"], ["ACCOUNT", "My account"]];

const STATUS: Record<string, string> = {
  SENT: "Sent", PARTIALLY_RECEIVED: "Partly received", RECEIVED: "Received", CANCELLED: "Cancelled",
};

const answerBadge = (answer: Answer | null) =>
  answer === "ACCEPTED" ? <span className="font-semibold text-emerald-700">{tv("Accepted")}</span>
    : answer === "DECLINED" ? <span className="font-semibold text-rose-600">{tv("Declined")}</span>
      : <span className="text-slate-400">{tv("Not answered")}</span>;

/**
 * A vendor's window on the orders sent to it (PUR-1): each order with its PDF, accepted with a promised date per
 * line or declined with a reason. Prices and quantities can't be changed here.
 */
export default function VendorPortal() {
  const { isLoggedIn, loading, access, logout } = useContext(AuthContext);
  const regional = useRegionalVersion(isLoggedIn);
  const { company } = useCompany();
  const [tab, setTab] = useState<Tab>("ORDERS");
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [open, setOpen] = useState<Order | null>(null);
  const vendorUser = access.portalVendorId != null;

  const load = useCallback(() => {
    axios.get<OrderRow[]>(`${PORTAL}/orders`).then((r) => setOrders(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setOrders([]);
      ToasterService.error(tv("Your orders could not be loaded"), errorText(err, "Please try again."));
    });
  }, []);

  useEffect(() => {
    if (isLoggedIn && vendorUser) load();
  }, [isLoggedIn, vendorUser, load]);

  const openOrder = async (id: number) => {
    try {
      const { data } = await axios.get<Order>(`${PORTAL}/orders/${id}`);
      setOpen(data);
    } catch (err) {
      ToasterService.error(tv("The order could not be loaded"), errorText(err, "Please try again."));
    }
  };

  if (loading) return <PageLoading />;
  if (!isLoggedIn) return <SignIn />;
  if (!vendorUser) return <Navigate to="/" replace />;
  if (!regional.ready) return <PageLoading />;

  const vendorName = open?.vendorName ?? null;

  return (
    <div className="min-h-screen bg-[#eaf8fa] dark:bg-[#1f1f1f]">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#181818]">
        <div>
          <div className="text-base font-semibold text-slate-900 dark:text-white">{company?.legalName || company?.companyName}</div>
          <div className="text-xs text-slate-500">{tv("Vendor portal")}{vendorName ? ` · ${vendorName}` : ""}</div>
        </div>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => logout()}><LogOut className="h-4 w-4" /> {tv("Sign out")}</button>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={() => setTab(id)}>{wv(label)}</button>
          ))}
        </div>

        {tab === "ACCOUNT" && <PortalAccountSettings />}
        {tab === "RFQS" && <VendorRfqs />}
        {tab === "SHIPPING" && <VendorShippingNotices />}
        {tab === "UPLOAD" && <VendorInvoiceUploads />}
        {tab === "DETAILS" && <VendorDetails />}
        {tab === "DELIVERIES" && <VendorDeliveries />}
        {tab === "BILLS" && <VendorBills />}
        {tab === "PAYMENTS" && <VendorPayments />}
        {tab === "STATEMENT" && <VendorStatement />}

        {tab === "ORDERS" && !open && (
          <div className={`${CARD} overflow-x-auto`}>
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                <th className={TH}>{tv("Purchase order")}</th><th className={TH}>{tv("Order date")}</th><th className={TH}>{tv("Wanted by")}</th>
                <th className={TH}>{tv("Status")}</th><th className={`${TH} text-end`}>{tv("Total")}</th><th className={TH}>{tv("Your answer")}</th>
                <th className={TH} aria-label={tv("Open")} />
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {orders === null ? <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">{tv("Loading…")}</td></tr>
                  : orders.length === 0 ? <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">{tv("No orders yet.")}</td></tr>
                  : orders.map((o) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#222]" onClick={() => void openOrder(o.id)}>
                      <td className={`${TD} font-medium`}>{o.poNumber}</td>
                      <td className={`${TD} whitespace-nowrap`}>{formatDate(o.orderDate)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{o.expectedDeliveryDate ? formatDate(o.expectedDeliveryDate) : "—"}</td>
                      <td className={TD}>{tv(STATUS[o.status] ?? o.status)}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{formatMoney(o.totalAmount, { currency: o.currency ?? undefined })}</td>
                      <td className={TD}>{answerBadge(o.answer)}</td>
                      <td className={`${TD} text-end`}><button type="button" className={SECONDARY_BUTTON} onClick={(e) => { e.stopPropagation(); void openOrder(o.id); }}>{tv("Open")}</button></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "ORDERS" && open && (
          <OrderDetail order={open} onBack={() => setOpen(null)} onAnswered={(o) => { setOpen(o); load(); }} />
        )}

        <p className="text-center text-xs text-slate-500">{tv("Questions about an order? Please contact {company}.", { company: company?.companyName ?? "" })}{company?.email ? ` ${company.email}` : ""}{company?.phone ? ` · ${company.phone}` : ""}</p>
      </main>
    </div>
  );
}

function OrderDetail({ order, onBack, onAnswered }: { order: Order; onBack: () => void; onAnswered: (o: Order) => void }) {
  const [mode, setMode] = useState<Answer | null>(null);
  const [dates, setDates] = useState<Record<number, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(v, { currency: order.currency ?? undefined }));
  const minDate = order.orderDate?.slice(0, 10) || todayIso();

  const start = (answer: Answer) => {
    setMode(answer);
    setNote(order.answerNote ?? "");
    const initial: Record<number, string> = {};
    order.items.forEach((l) => { initial[l.id] = l.promisedDate ?? order.expectedDeliveryDate?.slice(0, 10) ?? ""; });
    setDates(initial);
  };

  const pdf = async () => {
    try {
      const blob = await purchaseOrderPdf({
        po: {
          id: order.id, poNumber: order.poNumber, orderDate: order.orderDate, expectedDeliveryDate: order.expectedDeliveryDate ?? undefined,
          status: order.status, approvalStatus: "APPROVED", subtotal: order.subtotal, discountAmount: order.discountAmount,
          taxAmount: order.taxAmount, totalAmount: order.totalAmount, currency: order.currency ?? undefined,
          paymentTerms: order.paymentTerms ?? undefined, shippingAddress: order.shippingAddress ?? undefined, notes: order.notes ?? undefined,
          vendor: { vendorCode: order.vendorCode ?? undefined, name: order.vendorName ?? undefined },
          termsAndConditionsTitle: order.termsTitle,
          items: order.items.map((l) => ({
            productName: l.productName ?? undefined, productCode: l.productCode ?? undefined, quantity: l.quantity, unitOfMeasure: l.unitOfMeasure ?? undefined,
            unitPrice: l.unitPrice, discountAmount: l.discountAmount, taxAmount: l.taxAmount, totalPrice: l.totalPrice, remarks: l.remarks ?? undefined,
          })),
        },
        vendor: { vendorCode: order.vendorCode ?? undefined, name: order.vendorName ?? undefined },
        terms: order.termsContent ? { title: order.termsTitle ?? undefined, content: order.termsContent } : null,
      });
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `${order.poNumber.replace(/[^a-z0-9_-]+/gi, "-")}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (err) {
      ToasterService.error(tv("The PDF could not be made"), errorText(err, "Please try again."));
    }
  };

  const send = async () => {
    if (!mode) return;
    if (mode === "DECLINED" && !note.trim()) {
      ToasterService.error(tv("Why do you decline it?"));
      return;
    }
    if (mode === "ACCEPTED" && order.items.some((l) => !dates[l.id])) {
      ToasterService.error(tv("Give the date you will deliver each line."));
      return;
    }
    setBusy(true);
    try {
      const promisedDates = mode === "ACCEPTED" ? Object.fromEntries(order.items.map((l) => [l.id, dates[l.id]])) : {};
      const { data } = await axios.post<Order>(`${PORTAL}/orders/${order.id}/answer`, { answer: mode, note: note.trim() || null, promisedDates });
      ToasterService.success(tv("Answer sent. The buyer has been told."));
      setMode(null);
      onAnswered(data);
    } catch (err) {
      ToasterService.error(tv("Your answer could not be sent"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onBack}><ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {tv("Back to orders")}</button>
        <button type="button" className={`${SECONDARY_BUTTON} ms-auto`} onClick={() => void pdf()}><Download className="h-4 w-4" /> {tv("Download PDF")}</button>
      </div>

      <div className={`${CARD} space-y-3 p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className={CARD_TITLE}>{tv("Purchase order")} {order.poNumber}</h2>
            <p className="text-sm text-slate-500">
              {tv("Order date")}: {formatDate(order.orderDate)}
              {order.expectedDeliveryDate ? ` · ${tv("Wanted by")}: ${formatDate(order.expectedDeliveryDate)}` : ""}
              {` · ${tv(STATUS[order.status] ?? order.status)}`}
            </p>
          </div>
          <div className="text-end">
            <div className="text-xs font-semibold text-slate-500">{tv("Total")}</div>
            <div className="text-lg font-semibold text-slate-900 dark:text-white">{money(order.totalAmount)}</div>
          </div>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {order.shippingAddress && <div><dt className="text-xs font-semibold text-slate-500">{tv("Deliver to")}</dt><dd className="whitespace-pre-line text-slate-700 dark:text-gray-200">{order.shippingAddress}</dd></div>}
          {order.paymentTerms && <div><dt className="text-xs font-semibold text-slate-500">{tv("Payment terms")}</dt><dd className="text-slate-700 dark:text-gray-200">{order.paymentTerms}</dd></div>}
          {order.notes && <div className="sm:col-span-2"><dt className="text-xs font-semibold text-slate-500">{tv("Notes")}</dt><dd className="whitespace-pre-line text-slate-700 dark:text-gray-200">{order.notes}</dd></div>}
        </dl>
      </div>

      <div className={`${CARD} overflow-x-auto`}>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{tv("Product")}</th><th className={`${TH} text-end`}>{tv("Quantity")}</th><th className={`${TH} text-end`}>{tv("Unit price")}</th>
            <th className={`${TH} text-end`}>{tv("Total")}</th><th className={`${TH} text-end`}>{tv("Received so far")}</th><th className={TH}>{tv("Promised for")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {order.items.map((l) => (
              <tr key={l.id}>
                <td className={TD}><div className="font-medium">{l.productName ?? "—"}</div>{l.productCode && <div className="text-xs text-slate-500">{l.productCode}</div>}{l.remarks && <div className="text-xs text-slate-500">{l.remarks}</div>}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>{formatNumber(l.quantity)} {l.unitOfMeasure ?? ""}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>{money(l.unitPrice)}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>{money(l.totalPrice)}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>{formatNumber(l.receivedQuantity)}</td>
                <td className={`${TD} whitespace-nowrap`}>
                  {mode === "ACCEPTED"
                    ? <input type="date" className={INPUT} aria-label={`${tv("Promised for")} ${l.productName ?? ""}`} min={minDate} value={dates[l.id] ?? ""}
                        onChange={(e) => setDates({ ...dates, [l.id]: e.target.value })} />
                    : l.promisedDate ? formatDate(l.promisedDate) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-50 dark:bg-[#222222]">
            {Number(order.discountAmount) > 0 && <tr><td className={TD} colSpan={3}>−</td><td className={`${TD} text-end`}>{money(-order.discountAmount)}</td><td colSpan={2} /></tr>}
            {Number(order.taxAmount) > 0 && <tr><td className={TD} colSpan={3}>{tv("Tax")}</td><td className={`${TD} text-end`}>{money(order.taxAmount)}</td><td colSpan={2} /></tr>}
            <tr className="font-semibold"><td className={TD} colSpan={3}>{tv("Total")}</td><td className={`${TD} text-end`}>{money(order.totalAmount)}</td><td colSpan={2} /></tr>
          </tfoot>
        </table>
      </div>

      {order.termsContent && (
        <details className={`${CARD} p-4 text-sm`}>
          <summary className="cursor-pointer font-semibold text-slate-700 dark:text-gray-200">{tv("Terms")}{order.termsTitle ? ` · ${order.termsTitle}` : ""}</summary>
          <p className="mt-2 whitespace-pre-line text-slate-600 dark:text-gray-300">{order.termsContent}</p>
        </details>
      )}

      <div className={`${CARD} space-y-3 p-4`}>
        <h2 className={CARD_TITLE}>{tv("Your answer")}</h2>
        {order.answer && (
          <div className="text-sm">
            {answerBadge(order.answer)}
            {order.answerNote && <p className="mt-1 whitespace-pre-line text-slate-700 dark:text-gray-200">{order.answerNote}</p>}
            {order.answeredAt && <p className="mt-1 text-xs text-slate-500">{tv("Answered by {who} on {when}", { who: order.answeredBy ?? "", when: formatDateTime(order.answeredAt) })}</p>}
          </div>
        )}
        {!order.answerable && <p className="text-sm text-slate-500">{tv("This order can no longer be answered.")}</p>}
        {order.answerable && !mode && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY_BUTTON} onClick={() => start("ACCEPTED")}><CheckCircle2 className="h-4 w-4" /> {order.answer ? tv("Change your answer") + ": " + tv("Accept the order") : tv("Accept the order")}</button>
            <button type="button" className={SECONDARY_BUTTON} onClick={() => start("DECLINED")}><XCircle className="h-4 w-4" /> {tv("Decline the order")}</button>
          </div>
        )}
        {order.answerable && mode && (
          <div className="space-y-3">
            {mode === "ACCEPTED" && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-600 dark:text-gray-300">{tv("Give the date you will deliver each line.")}</span>
                <label className="ms-auto flex items-center gap-2 text-xs text-slate-500">
                  {tv("Same date for every line")}
                  <input type="date" className={INPUT} min={minDate} aria-label={tv("Same date for every line")}
                    onChange={(e) => { const v = e.target.value; if (v) setDates(Object.fromEntries(order.items.map((l) => [l.id, v]))); }} />
                </label>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300" htmlFor="vp-note">
                {mode === "DECLINED" ? tv("Why do you decline it?") : tv("Note (optional)")}
              </label>
              <textarea id="vp-note" rows={3} maxLength={1000} className={`${INPUT} w-full`} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <p className="text-xs text-slate-500">{tv("Prices and quantities can't be changed here. If they are wrong, decline the order and say why.")}</p>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setMode(null)}>{tv("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void send()}>{tv("Send your answer")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
