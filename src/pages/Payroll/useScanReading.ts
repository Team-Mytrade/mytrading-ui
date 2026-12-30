// Whether scans of employee documents can be read by AI (hr.id-reading), for the buttons in ScanReading.tsx
import { useEffect, useState } from "react";
import axios from "axios";

export const DOCUMENTS_API = "/v1/api/payroll/empdocuments";

/** why: the reason nothing can be read right now. kinds: the documents that may be read. */
export interface ScanStatus { available: boolean; why: string | null; kinds: string[] }

/** Null until known, and for those who may not verify documents. */
export function useScanReading(canApprove: boolean): ScanStatus | null {
  const [status, setStatus] = useState<ScanStatus | null>(null);
  useEffect(() => {
    if (!canApprove) return undefined;
    let here = true;
    // Without an answer the button isn't shown; typing works as always
    axios.get<ScanStatus>(`${DOCUMENTS_API}/scan/status`).then(({ data }) => { if (here) setStatus(data); }).catch(() => undefined);
    return () => { here = false; };
  }, [canApprove]);
  return canApprove ? status : null;
}

/** A document already uploaded. */
export interface StoredDocument {
  id: number; documentType: string; documentNumber?: string | null; issueDate?: string | null; expiryDate?: string | null; hasFile?: boolean;
}

/** An uploaded scan whose number or expiry date nobody entered, of a kind that can be read now. */
export const needsReading = (status: ScanStatus | null, doc: StoredDocument) =>
  !!status?.available && doc.hasFile !== false && status.kinds.includes(doc.documentType) && !(doc.documentNumber && doc.expiryDate);

/** Tells the reading of one file from the next: the component's key, so an answer for the old file is dropped. */
export const scanKey = (kind: string, file?: File | null) => `${kind}|${file ? `${file.name}|${file.size}|${file.lastModified}` : ""}`;
