// The company's API logins at NIC's e-invoice and e-way bill portals (LEAD-20 step 2), and a test of both.
import React, { useState } from "react";
import axios from "axios";
import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "./invoiceShared";
import { INDIA_API, IndiaPortal, IndiaStatus, ti } from "./indiaEInvoice";

interface Login {
  username: string;
  password: string;
  clientId: string;
  clientSecret: string;
}

interface PortalCheck {
  portal: string;
  ok: boolean;
  message?: string | null;
}

const PORTAL: Record<string, string> = { IRP: "E-invoice portal", EWAY: "E-way bill portal" };

const stored = (portal?: IndiaPortal): Login => ({ username: portal?.username ?? "", password: "", clientId: portal?.clientId ?? "", clientSecret: "" });

interface Props {
  status: IndiaStatus;
  startDate: string;
  setStartDate: (date: string) => void;
  /** The company's GSTIN is there and valid. */
  ready: boolean;
  onStatus: (status: IndiaStatus) => void;
}

const IndiaPortalLogin: React.FC<Props> = ({ status, startDate, setStartDate, ready, onStatus }) => {
  const irpPortal = status.portals?.find((portal) => portal.kind === "IRP");
  const ewayPortal = status.portals?.find((portal) => portal.kind === "EWAY");
  const [irp, setIrp] = useState<Login>(stored(irpPortal));
  const [eway, setEway] = useState<Login>(stored(ewayPortal));
  const [same, setSame] = useState(!ewayPortal?.username);
  const [checks, setChecks] = useState<PortalCheck[]>([]);
  const [busy, setBusy] = useState(false);

  const test = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<PortalCheck[]>(`${INDIA_API}/account/test`);
      setChecks(Array.isArray(data) ? data.filter((check) => check.portal !== "EWAY" || ewayPortal?.available) : []);
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not test the connection")));
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    const changed = !!(irp.password || irp.clientSecret || eway.password || eway.clientSecret) || same === !!ewayPortal?.username;
    setBusy(true);
    setChecks([]);
    try {
      const { data } = await axios.post<IndiaStatus>(`${INDIA_API}/account`, {
        startDate,
        irp,
        // Empty: e-way bills use the e-invoice login
        eway: ewayPortal?.available ? (same ? stored() : eway) : null,
      });
      onStatus(data);
      setIrp(stored(data.portals?.find((portal) => portal.kind === "IRP")));
      setEway(stored(data.portals?.find((portal) => portal.kind === "EWAY")));
      ToasterService.success(ti("Connected to the portal"));
    } catch (err) {
      ToasterService.error(apiError(err, ti("Could not connect to the portal")));
      setBusy(false);
      return;
    }
    if (changed) await test();
    setBusy(false);
  };

  const fields = (portal: IndiaPortal | undefined, login: Login, set: (login: Login) => void) => {
    const keep = portal?.username && login.username === portal.username ? ti("Leave empty to keep it") : undefined;
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FloatingInput label={ti("API user name")} value={login.username} autoComplete="off" onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ ...login, username: e.target.value })} />
        <FloatingInput type="password" label={ti("Password")} value={login.password} autoComplete="new-password" example={keep}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ ...login, password: e.target.value })} />
        {portal?.clientNeeded && (
          <>
            <FloatingInput label={ti("Client ID")} value={login.clientId} autoComplete="off" onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ ...login, clientId: e.target.value })} />
            <FloatingInput type="password" label={ti("Client secret")} value={login.clientSecret} autoComplete="new-password" example={keep}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ ...login, clientSecret: e.target.value })} />
          </>
        )}
      </div>
    );
  };

  const title = "text-xs font-semibold uppercase tracking-wide text-slate-500";
  return (
    <div className="mt-4 space-y-4 border-t border-slate-100 pt-4 dark:border-gray-800">
      <p className="text-xs text-slate-500">{ti("Enter the API user made on the portal for this GSTIN, not a person's login. It is tried out before it is saved, and stored encrypted.")}</p>
      {irpPortal?.problem && <p className="text-xs text-rose-700">{ti(irpPortal.problem)}</p>}
      <div className="space-y-2">
        <div className={title}>{ti(PORTAL.IRP)}</div>
        {fields(irpPortal, irp, setIrp)}
      </div>
      <div className="space-y-2">
        <div className={title}>{ti(PORTAL.EWAY)}</div>
        {ewayPortal?.available ? (
          <>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-300">
              <input type="checkbox" className="accent-cyan-600" checked={same} onChange={(e) => setSame(e.target.checked)} />
              {ti("Use the same login for e-way bills")}
            </label>
            {!same && fields(ewayPortal, eway, setEway)}
          </>
        ) : <p className="text-xs text-amber-700">{ti("The e-way bill portal isn't set up on this server, so no e-way bills can be made.")}</p>}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-52">
          <FloatingInput type="date" label={ti("E-invoices from")} value={startDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setStartDate(e.target.value)} />
        </div>
        <button type="button" onClick={connect} disabled={busy || !ready || !startDate || !irp.username.trim() || (!same && !eway.username.trim())}
          className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
          {ti(status.connected ? "Save" : "Connect")}
        </button>
        {status.connected && (
          <button type="button" onClick={test} disabled={busy}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200">
            {ti("Test connection")}
          </button>
        )}
      </div>
      {checks.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {checks.map((check) => (
            <li key={check.portal} className="flex items-start gap-2">
              {check.ok ? <CheckCircleIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" /> : <XCircleIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-600" />}
              <span>
                <span className="font-medium text-slate-800 dark:text-gray-100">{ti(PORTAL[check.portal] ?? check.portal)}</span>
                <span className="text-slate-500"> — {check.ok ? ti("The login works") : check.message}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default IndiaPortalLogin;
