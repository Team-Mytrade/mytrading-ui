import { useEffect, useState } from "react";
import { Notice, Sheet } from "../../components/phone/PhoneUi";
import { ClaimStatus, STATUS, openFile, problem, say } from "./claimsShared";

/** finance: a claim that waits is "To decide" for them, "With finance" for the employee. */
export const ClaimChip = ({ status, finance }: { status: ClaimStatus; finance?: boolean }) => (
  <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[status].tone}`}>{say(finance && status === "SUBMITTED" ? "To decide" : STATUS[status].label)}</span>
);

/** One receipt, as it was photographed or scanned. */
export const ReceiptSheet = ({ api, claimId, fileId, name, onClose }: { api: string; claimId: number; fileId: number; name?: string; onClose: () => void }) => {
  const [file, setFile] = useState<{ url: string; pdf: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let gone = false;
    openFile(api, claimId, fileId)
      .then((opened) => {
        if (gone) return URL.revokeObjectURL(opened.url);
        url = opened.url;
        setFile(opened);
      })
      .catch((e) => !gone && setError(problem(e, "The receipt could not be opened")));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, claimId, fileId]);
  return (
    <Sheet title={name || say("Receipt")} onClose={onClose}>
      {error && <Notice tone="red">{error}</Notice>}
      {!file && !error && <div className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-gray-800" />}
      {file && (file.pdf
        ? <iframe title={name || say("Receipt")} src={file.url} className="h-[70vh] w-full rounded-xl border border-slate-200 dark:border-gray-700" />
        : <img src={file.url} alt={name || say("Receipt")} className="mx-auto max-h-[70vh] rounded-xl" />)}
    </Sheet>
  );
};
