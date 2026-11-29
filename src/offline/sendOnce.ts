import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";

/**
 * Saving from a phone (backlog 9.1.3 steps 3 and 4). The answer can be lost after the server saved, so each document
 * carries a reference of its own: sent again with it, the server gives back the one it has instead of saving a second
 * (SalesOrderService.create, PaymentReceiptServiceImpl.recordPayment, StockCountService.post). What was sent stays on the device until an answer
 * comes, also when the app is closed, and can only be sent again as it was.
 */
export interface Sent<B> {
  reference: string;
  body: B;
}

export const newReference = (): string =>
  // randomUUID needs https; the fallback is as unlikely to repeat
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export const readStored = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") as T | null;
  } catch {
    return null;
  }
};
/** False when the device wouldn't keep it. */
export const writeStored = (key: string, value: unknown): boolean => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const refusal = (error: unknown, again: boolean): boolean => {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status == null || status === 408 || status === 429 || status >= 500) return false;
  // Sent again while the first was still being saved
  return !(again && status === 409);
};

export function useSendOnce<B, R>(key: string, send: (body: B & { clientReference: string }) => Promise<R>) {
  // Something is stored: it was sent and no answer came
  const [unsure, setUnsure] = useState<Sent<B> | null>(() => readStored<Sent<B>>(key));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The screen moved on to another document (another warehouse's count)
  useEffect(() => {
    setUnsure(readStored<Sent<B>>(key));
    setProblem(null);
  }, [key]);

  const go = useCallback(async (sent: Sent<B>, again: boolean): Promise<R | null> => {
    setBusy(true);
    setProblem(null);
    // Before it leaves, so closing the app now doesn't lose it
    writeStored(key, sent);
    try {
      const result = await send({ ...sent.body, clientReference: sent.reference });
      writeStored(key, null);
      setUnsure(null);
      return result;
    } catch (error) {
      if (refusal(error, again)) {
        writeStored(key, null);
        setUnsure(null);
        setProblem(apiError(error, t("It couldn't be saved.")));
      } else {
        setUnsure(sent);
        setProblem(axios.isAxiosError(error) && error.response ? apiError(error, "") || null : null);
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, [key, send]);

  return {
    busy,
    problem,
    unsure,
    submit: (body: B) => go({ reference: newReference(), body }, false),
    retry: () => (unsure ? go(unsure, true) : Promise.resolve(null)),
    /** The user has looked: it isn't there (or is, and is done with). */
    forget: () => {
      writeStored(key, null);
      setUnsure(null);
      setProblem(null);
    },
  };
}
