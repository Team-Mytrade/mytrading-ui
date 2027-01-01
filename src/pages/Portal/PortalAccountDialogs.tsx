// Customer Portal page, 7.1.1: which customers one contact may open, and inviting many contacts at once.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { tv } from "./portalShared";
import { customerLabel, type CustomerRef } from "./portalCustomers";
import { useTextMatch } from "../../names/arabicNames";
import { DrawerHeader } from "../../components/common/DrawerParts";

const API = "/v1/api/user/portal-accounts";
const MAX_CUSTOMERS = 50;
const SHOWN = 100;
// Each invitation waits for the mail server: a few at a time, so no call runs long and the progress moves
const AT_A_TIME = 5;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-1.5 text-sm text-slate-700 dark:text-gray-200";
const EMAIL = /^[^\s@]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/;

export interface PortalAccount {
  userId: string; customerId: number; customerName: string | null; email: string; firstName: string; lastName: string; active: boolean; invitePending: boolean;
  /** Every customer the contact may open, the first one first; missing from an older server. */
  customers?: CustomerRef[];
}
export interface PortalCustomer {
  id: number; customerName?: string; customerCode?: string; active?: boolean; email?: string | null; emails?: { value?: string | null }[] | null;
}

export const customersOf = (a: PortalAccount): CustomerRef[] => (a.customers?.length ? a.customers : [{ customerId: a.customerId, customerName: a.customerName }]);
const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const accountWith = (accounts: PortalAccount[] | null, email: string) => (email.trim() ? accounts?.find((a) => sameEmail(a.email, email)) : undefined);

function Dialog({ title, wide, busy, onClose, children }: { title: string; wide?: boolean; busy: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [busy, onClose]);
  return (
    <div data-overlay data-overlay-dim className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => { if (!busy) onClose(); }}>
      <div data-overlay-panel role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full ${wide ? "max-w-5xl" : "max-w-lg"} flex-col gap-3 rounded-t-2xl bg-white p-5 dark:bg-[#181818] sm:rounded-2xl`}>
        <DrawerHeader title={title} onClose={onClose} closeDisabled={busy} />
        {children}
      </div>
    </div>
  );
}

