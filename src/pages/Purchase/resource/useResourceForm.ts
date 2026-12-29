import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { ToasterService } from "../../../Services/ToasterService";
import { t } from "../../../i18n/i18n";
import { apiError } from "../../../utils/apiError";
import type { FieldConfig, FieldValue, OptionsByField, PurchaseRecord, PurchaseResourceConfig } from "./types";
import { emptyFormFor, fieldError, formSnapshot } from "./values";

/** The full record behind a list row. Throws when it can't be read: saving a partial one would wipe the missing fields. */
export const loadFullRecord = async (config: PurchaseResourceConfig, row: PurchaseRecord): Promise<PurchaseRecord> => {
  if (config.loadRecord) return (await config.loadRecord(row)) || row;
  if (!config.getByIdEndpoint) return row;
  const { data } = await axios.get(config.getByIdEndpoint(row));
  return data || row;
};

const isShown = (field: FieldConfig, editing: boolean) => (editing ? field.showOnEdit : field.showOnCreate) !== false;
const isEditable = (field: FieldConfig, editing: boolean) =>
  isShown(field, editing) && !(editing && field.readOnlyOnEdit) && !field.gridClassName?.split(/\s+/).includes("hidden");

type Props = {
  config: PurchaseResourceConfig;
  options: OptionsByField;
  refreshRows: () => Promise<void>;
  reload: () => Promise<unknown>;
};

export function useResourceForm({ config, options, refreshRows, reload }: Props) {
  const itemName = t(config.singular ?? config.title);
  const [isOpen, setIsOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<PurchaseRecord | null>(null);
  const [form, setForm] = useState<PurchaseRecord>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const open = useCallback((row: PurchaseRecord | null, values: PurchaseRecord) => {
    setEditingRow(row);
    setForm(values);
    setTouched({});
    setSubmitAttempted(false);
    setIsOpen(true);
  }, []);

  const openCreate = useCallback(
    (seed?: PurchaseRecord) => open(null, { ...emptyFormFor(config.fields), ...config.initialFormState, ...seed }),
    [config.fields, config.initialFormState, open]
  );

  const openEdit = useCallback(
    async (row: PurchaseRecord) => {
      try {
        const record = await loadFullRecord(config, row);
        open(record, { ...emptyFormFor(config.fields), ...(config.normalizeForm?.(record) ?? record) });
      } catch (error) {
        console.error(`Failed to load ${config.title} details`, error);
        ToasterService.error(apiError(error, t("Failed to load {item} details", { item: itemName })));
      }
    },
    [config, itemName, open]
  );

  const close = useCallback(() => {
    setIsOpen(false);
    setEditingRow(null);
    setConfirmDiscard(false);
  }, []);

  const openedKey = useRef<string | null>(null);
  useEffect(() => {
    const key = config.autoOpenCreateKey || config.title;
    if (!config.autoOpenCreate || openedKey.current === key) return;
    openedKey.current = key;
    openCreate(config.initialCreateState);
  }, [config.autoOpenCreate, config.autoOpenCreateKey, config.initialCreateState, config.title, openCreate]);

  // Changes nobody typed (tax filled in when an order opens) move the starting point, until the person uses the form
  const startingForm = useRef("");
  const used = useRef(false);
  useEffect(() => {
    if (!isOpen) used.current = false;
    else if (!used.current) startingForm.current = formSnapshot(form);
  }, [isOpen, form]);
  const markUsed = () => {
    if (isOpen) used.current = true;
  };

  const requestClose = () => {
    if (confirmDiscard || submitting) return;
    if (used.current && formSnapshot(form) !== startingForm.current) setConfirmDiscard(true);
    else close();
  };

  const setField = (field: FieldConfig, value: FieldValue) =>
    setForm((current) => {
      const next = { ...current, [field.name]: value };
      return { ...next, ...field.onValueChange?.(value, { form: next, options }) };
    });

  const touch = (name: string) => setTouched((current) => (current[name] ? current : { ...current, [name]: true }));

  const visibleFields = config.fields
    .filter((field) => isShown(field, Boolean(editingRow)))
    .map((field) => (field.adapt ? { ...field, ...field.adapt(form) } : field));

  const errors = useMemo<Record<string, string>>(() => {
    if (!isOpen || config.renderCustomForm) return {};
    const found: Record<string, string> = {};
    config.fields.forEach((base) => {
      const field = base.adapt ? { ...base, ...base.adapt(form) } : base;
      const message = isEditable(field, Boolean(editingRow)) ? fieldError(field, form) : null;
      if (message) found[field.name] = message;
    });
    Object.entries(config.validateFields?.(form, editingRow, { options }) ?? {}).forEach(([name, message]) => {
      if (message && !found[name]) found[name] = message;
    });
    return found;
  }, [isOpen, form, editingRow, config, options]);

  const formProblems = (): string[] =>
    [config.validateForm?.(form, editingRow, { options })].flat().filter((text): text is string => Boolean(text));

  const errorOf = (name: string) => (touched[name] || submitAttempted ? errors[name] : undefined);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const problems = [...new Set([...Object.values(errors), ...formProblems()])];
    if (problems.length) {
      setSubmitAttempted(true);
      if (problems.length === 1) ToasterService.error(problems[0]);
      else ToasterService.error(t("{count} things to correct", { count: problems.length }), problems.map((text) => `• ${text}`).join("\n"), 6000);
      return;
    }

    setSubmitting(true);
    try {
      const payload = config.buildPayload?.(form, editingRow, { options }) ?? form;
      const { data } = editingRow
        ? await axios.put(`${config.endpoint}/${editingRow.id}`, payload)
        : await axios.post(config.endpoint, payload);
      const savedRow: PurchaseRecord | null = data || editingRow;
      ToasterService.success(t(editingRow ? "{item} updated" : "{item} created", { item: itemName }));
      if (savedRow) await config.afterSubmit?.({ form, editingRow, savedRow, isCreate: !editingRow, refreshRows });
      close();
      await reload();
    } catch (error) {
      console.error(`Failed to save ${config.title}`, error);
      ToasterService.error(apiError(error, t("Failed to save {item}", { item: itemName })));
    } finally {
      setSubmitting(false);
    }
  };

  return {
    isOpen, editingRow, form, setForm, setField, touch, errorOf, visibleFields, submitAttempted, submitting,
    formProblems, openCreate, openEdit, submit, markUsed, requestClose,
    discard: { isOpen: confirmDiscard, confirm: close, cancel: () => setConfirmDiscard(false) },
  };
}
