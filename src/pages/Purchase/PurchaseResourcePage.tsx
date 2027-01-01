import { useMemo, useRef, useState } from "react";
import axios from "axios";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import { usePermissions } from "../../access/usePermissions";
import { AddButton } from "../../components/common/AddButton";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import Dragger from "../../components/common/Dragger";
import { DrawerEditButton, DrawerFields, DrawerSection, RecordLine } from "../../components/common/DrawerParts";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import DynamicPopup from "../../components/common/Popup";
import StatsCardFilter, { defaultStatsCards, useStatsCardFilter } from "../../components/common/StatsCardFilter";
import ReusableTable, { type ColumnDef } from "../../components/common/Table";
import CustomFieldsPanel from "../../customfields/CustomFieldsPanel";
import { t } from "../../i18n/i18n";
import { useCardView } from "../Dashboard/cardViews";
import CardNotice from "../Dashboard/CardNotice";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { statusBadge } from "./configs/status";
import FormField from "./resource/FormField";
import { ActiveSelect, StatusActions, StatusPill } from "./resource/cells";
import { tableColumns } from "./resource/tableColumns";
import type { PurchaseRecord, PurchaseResourceConfig, ResourceColumn, StatusActionField } from "./resource/types";
import { useResourceData } from "./resource/useResourceData";
import { loadFullRecord, useResourceForm } from "./resource/useResourceForm";
import { columnValue, deleteErrorMessage, emptyFormFor, getValue } from "./resource/values";

type PendingChange = { row: PurchaseRecord; field: StatusActionField; button: StatusActionField["buttons"][number] };

const ROW_ICON = "rounded-lg p-2 text-gray-400 transition-colors";

/** Which record a drawer is about, as the list shows it. */
const describeRecord = (config: PurchaseResourceConfig, row: PurchaseRecord) => {
  const shown = (key?: string) => key && columnValue(row, config.columns.find((column) => column.key === key) ?? { key, label: "" });
  const hasActive = config.columns.some((column) => column.key === "active");
  return {
    code: shown(config.record.code),
    name: shown(config.record.name),
    party: shown(config.record.party),
    status: hasActive ? <StatusPill active={Boolean(row.active)} /> : row.status && statusBadge(row.status),
  };
};

