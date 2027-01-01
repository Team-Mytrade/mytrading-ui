import { RowAction } from "../../../components/common/RowAction";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowDownTrayIcon, DocumentTextIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../Invoice/invoiceShared";
import { formatDate } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import { ExportButtons, FilterBar, Period, ReportColumn, SelectField, TotalCard, count, useSyncedParams } from "./reportKit";
import { CRM_DOCUMENTS_API, CrmDocument, DOCUMENT_TYPE_LABELS, ExpiryChip, documentTypeLabel, downloadCrmDocument } from "../../CRM/crmDocuments";

// Expiring customer documents (backlog 8.4.3 / F2): the trade licences, VAT certificates, contracts… of leads, deals
// and customers that expire soon or have expired, soonest first. A copy renewed by a later one is left out by the CRM.

interface Expiring {
  document: CrmDocument;
  daysLeft: number;
  link: string;
}

const MODULES = ["CRM"];
const WITHIN = ["30", "60", "90", "180", "365"];
const OWNER_LABELS: Record<string, string> = { CUSTOMER: "Customer", LEAD: "Lead", DEAL: "Deal" };
const AS_OF: Period = { preset: "all", from: "", to: "" };

export const CrmExpiringDocuments: React.FC = () => {
  const [params, setParams] = useSearchParams();
  // "" = the default 60 days (the select's first choice)
  const [choice, setChoice] = useState(WITHIN.includes(params.get("days") ?? "") && params.get("days") !== "60" ? (params.get("days") as string) : "");
  const within = choice || "60";
  const [kind, setKind] = useState(params.get("type") ?? "");
  const [owner, setOwner] = useState(params.get("owner") ?? "");
  const [listError, setListError] = useState<unknown>(null);
  const [items, setItems] = useState<Expiring[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<Expiring[]>(`${CRM_DOCUMENTS_API}/expiring`, { params: { days: within } });
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setListError(err);
      setItems([]);
      ToasterService.error(apiError(err, "Failed to load the expiring documents"));
    } finally {
      setLoading(false);
    }
  }, [within]);

  useEffect(() => {
    load();
  }, [load]);
  useSyncedParams(setParams, { days: choice, type: kind, owner });

  const rows = useMemo(
    () => items
      .filter((i) => (!kind || i.document.documentType === kind) && (!owner || i.document.ownerType === owner))
      .map((i) => ({ ...i, id: i.document.id })),
    [items, kind, owner]
  );
  type Row = (typeof rows)[number];
  const expired = rows.filter((r) => r.daysLeft < 0).length;
  const soon = rows.filter((r) => r.daysLeft >= 0 && r.daysLeft <= 30).length;
  const name = (r: Row) => r.document.title || documentTypeLabel(r.document.documentType);
  const left = (r: Row) => (r.daysLeft < 0 ? t("{count} days ago", { count: String(-r.daysLeft) }) : r.daysLeft === 0 ? t("Today") : t("in {count} days", { count: String(r.daysLeft) }));

  const columns: ColumnDef<Row>[] = [
    {
      key: "document",
      label: "Document",
      sortable: true,
      sortValueGetter: (r) => name(r),
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900 dark:text-gray-100">{name(r)}</span>
          {r.document.documentNumber && <span className="block text-xs text-slate-500">{r.document.documentNumber}</span>}
        </span>
      ),
    },
    {
      key: "owner",
      label: "Belongs to",
      sortable: true,
      sortValueGetter: (r) => r.document.ownerName ?? "",
      render: (r) => (
        <Link to={r.link} className="text-sm text-cyan-700 hover:underline dark:text-cyan-300">
          {r.document.ownerName}
          <span className="block text-xs text-slate-500">{t(OWNER_LABELS[r.document.ownerType] ?? r.document.ownerType)}</span>
        </Link>
      ),
    },
    {
      key: "daysLeft",
      label: "Expires",
      sortable: true,
      sortValueGetter: (r) => r.daysLeft,
      render: (r) => (
        <span className="text-sm">
          {r.document.expiryDate ? formatDate(r.document.expiryDate) : "—"}
          <span className="block text-xs text-slate-500">{left(r)}</span>
        </span>
      ),
    },
    { key: "state", label: "Status", render: (r) => <ExpiryChip expiryDate={r.document.expiryDate} /> },
    {
      key: "file",
      label: "File",
      render: (r) =>
        r.document.hasFile ? (
          <RowAction icon={ArrowDownTrayIcon} label={t("Download")} onClick={() => downloadCrmDocument(r.document)} />
        ) : (
          <span className="text-xs italic text-slate-400">{t("No file yet")}</span>
        ),
    },
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Document", value: (r) => name(r) },
    { label: "Number", value: (r) => r.document.documentNumber ?? "" },
    { label: "Belongs to", value: (r) => r.document.ownerName ?? "" },
    { label: "Record", value: (r) => t(OWNER_LABELS[r.document.ownerType] ?? r.document.ownerType) },
    { label: "Expires", value: (r) => (r.document.expiryDate ? formatDate(r.document.expiryDate) : "") },
    { label: "Days left", value: (r) => r.daysLeft, format: "number" },
  ];
  const kindOptions = Object.keys(DOCUMENT_TYPE_LABELS).map((type) => ({ value: type, label: documentTypeLabel(type) }));
  const ownerOptions = Object.entries(OWNER_LABELS).map(([value, label]) => ({ value, label: t(label) }));
  const details = [
    { label: "Expiring within", value: t("{count} days", { count: within }) },
    ...(kind ? [{ label: "Kind", value: documentTypeLabel(kind) }] : []),
    ...(owner ? [{ label: "Belongs to", value: t(OWNER_LABELS[owner]) }] : []),
  ];

  return (
    <>
      <PageMeta title={t("Expiring Customer Documents")} description="Trade licences, VAT certificates and contracts that expire soon" />
      <PageBreadcrumb pageTitle="Expiring Customer Documents" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0}
            report={{ title: "Expiring Customer Documents", period: AS_OF, columns: exportColumns, rows, details }} />}>
          <SelectField label="Expiring within" value={choice} allLabel={t("{count} days", { count: "60" })}
            options={WITHIN.filter((d) => d !== "60").map((d) => ({ value: d, label: t("{count} days", { count: d }) }))}
            onChange={setChoice} />
          <SelectField label="Kind" value={kind} options={kindOptions} allLabel="All kinds" onChange={setKind} />
          <SelectField label="Belongs to" value={owner} options={ownerOptions} allLabel="Leads, deals and customers" onChange={setOwner} />
        </FilterBar>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <TotalCard label="Expired" tone="red" value={String(expired)} hint={t("Ask for the renewed copy")} />
          <TotalCard label="Within 30 days" tone="cyan" value={String(soon)} hint={count(soon, "document", "documents")} />
          <TotalCard label="On this list" value={String(rows.length)} hint={t("Expiring within {count} days", { count: within })} />
        </div>
        <p className="text-xs text-slate-500">
          {t("Documents kept with leads, deals and customers that expire within the days chosen, and those already expired. A document renewed by a later copy of the same kind isn't listed. The people of each record get bell reminders before (CRM Settings → Document reminders).")}
        </p>
        <ReusableTable data={rows} loadError={listError} onRetry={load} columns={columns} pageSize={25} loading={loading} defaultSortKey="daysLeft" defaultSortOrder="asc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <DocumentTextIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{t("No document expires in this time")}</p>
            </div>
          } />
      </div>
    </>
  );
};

export default CrmExpiringDocuments;
