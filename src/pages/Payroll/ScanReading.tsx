// hr.id-reading: the number and dates on the scan of a passport, visa or ID are read by AI when HR asks, and filled in for
// HR to check and save. Reading saves nothing (payroll-service DocumentScanService); only those who verify documents see it.
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { RuleMark, pathWords } from "../../shortpaths/ShortPathDialog";
import { documentTypeLabel } from "./documentTypes";
import { ROW_ICON_BUTTON, SECONDARY_BUTTON } from "./hrmsUi";
import { SCAN_REASONS } from "./scanReasons";
import { DOCUMENTS_API as API, type ScanStatus, type StoredDocument } from "./useScanReading";

// Reading saves nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;

// Its own Arabic (the shared dictionary is edited by other work at the same time)
const td = pathWords({
  ...SCAN_REASONS,
  "Read from the scan": "قراءة من النسخة الممسوحة",
  "Reading…": "جارٍ القراءة…",
  "Fills in the number and dates. The scan is sent to Anthropic's Claude to be read, and it counts as one of your plan's AI uses.":
    "يملأ الرقم والتواريخ. تُرسل النسخة الممسوحة إلى Claude من Anthropic لقراءتها، وتُحسب استخدامًا واحدًا من استخدامات الذكاء الاصطناعي في خطتك.",
  "Filled in from the scan. Compare them with the scan before you save.": "مُلئت من النسخة الممسوحة. قارنها بالنسخة قبل الحفظ.",
  "Nothing was filled in.": "لم يُملأ شيء.",
  "Name on the scan: {name}": "الاسم في النسخة: {name}",
  "Change the type to {type}": "تغيير النوع إلى {type}",
  "The scan couldn't be read": "تعذّرت قراءة النسخة",
  "Details from the scan": "بيانات من النسخة",
  "Details of {type}": "بيانات {type}",
  "Document number": "رقم المستند",
  "Issue date": "تاريخ الإصدار",
  "Expiry date": "تاريخ الانتهاء",
  "Save": "حفظ",
  "Details saved": "حُفظت البيانات",
  "The details could not be saved": "تعذّر حفظ البيانات",
  "The expiry date is before the issue date": "تاريخ الانتهاء قبل تاريخ الإصدار",
});
// Worth saying where the button would be: an administrator, or next month, changes them. A company without AI sees nothing
const SAID = ["An administrator hasn't allowed AI to read employee documents", "This month's AI uses are all used"];

export interface ScanRead {
  number: string | null; issueDate: string | null; expiryDate: string | null; holderName: string | null;
  /** What the scan is, when it isn't the kind chosen: nothing is filled in then. */
  otherKind: string | null; notes: string[];
}

