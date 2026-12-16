import React, { useEffect, useLayoutEffect, useState } from "react";

/** Shown on a submit button while a mandatory field is still empty. */
export const INCOMPLETE_TITLE = "Fill in the required fields (*) first";

// The form's own validation, or only that of the fields inside `scope`
const fieldsValid = (form: HTMLFormElement, scope?: HTMLElement | null): boolean =>
  !scope
    ? form.checkValidity()
    : Array.from(scope.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea"))
        .every((field) => field.checkValidity());

/**
 * Whether every mandatory field of the form is filled, by the browser's own form validation: inputs, selects and
 * textareas marked `required` (and min / max / pattern rules). Re-checks as the user types, when fields are added,
 * removed, enabled or made required, and after every render (controlled fields change through state).
 * `enabled: false` always answers true.
 */
export const useFormComplete = (
  formRef: React.RefObject<HTMLFormElement | null>,
  enabled = true,
  /** Only the fields inside this element count (e.g. the visible step of a multi-step form); default: the whole form. */
  scopeRef?: React.RefObject<HTMLElement | null>,
): boolean => {
  const [complete, setComplete] = useState(true);

  // After every render on purpose (no dependency list): controlled fields change through state without an input
  // event. It only sets state when the answer changes, so it settles after one extra render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const form = formRef.current;
    const now = !enabled || !form || fieldsValid(form, scopeRef?.current);
    if (now !== complete) setComplete(now);
  });

  useEffect(() => {
    const form = formRef.current;
    if (!enabled || !form) return undefined;
    const check = () => setComplete(fieldsValid(form, scopeRef?.current));
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    const observer = new MutationObserver(check);
    observer.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ["required", "disabled"] });
    check();
    return () => {
      form.removeEventListener("input", check);
      form.removeEventListener("change", check);
      observer.disconnect();
    };
  }, [formRef, enabled, scopeRef]);

  return complete;
};

/** True when any of the values is empty: blank text, null / undefined, NaN, or an empty list. For buttons outside a form. */
export const anyBlank = (...values: unknown[]): boolean =>
  values.some((v) => v == null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0)
    || (typeof v === "number" && Number.isNaN(v)));
