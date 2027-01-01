import React, { useEffect, useState, ChangeEvent, FormEvent, useMemo } from "react";
import PaginatedPopup from "../../components/common/unpopup";
import axios from "axios";
import {
  PencilSquareIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  DocumentTextIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import DynamicPopup from "../../components/common/Popup";
import StatsCard from "../../components/common/Statscard";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import FilterPopover from "../../components/common/filter";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { usePermissions } from "../../access/usePermissions";
import { apiError } from "../../utils/apiError";
import { formatNumber } from "../../company/format";

import { t } from "../../i18n/i18n";
interface TaxDetail {
  id: number;
  taxCode?: string;
  taxDescription?: string;
  taxRate?: number;
  taxAmount?: number;
  // INPUT (on purchases) / OUTPUT (on sales) / OTHER; older answers spelt it "taxCatagory"
  taxCategory?: string;
  taxCatagory?: string;
  taxTypeName?: string;
  taxType?: { id: number; taxName?: string; taxRate?: number } | null;
}

interface TaxTypeOption {
  id: number;
  taxName: string;
  taxRate?: number;
  isActive?: boolean;
}

const TAX_TYPES_API = "/v1/api/invoice/tax-types";
const CATEGORY_OPTIONS = [
  { id: "INPUT", name: "Input (on purchases)" },
  { id: "OUTPUT", name: "Output (on sales)" },
  { id: "OTHER", name: "Other" },
];
const categoryOf = (d: { taxCategory?: string; taxCatagory?: string }) => d.taxCategory || d.taxCatagory || "";

const API_URL = "/v1/api/invoice/tax-details";
const PAGE_SIZE = 10;

const TaxDetails: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const token = localStorage.getItem("accessToken");
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  const [listError, setListError] = useState<unknown>(null);
  const [taxDetails, setTaxDetails] = useState<TaxDetail[]>([]);
  const [form, setForm] = useState<Partial<TaxDetail>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDeletePopup, setShowDeletePopup] = useState(false);
  const [taxDetailToDelete, setTaxDetailToDelete] = useState<TaxDetail | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");
  // Common → Tax Types: the codes and rates a tax detail belongs to
  const [taxTypes, setTaxTypes] = useState<TaxTypeOption[]>([]);
  useEffect(() => {
    axios.get<TaxTypeOption[]>(TAX_TYPES_API, { headers })
      .then((res) => setTaxTypes(Array.isArray(res.data) ? res.data : []))
      .catch(() => setTaxTypes([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchTaxDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchTaxDetails = async () => {
    setListError(null);
    try {
      setIsLoading(true);
      const res = await axios.get<TaxDetail[]>(API_URL, { headers });
      setTaxDetails(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setListError(err);
      console.error("Error fetching tax details", err);
      ToasterService.error("Failed to load tax details");
      setTaxDetails([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.taxCode?.trim()) {
      ToasterService.error("Tax code is required");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        taxCode: form.taxCode?.trim(),
        taxDescription: form.taxDescription || null,
        taxRate: form.taxRate === undefined || String(form.taxRate) === "" ? null : Number(form.taxRate),
        taxAmount: form.taxAmount === undefined || String(form.taxAmount) === "" ? null : Number(form.taxAmount),
        taxCategory: categoryOf(form) || null,
        taxType: form.taxType?.id ? { id: form.taxType.id } : null,
      };
      if (payload.taxRate !== null && (payload.taxRate < 0 || payload.taxRate > 100)) {
        ToasterService.error("The tax rate must be from 0 to 100%");
        setSubmitting(false);
        return;
      }
      const res =
        editingId !== null
          ? await axios.put(`${API_URL}/${editingId}`, payload, { headers })
          : await axios.post(API_URL, payload, { headers });
      if (res.status === 200 || res.status === 201) {
        ToasterService.success(editingId !== null ? "Tax detail updated successfully!" : "Tax detail added successfully!");
        setShowFormModal(false);
        setForm({});
        setEditingId(null);
        await fetchTaxDetails();
      }
    } catch (err) {
      ToasterService.error(apiError(err, "Failed to save tax detail"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (taxDetail: TaxDetail) => {
    setForm(taxDetail);
    setEditingId(taxDetail.id);
    setShowFormModal(true);
  };

  const openCreate = () => {
    setShowFormModal(true);
    setForm({});
    setEditingId(null);
  };

  const closeModal = () => {
    setShowFormModal(false);
    setEditingId(null);
    setForm({});
  };

  const handleDelete = (taxDetail: TaxDetail) => {
    setTaxDetailToDelete(taxDetail);
    setShowDeletePopup(true);
  };

  const confirmDelete = async () => {
    if (!taxDetailToDelete) return;
    try {
      await axios.delete(`${API_URL}/${taxDetailToDelete.id}`, { headers });
      ToasterService.success("Tax detail deleted successfully!");
      setShowDeletePopup(false);
      setTaxDetailToDelete(null);
      fetchTaxDetails();
    } catch (err) {
      ToasterService.error(apiError(err, "Failed to delete tax detail"));
    }
  };

  const filteredTaxDetails = useMemo(() => {
    return taxDetails.filter((taxDetail) => {
      const term = search.toLowerCase();
      const matchesSearch =
        (taxDetail.taxCode || "").toLowerCase().includes(term) ||
        (taxDetail.taxDescription || "").toLowerCase().includes(term) ||
        categoryOf(taxDetail).toLowerCase().includes(term);

      let matchesFilter = true;
      if (activeFilter === "INPUT") {
        matchesFilter = categoryOf(taxDetail) === "INPUT";
      } else if (activeFilter === "OUTPUT") {
        matchesFilter = categoryOf(taxDetail) === "OUTPUT";
      }

      return matchesSearch && matchesFilter;
    });
  }, [taxDetails, search, activeFilter]);

  const stats = useMemo(
    () => ({
      total: taxDetails.length,
      input: taxDetails.filter((t) => categoryOf(t) === "INPUT").length,
      output: taxDetails.filter((t) => categoryOf(t) === "OUTPUT").length,
      // Net tax: output tax collected less input tax paid (rows without a category aren't counted)
      netTax: taxDetails.reduce((acc, t) => acc + (categoryOf(t) === "OUTPUT" ? 1 : categoryOf(t) === "INPUT" ? -1 : 0) * Number(t.taxAmount || 0), 0),
    }),
    [taxDetails]
  );

  const tableColumns: ColumnDef<TaxDetail>[] = [
    {
      key: "taxCode",
      label: "Tax Code",
      sortable: true,
      headerClassName: "w-[15%] text-left",
      className: "w-[15%]",
      render: (taxDetail) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-cyan-500/10 to-blue-500/10 border border-cyan-500/10 flex items-center justify-center flex-shrink-0 shadow-sm">
            <DocumentTextIcon className="h-4 w-4 text-cyan-600" />
          </div>
          <span className="text-sm font-semibold text-slate-900 truncate leading-snug">
            {taxDetail.taxCode || "N/A"}
          </span>
        </div>
      ),
    },
    {
      key: "taxDescription",
      label: "Description",
      sortable: true,
      headerClassName: "w-[25%] text-left",
      className: "w-[25%]",
      render: (taxDetail) => (
        <span className="text-sm text-slate-600 truncate" title={taxDetail.taxDescription}>
          {taxDetail.taxDescription || <span className="text-slate-400 italic">{t("No description")}</span>}
        </span>
      ),
    },
    {
      key: "taxRate",
      label: "Tax Rate",
      sortable: true,
      headerClassName: "w-[10%] text-left",
      className: "w-[10%]",
      sortValueGetter: (taxDetail) => Number(taxDetail.taxRate || 0),
      render: (taxDetail) => (
        <span className="text-sm text-slate-600">{taxDetail.taxRate != null ? `${taxDetail.taxRate}%` : "N/A"}</span>
      ),
    },
    {
      key: "taxAmount",
      label: "Tax Amount",
      sortable: true,
      headerClassName: "w-[15%] text-right",
      className: "w-[15%] text-right",
      sortValueGetter: (taxDetail) => Number(taxDetail.taxAmount || 0),
      render: (taxDetail) => (
        <span className="text-sm font-semibold text-slate-700">
          {formatNumber(Number(taxDetail.taxAmount || 0))}
        </span>
      ),
    },
    {
      key: "taxCategory",
      label: "Category",
      sortable: true,
      headerClassName: "w-[15%] text-left",
      className: "w-[15%]",
      render: (taxDetail) => (
        <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-200/40">
          {CATEGORY_OPTIONS.find((o) => o.id === categoryOf(taxDetail))?.name.split(" (")[0] || t("Not set")}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "w-[20%] text-right pr-4",
      className: "w-[20%] text-right",
      render: (taxDetail) => (
        <div className="flex items-center justify-end gap-0.5">
          {canUpdate && (<button
            type="button"
            onClick={() => handleEdit(taxDetail)}
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-50 hover:text-cyan-600"
            title={t("Edit Tax Detail")}
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>)}
          {canDelete && (<button
            type="button"
            onClick={() => handleDelete(taxDetail)}
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-50 hover:text-red-600"
            title={t("Delete Tax Detail")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Tax Details")} description="Manage tax details" />
      <PageBreadcrumb pageTitle="Tax Details" actions={canCreate ? <AddButton onClick={openCreate} label={t("Add Tax Detail")} /> : undefined} />

      <div className="w-full max-w-none px-0 sm:px-0 lg:px-0 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 my-5">
          <StatsCard
            label={t("Total Tax Details")}
            value={stats.total}
            gradient="from-cyan-50 to-blue-50"
            borderColor="border-cyan-100"
            labelColor="text-cyan-600"
          />
          <StatsCard
            label={t("Input Tax")}
            value={stats.input}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
          />
          <StatsCard
            label={t("Output Tax")}
            value={stats.output}
            gradient="from-orange-50 to-yellow-50"
            borderColor="border-orange-100"
            labelColor="text-orange-600"
          />
          <StatsCard
            label={t("Net Tax (output − input)")}
            value={formatNumber(stats.netTax)}
            gradient="from-purple-50 to-pink-50"
            borderColor="border-purple-100"
            labelColor="text-purple-600"
          />
        </div>

        <ReusableTable
          data={filteredTaxDetails}
          loadError={listError}
          onRetry={fetchTaxDetails}
          columns={tableColumns}
          pageSize={PAGE_SIZE}
          defaultSortKey="taxCode"
          defaultSortOrder="asc"
          loading={isLoading}
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <DocumentTextIcon className="h-12 w-12 text-gray-400 mb-3" />
              <p className="text-gray-500 text-sm mb-2">{t("No tax details found")}</p>
              {search || activeFilter !== "ALL" ? (
                <p className="text-gray-400 text-xs">{t("Try adjusting your search or filters")}</p>
              ) : (
                canCreate && <button
                  type="button"
                  onClick={() => openCreate()}
                  className="mt-1 text-cyan-600 hover:text-cyan-700 text-xs font-medium"
                >
                  {t("Create your first tax detail")}
                </button>
              )}
            </div>
          }
        />

        <PaginatedPopup
          isOpen={showFormModal}
          title={t(editingId !== null ? "Edit Tax Detail" : "Create New Tax Detail")}
          subtitle={t(editingId !== null ? "Update your tax detail" : "Add a new tax detail")}
          onClose={closeModal}
          onSubmit={handleSubmit}
          submitting={submitting}
          submitLabel={t(editingId !== null ? "Update Tax Detail" : "Create Tax Detail")}
          maxWidthClassName="max-w-2xl"
          tabs={[
            {
              label: "Basic Info",
              fields: [
                <FloatingSelect1
                  key="taxType"
                  label={t("Tax Type (Common → Tax Types)")}
                  name="taxType"
                  value={form.taxType?.id ?? ""}
                  onChange={(e) => {
                    const type = taxTypes.find((tt) => tt.id === Number(e.target.value));
                    setForm((prev) => ({
                      ...prev,
                      taxType: type ? { id: type.id, taxName: type.taxName, taxRate: type.taxRate } : null,
                      // The type's code and rate fill the line in (they can still be changed)
                      taxCode: type ? type.taxName : prev.taxCode,
                      taxRate: type && type.taxRate != null ? type.taxRate : prev.taxRate,
                    }));
                  }}
                  options={taxTypes.filter((tt) => tt.isActive !== false || tt.id === form.taxType?.id)
                    .map((tt) => ({ id: tt.id, name: `${tt.taxName}${tt.taxRate != null ? ` (${tt.taxRate}%)` : ""}` }))}
                />,
                <FloatingSelect1
                  key="taxCategory"
                  label={t("Category")}
                  name="taxCategory"
                  value={categoryOf(form)}
                  onChange={(e) => setForm((prev) => ({ ...prev, taxCategory: e.target.value, taxCatagory: undefined }))}
                  options={CATEGORY_OPTIONS}
                />,
                <FloatingInput
                  key="taxCode"
                  label={t("Tax Code")}
                  name="taxCode"
                  value={form.taxCode || ""}
                  onChange={handleChange}
                  required
                />,
                <FloatingInput
                  key="taxDescription"
                  label={t("Tax Description")}
                  name="taxDescription"
                  value={form.taxDescription || ""}
                  onChange={handleChange}
                />,
                <FloatingInput
                  key="taxRate"
                  label={t("Tax Rate (%)")}
                  name="taxRate"
                  type="number"
                  min={0}
                  max={100}
                  value={form.taxRate ?? ""}
                  onChange={handleChange}
                />,
                <FloatingInput
                  key="taxAmount"
                  label={t("Tax Amount")}
                  name="taxAmount"
                  type="number"
                  min={0}
                  value={form.taxAmount ?? ""}
                  onChange={handleChange}
                />,
              ],
            },
          ]}
        />

        <DynamicPopup
          isPopupOpen={showDeletePopup}
          setIsPopupOpen={setShowDeletePopup}
          icon={<TrashIcon className="h-6 w-6 text-red-600" />}
          iconBg="bg-red-100"
          innerText={t("Delete Tax Detail")}
          subText={
            taxDetailToDelete
              ? `Are you sure you want to delete "${taxDetailToDelete.taxCode}"? This action cannot be undone.`
              : "Are you sure you want to delete this tax detail?"
          }
          confirmLabel={t("Delete")}
          cancelLabel={t("Cancel")}
          onConfirm={confirmDelete}
          onCancel={() => setTaxDetailToDelete(null)}
          confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
        />

      </div>
    </>
  );
};

export default TaxDetails;
