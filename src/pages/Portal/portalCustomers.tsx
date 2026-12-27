// A contact of several customers (7.1.1): which of them the portal page is for, and going on as another one.
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Building2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { switchPortalCustomer, tv } from "./portalShared";
import { askConfirm } from "../../Services/dialogs";

export interface CustomerRef { customerId: number; customerName: string | null }

/** Tells the gateway which customer the page on screen is for: it refuses the call when the session is for another one. */
const HEADER = "X-Portal-Customer";

export const customerLabel = (c: CustomerRef | undefined, id?: number | null) => c?.customerName || `#${c?.customerId ?? id ?? ""}`;


/**
 * Pins the page to the customer it opened for. The browser's tabs share one session, so another tab can move it to
 * another customer; until this page is told to follow, its calls carry the customer it shows and are refused for any other.
 * Call it before the page's own loading effects.
 */
export function usePortalCustomer(active: boolean, customerId: number | null) {
  const shown = useRef<number | null>(null);
  const leaving = useRef(false);
  const [movedTo, setMovedTo] = useState<number | null>(null);
  const [customers, setCustomers] = useState<CustomerRef[]>([]);

  useEffect(() => {
    if (!active || customerId == null) {
      shown.current = null;
      setMovedTo(null);
      return;
    }
    if (shown.current == null) shown.current = customerId;
    if (shown.current === customerId) {
      setMovedTo(null);
      return;
    }
    // A password change signs in anew and comes back to this customer a moment later
    const timer = window.setTimeout(() => { if (!leaving.current) setMovedTo(customerId); }, 800);
    return () => window.clearTimeout(timer);
  }, [active, customerId]);

  useEffect(() => {
    const request = axios.interceptors.request.use((config) => {
      if (shown.current != null && String(config.url ?? "").startsWith("/v1/api/")) config.headers.set(HEADER, String(shown.current));
      return config;
    });
    const response = axios.interceptors.response.use(undefined, (error) => {
      const now = Number(error?.response?.headers?.[HEADER.toLowerCase()]);
      if (error?.response?.status === 409 && now && shown.current != null && now !== shown.current) setMovedTo(now);
      return Promise.reject(error);
    });
    return () => {
      axios.interceptors.request.eject(request);
      axios.interceptors.response.eject(response);
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setCustomers([]);
      return;
    }
    axios.get<CustomerRef[]>("/v1/api/user/portal-accounts/me/customers", { quiet: true } as object)
      .then((r) => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => setCustomers([]));
  }, [active]);

  const goTo = useCallback(async (id: number) => {
    leaving.current = true;
    try {
      await switchPortalCustomer(id);
      window.location.reload();
    } catch (err) {
      leaving.current = false;
      ToasterService.error(tv("The customer could not be changed"), errorText(err, "Please try again."));
    }
  }, []);

  /** Keeps this page: the session comes back to the customer it shows. */
  const goBack = useCallback(async () => {
    if (shown.current == null) return;
    try {
      await switchPortalCustomer(shown.current);
      setMovedTo(null);
    } catch (err) {
      ToasterService.error(tv("The customer could not be changed"), errorText(err, "Please try again."));
    }
  }, []);

  return { shownId: movedTo == null ? customerId : shown.current, movedTo, customers, goTo, goBack };
}

/** In the portal's header, for contacts of more than one customer. */
export function CustomerSwitcher({ customers, value, orderWaiting, onChange }: {
  customers: CustomerRef[]; value: number | null; orderWaiting: boolean; onChange: (id: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  if (customers.length < 2) return null;
  const choose = async (id: number) => {
    const next = customers.find((c) => c.customerId === id);
    if (!next || id === value) return;
    if (orderWaiting && !await askConfirm(tv("The order you are putting together isn't sent yet and will be lost. Go on as {customer}?", { customer: customerLabel(next) }))) return;
    setBusy(true);
    await onChange(id);
    setBusy(false);
  };
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-slate-600 dark:text-gray-300">
      <Building2 className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only sm:not-sr-only">{tv("Customer")}</span>
      <select value={value ?? ""} disabled={busy} onChange={(e) => void choose(Number(e.target.value))} aria-label={tv("Customer you are working for")}
        className="min-w-0 max-w-[14rem] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white">
        {customers.map((c) => <option key={c.customerId} value={c.customerId}>{customerLabel(c)}</option>)}
      </select>
    </label>
  );
}

/** Another tab went on as another customer: nothing here works until the person says which one they want. */
export function CustomerMoved({ customers, from, to, onBack }: { customers: CustomerRef[]; from: number | null; to: number; onBack: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const name = (id: number | null) => customerLabel(customers.find((c) => c.customerId === id), id);
  const goBack = async () => {
    setBusy(true);
    await onBack();
    setBusy(false);
  };
  return (
    <div data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby="customer-moved" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 dark:bg-[#181818]">
        <h2 id="customer-moved" className={CARD_TITLE}>{tv("You are now working for {customer}", { customer: name(to) })}</h2>
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {tv("This page is still for {customer}. The customer was changed in another tab or by a new sign-in.", { customer: name(from) })}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void goBack()}>{tv("Go back to {customer}", { customer: name(from) })}</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => window.location.reload()}>{tv("Go on as {customer}", { customer: name(to) })}</button>
        </div>
      </div>
    </div>
  );
}
