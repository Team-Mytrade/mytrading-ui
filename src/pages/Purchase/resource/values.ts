import { t } from "../../../i18n/i18n";
import { withoutFieldName } from "../../../utils/apiError";
import type { FieldConfig, FieldValue, PurchaseRecord, PurchaseResourceConfig, ResourceColumn, SelectOption } from "./types";

export const makeRelation = (id: FieldValue) => (id ? { id: Number(id) } : null);

export const toNumberOrZero = (value: FieldValue) => (value === "" || value == null ? 0 : Number(value));

export const asArray = (value: FieldValue): PurchaseRecord[] => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.content)) return value.content;
  return [];
};

export const getValue = (row: PurchaseRecord, path: string): FieldValue =>
  path.split(".").reduce<FieldValue>((value, key) => value?.[key], row);

export const formatCellValue = (value: FieldValue) => {
  if (value == null || value === "") return "--";
  if (typeof value === "boolean") return value ? "Active" : "Inactive";
  if (typeof value === "object") {
    return (
      value.username || value.name || value.title || value.productName || value.categoryName ||
      value.poNumber || value.fullName || value.userId || value.id || "--"
    );
  }
  return String(value);
};

/** A column's value for sorting and filtering: what the cell shows when the row has no such field (row.vendor.name). */
export const columnValue = (row: PurchaseRecord, column: ResourceColumn): string | number | null | undefined => {
  const value = getValue(row, column.key);
  if (Array.isArray(value)) return value.length;
  if (value == null || value === "") {
    const shown = column.render?.(row);
    return (typeof shown === "string" && shown !== "--") || typeof shown === "number" ? shown : null;
  }
  return typeof value === "object" ? formatCellValue(value) : value;
};

/** The form's content for "did anything change": empty, null and 0 are the same, and so are 5 and "5". */
export const formSnapshot = (form: PurchaseRecord) =>
  JSON.stringify(form, (_key, value) => {
    const isZero = ["string", "number"].includes(typeof value) && Number(value) === 0;
    if (value === null || isZero) return undefined;
    return typeof value === "number" ? String(value) : value;
  });

export const defaultForField = (field: FieldConfig) => field.defaultValue ?? (field.type === "checkbox" ? true : "");

export const emptyFormFor = (fields: FieldConfig[]): PurchaseRecord =>
  Object.fromEntries(fields.map((field) => [field.name, defaultForField(field)]));

const optionLabelOf = (row: PurchaseRecord, label: FieldConfig["optionLabel"]) => {
  if (typeof label === "function") return label(row);
  if (label) return String(getValue(row, label) ?? "");
  return String(row.name ?? row.title ?? row.productName ?? row.poNumber ?? row.id ?? "");
};

const optionValueOf = (row: PurchaseRecord, value: FieldConfig["optionValue"]) => {
  if (typeof value === "function") return value(row);
  return (value ? getValue(row, value) : row.id) ?? "";
};

export const optionsFromRows = (rows: PurchaseRecord[], field: FieldConfig): SelectOption[] =>
  rows
    .map((row) => ({ value: optionValueOf(row, field.optionValue), label: optionLabelOf(row, field.optionLabel), raw: row }))
    .filter((option) => option.value !== "" && option.label);

export const applyTextCase = (value: string, textCase: FieldConfig["textCase"]) => {
  if (textCase === "upper") return value.toUpperCase();
  if (textCase === "lower") return value.toLowerCase();
  if (textCase === "title") return value.replace(/(?<![\p{L}\p{M}\p{N}])\p{Ll}/gu, (letter) => letter.toUpperCase());
  return value;
};

/** The label without its hint: "Standard Cost (₹)" → "Standard Cost". */
const plainLabel = (label: string) => label.replace(/\s*\(.*\)\s*$/, "");

const numberError = (field: FieldConfig, value: unknown): string | null => {
  if (value === "" || value == null) return null;
  const text = String(value).trim();
  const number = Number(text);
  const label = t(plainLabel(field.label));
  if (!Number.isFinite(number)) return t("{field} must be a number", { field: label });
  const min = field.allowNegative ? field.min : field.min ?? 0;
  if (min !== undefined && number < min) {
    return min === 0 ? t("{field} cannot be negative", { field: label }) : t("{field} must be at least {min}", { field: label, min });
  }
  if (field.max !== undefined && number > field.max) return t("{field} can be at most {max}", { field: label, max: field.max });
  if (field.decimals !== undefined && (text.split(".")[1] ?? "").length > field.decimals) {
    return field.decimals === 0
      ? t("{field} must be a whole number", { field: label })
      : t("{field} can have at most {count} decimal places", { field: label, count: field.decimals });
  }
  return null;
};

export const fieldError = (field: FieldConfig, form: PurchaseRecord): string | null => {
  const value = form[field.name];
  if (field.required && field.type !== "checkbox" && (value === "" || value == null)) {
    return t("{field} is required", { field: t(plainLabel(field.label)) });
  }
  if (field.type === "number") {
    const problem = numberError(field, value);
    if (problem) return problem;
  } else if (field.maxLength && String(value ?? "").length > field.maxLength) {
    return t("{field} can be at most {max} characters", { field: t(plainLabel(field.label)), max: field.maxLength });
  }
  return field.validate?.(value, form) ?? null;
};

/** Never shows raw database text: a record still used elsewhere gets a plain explanation. */
export const deleteErrorMessage = (error: FieldValue, config: PurchaseResourceConfig): string => {
  const data = error?.response?.data;
  const raw = String(data?.message || data?.error || data?.detail || "");
  if (error?.response?.status === 409 || /foreign key|constraint|referenced|violates|in use/i.test(raw)) {
    return t(config.deleteInUseMessage ?? "This record is used by other records, so it cannot be deleted. Deactivate it instead.");
  }
  if (raw && raw.length <= 160 && !/sql|exception|jdbc|hibernate/i.test(raw)) return withoutFieldName(raw);
  return t("Failed to delete {item}", { item: t(config.singular ?? config.title) });
};
