import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowPathIcon, EnvelopeIcon, PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { useUserDirectory } from "../../access/useUserDirectory";
import { crmDateTime } from "./crmShared";
import LoadProblem from "../../components/common/LoadProblem";

// CRM Settings → Email messages (backlog 8.5.5): the company's mailboxes MyTrade reads (sales@, info@…). A mail from
// someone nobody knows becomes a lead; from a contact, customer or lead it goes with them as an interaction.

export const MAILBOXES_API = "/v1/api/eventnotify/mailboxes";
export const MAX_MAILBOXES = 5;
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const BUTTON = "inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-50";
const MAIN = `${BUTTON} bg-cyan-600 text-white hover:bg-cyan-700`;
const QUIET = `${BUTTON} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200`;

export interface Mailbox {
  id: number;
  address: string;
  host: string;
  port: number;
  security: "SSL" | "STARTTLS";
  username: string;
  folder: string;
  active: boolean;
  newLeads: boolean;
  leadOwner: string | null;
  leadOwnerName: string | null;
  lastCheckedAt: string | null;
  lastMailAt: string | null;
  problem: string | null;
  problemSince: string | null;
  // Where it sends through; null: it is only read
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpSecurity?: "SSL" | "STARTTLS" | null;
  // Opened mails and clicked links are counted
  track?: boolean;
  // Mail to it opens service tickets (8.5.7)
  tickets?: boolean;
}

interface Draft {
  address: string;
  host: string;
  port: string;
  security: "SSL" | "STARTTLS";
  username: string;
  password: string;
  folder: string;
  newLeads: boolean;
  leadOwner: string;
  smtpHost: string;
  smtpPort: string;
  smtpSecurity: "SSL" | "STARTTLS";
  track: boolean;
  tickets: boolean;
}

/** Where the usual providers keep their mail: picked from the address's domain. */
export const KNOWN_SERVERS: Record<string, string> = {
  "gmail.com": "imap.gmail.com",
  "googlemail.com": "imap.gmail.com",
  "outlook.com": "outlook.office365.com",
  "hotmail.com": "outlook.office365.com",
  "live.com": "outlook.office365.com",
  "yahoo.com": "imap.mail.yahoo.com",
  "zoho.com": "imap.zoho.com",
  "zohomail.com": "imap.zoho.com",
  "icloud.com": "imap.mail.me.com",
};

/** Where the same providers take outgoing mail, and how. */
export const KNOWN_SENDERS: Record<string, { host: string; security: "SSL" | "STARTTLS" }> = {
  "gmail.com": { host: "smtp.gmail.com", security: "SSL" },
  "googlemail.com": { host: "smtp.gmail.com", security: "SSL" },
  "outlook.com": { host: "smtp-mail.outlook.com", security: "STARTTLS" },
  "hotmail.com": { host: "smtp-mail.outlook.com", security: "STARTTLS" },
  "live.com": { host: "smtp-mail.outlook.com", security: "STARTTLS" },
  "yahoo.com": { host: "smtp.mail.yahoo.com", security: "SSL" },
  "zoho.com": { host: "smtp.zoho.com", security: "SSL" },
  "zohomail.com": { host: "smtp.zoho.com", security: "SSL" },
  "icloud.com": { host: "smtp.mail.me.com", security: "STARTTLS" },
};

const SMTP_PORT = { SSL: "465", STARTTLS: "587" };

/** What is filled in for a known provider, until something is typed there. */
export const senderFor = (address: string): Partial<Pick<Draft, "smtpHost" | "smtpPort" | "smtpSecurity">> => {
  const known = KNOWN_SENDERS[address.trim().toLowerCase().split("@")[1] ?? ""];
  return known ? { smtpHost: known.host, smtpSecurity: known.security, smtpPort: SMTP_PORT[known.security] } : {};
};

export const serverFor = (address: string) => KNOWN_SERVERS[address.trim().toLowerCase().split("@")[1] ?? ""] ?? "";

const EMPTY: Draft = { address: "", host: "", port: "993", security: "SSL", username: "", password: "", folder: "INBOX", newLeads: true, leadOwner: "", smtpHost: "", smtpPort: "587", smtpSecurity: "STARTTLS", track: false, tickets: false };