/** All the customers one contact may open. The ones they have come first; a customer no longer in the list stays ticked. */
export function ContactCustomersDialog({ account, customers, onClose, onSaved }: {
  account: PortalAccount; customers: PortalCustomer[]; onClose: () => void; onSaved: () => void;
}) {
  const [chosen, setChosen] = useState<CustomerRef[]>(() => customersOf(account));
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const had = useMemo(() => customersOf(account), [account]);

  const matches = useTextMatch(search);
  const choices = useMemo(() => {
    const ids = new Set(had.map((c) => c.customerId));
    const others = customers.filter((c) => c.active !== false && !ids.has(c.id)).map((c) => ({ customerId: c.id, customerName: c.customerName ?? null, code: c.customerCode }));
    const mine = had.map((c) => ({ ...c, code: customers.find((x) => x.id === c.customerId)?.customerCode }));
    return [...mine, ...others].filter((c) => matches(`${c.customerName ?? ""} ${c.code ?? ""}`));
  }, [customers, had, matches]);

  const toggle = (c: CustomerRef) => setChosen((now) => (now.some((x) => x.customerId === c.customerId)
    ? now.filter((x) => x.customerId !== c.customerId) : [...now, { customerId: c.customerId, customerName: c.customerName }]));

  const save = async () => {
    if (chosen.length === 0) {
      ToasterService.error(tv("Choose at least one customer. To end the contact's access, stop the account instead."));
      return;
    }
    if (chosen.length > MAX_CUSTOMERS) {
      ToasterService.error(tv("One contact can open at most {count} customers.", { count: MAX_CUSTOMERS }));
      return;
    }
    setBusy(true);
    try {
      await axios.put(`${API}/${account.userId}/customers`, chosen);
      const taken = had.some((c) => !chosen.some((x) => x.customerId === c.customerId));
      ToasterService.success(tv("Customers changed"), taken ? tv("A customer taken away closes in the contact's portal within 15 minutes.") : undefined);
      onSaved();
    } catch (err) {
      ToasterService.error(tv("The customers could not be changed"), errorText(err, "Please try again."));
      setBusy(false);
    }
  };

  const first = chosen.find((c) => c.customerId === account.customerId) ?? chosen[0];
  return (
    <Dialog title={tv("Customers of {contact}", { contact: `${account.firstName} ${account.lastName}` })} busy={busy} onClose={onClose}>
      <p className="text-sm text-slate-600 dark:text-gray-300">{tv("Tick every customer this contact may open in the portal. They work for one at a time and change it at the top of the page.")}</p>
      <div className="flex items-center gap-3">
        <input className={INPUT} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tv("Search customers")} aria-label={tv("Search customers")} />
        <span className="shrink-0 text-xs text-slate-500" aria-live="polite">{tv("{count} chosen", { count: chosen.length })}</span>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-gray-800 dark:border-gray-700">
        {choices.slice(0, SHOWN).map((c) => (
          <li key={c.customerId}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-gray-200 dark:hover:bg-[#222222]">
              <input type="checkbox" className="h-4 w-4 accent-cyan-600" disabled={busy} checked={chosen.some((x) => x.customerId === c.customerId)} onChange={() => toggle(c)} />
              <span className="min-w-0 flex-1 truncate">{customerLabel(c)}{c.code ? <span className="text-slate-400"> ({c.code})</span> : null}</span>
              {first?.customerId === c.customerId && <span className="shrink-0 rounded-full bg-cyan-50 px-2 py-0.5 text-xs font-medium text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">{tv("Opens first")}</span>}
            </label>
          </li>
        ))}
        {choices.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-400">{tv("No customers match.")}</li>}
      </ul>
      {choices.length > SHOWN && <p className="text-xs text-slate-500">{tv("Showing the first {shown} of {total}. Search to find the others.", { shown: SHOWN, total: choices.length })}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{tv("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void save()}>{busy ? tv("Saving…") : tv("Save")}</button>
      </div>
    </Dialog>
  );
}

interface CrmContact { id: number; fullName?: string | null; email?: string | null; customerId?: number | null; customer?: { id?: number | null } | null }
interface Candidate { key: string; customerId: number; customerName: string; first: string; last: string; email: string }
interface BulkRow { customerId: number; email: string; result: "INVITED" | "NOT_SENT" | "ADDED" | "REFUSED"; message: string | null }

const splitName = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length < 2 ? { first: words[0] ?? "", last: "" } : { first: words.slice(0, -1).join(" "), last: words[words.length - 1] };
};

/** Who could be invited: every saved contact with an email, then the customer's own emails, else one empty row to fill in. */
function candidates(customers: PortalCustomer[], contacts: CrmContact[], accounts: PortalAccount[]): Candidate[] {
  const byCustomer = new Map<number, CrmContact[]>();
  contacts.forEach((c) => {
    const id = c.customerId ?? c.customer?.id;
    if (id != null) byCustomer.set(id, [...(byCustomer.get(id) ?? []), c]);
  });
  return customers.filter((c) => c.active !== false).flatMap((customer) => {
    const name = customer.customerName || `#${customer.id}`;
    const rows: Candidate[] = [];
    const add = (key: string, person: { first: string; last: string }, email: string) => {
      if (email && rows.some((r) => sameEmail(r.email, email))) return;
      const has = accountWith(accounts, email);
      if (has && customersOf(has).some((c) => c.customerId === customer.id)) return;
      rows.push({ key: `${customer.id}:${key}`, customerId: customer.id, customerName: name, ...person, email });
    };
    (byCustomer.get(customer.id) ?? []).filter((c) => c.email?.trim()).forEach((c) => add(`c${c.id}`, splitName(c.fullName ?? ""), (c.email ?? "").trim()));
    [customer.email, ...(customer.emails ?? []).map((e) => e.value)].forEach((e, i) => { if (e?.trim()) add(`e${i}`, { first: "", last: "" }, e.trim()); });
    const nobody = !accounts.some((a) => customersOf(a).some((c) => c.customerId === customer.id));
    if (rows.length === 0 && nobody) add("new", { first: "", last: "" }, "");
    return rows;
  });
}

export function InviteSeveralDialog({ accounts, customers, onClose, onChanged }: {
  accounts: PortalAccount[]; customers: PortalCustomer[]; onClose: () => void; onChanged: () => void;
}) {
  // As they were when the dialog opened: rows stay in place, with their result, while accounts are added
  const [before] = useState(accounts);
  const [contacts, setContacts] = useState<CrmContact[] | null>(null);
  const [edits, setEdits] = useState<Record<string, Partial<Candidate>>>({});
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<Record<string, BulkRow>>({});
  const [search, setSearch] = useState("");
  const [onlyNew, setOnlyNew] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    // Contacts are the CRM's; without it the customers' own emails are offered
    axios.get<CrmContact[]>("/v1/api/crm/contacts", { quiet: true } as object).then((r) => setContacts(Array.isArray(r.data) ? r.data : [])).catch(() => setContacts([]));
  }, []);

  const all = useMemo(() => (contacts === null ? [] : candidates(customers, contacts, before)).map((r) => ({ ...r, ...edits[r.key] })), [customers, contacts, before, edits]);
  const matches = useTextMatch(search);
  const rows = useMemo(() => {
    const taken = new Set(before.flatMap((a) => customersOf(a).map((c) => c.customerId)));
    return all.filter((r) => (!onlyNew || !taken.has(r.customerId)) && matches(`${r.customerName} ${r.first} ${r.last} ${r.email}`));
  }, [all, before, onlyNew, matches]);
  const shown = rows.slice(0, SHOWN);
  const busy = progress !== null;

  const finished = (r: Candidate) => results[r.key] && results[r.key].result !== "REFUSED";
  const ready = (r: Candidate) => !finished(r) && EMAIL.test(r.email.trim()) && (!!accountWith(before, r.email) || (!!r.first.trim() && !!r.last.trim()));
  const chosen = all.filter((r) => ticked.has(r.key) && ready(r));
  const readyShown = shown.filter(ready);
  const allTicked = readyShown.length > 0 && readyShown.every((r) => ticked.has(r.key));

  const edit = (key: string, change: Partial<Candidate>) => {
    setEdits((now) => ({ ...now, [key]: { ...now[key], ...change } }));
    setResults((now) => { const next = { ...now }; delete next[key]; return next; });
  };
  const tick = (keys: string[], on: boolean) => setTicked((now) => {
    const next = new Set(now);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    return next;
  });

  const send = async () => {
    const queue = chosen;
    const got: BulkRow[] = [];
    setProgress({ done: 0, total: queue.length });
    try {
      for (let i = 0; i < queue.length; i += AT_A_TIME) {
        const part = queue.slice(i, i + AT_A_TIME);
        const { data } = await axios.post<BulkRow[]>(`${API}/bulk`, {
          rows: part.map((r) => ({ customerId: r.customerId, customerName: r.customerName, email: r.email.trim(), firstName: r.first.trim(), lastName: r.last.trim() })),
        }, { quiet: true } as object);
        got.push(...data);
        setResults((now) => ({ ...now, ...Object.fromEntries(part.map((r, n) => [r.key, data[n]])) }));
        tick(part.filter((_, n) => data[n]?.result !== "REFUSED").map((r) => r.key), false);
        setProgress({ done: Math.min(i + AT_A_TIME, queue.length), total: queue.length });
      }
      const count = (...kinds: BulkRow["result"][]) => got.filter((r) => kinds.includes(r.result)).length;
      const said = tv("{sent} invited, {added} added to an account, {failed} not done", { sent: count("INVITED"), added: count("ADDED"), failed: count("REFUSED", "NOT_SENT") });
      if (count("REFUSED", "NOT_SENT") > 0) ToasterService.warning(said);
      else ToasterService.success(said);
    } catch (err) {
      ToasterService.error(tv("The rest were not sent. Check your connection and try them again."), errorText(err, "Please try again."));
    } finally {
      setProgress(null);
      if (got.length > 0) onChanged();
    }
  };

  const state = (r: Candidate): { text: string; tone: string } => {
    const result = results[r.key];
    if (result?.result === "INVITED") return { text: tv("Invitation sent"), tone: "text-emerald-700 dark:text-emerald-400" };
    if (result?.result === "ADDED") return { text: tv("Customer added to their account"), tone: "text-emerald-700 dark:text-emerald-400" };
    if (result?.result === "NOT_SENT") return { text: tv("Account ready, email not sent"), tone: "text-amber-700 dark:text-amber-400" };
    if (result) return { text: `${tv("Not invited")}: ${(result.message ?? "").replace(/^\w+: /, "")}`, tone: "text-rose-600 dark:text-rose-400" };
    if (!ready(r)) return { text: tv("Name or email missing"), tone: "text-slate-400" };
    return { text: accountWith(before, r.email) ? tv("Has an account: this customer is added") : tv("Ready"), tone: "text-slate-600 dark:text-gray-300" };
  };

  return (
    <Dialog wide title={tv("Invite several contacts")} busy={busy} onClose={onClose}>
      <p className="text-sm text-slate-600 dark:text-gray-300">
        {tv("The contacts and emails already saved for your customers. Fill in what is missing, tick who to invite and send. Each gets an email to set their own password.")}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input className={`${INPUT} sm:max-w-xs`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tv("Search customers")} aria-label={tv("Search customers")} />
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-gray-300">
          <input type="checkbox" className="h-4 w-4 accent-cyan-600" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} /> {tv("Only customers nobody has access for")}
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 dark:border-gray-700">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}><input type="checkbox" className="h-4 w-4 accent-cyan-600" aria-label={tv("Tick everyone shown who is ready")} title={tv("Tick everyone shown who is ready")}
              disabled={busy || readyShown.length === 0} checked={allTicked} onChange={(e) => tick(readyShown.map((r) => r.key), e.target.checked)} /></th>
            <th className={TH}>{tv("Customer")}</th><th className={TH}>{tv("First name")}</th><th className={TH}>{tv("Last name")}</th><th className={TH}>{tv("Email")}</th><th className={TH}>{tv("Result")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {contacts === null && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{t("Loading...")}</td></tr>}
            {contacts !== null && shown.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{search.trim() ? tv("No customers match.") : tv("Everyone with a saved email already has access.")}</td></tr>}
            {shown.map((r) => {
              const { text, tone } = state(r);
              const off = busy || !!finished(r);
              const field = (key: "first" | "last" | "email", label: string) => (
                <input className={INPUT} type={key === "email" ? "email" : "text"} value={r[key]} disabled={off} aria-label={`${label}: ${r.customerName}`} onChange={(e) => edit(r.key, { [key]: e.target.value })} />
              );
              return (
                <tr key={r.key}>
                  <td className={TD}><input type="checkbox" className="h-4 w-4 accent-cyan-600" aria-label={tv("Invite {name}", { name: `${r.first} ${r.last}`.trim() || r.email || r.customerName })}
                    disabled={busy || !ready(r)} checked={ticked.has(r.key) && ready(r)} onChange={(e) => tick([r.key], e.target.checked)} /></td>
                  <td className={`${TD} max-w-[14rem] truncate font-medium`} title={r.customerName}>{r.customerName}</td>
                  <td className={`${TD} min-w-[8rem]`}>{field("first", tv("First name"))}</td>
                  <td className={`${TD} min-w-[8rem]`}>{field("last", tv("Last name"))}</td>
                  <td className={`${TD} min-w-[14rem]`}>{field("email", tv("Email"))}</td>
                  <td className={`${TD} min-w-[10rem]`}><span className={tone}>{text}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && <p className="text-xs text-slate-500">{tv("Showing the first {shown} of {total}. Search to find the others.", { shown: SHOWN, total: rows.length })}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{tv("Close")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || chosen.length === 0} onClick={() => void send()}>
          {progress ? tv("Sending {done} of {total}…", progress) : tv("Invite {count}", { count: chosen.length })}
        </button>
      </div>
    </Dialog>
  );
}
