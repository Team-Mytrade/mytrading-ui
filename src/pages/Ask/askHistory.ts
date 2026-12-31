import { readStored, writeStored } from "../../offline/sendOnce";
import type { AnsweredTurn } from "./answerParts";

/**
 * Ask MyTrade's chats, kept in this browser only (the server keeps no answers), each for 7 days after its last question.
 * One list per person and company, so nobody else signing in here is shown them. Signing out keeps them.
 */
export interface Chat { id: string; turns: AnsweredTurn[] }

const PREFIX = "mytrade-ask-history:";
export const KEEP_DAYS = 7;
const KEEP_MS = KEEP_DAYS * 24 * 60 * 60 * 1000;
const MOST_CHATS = 100;

const keyOf = (owner: string) => PREFIX + owner;
export const lastAt = (chat: Chat): string => chat.turns[chat.turns.length - 1].at;

const kept = (value: unknown): Chat[] => (Array.isArray(value) ? (value as Chat[]) : [])
  .filter((c) => c && typeof c.id === "string" && Array.isArray(c.turns) && c.turns.length > 0 && Date.now() - Date.parse(lastAt(c)) < KEEP_MS)
  .sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
  .slice(0, MOST_CHATS);

/** The newest first. owner null: nothing is kept (a support tab, nobody signed in). */
export const readChats = (owner: string | null): Chat[] => (owner ? kept(readStored(keyOf(owner))) : []);

const save = (owner: string, chats: Chat[]): Chat[] => {
  let list = kept(chats);
  // The browser's space is full: the oldest chats go first
  while (!writeStored(keyOf(owner), list.length ? list : null) && list.length) list = list.slice(0, Math.floor(list.length / 2));
  return list;
};

/** Read again before writing: another tab may have added a chat. */
export const addTurn = (owner: string | null, chatId: string, turn: AnsweredTurn): Chat[] => {
  if (!owner) return [];
  const chats = readChats(owner);
  const chat = chats.find((c) => c.id === chatId);
  return save(owner, chat ? chats.map((c) => (c === chat ? { ...c, turns: [...c.turns, turn] } : c)) : [...chats, { id: chatId, turns: [turn] }]);
};
export const removeChat = (owner: string | null, chatId: string): Chat[] => (owner ? save(owner, readChats(owner).filter((c) => c.id !== chatId)) : []);
export const clearChats = (owner: string | null): Chat[] => (owner ? save(owner, []) : []);

/** At start-up, for everyone who has used this browser: what is older than 7 days goes even if they never come back. */
export const dropOldChats = (): void => {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => !!k?.startsWith(PREFIX));
    keys.forEach((key) => save(key.slice(PREFIX.length), kept(readStored(key))));
  } catch {
    // No storage in this browser: nothing is kept either
  }
};