/** The button and what the reading said. employeeId and file: a scan not uploaded yet; documentId: one already uploaded. */
export function ReadFromScan({ status, kind, employeeId, file, documentId, disabled, onRead, onKind }: {
  status: ScanStatus | null; kind: string; employeeId?: number; file?: File | null; documentId?: number; disabled?: boolean;
  onRead: (read: ScanRead) => void; onKind?: (kind: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<ScanRead | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const here = useRef(true);
  const said = useRef<HTMLDivElement>(null);
  // The notes are easily missed below the visible part of the form
  useEffect(() => {
    if (read || failed) said.current?.scrollIntoView?.({ block: "nearest" });
  }, [read, failed]);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  if (!status || !status.kinds.includes(kind) || (!file && !documentId)) return null;
  if (!status.available) {
    return status.why && SAID.includes(status.why) ? <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">{td("Read from the scan")}: {td(status.why)}</p> : null;
  }

  const start = async () => {
    setBusy(true);
    setRead(null);
    setFailed(null);
    try {
      let answer: ScanRead;
      if (documentId) {
        answer = (await axios.post<ScanRead>(`${API}/scan/${documentId}`, null, QUIET)).data;
      } else {
        const form = new FormData();
        form.append("file", file as File);
        form.append("documentType", kind);
        answer = (await axios.post<ScanRead>(`${API}/scan/employee/${employeeId}`, form, QUIET)).data;
      }
      // Another file or type was chosen, or the form was closed, while it was read
      if (!here.current) return;
      setRead(answer);
      if (answer.number || answer.issueDate || answer.expiryDate) onRead(answer);
    } catch (err) {
      if (here.current) setFailed(td(apiError(err, "The scan couldn't be read")));
    } finally {
      if (here.current) setBusy(false);
    }
  };

  const filled = !!read && !!(read.number || read.issueDate || read.expiryDate);
  return (
    <div className="mt-3 rounded-lg border border-cyan-100 bg-cyan-50/60 p-3 text-start dark:border-cyan-900 dark:bg-cyan-950/20">
      <button type="button" className={SECONDARY_BUTTON} disabled={busy || disabled} onClick={() => void start()}>
        <SparklesIcon className={`h-4 w-4 text-cyan-600 dark:text-cyan-400 ${busy ? "animate-pulse" : ""}`} />{td(busy ? "Reading…" : "Read from the scan")}
      </button>
      <p className="mt-2 text-xs text-slate-600 dark:text-gray-400">
        {td("Fills in the number and dates. The scan is sent to Anthropic's Claude to be read, and it counts as one of your plan's AI uses.")}
      </p>
      <div ref={said} aria-live="polite">
        {failed && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{failed}</p>}
        {read && (
          <div className="mt-2 space-y-1 text-sm text-slate-700 dark:text-gray-200">
            <p>{td(filled ? "Filled in from the scan. Compare them with the scan before you save." : "Nothing was filled in.")}</p>
            {read.holderName && <p className="text-xs">{td("Name on the scan: {name}", { name: read.holderName })}</p>}
            {read.notes.length > 0 && (
              <ul className="list-disc space-y-0.5 ps-5 text-amber-800 dark:text-amber-300">
                {read.notes.map((note) => <li key={note}>{td(note)}</li>)}
              </ul>
            )}
            {read.otherKind && onKind && (
              <button type="button" className="text-xs font-semibold text-cyan-700 underline dark:text-cyan-400" onClick={() => onKind(read.otherKind as string)}>
                {td("Change the type to {type}", { type: documentTypeLabel(read.otherKind) })}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** The mark for whoever verifies the document: AI filled its details in, so nobody typed them. */
export const FromScanMark = ({ on }: { on?: boolean }) => (on ? <RuleMark label={td("Details from the scan")} /> : null);


interface SavedDetails { documentNumber?: string | null; issueDate?: string | null; expiryDate?: string | null; daysToExpiry?: number | null; detailsFromScan?: boolean }

/** A row's button, for a document {@link needsReading} says can be read. */
export const ScanRowButton = ({ onOpen }: { onOpen: () => void }) => (
  <button type="button" onClick={onOpen} className={ROW_ICON_BUTTON} title={td("Read from the scan")} aria-label={td("Read from the scan")}>
    <SparklesIcon className="h-4 w-4" />
  </button>
);

const INPUT = "mt-1 block w-full rounded-md border border-gray-300 bg-white p-2 text-gray-900 shadow-sm outline-none focus:border-cyan-500 focus:ring-cyan-500 dark:!border-transparent dark:bg-[#222222] dark:text-white";
const LABEL = "block text-sm font-medium text-gray-700 dark:text-gray-300";

/** The details of an uploaded document, filled in from its scan and saved by HR. Mounted while a document is open. */
export function ScanDetailsDialog({ status, doc, onClose, onSaved }: {
  status: ScanStatus | null; doc: StoredDocument; onClose: () => void; onSaved: (id: number, saved: SavedDetails) => void;
}) {
  const [number, setNumber] = useState(doc.documentNumber ?? "");
  const [issueDate, setIssueDate] = useState(doc.issueDate?.slice(0, 10) ?? "");
  const [expiryDate, setExpiryDate] = useState(doc.expiryDate?.slice(0, 10) ?? "");
  const [fromScan, setFromScan] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (issueDate && expiryDate && expiryDate < issueDate) {
      ToasterService.error(td("The expiry date is before the issue date"));
      return;
    }
    setSaving(true);
    try {
      const { data } = await axios.put<SavedDetails>(`${API}/${doc.id}/details`, { documentNumber: number.trim() || null, issueDate: issueDate || null, expiryDate: expiryDate || null, fromScan });
      onSaved(doc.id, data);
      ToasterService.success(td("Details saved"));
      onClose();
    } catch (err) {
      ToasterService.error(apiError(err, td("The details could not be saved")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PaginatedPopup
      isOpen
      title={td("Details of {type}", { type: documentTypeLabel(doc.documentType) })}
      onClose={onClose}
      onSubmit={(e) => { e.preventDefault(); void save(); }}
      submitLabel={td("Save")}
      submitting={saving}
      canSubmit={!!(number.trim() || issueDate || expiryDate)}
      maxWidthClassName="max-w-lg"
      fields={[
        <div key="read" className="md:col-span-2">
          <ReadFromScan status={status} kind={doc.documentType} documentId={doc.id} disabled={saving} onRead={(read) => {
            if (read.number) setNumber(read.number);
            if (read.issueDate) setIssueDate(read.issueDate);
            if (read.expiryDate) setExpiryDate(read.expiryDate);
            setFromScan(true);
          }} />
        </div>,
        <div key="number" className="md:col-span-2">
          <label className={LABEL} htmlFor="scan-number">{td("Document number")}</label>
          <input id="scan-number" className={INPUT} value={number} maxLength={50} onChange={(e) => setNumber(e.target.value)} />
        </div>,
        <div key="issue">
          <label className={LABEL} htmlFor="scan-issue">{td("Issue date")}</label>
          <input id="scan-issue" type="date" className={INPUT} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
        </div>,
        <div key="expiry">
          <label className={LABEL} htmlFor="scan-expiry">{td("Expiry date")}</label>
          <input id="scan-expiry" type="date" className={INPUT} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
        </div>,
      ]}
    />
  );
}
