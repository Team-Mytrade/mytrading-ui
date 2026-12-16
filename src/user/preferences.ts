// The signed-in user's own settings (user-service /v1/api/user/preferences/me): language, time zone, date and time
// format, theme and notification emails. Each one left empty follows the company's regional settings; the theme
// then stays as this browser has it. Loaded with the company profile when a page layout opens.
import axios, { AxiosRequestConfig } from "axios";
import { setPersonalRegional } from "../company/format";
import { applyThemePreference } from "../context/themePreference";
import { clearLanguageChoice, Language, setLanguage } from "../i18n/i18n";

const API = "/v1/api/user/preferences/me";

/**
 * The time zone choice "Use my device's time zone": times follow the zone this browser is set to. It is kept in this
 * browser for the signed-in user (another device has its own zone); the service keeps "company default" for them, so
 * what the server decides by a person's zone (Staff WhatsApp quiet hours) uses the company's.
 */
export const DEVICE_TIME_ZONE = "device";
const deviceKey = (who: string) => `mytrade.deviceTimeZone.${who}`;

/** The zone this browser is set to (Asia/Kolkata…). */
export const deviceTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

const followsDevice = (who: string | null): boolean => {
  if (!who) return false;
  try {
    return localStorage.getItem(deviceKey(who)) === "1";
  } catch {
    return false;
  }
};

const setFollowsDevice = (who: string | null, on: boolean) => {
  if (!who) return;
  try {
    if (on) localStorage.setItem(deviceKey(who), "1");
    else localStorage.removeItem(deviceKey(who));
  } catch {
    // Storage blocked: the choice lasts until the page is reloaded
  }
};

// What the service stores: the device choice is kept here, so it gets "company default"
const forServer = (preferences: UserPreferences): UserPreferences =>
  preferences.timeZone === DEVICE_TIME_ZONE ? { ...preferences, timeZone: null } : preferences;

export interface UserPreferences {
  language: Language | null;
  timeZone: string | null;
  dateFormat: string | null;
  timeFormat: "12h" | "24h" | null;
  theme: "light" | "dark" | null;
  emailNotifications: boolean | null;
  // SMS and WhatsApp alerts (when the company has them on); null = yes
  textNotifications?: boolean | null;
  // What "company default" means for each (read only)
  company?: { language: string; timeZone: string; dateFormat: string; timeFormat: string } | null;
}

export const NO_PREFERENCES: UserPreferences = {
  language: null, timeZone: null, dateFormat: null, timeFormat: null, theme: null, emailNotifications: null,
  textNotifications: null,
};

let current: UserPreferences | null = null;
let loadedFor: string | null = null;
let loading: Promise<UserPreferences | null> | null = null;

// Who is signed in (the token's subject), so another user on the same browser gets their own settings
const signedInAs = (): string | null => {
  try {
    const token = localStorage.getItem("accessToken");
    const payload = token?.split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "=")));
    return json.sub ?? json.userId ?? null;
  } catch {
    return null;
  }
};

/** Shows the settings: dates and times, language and theme follow them. */
const apply = (preferences: UserPreferences) => {
  current = preferences;
  const zone = preferences.timeZone === DEVICE_TIME_ZONE ? deviceTimeZone() : preferences.timeZone;
  setPersonalRegional({ timeZone: zone ?? undefined, dateFormat: preferences.dateFormat ?? undefined,
    timeFormat: preferences.timeFormat ?? undefined });
  if (preferences.language) setLanguage(preferences.language);
  else clearLanguageChoice();
  applyThemePreference(preferences.theme);
};

/** The user's settings, fetched once per signed-in user; null when they can't be read (company settings apply). */
export const loadPreferences = (): Promise<UserPreferences | null> => {
  const who = signedInAs();
  if (!who) return Promise.resolve(null);
  if (loadedFor === who && current) return Promise.resolve(current);
  if (loading && loadedFor === who) return loading;
  loadedFor = who;
  loading = axios.get<UserPreferences>(API)
    .then((r) => {
      const loaded = { ...NO_PREFERENCES, ...r.data };
      // A zone chosen on the server (another device) wins over this browser's device choice, and ends it
      if (loaded.timeZone) setFollowsDevice(who, false);
      apply(!loaded.timeZone && followsDevice(who) ? { ...loaded, timeZone: DEVICE_TIME_ZONE } : loaded);
      return current;
    })
    .catch(() => null)
    .finally(() => {
      loading = null;
    });
  return loading;
};

export const savePreferences = (preferences: UserPreferences): Promise<UserPreferences> =>
  axios.put<UserPreferences>(API, forServer(preferences)).then((r) => {
    loadedFor = signedInAs();
    const device = preferences.timeZone === DEVICE_TIME_ZONE;
    setFollowsDevice(loadedFor, device);
    const saved = { ...NO_PREFERENCES, ...r.data };
    apply(device ? { ...saved, timeZone: DEVICE_TIME_ZONE } : saved);
    return current as UserPreferences;
  });

/** Signed out: the company's settings apply again. */
export const forgetPreferences = () => {
  current = null;
  loadedFor = null;
  setPersonalRegional(null);
};

// The header's language and theme buttons keep their choice in the user's settings (quietly: no toast)
const remember = (change: Partial<UserPreferences>) => {
  if (!signedInAs()) return;
  const base = current ?? NO_PREFERENCES;
  const next = { ...base, ...change };
  current = next;
  axios.put(API, forServer(next), { quiet: true } as AxiosRequestConfig).catch(() => undefined);
};

export const rememberLanguage = (language: Language) => remember({ language });
export const rememberTheme = (theme: "light" | "dark") => remember({ theme });