/** A list with its form, details drawer and actions, described by a config. */
export default function PurchaseResourcePage({ config }: { config: PurchaseResourceConfig }) {
  const { can } = usePermissions();
  const itemName = t(config.singular ?? config.title);
  const { rows, loading, loadError, options, loadRows, reload, updateRow } = useResourceData(config);
  const resourceForm = useResourceForm({ config, options, refreshRows: loadRows, reload });
  const { form, setForm, editingRow, openCreate, openEdit } = resourceForm;
  const [busyRow, setBusyRow] = useState<PurchaseRecord["id"] | null>(null);
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  const [deleteRow, setDeleteRow] = useState<PurchaseRecord | null>(null);
  const editing = editingRow && describeRecord(config, editingRow);
  const deleting = useRef(false);

  const canEdit = (row: PurchaseRecord) => can("UPDATE") && (config.canEditRow?.(row) ?? true);
  const canDelete = (row: PurchaseRecord) => can("DELETE") && (config.canDeleteRow?.(row) ?? true);

  const changeRow = async (row: PurchaseRecord, change: () => Promise<void>, failure: string) => {
    setBusyRow(row.id);
    try {
      await change();
    } catch (error) {
      console.error(`Failed to update ${config.title}`, error);
      ToasterService.error(apiError(error, failure));
    } finally {
      setBusyRow(null);
    }
  };

  const changeActive = (row: PurchaseRecord, active: boolean) =>
    changeRow(row, async () => {
      if (config.onActiveChange) {
        if (await config.onActiveChange(row, active)) updateRow(row.id, { active });
        return;
      }
      const record = await loadFullRecord(config, row);
      const values = { ...emptyFormFor(config.fields), ...(config.normalizeForm?.(record) ?? record), active };
      await axios.put(`${config.endpoint}/${row.id}`, config.buildPayload?.(values, record, { options }) ?? values);
      updateRow(row.id, { active });
      ToasterService.success(t("{item} status updated", { item: itemName }));
    }, t("Failed to update {item} status", { item: itemName }));

  const applyChange = ({ row, field, button }: PendingChange) =>
    changeRow(row, async () => {
      await field.onChange(row, button.value);
      ToasterService.success(t("{item} updated", { item: itemName }));
      // The change may move more than this field (approving takes an order out of draft)
      await loadRows();
    }, t("Failed to update {item}", { item: itemName }));

  const confirmDelete = async () => {
    if (!deleteRow || deleting.current) return;
    deleting.current = true;
    try {
      await axios.delete(`${config.endpoint}/${deleteRow.id}`);
      ToasterService.success(config.deleteWording ? t(config.deleteWording.done) : t("{item} deleted", { item: itemName }));
      setDeleteRow(null);
      await loadRows();
    } catch (error) {
      console.error(`Failed to delete ${config.title}`, error);
      ToasterService.error(deleteErrorMessage(error, config));
    } finally {
      deleting.current = false;
    }
  };

  const renderCell = (row: PurchaseRecord, column: ResourceColumn) => {
    const value = getValue(row, column.key);
    if (column.key === "active" && config.allowInlineActiveToggle && typeof value === "boolean") {
      return <ActiveSelect active={value} disabled={busyRow === row.id || !can("UPDATE")} onChange={(active) => void changeActive(row, active)} />;
    }
    const field = config.statusActions?.find((item) => item.name === column.key);
    if (!field) return undefined;
    return (
      <StatusActions
        field={field}
        row={row}
        value={String(value ?? "")}
        allowed={!field.permission || can(field.permission)}
        busy={busyRow === row.id}
        onChoose={(button) => setPendingChange({ row, field, button })}
      />
    );
  };

  const deleteLabel = t(config.deleteWording?.action ?? "Delete");
  const actionsColumn: ColumnDef<PurchaseRecord> = {
    key: "actions",
    label: "Actions",
    sortable: false,
    minWidth: config.actionsWidth,
    headerClassName: "!text-right pr-8",
    className: "text-right",
    render: (row) => (
      <div className="flex items-center justify-end gap-1">
        {config.renderRowActions?.(row, { refreshRows: loadRows, openCreate, options })}
        {canEdit(row) && (
          <button type="button" onClick={() => void openEdit(row)} title={t("Edit")} aria-label={t("Edit")}
            className={`${ROW_ICON} hover:bg-cyan-50 hover:text-cyan-600`}>
            <PencilSquareIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {canDelete(row) && (
          <button type="button" onClick={() => setDeleteRow(row)} title={deleteLabel} aria-label={deleteLabel}
            className={`${ROW_ICON} hover:bg-red-50 hover:text-red-600`}>
            <TrashIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    ),
  };

  const statsCards = useMemo(() => config.statsCards?.(rows) ?? defaultStatsCards(rows), [config, rows]);
  const { filteredRows, cardFilterProps } = useStatsCardFilter(rows, statsCards);
  const scope = useScope(config);
  // Opened from a dashboard card: the records it counts
  const card = useCardView();
  const { keep } = card;
  const shownRows = useMemo(
    () => (scope ? filteredRows.filter((row) => String(row.id) === scope.id) : filteredRows.filter(keep)),
    [filteredRows, keep, scope]
  );

  return (
    <>
      <PageMeta title={config.title} description={config.description} />
      <PageBreadcrumb pageTitle={config.title} actions={<>{config.renderHeaderActions?.()}{config.allowCreate !== false && <AddButton className="-mr-5" label={`${t("Add")} ${itemName}`} onClick={() => openCreate()} />}</>} />

      <div className="w-full max-w-none px-0 py-8">
        {scope && (
          <div className="mx-3 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-100">
            <span>{t("Showing")} {scope.label.toLowerCase()}: <strong>{scope.name}</strong></span>
            <button type="button" onClick={scope.clear} className="font-semibold text-cyan-700 hover:text-cyan-900 hover:underline dark:text-cyan-300 dark:hover:text-cyan-200">
              {t("View all")} {t(config.title)}
            </button>
          </div>
        )}

        <div className="px-3 py-5">
          {config.renderAboveList?.()}
          <StatsCardFilter {...cardFilterProps} />
          {!scope && <CardNotice card={card} rows={shownRows} loading={loading} className="mb-3" />}
          <ReusableTable<PurchaseRecord>
            data={shownRows}
            loadError={loadError}
            onRetry={reload}
            columns={[...tableColumns(config, renderCell), actionsColumn]}
            loading={loading}
            pageSize={10}
            defaultSortKey={config.defaultSort?.key ?? config.columns[0]?.key}
            defaultSortOrder={config.defaultSort?.order}
            searchFields={config.searchFields}
            hiddenDetailKeys={config.hiddenDetailKeys}
            detailLabels={config.detailLabels}
            rowDetailsTitle={(row) => {
              const { code, name } = describeRecord(config, row);
              return String(name || code || itemName);
            }}
            rowDetailsSubtitle={(row) => {
              const { code, name, party, status } = describeRecord(config, row);
              return <RecordLine code={name && code} name={[itemName, party].filter(Boolean).join(" · ")} status={status} />;
            }}
            rowDetailsExtra={config.customRecord || config.detailsExtra ? (row) => (
              <>
                {config.detailsExtra?.(row)}
                {config.customRecord && <CustomFieldsPanel record={config.customRecord} id={row.id as number} />}
              </>
            ) : undefined}
            rowDetailsActions={(row) => canEdit(row) && <DrawerEditButton onClick={() => void openEdit(row)} />}
            suspendRowDetails={resourceForm.isOpen}
          />
        </div>
      </div>

      {/* React passes events from the portalled drawer (and its calendar) up to this wrapper */}
      <div className="contents" onPointerDownCapture={resourceForm.markUsed} onKeyDownCapture={resourceForm.markUsed}>
        <Dragger
          isOpen={resourceForm.isOpen}
          title={`${t(editingRow ? "Edit" : "Add")} ${itemName}`}
          subtitle={editing ? <RecordLine code={editing.code} name={editing.name || editing.party} status={editing.status} /> : config.formSubtitle}
          onClose={resourceForm.requestClose}
          onSubmit={resourceForm.submit}
          submitLabel={t(editingRow ? "Update" : "Create")}
          submitting={resourceForm.submitting}
          wide={config.drawerWide}
          content={resourceForm.isOpen && config.renderCustomForm?.({
            form, setForm, editingRow, options,
            onClose: resourceForm.requestClose, onSubmit: resourceForm.submit, submitting: resourceForm.submitting,
          })}
        >
          {resourceForm.isOpen && <FormBody config={config} options={options} resourceForm={resourceForm} />}
        </Dragger>
      </div>

      <ConfirmDialog
        isOpen={pendingChange !== null}
        variant={pendingChange?.button.tone}
        title={pendingChange ? `${t(pendingChange.button.label)} ${itemName}?` : undefined}
        message={pendingChange ? pendingChange.button.question(pendingChange.row) : ""}
        confirmLabel={pendingChange?.button.label}
        onConfirm={() => {
          if (pendingChange) void applyChange(pendingChange);
          setPendingChange(null);
        }}
        onCancel={() => setPendingChange(null)}
      />

      {createPortal(
        <ConfirmDialog
          isOpen={resourceForm.discard.isOpen}
          variant="warning"
          title="Discard changes?"
          message="Your changes will be lost."
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          onConfirm={resourceForm.discard.confirm}
          onCancel={resourceForm.discard.cancel}
        />,
        document.body
      )}

      <DynamicPopup
        isPopupOpen={Boolean(deleteRow)}
        setIsPopupOpen={(open) => !open && setDeleteRow(null)}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100 dark:bg-red-950/50"
        innerText={config.deleteWording ? `${deleteLabel}?` : `${deleteLabel} ${itemName}`}
        subText={t(config.deleteWording?.question ?? "Are you sure you want to delete this record? This action cannot be undone.")}
        confirmLabel={deleteLabel}
        cancelLabel={t(config.deleteWording ? "Keep it" : "Cancel")}
        onConfirm={confirmDelete}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
}

function useScope({ scope }: PurchaseResourceConfig) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const id = scope && params.get(scope.idParam);
  const name = scope && params.get(scope.nameParam);
  return useMemo(
    () => (scope && id ? { id, name: name || `#${id}`, label: t(scope.label), clear: () => navigate(pathname) } : null),
    [scope, id, name, navigate, pathname]
  );
}

type FormBodyProps = Pick<Parameters<typeof useResourceForm>[0], "config" | "options"> & { resourceForm: ReturnType<typeof useResourceForm> };

function FormBody({ config, options, resourceForm }: FormBodyProps) {
  const { form, setForm, editingRow, visibleFields, submitAttempted } = resourceForm;
  const extras = config.renderFormExtras?.({ form, setForm, editingRow, options });
  const usesSections = config.fields.some((field) => field.section);
  const extrasSection = config.formExtrasSection || "Items";

  const sections: { label: string; fields: typeof visibleFields }[] = [];
  visibleFields.forEach((field) => {
    const label = field.section ?? sections[sections.length - 1]?.label ?? "Details";
    const section = sections.find((item) => item.label === label);
    if (section) section.fields.push(field);
    else sections.push({ label, fields: [field] });
  });
  if (extras && !sections.some((section) => section.label === extrasSection)) sections.push({ label: extrasSection, fields: [] });

  const extrasNode = extras && (
    <div className="md:col-span-2">
      {extras}
      {submitAttempted && resourceForm.formProblems().map((text) => (
        <p key={text} className="mt-1 px-1 text-xs font-medium text-red-600 dark:text-red-400" role="alert">{text}</p>
      ))}
    </div>
  );

  return sections.map((section) => (
    <DrawerSection key={section.label} title={usesSections && t(section.label)}>
      <DrawerFields>
        {section.fields.map((field) => (
          <FormField
            key={field.name}
            field={field}
            form={form}
            options={options}
            readOnly={Boolean(editingRow && field.readOnlyOnEdit)}
            error={resourceForm.errorOf(field.name)}
            onChange={(value) => resourceForm.setField(field, value)}
            onTouched={() => resourceForm.touch(field.name)}
          />
        ))}
        {section.label === extrasSection && extrasNode}
      </DrawerFields>
    </DrawerSection>
  ));
}
