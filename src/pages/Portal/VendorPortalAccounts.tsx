import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { Ban, CheckCircle2, Mail, Plus } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { tv } from "./portalShared";
import VendorChangeRequestsPanel from "./VendorChangeRequestsPanel";
import { askConfirm } from "../../Services/dialogs";

const API = "/v1/api/user/vendor-portal-accounts";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";

interface Account { userId: string; vendorId: number; vendorName: string | null; email: string; firstName: string; lastName: string; active: boolean; invitePending: boolean }
interface Vendor { id: number; name?: string; vendorCode?: string; active?: boolean }
type Form = { vendorId: string; email: string; firstName: string; lastName: string };

/**
 * Who at each vendor can sign in to the vendor portal (PUR-1). Invited by email; they see only the orders sent to
 * their own vendor. Purchasing administrators (or user administrators) invite and stop them.
 */
export default function VendorPortalAccounts() {
  const { access } = useContext(AuthContext);
  const canManage = hasPermission(access, "PURCHASE:ADMIN") || hasPermission(access, "USERS:ADMIN");
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    axios.get<Account[]>(API).then((r) => setAccounts(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setAccounts([]);
      ToasterService.error(tv("Portal accounts could not be loaded"), errorText(err, "Please try again."));
    });
  }, []);

  useEffect(() => {
    load();
    axios.get("/v1/api/common/vendors").then((r) => setVendors(Array.isArray(r.data) ? r.data : r.data?.content ?? [])).catch(() => setVendors([]));
  }, [load]);

  const save = async () => {
    if (!form) return;
    if (!form.vendorId || !form.email.trim() || !form.firstName.trim() || !form.lastName.trim()) {
      ToasterService.error(tv("Choose the vendor and enter the person's name and email."));
      return;
    }
    setBusy(true);
    try {
      const vendor = vendors.find((v) => String(v.id) === form.vendorId);
      const { data } = await axios.post<{ account: Account; inviteSent: boolean }>(API, {
        vendorId: Number(form.vendorId), vendorName: vendor?.name ?? null, email: form.email.trim(), firstName: form.firstName.trim(), lastName: form.lastName.trim(),
      });
      if (data.inviteSent) ToasterService.success(tv("Invitation sent to {email}.", { email: data.account.email }));
      else ToasterService.warning(tv("The account is ready but the email could not be sent"), tv("Check the mail settings, then send the invitation again."));
      setForm(null);
      load();
    } catch (err) {
      ToasterService.error(tv("The account could not be created"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const reinvite = async (a: Account) => {
    try {
      const { data } = await axios.post<{ inviteSent: boolean }>(`${API}/${a.userId}/invite`);
      if (data.inviteSent) ToasterService.success(tv("Invitation sent to {email}.", { email: a.email }));
      else ToasterService.warning(tv("The email could not be sent"), tv("Check the mail settings."));
    } catch (err) {
      ToasterService.error(tv("The email could not be sent"), errorText(err, "Please try again."));
    }
  };

  const setActive = async (a: Account, active: boolean) => {
    if (!active && !await askConfirm(tv("Stop portal access for {email}?", { email: a.email }))) return;
    try {
      await axios.put(`${API}/${a.userId}/active`, { active });
      load();
    } catch (err) {
      ToasterService.error(tv("The account could not be changed"), errorText(err, "Please try again."));
    }
  };

  return (
    <>
      <PageMeta title={tv("Vendor portal accounts")} description="Who at each vendor can see the orders sent to it" />
      <PageBreadcrumb pageTitle="Vendor portal accounts" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {tv("Invite people at a vendor to see the purchase orders sent to that vendor and accept or decline each with delivery dates, and to follow their deliveries, bills, payments and statement. They can't see anything else or change prices or quantities.")}
        </div>
        <VendorChangeRequestsPanel />
        {form && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{tv("Invite a person")}</h2>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={LABEL} htmlFor="vpa-vendor">{tv("Vendor")}</label>
                <select id="vpa-vendor" className={INPUT} value={form.vendorId} onChange={(e) => setForm({ ...form, vendorId: e.target.value })}>
                  <option value="">—</option>
                  {vendors.filter((v) => v.active !== false).map((v) => <option key={v.id} value={v.id}>{v.name}{v.vendorCode ? ` (${v.vendorCode})` : ""}</option>)}
                </select>
              </div>
              <div><label className={LABEL} htmlFor="vpa-first">{tv("First name")}</label><input id="vpa-first" className={INPUT} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="vpa-last">{tv("Last name")}</label><input id="vpa-last" className={INPUT} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="vpa-email">{tv("Email")}</label><input id="vpa-email" type="email" className={INPUT} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setForm(null)}>{tv("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void save()}>{tv("Send invitation")}</button>
            </div>
          </div>
        )}
        <div className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{tv("Vendor portal accounts")}</h2>
            {canManage && <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ vendorId: "", email: "", firstName: "", lastName: "" })}><Plus className="h-4 w-4" /> {tv("Invite a person")}</button>}
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                <th className={TH}>{tv("Vendor")}</th><th className={TH}>{tv("Person")}</th><th className={TH}>{tv("Email")}</th><th className={TH}>{tv("Status")}</th><th className={TH} aria-label={tv("Status")} />
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {accounts === null ? <tr><td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-400">{tv("Loading…")}</td></tr>
                  : accounts.length === 0 ? <tr><td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-400">{tv("No vendor portal accounts yet.")}</td></tr>
                  : accounts.map((a) => (
                    <tr key={a.userId}>
                      <td className={`${TD} font-medium`}>{a.vendorName ?? `#${a.vendorId}`}</td>
                      <td className={TD}>{a.firstName} {a.lastName}</td>
                      <td className={TD}>{a.email}</td>
                      <td className={TD}>{tv(!a.active ? "Stopped" : a.invitePending ? "Invited" : "Active")}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>
                        {canManage && a.active && a.invitePending && <button type="button" className={ROW_ICON_BUTTON} title={tv("Send the invitation again")} aria-label={tv("Send the invitation again")} onClick={() => void reinvite(a)}><Mail className="h-4 w-4" /></button>}
                        {canManage && (a.active
                          ? <button type="button" className={ROW_ICON_BUTTON} title={tv("Stop access")} aria-label={tv("Stop access")} onClick={() => void setActive(a, false)}><Ban className="h-4 w-4" /></button>
                          : <button type="button" className={ROW_ICON_BUTTON} title={tv("Restore access")} aria-label={tv("Restore access")} onClick={() => void setActive(a, true)}><CheckCircle2 className="h-4 w-4" /></button>)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
