import type { Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import type { PermissionAction } from "../../../access/usePermissions";
import type { StatsCardOption } from "../../../components/common/StatsCardFilter";
import type { CustomRecord } from "../../../customfields/customFields";

// Records come from several services, each with its own fields
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FieldValue = any;

export type PurchaseRecord = Record<string, FieldValue> & { id?: number | string };

export type SelectOption = {
  value: string | number;
  label: string;
  raw?: PurchaseRecord;
  /** Extra words that also find this option in a searchable select (e.g. "TN" for Tamil Nadu). */
  keywords?: string[];
};

export type OptionsByField = Record<string, SelectOption[]>;

export type FieldType = "text" | "email" | "tel" | "number" | "date" | "textarea" | "select" | "checkbox";

export type FieldConfig = {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  placeholder?: string;
  defaultValue?: FieldValue;
  options?: SelectOption[];
  optionsEndpoint?: string;
  getOptionsParams?: () => Record<string, string | number | boolean>;
  optionLabel?: string | ((row: PurchaseRecord) => string);
  optionValue?: string | ((row: PurchaseRecord) => string | number);
  gridClassName?: string;
  /** "rtl" for a text typed in Arabic whatever the screen's language is. */
  dir?: "rtl";
  /** Changes how the field shows for the values on the form (e.g. a country's address fields). */
  adapt?: (form: PurchaseRecord) => Partial<FieldConfig>;
  showOnCreate?: boolean;
  showOnEdit?: boolean;
  readOnlyOnEdit?: boolean;
  /** Text for a read-only field (e.g. the PR number when only its id is known). */
  displayValue?: (form: PurchaseRecord) => string | null | undefined;
  placeholderOption?: string;
  searchable?: boolean;
  /** Changes letters while typing: "upper" (codes, GST, PAN), "title" (Names Like This) or "lower" (emails). */
  textCase?: "upper" | "lower" | "title";
  /** Number fields: lowest allowed value (default 0). */
  min?: number;
  max?: number;
  decimals?: number;
  allowNegative?: boolean;
  maxLength?: number;
  /** Heading the field is shown under. A field without one joins the field before it. */
  section?: string;
  validate?: (value: FieldValue, form: PurchaseRecord) => string | null;
  /** The field's own control. required and maxLength don't apply to it: use validate instead. */
  renderControl?: (context: {
    value: FieldValue;
    form: PurchaseRecord;
    setValue: (value: FieldValue) => void;
    error?: string;
  }) => ReactNode;
  getOptions?: (context: { form: PurchaseRecord; options: OptionsByField }) => SelectOption[];
  onValueChange?: (value: FieldValue, context: { form: PurchaseRecord; options: OptionsByField }) => PurchaseRecord | void;
};

export type StatsCardConfig = StatsCardOption<PurchaseRecord>;

export type ResourceColumn = {
  key: string;
  label: string;
  /** How the column shows in the details drawer (default: as in the table). */
  detailFormatter?: (row: PurchaseRecord) => ReactNode;
  /** Plain text for PDF / Excel when the cell shows a badge or other element. */
  exportValue?: (row: PurchaseRecord) => string | number | null | undefined;
  sortValueGetter?: (row: PurchaseRecord) => string | number | null | undefined;
  /** Fixed values for the column's filter: a dropdown instead of a text box. */
  filterOptions?: { label: string; value: string }[];
  sortable?: boolean;
  className?: string;
  headerClassName?: string;
  minWidth?: number;
  render?: (row: PurchaseRecord) => ReactNode;
  link?: (row: PurchaseRecord) => { to: string; title: string } | null;
};

export type StatusTone = "success" | "danger";

/** A column shown as a status with a button for each change, confirmed first. */
export type StatusActionField = {
  name: string;
  options: SelectOption[];
  permission?: PermissionAction;
  canChangeRow?: (row: PurchaseRecord) => boolean;
  lockedTitle?: string;
  onChange: (row: PurchaseRecord, nextValue: string) => Promise<void> | void;
  buttons: Array<{ value: string; label: string; tone: StatusTone; question: (row: PurchaseRecord) => string }>;
};

export type FormContext = {
  form: PurchaseRecord;
  setForm: Dispatch<SetStateAction<PurchaseRecord>>;
  editingRow: PurchaseRecord | null;
  options: OptionsByField;
};

export type PurchaseResourceConfig = {
  title: string;
  /** One record's name ("Purchase Order"). Default: the title. */
  singular?: string;
  description: string;
  endpoint: string;
  /** Columns that say which record it is, in the headers of its drawers. party: whom a document is with. */
  record: { code?: string; name?: string; party?: string };
  /** Under the title of the add form: what is added. */
  formSubtitle?: string;
  getByIdEndpoint?: (row: PurchaseRecord) => string;
  /** Loads the full record when GET-by-id doesn't return every field. Overrides getByIdEndpoint. */
  loadRecord?: (row: PurchaseRecord) => Promise<PurchaseRecord>;

  allowCreate?: boolean;
  canEditRow?: (row: PurchaseRecord) => boolean;
  canDeleteRow?: (row: PurchaseRecord) => boolean;
  /** Wording when the server cancels instead of deleting (e.g. a GRN). */
  deleteWording?: { action: string; question: string; done: string };
  deleteInUseMessage?: string;

  columns: ResourceColumn[];
  searchFields?: string[];
  defaultSort?: { key: string; order: "asc" | "desc" };
  /** Room for the row actions, in px, when they need more than the table's usual 132. */
  actionsWidth?: number;
  /** Clickable cards above the table. Default: All, Active and Inactive. */
  statsCards?: (rows: PurchaseRecord[]) => StatsCardConfig[];
  /** Opened from a link: shows only the record named in the address. */
  scope?: { idParam: string; nameParam: string; label: string };
  renderHeaderActions?: () => ReactNode;
  renderAboveList?: () => ReactNode;
  renderRowActions?: (
    row: PurchaseRecord,
    context: { refreshRows: () => Promise<void>; openCreate: (seed?: PurchaseRecord) => void; options: OptionsByField }
  ) => ReactNode;

  hiddenDetailKeys?: string[];
  /** Labels for raw fields in the details drawer, per row (e.g. "TRN" instead of "Gst Number" abroad). */
  detailLabels?: (row: PurchaseRecord) => Record<string, string>;
  detailsExtra?: (row: PurchaseRecord) => ReactNode;
  /** The company's custom fields of these records, shown in the details drawer. */
  customRecord?: CustomRecord;

  allowInlineActiveToggle?: boolean;
  /** Own handler for the Active dropdown. Return true when saved, false when cancelled or the page reloads itself. */
  onActiveChange?: (row: PurchaseRecord, nextActive: boolean) => Promise<boolean> | boolean;
  statusActions?: StatusActionField[];

  fields: FieldConfig[];
  initialFormState?: PurchaseRecord;
  /** Values for a record opened by autoOpenCreate. */
  initialCreateState?: PurchaseRecord;
  autoOpenCreate?: boolean;
  /** Keeps the same create flow from opening again after its form closes. */
  autoOpenCreateKey?: string;
  drawerWide?: boolean;
  /** Heading for renderFormExtras when the fields use sections. Default "Items". */
  formExtrasSection?: string;
  renderFormExtras?: (context: FormContext) => ReactNode;
  renderCustomForm?: (
    context: FormContext & { onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; submitting: boolean }
  ) => ReactNode;

  normalizeForm?: (row: PurchaseRecord) => PurchaseRecord;
  validateForm?: (
    form: PurchaseRecord,
    editingRow: PurchaseRecord | null,
    context: { options: OptionsByField }
  ) => string | string[] | null;
  validateFields?: (
    form: PurchaseRecord,
    editingRow: PurchaseRecord | null,
    context: { options: OptionsByField }
  ) => Record<string, string>;
  buildPayload?: (
    form: PurchaseRecord,
    editingRow: PurchaseRecord | null,
    context: { options: OptionsByField }
  ) => PurchaseRecord | FormData;
  afterSubmit?: (context: {
    form: PurchaseRecord;
    editingRow: PurchaseRecord | null;
    savedRow: PurchaseRecord;
    isCreate: boolean;
    refreshRows: () => Promise<void>;
  }) => Promise<void> | void;
};
