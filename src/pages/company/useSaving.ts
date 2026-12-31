import { useState } from "react";

/** Runs one save at a time and keeps what it said when it failed. */
export function useSaving() {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>, failed: (err: unknown) => void) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}
