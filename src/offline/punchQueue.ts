import { useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";
import { itemsUnder, noAnswer, readPack, removeItem, savePack, setItem } from "./store";

/**
 * Punches taken without signal (backlog 10.16 LEAD-14 step 1). The phone keeps each with the time it was taken, where and
 * a photo, and sends it as soon as there is a connection. Each has its own reference: sent again after a lost answer, the
 * server gives back the punch it kept (OfflinePunchService). The server records it at the time taken, or keeps it for
 * the manager to check when it can't be trusted as it stands: it is never lost. A refused one stays until it is
 * discarded here.
 */

export type PunchKind = "IN" | "OUT";

export interface PunchBody {
  punchType: PunchKind;
  attendanceMode: string;
  /** When it was taken, with the phone's offset; the server turns it into the company's time. */
  takenAt: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  /** A JPEG data URL, at most 300 KB. */
  photo: string | null;
  deviceId: string | null;
}
export interface QueuedPunch {
  reference: string;
  owner: string;
  at: number;
  body: PunchBody;
  /** Step 2: a supervisor's punch for one of the crew (none: the person's own). */
  crew?: { employeeId: number; name: string } | null;
  tries: number;
  refused: string | null;
}
/** What the server answered (OfflinePunchService.PunchView). */
export interface SentPunch {
  id: number;
  clientReference: string;
  punchType: PunchKind;
  takenAt: string;
  receivedAt: string;
  attendanceDate: string | null;
  status: "APPLIED" | "TO_CHECK" | "ACCEPTED" | "REFUSED";
  reasons: string[];
  hasPhoto: boolean;
  message: string;
  employeeId?: number;
  employeeName?: string | null;
  distanceMeters?: number | null;
  punchedBy?: string | null;
  checkedBy?: string | null;
  checkNote?: string | null;
}

/** Step 2: who a supervisor may punch for, downloaded so it works without signal. */
export interface CrewMember { id: number; code?: string | null; name: string; designation?: string | null }
const CREW_PACK = "crew";
export const fetchCrew = async (): Promise<CrewMember[]> => {
  const { data } = await axios.get<CrewMember[]>("/v1/api/attendance/offline-punches/crew");
  return Array.isArray(data) ? data : [];
};
export const readCrewPack = (owner: string) => readPack<CrewMember[]>(owner, CREW_PACK);
export const saveCrewPack = (owner: string, crew: CrewMember[]) => savePack(owner, CREW_PACK, crew);

const PUNCHES = "/v1/api/attendance/offline-punches";
const keyOf = (owner: string, reference: string) => `outbox:${owner}:punch:${reference}`;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const queuedPunches = async (owner: string): Promise<QueuedPunch[]> => {
  try {
    return (await itemsUnder<QueuedPunch>(`outbox:${owner}:punch:`)).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

/** Rejects when the device wouldn't keep it. */
export const queuePunch = async (entry: Omit<QueuedPunch, "tries" | "refused" | "crew"> & { crew?: QueuedPunch["crew"] }): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: 0, refused: null } satisfies QueuedPunch);
  changed();
};

export const discardPunch = async (entry: QueuedPunch): Promise<void> => {
  await removeItem(keyOf(entry.owner, entry.reference));
  changed();
};

export const retryPunch = async (entry: QueuedPunch): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: null });
  changed();
};

const sendOne = async (entry: QueuedPunch): Promise<SentPunch | "waiting" | "refused"> => {
  try {
    const punch = { ...entry.body, clientReference: entry.reference };
    const { data } = entry.crew
      ? await axios.post<SentPunch>(`${PUNCHES}/crew`, { employeeId: entry.crew.employeeId, punch }, { quiet: true } as object)
      : await axios.post<SentPunch>(PUNCHES, punch, { quiet: true } as object);
    await removeItem(keyOf(entry.owner, entry.reference));
    changed();
    return data;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (noAnswer(error) || status === 401 || status === 408 || status === 429 || status === 500 || status === 503) {
      await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: entry.tries + 1 });
      changed();
      return "waiting";
    }
    await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: apiError(error, t("It couldn't be saved.")) });
    changed();
    return "refused";
  }
};

let sending: Promise<SentPunch[]> | null = null;
/** Sends what's waiting, oldest first (punches must arrive in the order taken); stops at the first without an answer. */
export const sendQueuedPunches = (owner: string): Promise<SentPunch[]> => {
  const work = async () => {
    const sent: SentPunch[] = [];
    for (const entry of await queuedPunches(owner)) {
      if (entry.refused) continue;
      const result = await sendOne(entry);
      if (result === "waiting") break;
      if (result !== "refused") sent.push(result);
    }
    return sent;
  };
  sending ??= (navigator.locks
    ? navigator.locks.request("mytrade-outbox-punches", { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve([] as SentPunch[])))
    : work()).finally(() => {
    sending = null;
  });
  return sending;
};

export const useQueuedPunches = (owner: string | null): QueuedPunch[] => {
  const [entries, setEntries] = useState<QueuedPunch[]>([]);
  useEffect(() => {
    if (!owner) {
      setEntries([]);
      return;
    }
    let live = true;
    const load = () => void queuedPunches(owner).then((list) => live && setEntries(list));
    load();
    listeners.add(load);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      listeners.delete(load);
      window.removeEventListener("focus", load);
    };
  }, [owner]);
  return entries;
};

export const fetchMyOfflinePunches = async (): Promise<SentPunch[]> => {
  const { data } = await axios.get<SentPunch[]>(`${PUNCHES}/mine`, { quiet: true } as object);
  return Array.isArray(data) ? data : [];
};

const MAX_PHOTO = 300 * 1024;
/** A photo from the camera, made small enough to keep and send (longest side 720 px, JPEG, at most 300 KB). */
export const shrinkPhoto = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let side = 720;
      for (let attempt = 0; attempt < 6; attempt++) {
        const scale = Math.min(1, side / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL("image/jpeg", attempt < 3 ? 0.7 - attempt * 0.1 : 0.5);
        if ((data.length * 3) / 4 <= MAX_PHOTO) return resolve(data);
        side = Math.round(side * 0.8);
      }
      reject(new Error(t("The photo is too large")));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t("The photo could not be read")));
    };
    img.src = url;
  });
