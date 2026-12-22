import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { t } from "../i18n/i18n";
import { AccessInfo, hasPermission } from "../access/access";

// Consent and opt-out (backlog 8.5.1), kept by the notification service by address: what an email address or phone
// number agreed to on each channel. It checks them before every message; these are the screens' view of it.

export const CONSENTS_API = "/v1/api/eventnotify/consents";

export type ConsentChannel = "EMAIL" | "SMS" | "WHATSAPP" | "CALL";
export type ConsentChoice = "NONE" | "GIVEN" | "REFUSED" | "BLOCKED";

export interface ConsentAddress {
  channel: ConsentChannel;
  address: string;
}

export interface ConsentState {
  channel: ConsentChannel;
  // As asked for, and as it is kept; null when it can't be one (a local number, and the company's country isn't known)
  given: string;
  address: string | null;
  marketing: "GIVEN" | "REFUSED" | null;
  blocked: boolean;
  // They opted out themselves: undoing it needs a note
  ownChoice: boolean;
  source: string | null;
  note: string | null;
  at: string | null;
  // null: their own doing
  by: string | null;
}

export interface ConsentRow extends Omit<ConsentState, "given" | "address"> {
  address: string;
  name: string | null;
}

export interface ConsentEntry {
  at: string;
  marketingBefore: "GIVEN" | "REFUSED" | null;
  marketing: "GIVEN" | "REFUSED" | null;
  blockedBefore: boolean;
  blocked: boolean;
  byPerson: boolean;
  // Asked for, but kept as it was
  notApplied: boolean;
  source: string | null;
  note: string | null;
  notice: string | null;
  by: string | null;
}

export interface ConsentListing {
  rows: ConsentRow[];
  total: number;
  page: number;
  size: number;
  counts: { channel: ConsentChannel; given: number; refused: number; blocked: number }[];
}

export interface RepliesSetup {
  channel: "WHATSAPP" | "SMS";
  on: boolean;
  path: string | null;
  // Also the verify token Meta asks for
  key: string | null;
  problem: "NOT_SET_UP" | "NO_APP_SECRET" | null;
}

export const CHANNELS: ConsentChannel[] = ["EMAIL", "SMS", "WHATSAPP", "CALL"];
export const PHONE_CHANNELS: ConsentChannel[] = ["SMS", "WHATSAPP", "CALL"];
export const CHANNEL_LABELS: Record<ConsentChannel, string> = { EMAIL: "Email", SMS: "SMS", WHATSAPP: "WhatsApp", CALL: "Calls" };
export const CHOICES: ConsentChoice[] = ["NONE", "GIVEN", "REFUSED", "BLOCKED"];
export const CHOICE_LABELS: Record<ConsentChoice, string> = {
  NONE: "Not asked",
  GIVEN: "Agreed to news and offers",
  REFUSED: "No news and offers",
  BLOCKED: "Nothing at all",
};
// Where someone of the company learnt it from
export const STAFF_SOURCES = ["IN_PERSON", "PHONE", "EMAIL", "MESSAGE", "PAPER", "WEBSITE", "IMPORT", "OTHER"];
const SOURCE_LABELS: Record<string, string> = {
  IN_PERSON: "In person",
  PHONE: "On the phone",
  EMAIL: "By email",
  MESSAGE: "By message",
  PAPER: "On paper",
  WEBSITE: "On our website",
  IMPORT: "From a list",
  OTHER: "Another way",
  OPT_OUT_PAGE: "On their own page",
  ONE_CLICK: "Unsubscribe button",
  STOP_REPLY: "Reply to a message",
  WHATSAPP_SETTINGS: "In WhatsApp",
  WEBSITE_FORM: "Website form",
  ERASURE: "Asked to be erased",
};
export const sourceLabel = (source: string | null | undefined) => (source ? t(SOURCE_LABELS[source] ?? source) : "");

export const choiceOf = (state: Pick<ConsentState, "marketing" | "blocked">): ConsentChoice => (state.blocked ? "BLOCKED" : state.marketing ?? "NONE");

/** What to send to make an address's consent this one. */
export const changeTo = (choice: ConsentChoice) => (choice === "BLOCKED" ? { marketing: null, blocked: true } : { marketing: choice, blocked: false });

const STRICTNESS: Record<ConsentChoice, number> = { NONE: 0, GIVEN: 0, REFUSED: 1, BLOCKED: 2 };
/** Whether the change gives back something they had opted out of. */
export const isLooser = (from: ConsentChoice, to: ConsentChoice) => STRICTNESS[to] < STRICTNESS[from];

/** The addresses of a person, each with the channels it is reached on, without repeats. */
export const addressesOf = (emails: (string | null | undefined)[], phones: (string | null | undefined)[]): ConsentAddress[] => {
  const distinct = (list: (string | null | undefined)[]) => [...new Set(list.map((x) => (x ?? "").trim()).filter(Boolean))];
  return [
    ...distinct(emails).map((address) => ({ channel: "EMAIL" as const, address })),
    ...distinct(phones).flatMap((address) => PHONE_CHANNELS.map((channel) => ({ channel, address }))),
  ];
};

export const canSeeConsent = (access: AccessInfo) =>
  ["CRM:VIEW", "SALES:VIEW", "INVOICE:VIEW", "USERS:ADMIN"].some((right) => hasPermission(access, right));
export const canChangeConsent = (access: AccessInfo) => ["CRM:UPDATE", "USERS:ADMIN"].some((right) => hasPermission(access, right));

const AT_ONCE = 400;

export const lookupConsent = async (addresses: ConsentAddress[]): Promise<ConsentState[]> => {
  const parts: ConsentAddress[][] = [];
  for (let i = 0; i < addresses.length; i += AT_ONCE) parts.push(addresses.slice(i, i + AT_ONCE));
  const answers = await Promise.all(parts.map((part) => axios.post<ConsentState[]>(`${CONSENTS_API}/lookup`, { addresses: part }, { quiet: true } as object)));
  return answers.flatMap((a) => a.data ?? []);
};

/**
 * Whether an address asked for nothing at all on a channel, for marks beside call and write links. Nothing is marked
 * until it is known, and nothing when it can't be read: the service refuses the message itself anyway.
 */
export const useBlocked = (addresses: ConsentAddress[], allowed: boolean) => {
  const key = useMemo(() => JSON.stringify(addresses.map((a) => [a.channel, a.address])), [addresses]);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  useEffect(() => {
    const asked = (JSON.parse(key) as [ConsentChannel, string][]).map(([channel, address]) => ({ channel, address }));
    if (!allowed || asked.length === 0) {
      setBlocked(new Set());
      return undefined;
    }
    let live = true;
    lookupConsent(asked)
      .then((states) => live && setBlocked(new Set(states.filter((s) => s.blocked).map((s) => `${s.channel} ${s.given}`))))
      .catch(() => live && setBlocked(new Set()));
    return () => {
      live = false;
    };
  }, [key, allowed]);
  return (channel: ConsentChannel, address: string | null | undefined) => !!address && blocked.has(`${channel} ${address.trim()}`);
};