const draftOf = (m: Mailbox): Draft => ({
  address: m.address, host: m.host, port: String(m.port), security: m.security, username: m.username, password: "", folder: m.folder, newLeads: m.newLeads, leadOwner: m.leadOwner ?? "",
  smtpHost: m.smtpHost ?? "", smtpPort: m.smtpPort ? String(m.smtpPort) : "587", smtpSecurity: m.smtpSecurity === "SSL" ? "SSL" : "STARTTLS", track: m.track === true, tickets: m.tickets === true,
});

export default function CrmMailboxes() {
  const [boxes, setBoxes] = useState<Mailbox[] | null | "failed">(null);
  const [editing, setEditing] = useState<{ id: number | null; draft: Draft } | null>(null);
  const [removing, setRemoving] = useState<Mailbox | null>(null);
  const [busy, setBusy] = useState(false);
  const { users } = useUserDirectory();

  const load = useCallback(() => {
    axios.get<Mailbox[]>(MAILBOXES_API).then((res) => setBoxes(Array.isArray(res.data) ? res.data : "failed")).catch(() => setBoxes((before) => (Array.isArray(before) ? before : "failed")));
  }, []);
  useEffect(load, [load]);

  if (boxes === null) return null;
  const list = Array.isArray(boxes) ? boxes : [];
  const set = (change: Partial<Draft>) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...change } } : e));

  const save = async () => {
    if (!editing) return;
    const d = editing.draft;
    const owner = users.find((u) => u.username === d.leadOwner);
    const body = {
      address: d.address.trim(), host: d.host.trim(), port: Number(d.port) || null, security: d.security, username: d.username.trim() || null, password: d.password || null,
      folder: d.folder.trim() || "INBOX", newLeads: d.newLeads, leadOwner: d.leadOwner || " ", leadOwnerName: owner ? owner.fullName || owner.username : null, tickets: d.tickets,
      ...(d.smtpHost.trim() ? { smtpHost: d.smtpHost.trim(), smtpPort: Number(d.smtpPort) || null, smtpSecurity: d.smtpSecurity, track: d.track } : { smtpHost: " ", track: false }),
    };
    try {
      setBusy(true);
      if (editing.id === null) await axios.post(MAILBOXES_API, body);
      else await axios.put(`${MAILBOXES_API}/${editing.id}`, body);
      ToasterService.success(t(editing.id === null ? "The mailbox is read from now on" : "Saved"));
      setEditing(null);
      load();
    } catch (err) {
      ToasterService.error(t(apiError(err, "The mailbox could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      setBusy(true);
      await work();
      ToasterService.success(t(done));
      load();
    } catch (err) {
      ToasterService.error(t(apiError(err, "That didn't work")));
    } finally {
      setBusy(false);
    }
  };
  const check = async (box: Mailbox) => {
    try {
      setBusy(true);
      const res = await axios.post<Mailbox>(`${MAILBOXES_API}/${box.id}/check`);
      if (res.data.problem) ToasterService.error(res.data.problem);
      else ToasterService.success(t("The mailbox can be read"));
      load();
    } catch (err) {
      ToasterService.error(t(apiError(err, "That didn't work")));
    } finally {
      setBusy(false);
    }
  };

  const d = editing?.draft;
  return (
    <section data-crm-mailboxes className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Email messages")}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("Mail to these mailboxes is read every minute. From a contact, customer or lead it goes with them as an interaction; from someone nobody knows it becomes a new lead. Automatic answers, newsletters and your colleagues' mail are left alone.")}
          </p>
        </div>
        {!editing && Array.isArray(boxes) && (
          <button type="button" className={MAIN} disabled={busy || list.length >= MAX_MAILBOXES} onClick={() => setEditing({ id: null, draft: EMPTY })}>
            <PlusIcon className="h-4 w-4" /> {t("Add a mailbox")}
          </button>
        )}
      </div>
      {boxes === "failed" && <LoadProblem message="The mailboxes could not be loaded." onRetry={load} size="small" />}
      {Array.isArray(boxes) && list.length === 0 && !editing && <p className="mt-3 text-xs text-slate-500" data-no-mailboxes>{t("No mailbox is read yet.")}</p>}
      <div className="mt-3 space-y-2">
        {list.map((box) => (
          <div key={box.id} data-mailbox={box.address} className="rounded-lg border border-slate-200 p-3 dark:border-gray-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <EnvelopeIcon className="h-4 w-4 text-cyan-600" /> <bdi dir="ltr">{box.address}</bdi>
                {!box.active && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/10 dark:text-gray-300">{t("Switched off")}</span>}
              </span>
              <span className="flex flex-wrap gap-1">
                <button type="button" className={QUIET} disabled={busy} onClick={() => check(box)}><ArrowPathIcon className="h-4 w-4" /> {t("Check now")}</button>
                <button type="button" className={QUIET} disabled={busy || !!editing} onClick={() => setEditing({ id: box.id, draft: draftOf(box) })}><PencilSquareIcon className="h-4 w-4" /> {t("Change")}</button>
                <button type="button" className={QUIET} disabled={busy} onClick={() => act(() => axios.put(`${MAILBOXES_API}/${box.id}`, { active: !box.active }), box.active ? "Switched off" : "Switched on")}>
                  {t(box.active ? "Switch off" : "Switch on")}
                </button>
                <button type="button" className={QUIET} disabled={busy} aria-label={t("Remove")} onClick={() => setRemoving(box)}><TrashIcon className="h-4 w-4 text-rose-600" /></button>
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
              <bdi dir="ltr">{box.host}:{box.port}</bdi> · {box.security} · {box.folder} ·{" "}
              {box.newLeads ? t("Someone new becomes a lead of {owner}", { owner: box.leadOwnerName || box.leadOwner || t("the assignment rules") }) : t("No new leads")}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400" data-sends>
              {box.smtpHost ? <>{t("Sends through")} <bdi dir="ltr">{box.smtpHost}:{box.smtpPort}</bdi> · {box.smtpSecurity}{box.track && <> · {t("Opened mails and clicked links are counted")}</>}</> : t("Only read: nothing is sent from it")}{box.tickets && <> · <span data-opens-tickets>{t("Opens service tickets")}</span></>}
            </p>
            {box.problem ? (
              <p className="mt-1 text-xs font-semibold text-rose-600" data-problem>
                {box.problem}{box.problemSince ? ` (${t("since {time}", { time: crmDateTime(box.problemSince) })})` : ""}
              </p>
            ) : (
              box.active && box.lastCheckedAt && <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400" data-ok>{t("Read {time}", { time: crmDateTime(box.lastCheckedAt) })}</p>
            )}
          </div>
        ))}
      </div>
      {editing && d && (
        <div className="mt-3 rounded-lg border border-cyan-200 bg-cyan-50/40 p-4 dark:border-cyan-900 dark:bg-cyan-950/20" data-mailbox-form>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={LABEL}>{t("Mailbox address")}</span>
              <input className={INPUT} dir="ltr" inputMode="email" autoComplete="off" value={d.address} disabled={busy || editing.id !== null} placeholder="sales@yourcompany.com"
                onChange={(e) => set({ address: e.target.value, host: d.host || serverFor(e.target.value), ...(d.smtpHost ? {} : senderFor(e.target.value)) })} onBlur={() => !d.host && set({ host: serverFor(d.address) })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Incoming mail server (IMAP)")}</span>
              <input className={INPUT} dir="ltr" value={d.host} disabled={busy} placeholder="imap.yourcompany.com" onChange={(e) => set({ host: e.target.value })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Encryption")}</span>
              <select className={INPUT} value={d.security} disabled={busy}
                onChange={(e) => { const security = e.target.value as Draft["security"]; set({ security, port: security === "SSL" ? "993" : "143" }); }}>
                <option value="SSL">SSL (993)</option>
                <option value="STARTTLS">STARTTLS (143)</option>
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>{t("Port")}</span>
              <input className={INPUT} dir="ltr" inputMode="numeric" value={d.port} disabled={busy} onChange={(e) => set({ port: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("User name")}</span>
              <input className={INPUT} dir="ltr" autoComplete="off" value={d.username} disabled={busy} placeholder={d.address || t("Often the address itself")} onChange={(e) => set({ username: e.target.value })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Password")}</span>
              <input className={INPUT} dir="ltr" type="password" autoComplete="new-password" value={d.password} disabled={busy}
                placeholder={editing.id === null ? t("An app password for Gmail, Outlook.com or Yahoo") : t("Unchanged")} onChange={(e) => set({ password: e.target.value })} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Folder")}</span>
              <input className={INPUT} dir="ltr" value={d.folder} disabled={busy} onChange={(e) => set({ folder: e.target.value })} />
            </label>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 border-t border-cyan-100 pt-3 sm:grid-cols-3 dark:border-cyan-900" data-smtp>
            <label className="block sm:col-span-3">
              <span className={LABEL}>{t("Outgoing mail server (SMTP), to send from this mailbox")}</span>
              <input className={INPUT} dir="ltr" value={d.smtpHost} disabled={busy} placeholder={t("Empty: it is only read")} onChange={(e) => set({ smtpHost: e.target.value })} />
            </label>
            {d.smtpHost.trim() && (
              <>
                <label className="block">
                  <span className={LABEL}>{t("Encryption of outgoing mail")}</span>
                  <select className={INPUT} value={d.smtpSecurity} disabled={busy}
                    onChange={(e) => { const security = e.target.value as Draft["smtpSecurity"]; set({ smtpSecurity: security, smtpPort: SMTP_PORT[security] }); }}>
                    <option value="SSL">SSL (465)</option>
                    <option value="STARTTLS">STARTTLS (587)</option>
                  </select>
                </label>
                <label className="block">
                  <span className={LABEL}>{t("Port of outgoing mail")}</span>
                  <input className={INPUT} dir="ltr" inputMode="numeric" value={d.smtpPort} disabled={busy} onChange={(e) => set({ smtpPort: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
                </label>
                <p className="text-xs text-slate-500 dark:text-gray-400 sm:self-end sm:pb-2">{t("The same user name and password are used.")}</p>
                <label className="flex items-start gap-2 text-sm text-slate-800 sm:col-span-3 dark:text-gray-100" data-track>
                  <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-gray-300 text-cyan-600" checked={d.track} disabled={busy} onChange={(e) => set({ track: e.target.checked })} />
                  <span>
                    {t("Count when mails are opened and links clicked")}
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-gray-400">{t("Some countries ask for the person's consent: check before you switch it on. Nobody who said no to news and offers is counted.")}</span>
                  </span>
                </label>
              </>
            )}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
            <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={d.newLeads} disabled={busy} onChange={(e) => set({ newLeads: e.target.checked })} />
            {t("Someone nobody knows who writes becomes a new lead")}
          </label>
          {d.newLeads && (
            <label className="mt-2 block max-w-sm">
              <span className={LABEL}>{t("Whose new leads")}</span>
              <select className={INPUT} value={d.leadOwner} disabled={busy} onChange={(e) => set({ leadOwner: e.target.value })}>
                <option value="">{t("By the assignment rules, else nobody's")}</option>
                {users.map((u) => <option key={u.username} value={u.username}>{u.fullName || u.username}</option>)}
                {d.leadOwner && !users.some((u) => u.username === d.leadOwner) && <option value={d.leadOwner}>{d.leadOwner}</option>}
              </select>
            </label>
          )}
          <label className="mt-3 flex items-start gap-2 text-sm text-slate-800 dark:text-gray-100">
            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-gray-300 text-cyan-600" checked={d.tickets} disabled={busy} onChange={(e) => set({ tickets: e.target.checked })} data-tickets />
            <span>
              {t("Opens service tickets")}
              <span className="block text-xs text-slate-500 dark:text-gray-400">{t("For a support address: each new conversation from a customer, contact or lead becomes a ticket, and their answers land on it. Mail from someone nobody knows becomes a ticket only when it makes them a new lead (the setting above).")}</span>
            </span>
          </label>
          <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
            {t("It is tried before it is saved. Only mail that arrives from now on is read, and nothing in the mailbox is marked read, moved or deleted. Microsoft 365 work mailboxes can't be read with a password yet: forward their mail to a mailbox that can.")}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={QUIET} disabled={busy} onClick={() => setEditing(null)}>{t("Cancel")}</button>
            <button type="button" className={MAIN} disabled={busy || !d.address.trim() || !d.host.trim() || (editing.id === null && !d.password)} onClick={save}>
              {t(busy ? "Trying the mailbox…" : "Save")}
            </button>
          </div>
        </div>
      )}
      {removing && (
        <DynamicPopup isPopupOpen setIsPopupOpen={(open) => { if (!open) setRemoving(null); }} icon={<TrashIcon className="h-6 w-6 text-rose-600" />} iconBg="bg-rose-100 dark:bg-rose-950/50"
          innerText={t("Stop reading {address}?", { address: removing.address })} subText={t("Mail read so far stays with the leads and customers.")} confirmLabel={t("Remove")}
          cancelLabel={t("Cancel")} confirmBtnClass="bg-rose-600 hover:bg-rose-700 focus:ring-rose-500 text-white"
          onConfirm={() => { const box = removing; setRemoving(null); act(() => axios.delete(`${MAILBOXES_API}/${box.id}`), "The mailbox is no longer read"); }} />
      )}
    </section>
  );
}
