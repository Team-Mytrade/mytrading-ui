import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";
import { INCOMPLETE_TITLE, useFormComplete } from "./formComplete";

export type PaginatedPopupTab = {
  label: string;
  fields: React.ReactNode[];
};

type PaginatedPopupProps = {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit?: (event: React.FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  submitting?: boolean;
  previousLabel?: string;
  nextLabel?: string;
  cancelLabel?: string;
  maxWidthClassName?: string;
  itemsPerPage?: number;
  fields?: React.ReactNode[];
  sidePanel?: React.ReactNode;
  tabs?: PaginatedPopupTab[];
  /** Replaces the standard paginated field form, for compact workflow-specific forms. */
  content?: React.ReactNode;
  /** Keep Next / Save disabled until the step's mandatory (`required`) fields are filled. */
  requireComplete?: boolean;
  /** False keeps Save disabled (mandatory values the form can't check itself, such as a chosen file). */
  canSubmit?: boolean;
  /**
   * Checks one step (by its index) before the user moves past it: Next, a later tab, or Save on the last step.
   * Return false to stay on (or go back to) that step; the page shows its own field errors.
   */
  validateStep?: (step: number) => boolean;
  /** Also show Save on the earlier steps (when the later steps hold only optional fields), not just Next. */
  saveOnEveryStep?: boolean;
};

// A field the page marked wrong: FloatingInput & co. render these
const FIELD_ERROR = '.error-text, [aria-invalid="true"]';

const PaginatedPopup: React.FC<PaginatedPopupProps> = ({
  isOpen,
  title,
  subtitle,
  onClose,
  onSubmit,
  submitLabel = "Save",
  submitting = false,
  previousLabel = "Previous",
  nextLabel = "Next",
  cancelLabel = "Cancel",
  maxWidthClassName = "max-w-3xl",
  itemsPerPage = 6,
  fields = [],
  sidePanel,
  tabs,
  content,
  requireComplete = false,
  canSubmit = true,
  validateStep,
  saveOnEveryStep = false,
}) => {
  const [page, setPage] = useState(0);
  const formRef = useRef<HTMLFormElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const allowSubmitRef = useRef(false);
  // After Save: when the page reports a problem on a field of another step, that step is shown (not a silent failure)
  const errorJumpRef = useRef<{ pending: boolean; sawSubmitting: boolean }>({ pending: false, sawSubmitting: false });
  // The step whose first marked field is brought into view once it is shown
  const focusErrorRef = useRef<number | null>(null);
  // Every step's fields stay mounted (the others hidden), so only the visible step's mandatory fields gate Next / Save
  const stepComplete = useFormComplete(formRef, isOpen && requireComplete && !content, pageRef);
  const incompleteTitle = stepComplete ? undefined : t(INCOMPLETE_TITLE);
  const submitTitle = stepComplete && canSubmit ? undefined : t(INCOMPLETE_TITLE);

  useEffect(() => {
    if (!isOpen) {
      setPage(0);
      errorJumpRef.current = { pending: false, sawSubmitting: false };
      focusErrorRef.current = null;
    }
  }, [isOpen]);

  // After a Save attempt: once the page has checked (or the service answered), show the first step with a field error
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const jump = errorJumpRef.current;
    const form = formRef.current;
    if (!isOpen || !jump.pending || !form) return;
    if (submitting) {
      jump.sawSubmitting = true;
      return;
    }
    // The page's own checks have run (or the service has answered): this attempt is settled either way
    errorJumpRef.current = { pending: false, sawSubmitting: false };
    const withError = Array.from(form.querySelectorAll<HTMLElement>("[data-popup-step]"))
      .find((step) => step.querySelector(FIELD_ERROR));
    if (!withError) return;
    const target = Number(withError.dataset.popupStep);
    focusErrorRef.current = target;
    if (target !== page) setPage(target);
  });

  // Bring the first marked field into view on the step just shown
  useEffect(() => {
    if (focusErrorRef.current !== page || !pageRef.current) return;
    focusErrorRef.current = null;
    const invalid = pageRef.current.querySelector<HTMLElement>('[aria-invalid="true"]');
    const marked = invalid ?? pageRef.current.querySelector<HTMLElement>(".error-text");
    marked?.scrollIntoView?.({ block: "center" });
    invalid?.focus?.({ preventScroll: true });
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const pages = useMemo<PaginatedPopupTab[]>(() => {
    if (tabs && tabs.length > 0) {
      return tabs;
    }

    const chunks: React.ReactNode[][] = [];
    for (let index = 0; index < fields.length; index += itemsPerPage) {
      chunks.push(fields.slice(index, index + itemsPerPage));
    }

    return (chunks.length > 0 ? chunks : [[]]).map((chunk, index) => ({
      label: `Step ${index + 1}`,
      fields: chunk,
    }));
  }, [fields, itemsPerPage, tabs]);

  if (!isOpen) return null;

  const isLastPage = page === pages.length - 1;
  const currentPage = pages[page] || { label: `Step ${page + 1}`, fields: [] };

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (!allowSubmitRef.current) {
      event.preventDefault();
      return;
    }

    allowSubmitRef.current = false;
    onSubmit?.(event);
  };

  // The first of the steps before `target` that has a problem, else null
  const firstInvalidStep = (target: number): number | null => {
    if (!validateStep) return null;
    for (let step = 0; step < target; step++) {
      if (!validateStep(step)) return step;
    }
    return null;
  };

  // Forward only past steps whose fields are right; going back is always allowed
  const goToPage = (target: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, target));
    errorJumpRef.current = { pending: false, sawSubmitting: false };
    if (next > page) {
      const invalid = firstInvalidStep(next);
      if (invalid !== null) {
        focusErrorRef.current = invalid;
        setPage(invalid);
        return;
      }
    }
    setPage(next);
  };

  const handleFinalSubmitClick = () => {
    if (submitting) return;
    // A problem on an earlier step: show that step (with its errors) instead of a form that silently won't save
    const invalid = firstInvalidStep(pages.length - 1);
    if (invalid !== null) {
      focusErrorRef.current = invalid;
      setPage(invalid);
      return;
    }

    errorJumpRef.current = { pending: true, sawSubmitting: false };
    allowSubmitRef.current = true;
    formRef.current?.requestSubmit();
  };

  return createPortal(
    <div data-overlay data-overlay-dim className="sales-modal fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/45 p-3 backdrop-blur-[3px] sm:items-center">
      <div data-overlay-panel
        className={`mx-auto my-3 flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 sm:my-6 sm:max-h-[calc(100dvh-3rem)] dark:bg-gray-900 dark:ring-gray-700 ${maxWidthClassName}`}
      >
        {/* Same header as the side drawers: a soft brand tint and a short bar before the title */}
        <div data-overlay-header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-cyan-50 via-white to-white px-4 py-3 sm:px-5 sm:py-4 dark:border-gray-800 dark:from-cyan-950/30 dark:via-gray-900 dark:to-gray-900">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2.5 text-base font-semibold text-gray-900 dark:text-gray-100">
              <span className="h-5 w-1 shrink-0 rounded-full bg-cyan-500" />
              {t(title)}
            </h3>
            {subtitle && <p className="mt-0.5 pl-3.5 text-xs text-gray-500 dark:text-gray-400">{t(subtitle)}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-gray-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300" aria-label={t("Close")}>
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {pages.length > 1 && (
          <div className="shrink-0 border-b border-gray-100 px-4 pt-3 sm:px-5 dark:border-gray-800">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {pages.map((tab, index) => (
                <button
                  key={`${tab.label}-${index}`}
                  type="button"
                  onClick={() => goToPage(index)}
                  className={`shrink-0 rounded-t-lg px-4 py-2 text-sm font-medium transition ${
                    index === page ? "bg-cyan-50 text-cyan-700" : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  {t(tab.label)}
                </button>
              ))}
            </div>
          </div>
        )}

        {content ? <div className="min-h-0 flex-1 overflow-y-auto">{content}</div> : <form ref={formRef} onSubmit={handleFormSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          {/* The fields on a white sheet over a tinted body; only this part scrolls */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-3 py-3 sm:px-4 sm:py-4 dark:bg-gray-950">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5 dark:border-gray-800 dark:bg-gray-900">
            <div className={sidePanel ? "grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(380px,.9fr)]" : "grid grid-cols-1 gap-3 pt-1 md:grid-cols-2"}>
              {/* Every step stays mounted (only the current one shown), so a field on another step keeps its state and
                  an error the page marks on it can be found and shown */}
              {pages.map((step, stepIndex) => (
                <div
                  key={stepIndex}
                  ref={stepIndex === page ? pageRef : undefined}
                  data-popup-step={stepIndex}
                  className={sidePanel ? "grid grid-cols-1 gap-3 pt-1 md:grid-cols-2" : "contents"}
                  style={stepIndex === page ? undefined : { display: "none" }}
                  aria-hidden={stepIndex === page ? undefined : true}
                >
                  {step.fields.map((field, index) => (
                    <React.Fragment key={index}>{field}</React.Fragment>
                  ))}
                </div>
              ))}
              {sidePanel && <aside className="min-w-0 border-t border-slate-100 pt-4 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">{sidePanel}</aside>}
            </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 border-t border-gray-100 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="text-xs font-medium text-gray-500">
              {pages.length > 1 && `${t(currentPage.label)} • ${page + 1} ${t("of")} ${pages.length}`}
            </div>

            <div className="flex flex-col justify-end gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                {t(cancelLabel)}
              </button>
              {pages.length > 1 && <button
                type="button"
                onClick={() => {
                  errorJumpRef.current = { pending: false, sawSubmitting: false };
                  setPage((current) => Math.max(0, current - 1));
                }}
                disabled={page === 0}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t(previousLabel)}
              </button>}
              {isLastPage ? (
                <button
                  type="button"
                  onClick={handleFinalSubmitClick}
                  disabled={submitting || !stepComplete || !canSubmit}
                  title={submitTitle}
                  className="rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:from-cyan-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {t(submitting ? "Saving..." : submitLabel)}
                </button>
              ) : (
                <>
                {saveOnEveryStep && (
                  <button
                    type="button"
                    onClick={handleFinalSubmitClick}
                    disabled={submitting || !stepComplete || !canSubmit}
                    title={submitTitle}
                    className="rounded-lg border border-cyan-600 bg-white px-4 py-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-gray-900 dark:text-cyan-300"
                  >
                    {t(submitting ? "Saving..." : submitLabel)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => goToPage(page + 1)}
                  disabled={!stepComplete}
                  title={incompleteTitle}
                  className="rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:from-cyan-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t(nextLabel)}
                </button>
                </>
              )}
            </div>
          </div>
        </form>}
      </div>
    </div>,
    document.body
  );
};

export default PaginatedPopup;
