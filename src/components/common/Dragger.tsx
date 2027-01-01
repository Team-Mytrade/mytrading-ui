import { ReactNode, useEffect, useState } from "react";
import { t } from "../../i18n/i18n";
import { createPortal } from "react-dom";
import { DrawerFooter, DrawerHeader, DrawerMain } from "./DrawerParts";
import "../../styles/Dragger.css";

export type DraggerStep = { label: string; content: ReactNode };

type DraggerProps = {
  isOpen: boolean;
  title: string;
  /** What the form is for, or the record being edited (RecordLine). */
  subtitle?: ReactNode;
  /** Default: the icon of the page in the menu. */
  icon?: ReactNode;
  onClose: () => void;
  /** Off where Escape would lose what was typed. */
  closeOnEscape?: boolean;
  onSubmit?: (event: React.FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  submitting?: boolean;
  headerMeta?: ReactNode;
  headerAction?: ReactNode;
  showSubmit?: boolean;
  compact?: boolean;
  /** A wider drawer (1080px) for documents with line items. */
  wide?: boolean;
  /** Uses a centered dialog instead of the default right-side drawer. */
  variant?: "drawer" | "modal";
  /** Optional workflow steps (tabs). Each step gets its own tab and Previous/Next controls. */
  steps?: DraggerStep[];
  previousLabel?: string;
  nextLabel?: string;
  /** Controlled active step. When left out, the Dragger manages the step itself. */
  activeStep?: number;
  onStepChange?: (step: number) => void;
  /** Marks a tab that contains errors (red dot). */
  stepHasError?: (index: number) => boolean;
  /** Called before moving forward with Next; return false to stay on the current step. */
  onBeforeNext?: (index: number) => boolean;
  /** Shows the submit button on every step (tabs style), not only on the last one. */
  submitOnEveryStep?: boolean;
  /** Everything below the header, for a drawer with its own form and buttons: a DrawerMain. */
  content?: ReactNode;
  /** The fields, in DrawerSections. */
  children?: ReactNode;
};

/** Reusable form overlay for drawers and multi-step modal workflows. */
export default function Dragger({
  isOpen, title, subtitle, icon, onClose, closeOnEscape = true, onSubmit, submitLabel = "Save", submitting,
  headerMeta, headerAction, showSubmit = true, compact = false, wide = false,
  variant = "drawer", steps = [], previousLabel = "Previous", nextLabel = "Next",
  activeStep, onStepChange, stepHasError, onBeforeNext, submitOnEveryStep = false,
  content, children,
}: DraggerProps) {
  const [innerStep, setInnerStep] = useState(0);
  const hasSteps = steps.length > 0;
  const step = Math.min(activeStep ?? innerStep, Math.max(0, steps.length - 1));
  const activeStepItem = steps[step];
  const isLastStep = !hasSteps || step === steps.length - 1;

  const goToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(next, steps.length - 1));
    if (onStepChange) onStepChange(clamped);
    else setInnerStep(clamped);
  };

  const goNext = () => {
    if (onBeforeNext && !onBeforeNext(step)) return;
    goToStep(step + 1);
  };

  useEffect(() => {
    if (!isOpen) { setInnerStep(0); return undefined; }
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => closeOnEscape && event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose, closeOnEscape]);

  if (!isOpen) return null;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    // Pressing Enter before the last step moves to the next step instead of saving
    // (unless the form allows saving from every step).
    if (hasSteps && !isLastStep && !submitOnEveryStep) {
      event.preventDefault();
      goNext();
      return;
    }
    onSubmit?.(event);
  };

  const showSubmitButton = showSubmit && (isLastStep || submitOnEveryStep);

  return createPortal(
    <div className={`dragger dragger--${variant}`} role="presentation" onMouseDown={onClose}>
      <section className={`dragger__panel dragger__panel--${variant}${compact ? " dragger__panel--compact" : ""}${wide ? " dragger__panel--wide" : ""}`} role="dialog" aria-modal="true" aria-label={t(title)} onMouseDown={(event) => event.stopPropagation()}>
        <DrawerHeader
          title={t(title)}
          subtitle={typeof subtitle === "string" ? t(subtitle) : subtitle}
          icon={icon}
          actions={<>{headerMeta && <div className="dragger__header-meta">{headerMeta}</div>}{headerAction}</>}
          onClose={onClose}
          closeLabel={t("Close dialog")}
        />
        {hasSteps && <nav className="dragger__steps" aria-label="Form steps">
          {steps.map((item, index) => {
            const hasError = stepHasError?.(index);
            return (
              <button
                key={`${item.label}-${index}`}
                type="button"
                className={index === step ? "is-active" : ""}
                aria-current={index === step ? "step" : undefined}
                onClick={() => goToStep(index)}
                title={hasError ? t("{name}: has errors", { name: t(item.label) }) : t(item.label)}
              >
                {t(item.label)}
                {hasError && <span aria-label={t("has errors")} style={{ color: "#dc2626", marginInlineStart: 6, fontWeight: 700 }}>•</span>}
              </button>
            );
          })}
        </nav>}
        {content || (
          <DrawerMain noValidate onSubmit={handleSubmit} footer={
            <DrawerFooter info={hasSteps && <>{activeStepItem && t(activeStepItem.label)} • {t("{count} of {total}", { count: step + 1, total: steps.length })}</>}>
              {hasSteps
                ? <button type="button" className="drawer-button" onClick={() => goToStep(step - 1)} disabled={step === 0}>{t(previousLabel)}</button>
                : <button type="button" className="drawer-button" onClick={onClose}>{t("Cancel")}</button>}

              {/* Next and Submit are separate buttons with their own keys. Reusing one button and
                  switching its type made React turn the clicked Next into a submit button,
                  which saved the form as soon as the last step was reached. */}
              {hasSteps && !isLastStep && (
                <button
                  key="next"
                  type="button"
                  className={submitOnEveryStep ? "drawer-button" : "drawer-button drawer-button--main"}
                  onClick={(event) => {
                    event.preventDefault();
                    goNext();
                  }}
                >
                  {t(nextLabel)}
                </button>
              )}
              {showSubmitButton && (
                <button key="submit" type="submit" className="drawer-button drawer-button--main" disabled={submitting}>
                  {t(submitting ? "Saving..." : submitLabel)}
                </button>
              )}
            </DrawerFooter>
          }>
            {hasSteps ? activeStepItem?.content : children}
          </DrawerMain>
        )}
      </section>
    </div>, document.body
  );
}
