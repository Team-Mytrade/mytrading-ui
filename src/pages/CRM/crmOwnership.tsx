import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AuthContext } from "../../context/AuthContext";
import { t } from "../../i18n/i18n";
import { useTeams } from "./crmTeams";

// Owners of leads and deals, and what CRM → Settings says each person may see (backlog 8.3.1)

export const CRM_SETTINGS_API = "/v1/api/crm/settings";

export interface CrmSettings {
  // The company limits sales people to their own leads and deals (plus unassigned ones)
  ownRecordsOnly: boolean;
  // This person is a CRM admin and may change the settings
  canChange: boolean;
  // This person sees everyone's leads and deals
  seesAll: boolean;
  // The company's lists (8.3.2): where leads come from, why leads and deals are lost
  leadSources: string[];
  lostReasons: string[];
  // Remind a lead's or open deal's owner after this many days without a task or interaction; 0 = never
  idleDays: number;
  // Each stage's default win probability (8.3.3); Won 100 and Lost 0 always
  stageProbabilities: Record<string, number>;
  // 8.4.16: a deal moving to Negotiation or Won for a customer over its credit limit or overdue beyond
  // creditOverdueDays: OFF, WARN or BLOCK
  creditRule: "OFF" | "WARN" | "BLOCK";
  creditOverdueDays: number;
  // 8.4.18: hold a deal's free stock while it is at Negotiation
  reserveOnNegotiation?: boolean;
  // 8.4.13: what each sales person should do in a week (CALL, MEETING, TASK; 0 = no target)
  activityTargets?: Record<string, number>;
  // 8.4.3: days before a document expires that its people are reminded (largest first; empty = never)
  documentAlertDays?: number[];
  // 8.4.10: reps also see their territories' records when people see only their own
  territoryVisibility?: boolean;
}

const DEFAULTS: CrmSettings = {
  ownRecordsOnly: false,
  canChange: false,
  seesAll: true,
  leadSources: ["Walk-in", "Phone", "Website", "Exhibition", "Referral", "WhatsApp", "Email", "Social media", "Marketplace", "Other"],
  lostReasons: ["Price", "Lost to competitor", "No budget", "No response", "Product not available", "Delivery time", "Other"],
  idleDays: 14,
  stageProbabilities: { PROSPECTING: 10, QUALIFIED: 25, NEGOTIATION: 60, WON: 100, LOST: 0 },
  creditRule: "WARN",
  creditOverdueDays: 30,
};

let cache: Promise<CrmSettings> | null = null;

/** The company's CRM settings as they apply to the signed-in person; loaded once per page load. */
export const loadCrmSettings = (): Promise<CrmSettings> => {
  if (!cache) {
    cache = axios
      .get<CrmSettings>(CRM_SETTINGS_API)
      .then((res) => ({ ...DEFAULTS, ...(res.data || {}) }))
      .catch(() => {
        cache = null; // try again next time
        return DEFAULTS;
      });
  }
  return cache;
};

/** After a change on CRM → Settings, every page reads the new values. */
export const rememberCrmSettings = (settings: CrmSettings) => {
  cache = Promise.resolve(settings);
};

export const useCrmSettings = () => {
  const [settings, setSettings] = useState<CrmSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    loadCrmSettings().then((value) => {
      if (active) {
        setSettings(value);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  return { settings, setSettings, loading };
};

/** The signed-in person's username (what owners and assignees are stored as). */
export const useMyUsername = (): string => {
  const { user } = useContext(AuthContext);
  return user?.username ?? "";
};

export const isMine = (person: string | null | undefined, me: string) =>
  !!person && !!me && person.toLowerCase() === me.toLowerCase();

export type OwnerView = "mine" | "team" | "all";
// As stored: "1" and "0" from before there were teams
const STORED: Record<OwnerView, string> = { mine: "1", team: "team", all: "0" };

/** Mine, my team's (for whoever manages one, 8.4.11) or all on a list, remembered on this browser. */
export const useOwnerView = (key: string) => {
  const storageKey = `crm.mineOnly.${key}`;
  const me = useMyUsername();
  const { mine: team } = useTeams();
  const [chosen, setChosen] = useState<OwnerView>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored === "1" ? "mine" : stored === "team" ? "team" : "all";
    } catch {
      return "all";
    }
  });
  const setView = (next: OwnerView) => {
    setChosen(next);
    try {
      localStorage.setItem(storageKey, STORED[next]);
    } catch {
      // storage unavailable: the choice lasts for this page only
    }
  };
  // No longer anyone's manager: the list must not stay empty
  const view: OwnerView = chosen === "team" && team.length === 0 ? "all" : chosen;
  const people = useMemo(() => new Set(team.map((p) => p.toLowerCase())), [team]);
  const shows = useCallback(
    (person?: string | null) => view === "all" || (view === "mine" ? isMine(person, me) : !!person && people.has(person.toLowerCase())),
    [view, me, people]
  );
  return { view, setView, shows, leadsTeam: team.length > 0 };
};

/** Mine / My team / All switch for a list's toolbar. */
export const MineAllToggle = ({
  owners: { view, setView, leadsTeam },
  mineLabel = "Mine",
}: {
  owners: ReturnType<typeof useOwnerView>;
  mineLabel?: string;
}) => {
  const option = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
      active ? "bg-cyan-600 text-white shadow-sm" : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10"
    }`;
  return (
    <div role="group" aria-label={t("Show")} className="inline-flex shrink-0 rounded-lg border border-gray-200 bg-white p-0.5 dark:border-gray-700 dark:bg-transparent">
      {([["mine", mineLabel], ...(leadsTeam ? [["team", "My team"]] : []), ["all", "All"]] as [OwnerView, string][]).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={option(view === value)}>
          {t(label)}
        </button>
      ))}
    </div>
  );
};

/** A line above a list when the company shows sales people only their own records. */
export const OwnRecordsNote = ({ settings }: { settings: CrmSettings }) => {
  const { mine } = useTeams();
  return settings.seesAll ? null : (
    <div className="mx-3 mb-4 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-sm text-cyan-900 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-100">
      {t(mine.length > 0
        ? settings.territoryVisibility
          ? "You see the leads and deals of your team, those of the territories you work and the unassigned ones. A CRM admin can change this in CRM → CRM Settings, Teams and Territories."
          : "You see the leads and deals of your team and the unassigned ones. A CRM admin can change this in CRM → CRM Settings and Teams."
        : settings.territoryVisibility
        ? "You see the leads and deals you own, those of the territories you work and the unassigned ones. A CRM admin can change this in CRM → CRM Settings and Territories."
        : "You see the leads and deals you own and the unassigned ones. A CRM admin can change this in CRM → CRM Settings.")}
    </div>
  );
};

/** The owner's name for a table cell. */
export const OwnerCell = ({ owner, ownerName }: { owner?: string | null; ownerName?: string | null }) =>
  owner ? (
    <span className="truncate text-sm text-gray-700 dark:text-gray-300" title={owner}>
      {ownerName || owner}
    </span>
  ) : (
    <span className="text-xs italic text-gray-400">{t("Unassigned")}</span>
  );
