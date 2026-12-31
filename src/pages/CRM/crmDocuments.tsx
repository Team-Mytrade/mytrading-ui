import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { DocumentTextIcon, PaperClipIcon, PencilSquareIcon, PlusIcon, TrashIcon, ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";
import { formatDate, todayIso } from "../../company/format";
import { ToasterService } from "../../Services/ToasterService";
import DynamicPopup from "../../components/common/Popup";
import { usePermissions } from "../../access/usePermissions";
import { useCheck } from "../../smartchecks/SmartCheckPanels";
import { apiError, fieldErrorOf } from "./crmShared";
import { AskDocumentButton, DocumentQuestion, canBeAsked, type QuestionStatus } from "./DocumentQuestion";

// Documents kept with leads, deals and customers (backlog 8.4.3 / F2): a trade licence, VAT certificate, contract…
// with its number, dates and (optionally) the file. Documents with an expiry date remind their people before it.

export const CRM_DOCUMENTS_API = "/v1/api/crm/documents";

export type DocumentOwnerType = "LEAD" | "DEAL" | "CUSTOMER";

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  TRADE_LICENCE: "Trade licence",
  COMMERCIAL_REGISTRATION: "Commercial registration (CR)",
  VAT_CERTIFICATE: "VAT certificate",
  CHAMBER_CERTIFICATE: "Chamber of commerce certificate",
  ID_DOCUMENT: "ID of the signatory",
  CONTRACT: "Contract",
  PURCHASE_ORDER: "Purchase order",
  BANK_GUARANTEE: "Bank guarantee",
  CREDIT_APPLICATION: "Credit application",
  OTHER: "Other",
};

export const documentTypeLabel = (type?: string | null) => t(DOCUMENT_TYPE_LABELS[type ?? ""] ?? type ?? "");

export interface CrmDocument {
  id: number;
  ownerType: DocumentOwnerType;
  ownerId: number;
  ownerName?: string | null;
  documentType: string;
  title?: string | null;
  documentNumber?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  notes?: string | null;
  fileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  hasFile: boolean;
  uploadedByName?: string | null;
  createdDate?: string | null;
}

/** Days from the company's today to the date (negative once it has passed). */
export const daysUntil = (date: string) =>
  Math.round((new Date(`${date.slice(0, 10)}T00:00:00`).getTime() - new Date(`${todayIso()}T00:00:00`).getTime()) / 86_400_000);

