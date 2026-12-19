import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { ShoppingCart } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

// Customer Portal page → Ordering in the portal (backlog 8.7.1): whether customers' portal accounts may order, and
// what they see. Sales people read it; sales administrators change it.

const API = "/v1/api/sales/portal-settings";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-70 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

interface Settings {
  orderingEnabled: boolean; minimumOrderValue: number | null; showStock: "BANDS" | "HIDDEN"; lowStockBelow: number | null; note: string | null; emailUpdates: boolean;
  secondarySales: boolean; secondaryReminderDay: number | null;
}
interface Form {
  orderingEnabled: boolean; minimumOrderValue: string; showStock: "BANDS" | "HIDDEN"; lowStockBelow: string; note: string; emailUpdates: boolean; secondarySales: boolean;
  secondaryReminderDay: string;
}
const REMINDER_DAYS = Array.from({ length: 28 }, (_, i) => String(i + 1));

const toForm = (s: Settings): Form => ({
  orderingEnabled: s.orderingEnabled, minimumOrderValue: s.minimumOrderValue == null ? "" : String(s.minimumOrderValue),
  showStock: s.showStock ?? "BANDS", lowStockBelow: s.lowStockBelow == null ? "" : String(s.lowStockBelow), note: s.note ?? "",
  emailUpdates: s.emailUpdates ?? true,
  secondarySales: !!s.secondarySales,
  secondaryReminderDay: s.secondaryReminderDay == null ? "" : String(s.secondaryReminderDay),
});
// "lowStockBelow: Enter a number…" → the sentence
const said = (err: unknown, fallback: string) => t(errorText(err, fallback).replace(/^[a-zA-Z]+: /, ""));

export default function PortalOrderingSettings() {
  const { access } = useContext(AuthContext);
  const canRead = hasPermission(access, "SALES:VIEW") || hasPermission(access, "SALES:ADMIN");
  const canChange = hasPermission(access, "SALES:ADMIN");
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canRead) return;
    axios.get<Settings>(API, { quiet: true } as object).then((r) => setForm(toForm(r.data))).catch(() => setForm(null));
  }, [canRead]);

  if (!canRead || !form) return null;

  const minimumOk = form.minimumOrderValue.trim() === "" || (Number.isFinite(Number(form.minimumOrderValue)) && Number(form.minimumOrderValue) >= 0);
  const lowOk = form.lowStockBelow.trim() === "" || (/^\d+$/.test(form.lowStockBelow.trim()) && Number(form.lowStockBelow) >= 1 && Number(form.lowStockBelow) <= 100000);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(API, {
        orderingEnabled: form.orderingEnabled,
        minimumOrderValue: form.minimumOrderValue.trim() === "" ? null : Number(form.minimumOrderValue),
        showStock: form.showStock,
        lowStockBelow: form.lowStockBelow.trim() === "" ? null : Number(form.lowStockBelow),
        note: form.note.trim() || null,
        emailUpdates: form.emailUpdates,
        secondarySales: form.secondarySales,
        // 0: no reminders
        secondaryReminderDay: form.secondaryReminderDay === "" ? 0 : Number(form.secondaryReminderDay),
      }, { quiet: true } as object);
      setForm(toForm(data));
      ToasterService.success(t(data.orderingEnabled ? "Customers can now order in the portal" : "Ordering in the portal is off"));
    } catch (err) {
      ToasterService.error(t("The settings could not be saved"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><ShoppingCart className="h-4 w-4 text-cyan-600" /> {t("Ordering in the portal")}</h2>
      <p className="text-sm text-slate-600 dark:text-gray-300">
        {t("Let customers' portal accounts order from their own prices, see the offers open to them and whether goods are in stock. Their orders arrive in Sales Orders as drafts, marked Portal, for you to confirm. Their sales person and the order desk get a bell alert.")}
      </p>
      <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-white">
        <input type="checkbox" className="h-4 w-4 accent-cyan-600" disabled={!canChange} checked={form.orderingEnabled} onChange={(e) => setForm({ ...form, orderingEnabled: e.target.checked })} />
        {t("Customers can order in the portal")}
      </label>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className={LABEL} htmlFor="pos-minimum">{t("Smallest order, before tax (optional)")}</label>
          <input id="pos-minimum" className={`${INPUT} ${minimumOk ? "" : "border-rose-400"}`} inputMode="decimal" disabled={!canChange} value={form.minimumOrderValue}
            onChange={(e) => setForm({ ...form, minimumOrderValue: e.target.value })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="pos-stock">{t("Stock shown to customers")}</label>
          <select id="pos-stock" className={INPUT} disabled={!canChange} value={form.showStock} onChange={(e) => setForm({ ...form, showStock: e.target.value as Form["showStock"] })}>
            <option value="BANDS">{t("In stock, low or out (never how many)")}</option>
            <option value="HIDDEN">{t("Not shown")}</option>
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="pos-low">{t("Low stock below (sales units)")}</label>
          <input id="pos-low" className={`${INPUT} ${lowOk ? "" : "border-rose-400"}`} inputMode="numeric" placeholder="10" disabled={!canChange || form.showStock === "HIDDEN"}
            value={form.lowStockBelow} onChange={(e) => setForm({ ...form, lowStockBelow: e.target.value })} />
        </div>
      </div>
      <div>
        <label className={LABEL} htmlFor="pos-note">{t("Note to customers (optional)")}</label>
        <textarea id="pos-note" className={INPUT} rows={2} maxLength={500} disabled={!canChange} placeholder={t("e.g. Order by 4 pm for next-day delivery")}
          value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cyan-600" disabled={!canChange} checked={form.emailUpdates} onChange={(e) => setForm({ ...form, emailUpdates: e.target.checked })} />
        <span>
          {t("Email the customer when an order is confirmed and when goods are dispatched")}
          <span className="block text-xs text-slate-500">{t("Sent to the portal account that placed the order, not to anyone who asked for no emails. Needs email set up for the sales service.")}</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cyan-600" disabled={!canChange} checked={form.secondarySales} onChange={(e) => setForm({ ...form, secondarySales: e.target.checked })} />
        <span>
          {t("Dealers report their sales to shops each month")}
          <span className="block text-xs text-slate-500">{t("Adds My sales to the portal: the shop, town, product and quantity, for products they bought from you. See them in Reports → Sales → Secondary sales.")}</span>
        </span>
      </label>
      {form.secondarySales && (
        <div className="grid gap-3 ps-6 md:grid-cols-3">
          <div>
            <label className={LABEL} htmlFor="pos-remind">{t("Remind dealers on")}</label>
            <select id="pos-remind" className={INPUT} disabled={!canChange} value={form.secondaryReminderDay}
              onChange={(e) => setForm({ ...form, secondaryReminderDay: e.target.value })}>
              <option value="">{t("No reminders")}</option>
              {REMINDER_DAYS.map((d) => <option key={d} value={d}>{t("Day {day} of the month", { day: d })}</option>)}
            </select>
          </div>
          <p className="self-end text-xs text-slate-500 md:col-span-2">
            {t("Dealers who haven't sent last month's sales by then get one email, at their portal accounts (not anyone who asked for no emails). The order desk gets a bell alert naming them, which clears once all have sent.")}
          </p>
        </div>
      )}
      {canChange ? (
        <div className="flex justify-end">
          <button type="button" className={PRIMARY_BUTTON} disabled={busy || !minimumOk || !lowOk} onClick={() => void save()}>{busy ? t("Saving…") : t("Save")}</button>
        </div>
      ) : <p className="text-xs text-slate-500">{t("Only a sales administrator can change this.")}</p>}
    </div>
  );
}
