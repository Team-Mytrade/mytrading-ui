// Vendors' requests to change their contact or bank details, sent from the vendor portal (PUR-1 step 3). Purchasing
// approvers approve or reject them; approving changes the vendor (and also needs the right to change vendors). A bank
// change is only approved after checking it with the vendor on a number the company already had.
import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { fieldLabel, REQUEST_STATUS, wv } from "./VendorPortalWork";
import { language } from "../../i18n/i18n";
import ApprovalAdvice from "../../smartchecks/ApprovalAdvice";

const API = "/v1/api/purchase/vendor-change-requests";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

const AR: Record<string, string> = {
  "Detail change requests": "طلبات تعديل البيانات",
  "Vendors ask here, from the vendor portal, for their contact or bank details to change. Nothing changes until it is approved.":
    "يطلب الموردون هنا، من بوابة الموردين، تعديل بيانات الاتصال أو البنك. لا يتغير شيء قبل الاعتماد.",
  "Waiting": "بانتظار القرار",
  "All": "الكل",
  "Vendor": "المورد",
  "Now": "الحالي",
  "Asked for": "المطلوب",
  "Bank change": "تغيير بنكي",
  "Approve": "اعتماد",
  "Reject": "رفض",
  "Reason for the vendor": "السبب (يظهر للمورد)",
  "I called the vendor on a number we already had and they confirmed these bank details.":
    "اتصلت بالمورد على رقم لدينا مسبقًا وأكد بيانات البنك هذه.",
  "No requests.": "لا طلبات.",
  "Approved: the vendor was changed.": "تم الاعتماد وتعديل المورد.",
  "Rejected.": "تم الرفض.",
  "The request could not be decided": "تعذّر اتخاذ القرار",
  "By": "بواسطة",
};
const sv = (text: string) => (language() === "ar" && AR[text]) || wv(text);

interface FieldChange { field: string; from: string | null; to: string | null }
interface Request {
  id: number; vendorId: number; vendorName: string | null; status: string; bankChange: boolean; changes: FieldChange[]; note: string | null;
  requestedBy: string | null; requestedAt: string | null; decidedBy: string | null; decidedAt: string | null; rejectedReason: string | null;
}

export default function VendorChangeRequestsPanel() {
  const { access } = useContext(AuthContext);
  const canView = hasPermission(access, "PURCHASE:VIEW");
  const canDecide = hasPermission(access, "PURCHASE:APPROVE");
  const [status, setStatus] = useState<"PENDING" | "">("PENDING");
  const [rows, setRows] = useState<Request[] | null>(null);
  const [deciding, setDeciding] = useState<{ id: number; mode: "approve" | "reject"; reason: string; confirmed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!canView) return;
    axios.get<Request[]>(API, { params: status ? { status } : {} }).then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setRows([]);
      ToasterService.error(wv("Could not be loaded"), errorText(err, "Please try again."));
    });
  }, [canView, status]);
  useEffect(() => { load(); }, [load]);

  if (!canView) return null;

  const decide = async (r: Request) => {
    if (!deciding) return;
    setBusy(true);
    try {
      await axios.post(`${API}/${r.id}/${deciding.mode}`, { reason: deciding.reason || null, confirmedWithVendor: deciding.confirmed });
      ToasterService.success(sv(deciding.mode === "approve" ? "Approved: the vendor was changed." : "Rejected."));
      setDeciding(null);
      load();
    } catch (err) {
      ToasterService.error(sv("The request could not be decided"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{sv("Detail change requests")}</h2>
          <p className="text-xs text-slate-500">{sv("Vendors ask here, from the vendor portal, for their contact or bank details to change. Nothing changes until it is approved.")}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={status === "PENDING" ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={() => setStatus("PENDING")}>{sv("Waiting")}</button>
          <button type="button" className={status === "" ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={() => setStatus("")}>{sv("All")}</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{sv("Vendor")}</th><th className={TH}>{sv("Asked for")}</th><th className={TH}>{wv("Status")}</th><th className={TH} aria-label={sv("Approve")} />
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rows === null ? <tr><td colSpan={4} className="px-3 py-8 text-center text-sm text-slate-400">{wv("Loading…")}</td></tr>
              : rows.length === 0 ? <tr><td colSpan={4} className="px-3 py-8 text-center text-sm text-slate-400">{sv("No requests.")}</td></tr>
              : rows.map((r) => (
                <tr key={r.id}>
                  <td className={TD}>
                    <div className="font-medium">{r.vendorName ?? `#${r.vendorId}`}</div>
                    <div className="text-xs text-slate-500">{r.requestedBy} · {r.requestedAt ? formatDateTime(r.requestedAt) : ""}</div>
                    {r.bankChange && <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">{sv("Bank change")}</span>}
                  </td>
                  <td className={TD}>
                    {r.changes.map((c) => (
                      <div key={c.field}><span className="text-xs text-slate-500">{fieldLabel(c.field)}:</span>{" "}
                        {r.status === "PENDING" && <span className="text-slate-400 line-through">{c.from || "—"}</span>} <span className="font-medium">{c.to}</span></div>
                    ))}
                    {r.note && <div className="mt-1 text-xs italic text-slate-500">{r.note}</div>}
                  </td>
                  <td className={TD}>{wv(REQUEST_STATUS[r.status] ?? r.status)}
                    {r.decidedBy && <div className="text-xs text-slate-500">{sv("By")} {r.decidedBy}{r.decidedAt ? ` · ${formatDateTime(r.decidedAt)}` : ""}</div>}
                    {r.rejectedReason && <div className="text-xs text-rose-600">{r.rejectedReason}</div>}
                  </td>
                  <td className={`${TD} min-w-[16rem]`}>
                    {canDecide && r.status === "PENDING" && deciding?.id !== r.id && (
                      <div className="flex justify-end gap-2">
                        <button type="button" className={PRIMARY_BUTTON} onClick={() => setDeciding({ id: r.id, mode: "approve", reason: "", confirmed: false })}>{sv("Approve")}</button>
                        <button type="button" className={SECONDARY_BUTTON} onClick={() => setDeciding({ id: r.id, mode: "reject", reason: "", confirmed: false })}>{sv("Reject")}</button>
                      </div>
                    )}
                    {deciding?.id === r.id && (
                      <div className="space-y-2">
                        <ApprovalAdvice kind="vendorChanges" id={r.id} />
                        {deciding.mode === "reject" && <input className={INPUT} placeholder={sv("Reason for the vendor")} value={deciding.reason} onChange={(e) => setDeciding({ ...deciding, reason: e.target.value })} />}
                        {deciding.mode === "approve" && r.bankChange && (
                          <label className="flex items-start gap-2 text-xs text-amber-800">
                            <input type="checkbox" checked={deciding.confirmed} onChange={(e) => setDeciding({ ...deciding, confirmed: e.target.checked })} />
                            {sv("I called the vendor on a number we already had and they confirmed these bank details.")}
                          </label>
                        )}
                        <div className="flex justify-end gap-2">
                          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDeciding(null)}>{wv("Back")}</button>
                          <button type="button" className={PRIMARY_BUTTON} disabled={busy || (deciding.mode === "reject" && !deciding.reason.trim()) || (deciding.mode === "approve" && r.bankChange && !deciding.confirmed)}
                            onClick={() => void decide(r)}>{sv(deciding.mode === "approve" ? "Approve" : "Reject")}</button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