export function ExpiryChip({ expiryDate }: { expiryDate?: string | null }) {
  if (!expiryDate) return null;
  const left = daysUntil(expiryDate);
  const [tone, text] =
    left < 0
      ? ["bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300", t("Expired")]
      : left === 0
        ? ["bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200", t("Expires today")]
        : left <= 30
          ? ["bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200", t("Expires in {count} days", { count: String(left) })]
          : ["bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300", t("Valid")];
  return <span className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${tone}`}>{text}</span>;
}

/** Saves the document's file (fetched with the person's sign-in, so it isn't opened by a bare link). */
export async function downloadCrmDocument(doc: Pick<CrmDocument, "id" | "fileName">) {
  try {
    const res = await axios.get(`${CRM_DOCUMENTS_API}/${doc.id}/file`, { responseType: "blob" });
    const url = URL.createObjectURL(res.data as Blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = doc.fileName || "document";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (err) {
    ToasterService.error(apiError(err, "The file could not be downloaded"));
  }
}

const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx";
const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

interface Draft {
  id?: number;
  documentType: string;
  title: string;
  documentNumber: string;
  issueDate: string;
  expiryDate: string;
  notes: string;
  file: File | null;
}

const EMPTY: Draft = { documentType: "TRADE_LICENCE", title: "", documentNumber: "", issueDate: "", expiryDate: "", notes: "", file: null };

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};

/**
 * The record's documents with add, edit, new file and delete (by the person's CRM rights). variant "drawer" sits in
 * a row's details panel like its other sections; "plain" is for a page's own card.
 */
export function CrmDocuments({ ownerType, ownerId, variant = "plain" }: { ownerType: DocumentOwnerType; ownerId: number; variant?: "drawer" | "plain" }) {
  const { canCreate, canUpdate, canDelete } = usePermissions("CRM");
  const [docs, setDocs] = useState<CrmDocument[] | null | "failed">(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<CrmDocument | null>(null);
  const [asking, setAsking] = useState<number | null>(null);
  const fileFor = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(() => {
    axios
      .get<CrmDocument[]>(CRM_DOCUMENTS_API, { params: { ownerType, ownerId } })
      .then((res) => setDocs(Array.isArray(res.data) ? res.data : []))
      .catch(() => setDocs("failed"));
  }, [ownerType, ownerId]);

  useEffect(() => {
    setDocs(null);
    setDraft(null);
    load();
  }, [load]);

  // Questions about a document (smart check assistant.document-questions): only looked up when there is one to ask about
  const askable = canCreate && Array.isArray(docs) && docs.some(canBeAsked);
  const questions = useCheck<QuestionStatus>(askable ? `${CRM_DOCUMENTS_API}/questions/status` : null);
  const mayAsk = (doc: CrmDocument) => askable && !!questions?.on && canBeAsked(doc);

  const save = async () => {
    if (!draft) return;
    try {
      setSaving(true);
      if (draft.id) {
        await axios.put(`${CRM_DOCUMENTS_API}/${draft.id}`, {
          documentType: draft.documentType,
          title: draft.title || null,
          documentNumber: draft.documentNumber || null,
          issueDate: draft.issueDate || null,
          expiryDate: draft.expiryDate || null,
          notes: draft.notes || null,
        });
        ToasterService.success(t("Document saved"));
      } else {
        const form = new FormData();
        form.append("ownerType", ownerType);
        form.append("ownerId", String(ownerId));
        form.append("documentType", draft.documentType);
        (["title", "documentNumber", "issueDate", "expiryDate", "notes"] as const).forEach((k) => draft[k] && form.append(k, draft[k]));
        if (draft.file) form.append("file", draft.file);
        await axios.post(CRM_DOCUMENTS_API, form);
        ToasterService.success(t("Document added"));
      }
      setDraft(null);
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The document could not be saved"));
    } finally {
      setSaving(false);
    }
  };

  const replaceFile = async (file: File) => {
    const id = fileFor.current;
    if (!id) return;
    try {
      const form = new FormData();
      form.append("file", file);
      await axios.post(`${CRM_DOCUMENTS_API}/${id}/file`, form);
      ToasterService.success(t("New file uploaded"));
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The file could not be uploaded"));
    } finally {
      fileFor.current = null;
    }
  };

  const remove = async () => {
    const doc = deleting;
    setDeleting(null);
    if (!doc) return;
    try {
      await axios.delete(`${CRM_DOCUMENTS_API}/${doc.id}`);
      ToasterService.success(t("Document deleted"));
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The document could not be deleted"));
    }
  };

  const list = docs === null ? (
    <p className="py-3 text-xs text-slate-400">{t("Loading…")}</p>
  ) : docs === "failed" ? (
    <p className="py-3 text-xs text-slate-400">{t("The documents could not be loaded.")}</p>
  ) : docs.length === 0 && !draft ? (
    <p className="py-3 text-xs text-slate-500">{t("No documents yet. Keep the trade licence, VAT certificate or contract here, with its expiry date for a reminder.")}</p>
  ) : (
    <ul className="space-y-2">
      {docs.map((doc) => (
        <li key={doc.id} className="rounded-xl border border-slate-200 px-3 py-2.5 dark:border-[#333]" data-crm-document={doc.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-slate-800 dark:text-gray-100">
                {doc.title || documentTypeLabel(doc.documentType)}
                {doc.documentNumber ? <span className="font-normal text-slate-500"> · {doc.documentNumber}</span> : null}
              </p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {[doc.title ? documentTypeLabel(doc.documentType) : null,
                  doc.issueDate ? t("issued {date}", { date: formatDate(doc.issueDate) }) : null,
                  doc.expiryDate ? t("expires {date}", { date: formatDate(doc.expiryDate) }) : t("no expiry date")]
                  .filter(Boolean).join(" · ")}
              </p>
              {doc.hasFile ? (
                <button type="button" onClick={() => downloadCrmDocument(doc)}
                  className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-300">
                  <PaperClipIcon className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{doc.fileName}</span>
                </button>
              ) : (
                <p className="text-xs italic text-slate-400">{t("No file yet")}</p>
              )}
              {doc.notes && <p className="text-xs text-slate-600 dark:text-gray-300">{doc.notes}</p>}
              <p className="text-[11px] text-slate-400">
                {[doc.uploadedByName, doc.createdDate ? formatDate(doc.createdDate) : null].filter(Boolean).join(" · ")}
              </p>
            </div>
            <ExpiryChip expiryDate={doc.expiryDate} />
          </div>
          {(canUpdate || canDelete || mayAsk(doc)) && (
            <div className="mt-2 flex flex-wrap gap-3 text-xs">
              {mayAsk(doc) && <AskDocumentButton open={asking === doc.id} onClick={() => setAsking(asking === doc.id ? null : doc.id)} />}
              {canUpdate && (
                <button type="button" className="inline-flex items-center gap-1 text-slate-600 hover:text-cyan-700 dark:text-gray-300"
                  onClick={() => setDraft({ id: doc.id, documentType: doc.documentType, title: doc.title ?? "", documentNumber: doc.documentNumber ?? "",
                    issueDate: doc.issueDate ?? "", expiryDate: doc.expiryDate ?? "", notes: doc.notes ?? "", file: null })}>
                  <PencilSquareIcon className="h-3.5 w-3.5" /> {t("Edit")}
                </button>
              )}
              {canUpdate && (
                <button type="button" className="inline-flex items-center gap-1 text-slate-600 hover:text-cyan-700 dark:text-gray-300"
                  onClick={() => {
                    fileFor.current = doc.id;
                    fileInput.current?.click();
                  }}>
                  <ArrowUpTrayIcon className="h-3.5 w-3.5" /> {t(doc.hasFile ? "Upload a new file" : "Upload the file")}
                </button>
              )}
              {canDelete && (
                <button type="button" className="inline-flex items-center gap-1 text-slate-600 hover:text-rose-700 dark:text-gray-300" onClick={() => setDeleting(doc)}>
                  <TrashIcon className="h-3.5 w-3.5" /> {t("Delete")}
                </button>
              )}
            </div>
          )}
          {mayAsk(doc) && asking === doc.id && <DocumentQuestion key={`${doc.id}-${doc.fileName}-${doc.sizeBytes}`} doc={doc} message={questions?.message ?? null} />}
        </li>
      ))}
    </ul>
  );

  const form = draft && (
    <div className="space-y-3 rounded-xl border border-cyan-200 bg-cyan-50/40 p-3 dark:border-cyan-900 dark:bg-cyan-950/20" data-crm-document-form>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>{t("Kind of document")} *</span>
          <select className={INPUT} value={draft.documentType} onChange={(e) => setDraft({ ...draft, documentType: e.target.value })}>
            {Object.keys(DOCUMENT_TYPE_LABELS).map((type) => <option key={type} value={type}>{documentTypeLabel(type)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Number")}</span>
          <input className={INPUT} maxLength={100} value={draft.documentNumber} onChange={(e) => setDraft({ ...draft, documentNumber: e.target.value })}
            placeholder={t("e.g. the licence or TRN number")} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Issue date")}</span>
          <input type="date" className={INPUT} max={todayIso()} value={draft.issueDate} onChange={(e) => setDraft({ ...draft, issueDate: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Expiry date")}</span>
          <input type="date" className={INPUT} min={draft.issueDate || undefined} value={draft.expiryDate} onChange={(e) => setDraft({ ...draft, expiryDate: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Title")}</span>
          <input className={INPUT} maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder={t("Optional: instead of the kind")} />
        </label>
        {!draft.id && (
          <label className="block">
            <span className={LABEL}>{t("File")}</span>
            <input type="file" accept={ACCEPT} onChange={(e) => setDraft({ ...draft, file: e.target.files?.[0] ?? null })}
              className="block w-full text-xs text-slate-600 file:me-2 file:rounded-md file:border-0 file:bg-cyan-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white dark:text-gray-300" />
            <span className="mt-0.5 block text-[11px] text-slate-400">{t("PDF, picture, Word or Excel, up to 10 MB")}</span>
          </label>
        )}
        <label className="block sm:col-span-2">
          <span className={LABEL}>{t("Notes")}</span>
          <input className={INPUT} maxLength={500} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setDraft(null)} className="h-8 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50">
          {t("Cancel")}
        </button>
        <button type="button" disabled={saving} onClick={save}
          className="h-8 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-60">
          {saving ? t("Saving…") : t(draft.id ? "Save" : "Add document")}
        </button>
      </div>
    </div>
  );

  const addButton = canCreate && !draft && (
    <button type="button" onClick={() => setDraft({ ...EMPTY })}
      className="inline-flex items-center gap-1 rounded-lg border border-cyan-300 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-100">
      <PlusIcon className="h-3.5 w-3.5" /> {t("Add document")}
    </button>
  );

  const body = (
    <div className="space-y-3">
      {form}
      {list}
      <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) replaceFile(file);
        }} />
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete the document?")}
        subText={deleting ? t('"{name}" and its file will be deleted. This cannot be undone.', {
          name: deleting.title || documentTypeLabel(deleting.documentType) }) : ""}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </div>
  );

  if (variant === "drawer") {
    return (
      <section className="record-detail-dashboard__section" aria-labelledby={`crm-documents-${ownerType}-${ownerId}`} data-crm-documents>
        <div className="record-detail-dashboard__section-heading">
          <div>
            <p>{t("Licences, certificates, contracts")}</p>
            <h3 id={`crm-documents-${ownerType}-${ownerId}`}>{t("Documents")}</h3>
          </div>
          {addButton}
        </div>
        <div className="px-1 pb-2">{body}</div>
      </section>
    );
  }
  return (
    <div className="space-y-3" data-crm-documents>
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <DocumentTextIcon className="h-4 w-4" /> {t("Licences, certificates, contracts")}
        </p>
        {addButton}
      </div>
      {body}
    </div>
  );
}
