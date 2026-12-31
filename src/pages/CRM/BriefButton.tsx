import { useContext, useEffect, useState } from "react";
import { useHref, useNavigate } from "react-router-dom";
import axios, { AxiosRequestConfig } from "axios";
import { ClipboardList } from "lucide-react";
import { getSelectedTenant, hasPermission } from "../../access/access";
import { PHONE_PLAIN } from "../../components/phone/PhoneUi";
import { AuthContext } from "../../context/AuthContext";
import { t } from "../../i18n/i18n";
import type { BriefKind } from "./briefText";

// Opens the meeting brief (smart check crm.meeting-brief) of a customer, lead or deal. No button while the check is off.

const FRESH_MS = 5 * 60 * 1000;
// Asked once for a whole list of deals, and again after a while or for another company
let asked: { key: string; at: number; on: Promise<boolean> } | null = null;

export function useBriefOn(): boolean {
  const { access } = useContext(AuthContext);
  const [on, setOn] = useState(false);
  const may = hasPermission(access, "CRM:VIEW");
  const key = String((access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "");
  useEffect(() => {
    if (!may) {
      setOn(false);
      return undefined;
    }
    let live = true;
    if (!asked || asked.key !== key || Date.now() - asked.at > FRESH_MS) {
      const mine = { key, at: Date.now(), on: axios.get<{ on: boolean }>("/v1/api/crm/brief", { quiet: true } as AxiosRequestConfig).then((res) => !!res.data?.on) };
      // Not known: no button now, and it is asked again next time
      mine.on.catch(() => { if (asked === mine) asked = null; });
      asked = mine;
    }
    asked.on.then((is) => live && setOn(is), () => live && setOn(false));
    return () => { live = false; };
  }, [may, key]);
  return on;
}

/** round, wide: for the phone pages, in a row and across a card. newTab: from a form, so what is typed isn't lost. */
export function BriefButton({ kind, id, variant = "button", newTab = false }: { kind: BriefKind; id: number; variant?: "button" | "icon" | "round" | "wide"; newTab?: boolean }) {
  const on = useBriefOn();
  const navigate = useNavigate();
  const root = useHref("/");
  if (!on) return null;
  const path = `/crm-brief/${kind}/${id}`;
  const open = () => {
    if (newTab) window.open(`${root.replace(/\/$/, "")}${path}`, "_blank", "noopener");
    else navigate(path);
  };
  const title = t("What to know before a call or visit");
  if (variant === "round" || variant === "wide") {
    return (
      <button type="button" data-brief-button onClick={open} title={title} aria-label={variant === "round" ? t("Brief") : undefined}
        className={variant === "wide" ? PHONE_PLAIN : "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300"}>
        <ClipboardList className="h-5 w-5" />{variant === "wide" && t("Brief")}
      </button>
    );
  }
  return variant === "icon" ? (
    <button type="button" data-brief-button onClick={(e) => { e.stopPropagation(); open(); }} title={t("Brief")} aria-label={t("Brief")}
      className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-cyan-50 hover:text-cyan-600">
      <ClipboardList className="h-4 w-4" />
    </button>
  ) : (
    <button type="button" data-brief-button onClick={open} title={title}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
      <ClipboardList className="h-3.5 w-3.5 text-cyan-600" />{t("Brief")}
    </button>
  );
}
