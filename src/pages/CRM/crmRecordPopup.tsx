import { useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";
import { CrmDocuments } from "./crmDocuments";
import { CrmNotes } from "./crmNotes";
import { DealStageHistory } from "./dealStageHistory";

// What a bell alert about a lead's or deal's note (8.4.5) or document (8.4.3) opens: /leads?show=12&tab=notes. The edit
// form has neither, and people who may only look can't open it.

type Tab = "notes" | "documents" | "history";

const LABELS: Record<Tab, string> = { notes: "Notes", documents: "Documents", history: "Stage history" };

/** Shown while the address names a record (?show=12&tab=notes); closing takes that out of the address again. */
export function CrmRecordPopup({ ownerType, nameOf }: { ownerType: "LEAD" | "DEAL"; nameOf: (id: number) => string | undefined }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const id = Number(params.get("show"));
  if (!Number.isInteger(id) || id <= 0) return null;
  // A new record or tab in the address starts the popup afresh
  return <Popup key={`${id}-${params.get("tab")}`} ownerType={ownerType} id={id} name={nameOf(id)} first={params.get("tab")} />;
}

function Popup({ ownerType, id, name, first }: { ownerType: "LEAD" | "DEAL"; id: number; name?: string; first: string | null }) {
  const location = useLocation();
  const navigate = useNavigate();
  const tabs: Tab[] = ownerType === "DEAL" ? ["notes", "documents", "history"] : ["notes", "documents"];
  const [tab, setTab] = useState<Tab>(tabs.includes(first as Tab) ? (first as Tab) : "notes");
  const close = () => {
    const params = new URLSearchParams(location.search);
    params.delete("show");
    params.delete("tab");
    navigate({ search: params.toString() }, { replace: true });
  };

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="crm-record-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <div className="min-w-0">
            <p className="text-xs text-gray-500">{t(ownerType === "DEAL" ? "Deal" : "Lead")}</p>
            <h3 id="crm-record-title" className="truncate text-base font-semibold text-gray-900 dark:text-gray-100">{name ?? `#${id}`}</h3>
          </div>
          <button type="button" onClick={close} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}>
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <div role="tablist" className="flex gap-1 border-b border-gray-100 px-3 pt-2 dark:border-gray-800">
          {tabs.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold ${
                tab === key ? "border-cyan-600 text-cyan-700 dark:text-cyan-300" : "border-transparent text-slate-500 hover:text-slate-800 dark:text-gray-400"}`}>
              {t(LABELS[key])}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === "notes" && <CrmNotes ownerType={ownerType} ownerId={id} />}
          {tab === "documents" && <CrmDocuments ownerType={ownerType} ownerId={id} />}
          {tab === "history" && <DealStageHistory dealId={id} />}
        </div>
      </div>
    </div>,
    document.body
  );
}
