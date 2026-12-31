import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { fieldErrorOf } from "./crmShared";
import { documentTypeLabel } from "./crmDocuments";

// Compliance-aware onboarding (backlog 8.5.10): what a lead needs before it becomes a customer — the buyer details the
// company's e-invoices need, and the documents (trade licence, VAT certificate…) the company asks of business buyers.

const RULES_API = "/v1/api/crm/onboarding-rules";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white";

export interface BuyerProblem { field: string; message: string; blocking: boolean }
export interface BuyerResult { sellerCountry: string | null; scheme: string | null; business: boolean; problems: BuyerProblem[] }
export interface OnboardingCheck {
  buyerData: "OFF" | "WARN" | "REQUIRE";
  buyer: BuyerResult | null;
  buyerUnavailable: boolean;
  business: boolean;
  requiredDocuments: string[];
  documents: string[];
  canConvert: boolean;
}
interface Rules { buyerData: string; requiredDocuments: string[]; canChange: boolean; documentTypes: string[] }

const SCHEMES: Record<string, string> = { ZATCA: "ZATCA e-invoices", PINT_AE: "UAE e-invoices", IRN: "GST e-invoices (IRN)" };
const MODES: Record<string, string> = {
  OFF: "Don't check",
  WARN: "Show what is missing",
  REQUIRE: "Don't convert until complete",
};

/** The check, asked again (after a short pause) whenever what it is asked about changes. */
export function useDebouncedCheck<T>(url: string | null, body: unknown, enabled = true): { result: T | null; loading: boolean } {
  const [result, setResult] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const key = JSON.stringify(body);
  const seq = useRef(0);
  useEffect(() => {
    if (!url || !enabled) {
      setResult(null);
      return;
    }
    const mine = ++seq.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      axios.post<T>(url, body)
        .then((res) => mine === seq.current && setResult(res.data))
        .catch(() => mine === seq.current && setResult(null))
        .finally(() => mine === seq.current && setLoading(false));
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key, enabled]);
  return { result, loading };
}

/** What the buyer lacks for e-invoices: blocking lines in red, warnings in amber; nothing when all is there. */
export function BuyerCheckList({ buyer, strict }: { buyer: BuyerResult | null; strict?: boolean }) {
  if (!buyer || !buyer.scheme || buyer.problems.length === 0) {
    return buyer?.scheme ? (
      <p data-buyer-ok className="text-xs text-emerald-700 dark:text-emerald-400">{t("Ready for {scheme}", { scheme: t(SCHEMES[buyer.scheme] ?? buyer.scheme) })}</p>
    ) : null;
  }
  return (
    <div data-buyer-check>
      <p className="text-xs font-semibold text-slate-600 dark:text-gray-300">{t("For {scheme}", { scheme: t(SCHEMES[buyer.scheme] ?? buyer.scheme) })}</p>
      <ul className="mt-1 space-y-0.5">
        {buyer.problems.map((p) => (
          <li key={p.field + p.message} className={`text-xs ${p.blocking ? (strict ? "text-rose-600" : "text-amber-700 dark:text-amber-400") : "text-slate-500 dark:text-gray-400"}`}>
            • {t(p.message)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The panel in the Convert dialog. */
export function OnboardingCheckPanel({ check, loading }: { check: OnboardingCheck | null; loading: boolean }) {
  if (!check) return loading ? <p className="text-xs text-slate-500">{t("Checking…")}</p> : null;
  const strict = check.buyerData === "REQUIRE";
  const nothing = check.documents.length === 0 && (!check.buyer || check.buyer.problems.length === 0) && !check.buyerUnavailable;
  if (nothing && !check.buyer?.scheme) return null;
  return (
    <div data-onboarding-check className={`space-y-2 rounded-lg border p-3 ${check.canConvert ? "border-gray-200 dark:border-gray-700" : "border-rose-200 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/20"}`}>
      <BuyerCheckList buyer={check.buyer} strict={strict} />
      {check.buyerUnavailable && <p className="text-xs text-amber-700 dark:text-amber-400">{t("The e-invoice details could not be checked just now.")}</p>}
      {check.documents.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Documents the company asks for")}</p>
          <ul className="mt-1 space-y-0.5">
            {check.documents.map((d) => <li key={d} className="text-xs text-rose-600">• {t(d)}</li>)}
          </ul>
          <p className="mt-1 text-xs text-slate-500">{t("Add them on the lead's Documents tab, then convert.")}</p>
        </div>
      )}
      {!check.canConvert && check.documents.length === 0 && (
        <p className="text-xs font-medium text-rose-600">{t("The company asks for these to be complete before converting.")}</p>
      )}
      {check.canConvert && check.buyer && check.buyer.problems.some((p) => p.blocking) && (
        <p className="text-xs text-slate-500">{t("You can convert now and complete them on the customer later.")}</p>
      )}
    </div>
  );
}

/** CRM Settings → Onboarding: how strict converting is. CRM admins. */
export default function CrmOnboarding() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [mode, setMode] = useState("WARN");
  const [docs, setDocs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const show = (r: Rules) => {
    setRules(r);
    setMode(r.buyerData);
    setDocs(r.requiredDocuments);
  };
  useEffect(() => {
    let live = true;
    axios.get<Rules>(RULES_API).then((res) => live && res.data && Array.isArray(res.data.documentTypes) && show(res.data)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!rules) return null;

  const changed = mode !== rules.buyerData || docs.join() !== rules.requiredDocuments.join();
  const toggle = (type: string) => setDocs((d) => (d.includes(type) ? d.filter((x) => x !== type) : rules.documentTypes.filter((x) => x === type || d.includes(x))));
  const save = async () => {
    try {
      setBusy(true);
      const res = await axios.put<Rules>(RULES_API, { buyerData: mode, requiredDocuments: docs });
      show(res.data);
      ToasterService.success(t("Onboarding rules saved"));
    } catch (err) {
      const message = apiError(err, "The setting could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-onboarding-rules className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Onboarding")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("What a lead needs before it becomes a customer: the buyer details your e-invoices need, and the documents you ask of business buyers.")}
      </p>
      <div className="mt-4 space-y-4">
        <label className="block">
          <span className={LABEL}>{t("E-invoice buyer details")}</span>
          <select className={`w-72 ${INPUT}`} value={mode} disabled={busy} onChange={(e) => setMode(e.target.value)} data-mode>
            {Object.entries(MODES).map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
          </select>
        </label>
        <div>
          <span className={LABEL}>{t("Documents a business buyer must have, not expired")}</span>
          <div className="flex flex-wrap gap-2">
            {rules.documentTypes.map((type) => (
              <label key={type} className={`flex h-8 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs ${docs.includes(type) ? "border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-gray-200 text-gray-700 dark:border-gray-700 dark:text-gray-200"}`}>
                <input type="checkbox" className="h-3.5 w-3.5" checked={docs.includes(type)} disabled={busy} onChange={() => toggle(type)} />
                {documentTypeLabel(type)}
              </label>
            ))}
          </div>
        </div>
        <button type="button" disabled={busy || !changed} onClick={save}
          className="h-9 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
          {t(busy ? "Saving…" : "Save")}
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {t("A business buyer is one with a tax number, or of type wholesale, distributor, corporate or government. Consumers are never asked for documents. The checks follow your company's country: Saudi Arabia, the UAE and India for now.")}
      </p>
    </section>
  );
}
