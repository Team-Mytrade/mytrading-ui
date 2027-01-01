// Settings → Document Templates: a company designs the page its documents print on (background, header, footer,
// content area, watermark), keeps drafts, then finalizes it. Quotations, proformas, invoices, credit notes, purchase
// orders, RFQs and delivery challans are then printed, downloaded and sent on the finalized template.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Copy, Eye, FileText, Grid2x2, RotateCcw, Save, Star, Trash2, Undo2 } from "lucide-react";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ConfirmDialog from "../../../components/common/ConfirmDialog";
import { ADD_BUTTON_COLORS } from "../../../components/common/AddButton";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { useCompany } from "../../../company/companyApi";
import { formatDateTime } from "../../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, TOOL_BUTTON } from "../../Payroll/hrmsUi";
import { t } from "../../../i18n/i18n";
import {
  DOCUMENT_LABELS, DOCUMENT_TYPES, contentArea, contentAreaProblems, defaultDesign, designAssets, parseDesign,
  type DocumentType, type TemplateDesign,
} from "../../../documents/templateDesign";
import { pictureForPdf, templateApi, type Letterhead, type TemplateDetail, type TemplateList, type TemplateSummary } from "../../../documents/templateApi";
import { blobToDataUrl, fitPicture, loadDesignImages, renderLetterheadPage } from "../../../documents/letterheadCanvas";
import { sampleDocumentPdf } from "../../../documents/sampleDocument";
import TemplateDesignForm from "./TemplateDesignForm";
import TemplatePreview from "./TemplatePreview";
import LoadProblem from "../../../components/common/LoadProblem";

type Busy = "" | "create" | "save" | "finalize" | "sample" | "use" | "copy" | "delete" | "discard";
type Confirm =
  | { kind: "finalize"; message: string }
  | { kind: "delete" }
  | { kind: "discard" }
  | { kind: "switch"; to: number | "new" };

/** "name: Another template is called …" from user-service: the message without the field. */
const problemText = (err: unknown, fallback: string) => {
  const raw = String(errorText(err, fallback));
  const field = /^[a-zA-Z]+: (.+)$/s.exec(raw);
  return t(field ? field[1] : raw);
};

