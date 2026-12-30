import React, { useEffect, useId, useLayoutEffect, useRef } from "react";
import { FloatingDatePicker, FloatingInput, FloatingSelect1, FloatingTextarea } from "../../../components/inputfeild/FloatingInput";
import SearchableSelect from "../../../components/inputfeild/SearchableSelect";
import { t } from "../../../i18n/i18n";
import type { FieldConfig, FieldValue, OptionsByField, PurchaseRecord } from "./types";
import { applyTextCase, defaultForField, formatCellValue } from "./values";

const ReadOnlyField = ({ label, value }: { label: string; value: string }) => (
  <FloatingInput label={label} value={value === "--" ? t("None") : value} readOnly className="!bg-slate-50 dark:!bg-gray-800" />
);

/** Starts as one line, as tall as an input, and grows with its text. */
const AutoGrowTextarea = (props: React.ComponentProps<typeof FloatingTextarea>) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const resize = () => {
    const textarea = wrapperRef.current?.querySelector("textarea");
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.max(52, textarea.scrollHeight + 2)}px`;
  };
  useLayoutEffect(resize, [props.value]);
  return (
    <div ref={wrapperRef} onInput={resize}>
      <FloatingTextarea {...props} rows={1} />
    </div>
  );
};

/** A field's error, linked to the field above it so screen readers read them together. */
const FieldError = ({ text }: { text: string }) => {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const inputs = ref.current?.previousElementSibling?.querySelectorAll("input, select, textarea");
    // A table of lines shows its own errors in each box
    if (inputs?.length !== 1 || inputs[0].hasAttribute("aria-describedby")) return;
    const input = inputs[0];
    input.setAttribute("aria-describedby", id);
    input.setAttribute("aria-invalid", "true");
    return () => {
      input.removeAttribute("aria-describedby");
      input.removeAttribute("aria-invalid");
    };
  }, [id]);
  return (
    <p ref={ref} id={id} className="mt-1 px-1 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
      {text}
    </p>
  );
};

const CheckboxField = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) => (
  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-800/60">
    <span>
      <span className="block text-sm font-medium text-slate-700 dark:text-gray-200">{label}</span>
      <span className="block text-xs text-slate-400 dark:text-gray-500">{t(checked ? "Turned on" : "Turned off")}</span>
    </span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
    />
  </label>
);

const numberInputProps = (field: FieldConfig) => {
  const blockedKeys = ["e", "E", "+", ...(field.allowNegative ? [] : ["-"]), ...(field.decimals === 0 ? ["."] : [])];
  return {
    min: field.allowNegative ? field.min : field.min ?? 0,
    max: field.max,
    step: field.decimals === 0 ? 1 : field.decimals ? 1 / 10 ** field.decimals : "any",
    inputMode: field.decimals === 0 ? ("numeric" as const) : ("decimal" as const),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (blockedKeys.includes(event.key)) event.preventDefault();
    },
    // Scrolling the page over a number box must not change the value
    onWheel: (event: React.WheelEvent<HTMLInputElement>) => event.currentTarget.blur(),
  };
};

type FormFieldProps = {
  field: FieldConfig;
  form: PurchaseRecord;
  options: OptionsByField;
  readOnly: boolean;
  error?: string;
  onChange: (value: FieldValue) => void;
  onTouched: () => void;
};

export default function FormField({ field, form, options, readOnly, error, onChange, onTouched }: FormFieldProps) {
  const label = t(field.label);
  const value = form[field.name] ?? defaultForField(field);
  const fieldOptions = field.getOptions?.({ form, options }) ?? field.options ?? options[field.name] ?? [];

  const typeText = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    if (field.type === "number" || !field.textCase) return onChange(input.value);
    const { selectionStart, selectionEnd } = input;
    onChange(applyTextCase(input.value, field.textCase));
    // Keeps the cursor where the person is typing
    requestAnimationFrame(() => {
      try {
        input.setSelectionRange(selectionStart, selectionEnd);
      } catch {
        // email and number inputs have no selection
      }
    });
  };

  const control = () => {
    if (readOnly) {
      const chosen = field.type === "select" ? fieldOptions.find((option) => String(option.value) === String(value))?.label : null;
      return <ReadOnlyField label={label} value={field.displayValue?.(form) || chosen || formatCellValue(value)} />;
    }
    if (field.renderControl) return field.renderControl({ value, form, setValue: onChange, error });

    const shared = { label, value, required: field.required };
    switch (field.type) {
      case "textarea":
        return <AutoGrowTextarea {...shared} maxLength={field.maxLength} onChange={(event) => onChange(event.target.value)} />;
      case "select":
        return field.searchable ? (
          <SearchableSelect
            {...shared}
            options={fieldOptions}
            onChange={onChange}
            placeholder={field.placeholder && t(field.placeholder)}
            emptyOptionLabel={field.required ? undefined : field.placeholderOption}
          />
        ) : (
          <FloatingSelect1
            {...shared}
            options={fieldOptions.map((option) => ({ id: option.value, name: option.label }))}
            onChange={(event) => onChange(event.target.value)}
            emptyOptionLabel={field.placeholderOption ?? " "}
          />
        );
      case "checkbox":
        return <CheckboxField label={label} checked={Boolean(value)} onChange={onChange} />;
      case "date":
        return <FloatingDatePicker {...shared} onChange={(event) => onChange(event.target.value)} />;
      default:
        return (
          <FloatingInput
            {...shared}
            type={field.type || "text"}
            maxLength={field.maxLength}
            dir={field.dir}
            onChange={typeText}
            {...(field.type === "number" ? numberInputProps(field) : {})}
          />
        );
    }
  };

  return (
    <div className={field.gridClassName || ""} onBlur={onTouched}>
      <div className={error ? "[&_[aria-invalid=true]]:!border-red-400" : undefined}>{control()}</div>
      {error && <FieldError text={error} />}
    </div>
  );
}