const STATUS: Record<TemplateSummary["status"], { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300" },
  FINAL: { label: "Final", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  CHANGED: { label: "Changes not finalized", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
};

const StatusChip = ({ summary }: { summary: TemplateSummary }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS[summary.status].tone}`}>
    {t(STATUS[summary.status].label)}
    {summary.finalVersion > 0 && summary.status !== "DRAFT" ? ` · v${summary.finalVersion}` : ""}
  </span>
);

const usedFor = (s: TemplateSummary) => {
  const parts = s.documentTypes.map((type) => t(DOCUMENT_LABELS[type] ?? type));
  if (s.defaultTemplate) parts.push(t(parts.length ? "every other document" : "every document"));
  return parts.length ? `${t("Used for")}: ${parts.join(", ")}` : t("Not used for documents yet");
};

export default function DocumentTemplatesPage() {
  const { company, logo } = useCompany();
  const brand = company?.brandColor || "#0891B2";
  const [list, setList] = useState<TemplateList | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<TemplateDetail | null>(null);
  const [design, setDesign] = useState<TemplateDesign | null>(null);
  const [name, setName] = useState("");
  const [images, setImages] = useState<Map<number, HTMLImageElement>>(new Map());
  const [busy, setBusy] = useState<Busy>("");
  const [guides, setGuides] = useState(true);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [useTypes, setUseTypes] = useState<DocumentType[]>([]);
  const [useDefault, setUseDefault] = useState(false);

  const editable = list?.editable ?? false;
  const summary = detail?.summary ?? null;
  const savedJson = useMemo(() => (detail ? JSON.stringify(parseDesign(detail.draftDesign, brand)) : ""), [detail, brand]);
  const dirty = !!design && !!summary && (JSON.stringify(design) !== savedJson || name.trim() !== summary.name);

  const showDetail = useCallback((d: TemplateDetail) => {
    setDetail(d);
    setDesign(parseDesign(d.draftDesign, brand));
    setName(d.summary.name);
    setUseTypes(d.summary.documentTypes);
    setUseDefault(d.summary.defaultTemplate);
  }, [brand]);

  const reloadList = useCallback(async (select?: number | null) => {
    try {
      const fresh = await templateApi.list();
      setList(fresh);
      setLoadError("");
      const next = select !== undefined ? select : fresh.templates[0]?.id ?? null;
      setSelectedId(next !== null && fresh.templates.some((x) => x.id === next) ? next : fresh.templates[0]?.id ?? null);
      return fresh;
    } catch (err) {
      setLoadError(problemText(err, "The document templates could not be loaded."));
      return null;
    }
  }, []);

  useEffect(() => {
    reloadList();
    const onTenant = () => reloadList(null);
    window.addEventListener("app-tenant-changed", onTenant);
    return () => window.removeEventListener("app-tenant-changed", onTenant);
  }, [reloadList]);

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      setDesign(null);
      return;
    }
    let live = true;
    templateApi.get(selectedId)
      .then((d) => live && showDetail(d))
      .catch((err) => live && ToasterService.error(problemText(err, "The template could not be opened.")));
    return () => {
      live = false;
    };
  }, [selectedId, showDetail]);

  // The pictures the design uses, for the preview (the key changes when a design first arrives, too)
  const assetKey = design ? `design:${designAssets(design).join(",")}` : "";
  useEffect(() => {
    if (!design) return;
    let live = true;
    loadDesignImages(design, logo).then((loaded) => live && setImages(loaded));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey, logo]);

  // Leaving the page with changes not saved
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const inputs = useMemo(() => (design ? { design, company, logo, images } : null), [design, company, logo, images]);

  /* ------------------------------------------------------------------ actions */

  const create = async () => {
    setBusy("create");
    try {
      const names = new Set((list?.templates ?? []).map((x) => x.name.toLowerCase()));
      let newName = t("Company letterhead");
      for (let n = 2; names.has(newName.toLowerCase()); n += 1) newName = `${t("Company letterhead")} ${n}`;
      const created = await templateApi.create(newName, JSON.stringify(defaultDesign(brand)));
      await reloadList(created.summary.id);
      ToasterService.success(t("Template created. Design it, then finalize it."));
    } catch (err) {
      ToasterService.error(problemText(err, "The template could not be created."));
    } finally {
      setBusy("");
    }
  };

  const select = (to: number | "new") => {
    if (to === selectedId) return;
    if (dirty) {
      setConfirm({ kind: "switch", to });
      return;
    }
    if (to === "new") create();
    else setSelectedId(to);
  };

  const upload = async (picked: File): Promise<number | null> => {
    if (!summary) return null;
    if (!picked.type.startsWith("image/") || picked.type === "image/svg+xml") {
      ToasterService.error(t("Choose a picture: PNG, JPEG, WebP, GIF or BMP."));
      return null;
    }
    // Large scans and photos are made smaller here, so they fit what a template keeps (2 MB)
    const fitted = await fitPicture(picked);
    if (!fitted) {
      ToasterService.error(t("The picture could not be read. Save it as PNG or JPEG and try again."));
      return null;
    }
    try {
      const id = (await templateApi.uploadAsset(summary.id, fitted.file)).id;
      if (fitted.changed) ToasterService.success(t("The picture was made smaller to fit (up to 2 MB). Check it in the preview."));
      return id;
    } catch (err) {
      ToasterService.error(problemText(err, "The picture could not be uploaded."));
      return null;
    }
  };

  const save = async () => {
    if (!summary || !design) return;
    if (!name.trim()) {
      ToasterService.error(t("Enter a name for the template"));
      return;
    }
    setBusy("save");
    try {
      const saved = await templateApi.save(summary.id, {
        name: name.trim() !== summary.name ? name.trim() : undefined,
        design: JSON.stringify(design),
      });
      showDetail(saved);
      await reloadList(summary.id);
      ToasterService.success(t(saved.summary.status === "CHANGED"
        ? "Draft saved. Documents keep printing on the finalized version until you finalize again."
        : "Draft saved."));
    } catch (err) {
      ToasterService.error(problemText(err, "The draft could not be saved."));
    } finally {
      setBusy("");
    }
  };

  const askFinalize = () => {
    if (!summary || !design) return;
    const problems = contentAreaProblems(design);
    if (problems.length) {
      ToasterService.error(t(problems[0]));
      return;
    }
    if (!name.trim()) {
      ToasterService.error(t("Enter a name for the template"));
      return;
    }
    const inUse = summary.documentTypes.length > 0 || summary.defaultTemplate;
    setConfirm({
      kind: "finalize",
      message: inUse
        ? "Documents printed from now on use this design. Documents already sent stay as they were."
        : "The finalized design is what documents print on. You can still change the draft later and finalize again.",
    });
  };

  const finalize = async () => {
    if (!summary || !design) return;
    setBusy("finalize");
    try {
      if (name.trim() !== summary.name) await templateApi.save(summary.id, { name: name.trim() });
      // The page is drawn here, at print resolution, with the company's details filled in
      const pictures = await loadDesignImages(design, logo);
      if (designAssets(design).some((id) => !pictures.has(id))) {
        throw new Error(t("A picture in the design could not be loaded. Upload it again."));
      }
      const page = await renderLetterheadPage({ design, company, logo, images: pictures });
      await templateApi.finalize(summary.id, JSON.stringify(design), contentArea(design), page);
      // The company's first finalized template: every document prints on it until other choices are made
      const fresh = await templateApi.list();
      const anyInUse = fresh.templates.some((x) => x.documentTypes.length > 0 || x.defaultTemplate);
      if (!anyInUse) {
        await templateApi.use(summary.id, [], true);
        ToasterService.success(t("Template finalized. Every document now prints on it."));
      } else {
        ToasterService.success(t("Template finalized."));
      }
      await reloadList(summary.id);
      showDetail(await templateApi.get(summary.id));
    } catch (err) {
      ToasterService.error(problemText(err, "The template could not be finalized."));
    } finally {
      setBusy("");
    }
  };

  const sample = async () => {
    if (!design) return;
    setBusy("sample");
    try {
      const pictures = await loadDesignImages(design, logo);
      const page = await renderLetterheadPage({ design, company, logo, images: pictures });
      const signatureId = design.quotation.layout === "letter" ? design.quotation.signature.assetId : null;
      const letterhead: Letterhead = {
        documentType: "QUOTATION",
        templateId: summary?.id ?? 0,
        name,
        // A draft is never cached as a version
        version: -Date.now(),
        area: contentArea(design),
        image: await blobToDataUrl(page),
        format: "JPEG",
        design,
        signature: signatureId ? await templateApi.assetUrl(signatureId).then(pictureForPdf).catch(() => null) : null,
      };
      const blob = await sampleDocumentPdf(letterhead, company);
      const url = URL.createObjectURL(blob);
      if (!window.open(url, "_blank")) {
        const link = document.createElement("a");
        link.href = url;
        link.download = "template-sample.pdf";
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      ToasterService.error(problemText(err, "The sample document could not be made."));
    } finally {
      setBusy("");
    }
  };

  const copy = async () => {
    if (!summary) return;
    setBusy("copy");
    try {
      const copied = await templateApi.copy(summary.id);
      await reloadList(copied.summary.id);
      ToasterService.success(t("Copy made. Change it and finalize it to use it."));
    } catch (err) {
      ToasterService.error(problemText(err, "The template could not be copied."));
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!summary) return;
    setBusy("delete");
    try {
      await templateApi.remove(summary.id);
      setDetail(null);
      setDesign(null);
      await reloadList();
      ToasterService.success(t("Template deleted."));
    } catch (err) {
      ToasterService.error(problemText(err, "The template could not be deleted."));
    } finally {
      setBusy("");
    }
  };

  const discard = async () => {
    if (!summary) return;
    setBusy("discard");
    try {
      showDetail(await templateApi.discard(summary.id));
      await reloadList(summary.id);
      ToasterService.success(t("The draft is back to the finalized design."));
    } catch (err) {
      ToasterService.error(problemText(err, "The draft could not be reset."));
    } finally {
      setBusy("");
    }
  };

  const saveUse = async () => {
    if (!summary) return;
    setBusy("use");
    try {
      setList(await templateApi.use(summary.id, useTypes, useDefault));
      showDetail(await templateApi.get(summary.id));
      ToasterService.success(t("Saved. These documents now print on this template."));
    } catch (err) {
      ToasterService.error(problemText(err, "The choice could not be saved."));
    } finally {
      setBusy("");
    }
  };

  const onConfirm = () => {
    const current = confirm;
    setConfirm(null);
    if (!current) return;
    if (current.kind === "finalize") finalize();
    else if (current.kind === "delete") remove();
    else if (current.kind === "discard") discard();
    else if (current.kind === "switch") {
      if (current.to === "new") create();
      else setSelectedId(current.to);
    }
  };

  /* ------------------------------------------------------------------ view */

  const others = (type: DocumentType) => list?.templates.find((x) => x.id !== summary?.id && x.documentTypes.includes(type));
  const otherDefault = list?.templates.find((x) => x.id !== summary?.id && x.defaultTemplate);
  const useChanged = !!summary && (useDefault !== summary.defaultTemplate
    || useTypes.length !== summary.documentTypes.length || useTypes.some((x) => !summary.documentTypes.includes(x)));
  const working = busy !== "";

  return (
    <>
      <PageMeta title={t("Document Templates")} description="The page quotations, invoices and other documents print on" />
      <PageBreadcrumb
        pageTitle="Document Templates"
        showAddButton={editable}
        addButtonLabel="New template"
        onAddClick={() => select("new")}
      />

      <div className={PAGE_BODY}>
        {loadError ? (
          <LoadProblem message={loadError} onRetry={() => reloadList()} size="page" card />
        ) : !list ? (
          <div className={`${CARD} p-6 text-sm text-slate-400`}>{t("Loading...")}</div>
        ) : list.templates.length === 0 ? (
          <div className={`${CARD} mx-auto max-w-2xl p-8 text-center`}>
            <FileText className="mx-auto h-10 w-10 text-cyan-600" />
            <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">{t("Print documents on your own letterhead")}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-gray-300">
              {t("Design the page once: background, header, footer and the area documents print in. Finalize it, and quotations, invoices, purchase orders and the other documents are printed, downloaded and sent on it.")}
            </p>
            {editable && (
              <button type="button" className={`${TOOL_BUTTON} ${ADD_BUTTON_COLORS} mt-5 h-9 px-4 text-sm`} disabled={working} onClick={create}>
                {t(busy === "create" ? "Creating..." : "Create the first template")}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[250px_minmax(0,1fr)]">
            {/* Templates */}
            <aside className="space-y-3">
              <div className={`${CARD} p-2`}>
                {list.templates.map((x) => (
                  <button key={x.id} type="button" onClick={() => select(x.id)}
                    className={`mb-1 w-full rounded-lg px-3 py-2 text-left last:mb-0 ${x.id === selectedId
                      ? "bg-[rgb(var(--brand-50,224_247_250))] ring-1 ring-[rgb(var(--brand-300,77_208_225))] dark:bg-cyan-950/40"
                      : "hover:bg-slate-50 dark:hover:bg-[#222222]"}`}>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {x.defaultTemplate && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label={t("Default")} />}
                      <span className="truncate">{x.name}</span>
                    </span>
                    <span className="mt-1 block"><StatusChip summary={x} /></span>
                    <span className="mt-1 block text-[11px] leading-snug text-slate-500 dark:text-gray-400">{usedFor(x)}</span>
                  </button>
                ))}
              </div>
              <p className="px-1 text-[11px] leading-relaxed text-slate-500 dark:text-gray-400">
                {t("Documents print on the finalized version. Drafts can be changed freely; finalize again to update documents.")}
              </p>
            </aside>

            {/* Editor */}
            {!summary || !design || !inputs ? (
              <div className={`${CARD} p-6 text-sm text-slate-400`}>{t("Loading...")}</div>
            ) : (
              <div className="min-w-0 space-y-4">
                <div className={`${CARD} flex flex-wrap items-center gap-2 p-3`}>
                  <input
                    className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white"
                    value={name} maxLength={80} disabled={!editable} aria-label={t("Template name")}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <StatusChip summary={summary} />
                  {dirty && <span className="text-[11px] font-medium text-amber-600">{t("Unsaved changes")}</span>}
                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button type="button" className={TOOL_BUTTON} disabled={working} onClick={sample} title={t("A sample quotation on this design, as a PDF")}>
                      <Eye className="h-3.5 w-3.5" />
                      {t(busy === "sample" ? "Making..." : "Preview a document")}
                    </button>
                    {editable && dirty && (
                      <button type="button" className={TOOL_BUTTON} disabled={working} onClick={() => detail && showDetail(detail)}>
                        <Undo2 className="h-3.5 w-3.5" />
                        {t("Undo changes")}
                      </button>
                    )}
                    {editable && !dirty && summary.status === "CHANGED" && (
                      <button type="button" className={TOOL_BUTTON} disabled={working} onClick={() => setConfirm({ kind: "discard" })}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t("Back to finalized")}
                      </button>
                    )}
                    {editable && (
                      <>
                        <button type="button" className={TOOL_BUTTON} disabled={working || !dirty} onClick={save}>
                          <Save className="h-3.5 w-3.5" />
                          {t(busy === "save" ? "Saving..." : "Save draft")}
                        </button>
                        <button type="button" className={`${TOOL_BUTTON} ${ADD_BUTTON_COLORS}`} disabled={working || (!dirty && summary.status === "FINAL")} onClick={askFinalize}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t(busy === "finalize" ? "Finalizing..." : "Finalize")}
                        </button>
                        <button type="button" className={TOOL_BUTTON} disabled={working} onClick={copy} title={t("Make a copy")} aria-label={t("Make a copy")}>
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" className={`${TOOL_BUTTON} !text-red-600 dark:!text-red-400`} disabled={working} onClick={() => setConfirm({ kind: "delete" })} title={t("Delete")} aria-label={t("Delete")}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                  {summary.finalVersion > 0 && (
                    <p className="w-full text-[11px] text-slate-500 dark:text-gray-400">
                      {t("Version {v} finalized {when} by {who}.", {
                        v: summary.finalVersion,
                        when: formatDateTime(summary.finalizedAt),
                        who: summary.finalizedBy || "-",
                      })}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,420px)]">
                  <TemplateDesignForm
                    design={design}
                    onChange={(change) => setDesign((prev) => (prev ? change(structuredClone(prev)) : prev))}
                    onUpload={upload}
                    hasLogo={!!logo}
                    disabled={!editable || working}
                  />

                  <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
                    <section className={`${CARD} p-3`}>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className={CARD_TITLE}>{t("Page preview")}</h3>
                        <button type="button" className={TOOL_BUTTON} onClick={() => setGuides((g) => !g)} aria-pressed={guides}>
                          <Grid2x2 className="h-3.5 w-3.5" />
                          {t(guides ? "Hide content area" : "Show content area")}
                        </button>
                      </div>
                      <TemplatePreview inputs={inputs} showGuides={guides} />
                    </section>

                    <section className={`${CARD} p-4`}>
                      <h3 className={`${CARD_TITLE} mb-1`}>{t("Use for")}</h3>
                      {summary.finalVersion === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-gray-400">{t("Finalize the template first; then choose the documents that print on it.")}</p>
                      ) : (
                        <div className="space-y-2">
                          {DOCUMENT_TYPES.map((type) => {
                            const other = others(type);
                            return (
                              <label key={type} className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
                                <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-cyan-600" disabled={!editable || working}
                                  checked={useTypes.includes(type)}
                                  onChange={(e) => setUseTypes((prev) => (e.target.checked ? [...prev, type] : prev.filter((x) => x !== type)))} />
                                <span>
                                  {t(DOCUMENT_LABELS[type])}
                                  {other && !useTypes.includes(type) && <span className="block text-[11px] text-slate-500">{t("Now on {name}", { name: other.name })}</span>}
                                  {other && useTypes.includes(type) && <span className="block text-[11px] text-amber-600">{t("Moves here from {name}", { name: other.name })}</span>}
                                </span>
                              </label>
                            );
                          })}
                          <label className="flex items-start gap-2 border-t border-slate-100 pt-2 text-sm text-slate-700 dark:border-gray-800 dark:text-gray-200">
                            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-cyan-600" disabled={!editable || working}
                              checked={useDefault} onChange={(e) => setUseDefault(e.target.checked)} />
                            <span>
                              {t("Default: every document not ticked on another template")}
                              {otherDefault && !useDefault && <span className="block text-[11px] text-slate-500">{t("Now {name}", { name: otherDefault.name })}</span>}
                              {otherDefault && useDefault && <span className="block text-[11px] text-amber-600">{t("Replaces {name} as the default", { name: otherDefault.name })}</span>}
                            </span>
                          </label>
                          {editable && (
                            <button type="button" className={`${TOOL_BUTTON} ${ADD_BUTTON_COLORS} mt-1`} disabled={working || !useChanged} onClick={saveUse}>
                              <Save className="h-3.5 w-3.5" />
                              {t(busy === "use" ? "Saving..." : "Save choice")}
                            </button>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-gray-400">
                            {t("Documents no template is chosen for print in the standard look.")}
                          </p>
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirm}
        variant={confirm?.kind === "delete" ? "danger" : confirm?.kind === "finalize" ? "success" : "warning"}
        title={t(confirm?.kind === "delete" ? "Delete this template?"
          : confirm?.kind === "finalize" ? "Finalize this template?"
          : confirm?.kind === "discard" ? "Go back to the finalized design?"
          : "Leave without saving?")}
        message={t(confirm?.kind === "delete"
          ? "Documents that used it print on the default template, or in the standard look when there is none. This can't be undone."
          : confirm?.kind === "finalize" ? confirm.message
          : confirm?.kind === "discard" ? "The draft's changes since the last finalize are thrown away."
          : "The changes to this template haven't been saved and will be lost.")}
        confirmLabel={t(confirm?.kind === "delete" ? "Delete"
          : confirm?.kind === "finalize" ? "Finalize"
          : confirm?.kind === "discard" ? "Go back"
          : "Discard changes")}
        onConfirm={onConfirm}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
