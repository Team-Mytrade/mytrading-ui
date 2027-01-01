import { useToolbarSearch } from "../../components/common/useToolbarSearch";
import React, { useEffect, useState, ChangeEvent, FormEvent, useMemo } from "react";
import PaginatedPopup from "../../components/common/unpopup";
import axios from "axios";
import {
  PencilSquareIcon,
  TrashIcon,
  DocumentPlusIcon,
  DocumentTextIcon,
  ReceiptRefundIcon,
  TruckIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import DynamicPopup from "../../components/common/Popup";
import StatsCard from "../../components/common/Statscard";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import FilterPopover from "../../components/common/filter";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { usePermissions } from "../../access/usePermissions";
import { CostCentre, GeneralAccount, INVOICE_API, accountLabel, apiError, costCentreLabel, dateLabel, labelOf, money, todayInput } from "./invoiceShared";
import { ActionButton, DialogFooter } from "./invoiceUi";
import BillFromGrnDialog from "./BillFromGrnDialog";
import { BillChecks, BillCoding, CodingField } from "../../smartchecks/SmartCheckPanels";
import { BillCodingAi } from "../../smartchecks/ExpenseCodingAi";
import { OneOffBadge, OneOffButton, OneOffField } from "./OneOffMark";
import { markOneOff } from "./oneOff";
import { BilledByRule } from "./AutoBill";
import { companyCurrency } from "../../company/format";
import { useCompany } from "../../company/companyApi";
import { BillGst, BillGstField, BillGstLine, billTg } from "./billGst";
import SelfInvoiceDialog from "./SelfInvoiceDialog";
import { ti } from "./indiaEInvoice";

import { t } from "../../i18n/i18n";
import CustomFieldsPanel from "../../customfields/CustomFieldsPanel";
import { useTextMatch } from "../../names/arabicNames";
interface PurchaseInvoice {
  id: number;
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  totalAmount?: number;
  // Input VAT: part of the total, or for reverse charge self-assessed on top of it
  taxableAmount?: number | null;
  taxAmount?: number | null;
  reverseCharge?: boolean | null;
  purchaseInvoiceStatus?: string;
  currency?: string;
  referenceNumber?: string;
  notes?: string;
  costCentreId?: number | string | null;
  // The expense account its cost posts to; none = Purchases and expenses
  expenseAccountId?: number | string | null;
  exchangeRate?: number | null;
  vendor?: { id: number; name?: string } | null;
  vendorId?: string;
  // Bills made from a goods receipt; their amount follows the receipt (corrections are debit notes)
  grnId?: number | null;
  grnNumber?: string | null;
  createdBy?: string | null;
  poNumber?: string | null;
  landedCostReference?: string | null;
  consignmentReference?: string | null;
  opening?: boolean | null;
  // FIN-8: a one-off item
  oneOff?: boolean | null;
  // TAX-3: India's tax by kind; gstTreatment is the person's choice (INTRA, INTER), none = the vendor's state
  gst?: BillGst | null;
  gstTreatment?: string | null;
  // LEAD-20: the supplier's GSTIN and state (96: abroad) when the bill was saved
  vendorGstin?: string | null;
  supplierState?: string | null;
}

// A bill for goods, landed costs or from before go-live isn't in the profit and loss, so it can't be one-off or have an expense account
const hasExpense = (bill: Partial<PurchaseInvoice>) => !bill.grnId && !bill.landedCostReference && !bill.consignmentReference && !bill.opening;

// India: under reverse charge the company makes the invoice when the supplier has no GSTIN, and for a service from abroad
const needsSelfInvoice = (bill: Partial<PurchaseInvoice>) =>
  Boolean(bill.reverseCharge) && !bill.vendorGstin && !bill.opening && bill.purchaseInvoiceStatus !== "CANCELLED" && !(bill.supplierState === "96" && bill.grnId);

/**
 * Fields accepted when creating or updating a purchase invoice. The payment status follows
 * the payable (vendor payments), so it is not sent.
 */
interface PurchaseInvoicePayload {
  invoiceNumber: string;
  invoiceDate?: string;
  dueDate?: string;
  totalAmount: number;
  taxAmount: number;
  reverseCharge: boolean;
  currency: string;
  referenceNumber?: string;
  notes?: string;
  costCentreId: number | null;
  expenseAccountId: number | null;
  oneOff?: boolean;
  gstTreatment?: string | null;
  vendor: { id: number };
}

interface Vendor {
  id: number;
  name: string;
}

const API_URL = `${INVOICE_API}/purchase-invoices`;
// Purchase and Finance share the vendor list kept in the common service
const COMMON_VENDORS_API = "/v1/api/common/vendors";
const PAGE_SIZE = 10;

const statusTone = (status?: string) => {
  switch (status) {
    case "PAID":
    case "COMPLETED":
    case "APPROVED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200/40";
    case "PARTIALLY_PAID":
    case "PENDING":
      return "bg-yellow-50 text-yellow-700 border-yellow-200/40";
    case "OVERDUE":
    case "CANCELLED":
    case "VOID":
    case "REJECTED":
    case "FAILED":
      return "bg-red-50 text-red-700 border-red-200/40";
    default:
      return "bg-gray-50 text-gray-700 border-gray-200/40";
  }
};

const PurchaseInvoices: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const { company } = useCompany();
  const gstCompany = company?.taxRegime === "GST";
  const token = localStorage.getItem("accessToken");
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  const [listError, setListError] = useState<unknown>(null);
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>([]);
  const [form, setForm] = useState<Partial<PurchaseInvoice>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDeletePopup, setShowDeletePopup] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<PurchaseInvoice | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // The list toolbar's search (beside the stat cards); this page matches it itself
  const search = useToolbarSearch();
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [centres, setCentres] = useState<CostCentre[]>([]);
  const [accounts, setAccounts] = useState<GeneralAccount[]>([]);
  const [billingFromGrn, setBillingFromGrn] = useState(false);
  const [debitFor, setDebitFor] = useState<PurchaseInvoice | null>(null);
  const [debitForm, setDebitForm] = useState({ amount: "", noteDate: todayInput(), reason: "" });
  const [debitBusy, setDebitBusy] = useState(false);
  const [selfInvoiceFor, setSelfInvoiceFor] = useState<PurchaseInvoice | null>(null);

  const openDebitNote = (invoice: PurchaseInvoice) => {
    setDebitForm({ amount: "", noteDate: todayInput(), reason: "" });
    setDebitFor(invoice);
  };

  const saveDebitNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!debitFor) return;
    const amount = Number(debitForm.amount);
    if (!amount || amount <= 0) return ToasterService.error("Enter the debit note amount");
    if (!debitForm.reason.trim()) return ToasterService.error("Say what the debit note is for");
    setDebitBusy(true);
    try {
      await axios.post(`${INVOICE_API}/debit-notes`, {
        purchaseInvoiceId: debitFor.id,
        amount,
        noteDate: debitForm.noteDate || null,
        reason: debitForm.reason.trim(),
      }, { headers });
      ToasterService.success(`Debit note of ${money(amount, debitFor.currency)} taken off bill ${debitFor.invoiceNumber}`);
      setDebitFor(null);
      await fetchPurchaseInvoices();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save the debit note"));
    } finally {
      setDebitBusy(false);
    }
  };

  useEffect(() => {
    fetchPurchaseInvoices();
    axios
      .get<Vendor[]>(COMMON_VENDORS_API, { headers })
      .then((res) => setVendors(Array.isArray(res.data) ? res.data : []))
      .catch(() => setVendors([]));
    axios
      .get<CostCentre[]>(`${INVOICE_API}/cost-centres`, { headers })
      .then((res) => setCentres(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCentres([]));
    axios
      .get<GeneralAccount[]>(`${INVOICE_API}/general-accounts`, { headers })
      .then((res) => setAccounts((Array.isArray(res.data) ? res.data : []).filter((a) => a.accountType === "EXPENSE").sort((a, b) => a.accountCode.localeCompare(b.accountCode))))
      .catch(() => setAccounts([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchPurchaseInvoices = async () => {
    setListError(null);
    try {
      setIsLoading(true);
      const res = await axios.get<PurchaseInvoice[]>(API_URL, { headers });
      setPurchaseInvoices(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setListError(err);
      ToasterService.error(apiError(err, "Failed to load purchase invoices"));
      setPurchaseInvoices([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.vendorId) {
      ToasterService.error("Choose the vendor");
      return;
    }
    if (!form.invoiceNumber?.trim()) {
      ToasterService.error("Enter the vendor's invoice number");
      return;
    }

    const totalAmount = Number(form.totalAmount ?? 0);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      ToasterService.error("Enter the bill amount");
      return;
    }

    const taxAmount = Number(form.taxAmount ?? 0);
    if (!Number.isFinite(taxAmount) || taxAmount < 0) {
      ToasterService.error("VAT cannot be negative");
      return;
    }
    if (!form.reverseCharge && taxAmount >= totalAmount) {
      ToasterService.error("The VAT must be less than the bill amount, which includes it");
      return;
    }

    const payload: PurchaseInvoicePayload = {
      invoiceNumber: form.invoiceNumber.trim(),
      invoiceDate: form.invoiceDate || undefined,
      dueDate: form.dueDate || undefined,
      totalAmount,
      taxAmount,
      reverseCharge: Boolean(form.reverseCharge),
      currency: form.currency?.trim() || companyCurrency(),
      referenceNumber: form.referenceNumber?.trim() || undefined,
      notes: form.notes?.trim() || undefined,
      costCentreId: form.costCentreId ? Number(form.costCentreId) : null,
      expenseAccountId: hasExpense(form) && form.expenseAccountId ? Number(form.expenseAccountId) : null,
      ...(hasExpense(form) ? { oneOff: Boolean(form.oneOff) } : {}),
      // Always sent, as an update without it goes back to the vendor's state
      gstTreatment: form.gstTreatment || null,
      vendor: { id: Number(form.vendorId) },
    };

    setSubmitting(true);
    try {
      const res =
        editingId !== null
          ? await axios.put(`${API_URL}/${editingId}`, payload, { headers })
          : await axios.post<PurchaseInvoice>(API_URL, payload, { headers });
      if (res.status === 200 || res.status === 201) {
        ToasterService.success(editingId !== null ? "Purchase invoice updated" : "Purchase invoice added; it is now in Accounts Payable");
        setShowFormModal(false);
        setForm({});
        setEditingId(null);
        // The next step for such a bill, while it is at hand
        if (gstCompany && editingId === null && canCreate && needsSelfInvoice(res.data)) setSelfInvoiceFor(res.data);
        await fetchPurchaseInvoices();
      }
    } catch (err) {
      ToasterService.error(apiError(err, "Failed to save purchase invoice"));
    } finally {
      setSubmitting(false);
    }
  };

  // Coding suggestions (smart check) on a new bill: what the vendor's earlier bills had
  const datePlus = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  const taxAt = (rate: number) => {
    const total = Number(form.totalAmount ?? 0);
    return String(Math.round((form.reverseCharge ? (total * rate) / 100 : (total * rate) / (100 + rate)) * 100) / 100);
  };
  const isCoded = (f: CodingField) => {
    if (f.field === "COST_CENTRE") return String(form.costCentreId ?? "") === f.value;
    if (f.field === "ACCOUNT") return String(form.expenseAccountId ?? "") === f.value;
    if (f.field === "REVERSE_CHARGE") return Boolean(form.reverseCharge);
    // Offered once there is an amount, or a date, to work it out from
    if (f.field === "TAX_RATE") return !(Number(form.totalAmount ?? 0) > 0) || Number(form.taxAmount || 0) === Number(taxAt(Number(f.value)));
    if (f.field === "CREDIT_DAYS") return !form.invoiceDate || form.dueDate === datePlus(form.invoiceDate, Number(f.value));
    return true;
  };
  const useCoding = (f: CodingField) => {
    if (f.field === "COST_CENTRE") setForm({ ...form, costCentreId: f.value });
    if (f.field === "ACCOUNT") setForm({ ...form, expenseAccountId: f.value });
    if (f.field === "REVERSE_CHARGE") setForm({ ...form, reverseCharge: true });
    if (f.field === "TAX_RATE") setForm({ ...form, taxAmount: Number(taxAt(Number(f.value))) });
    if (f.field === "CREDIT_DAYS" && form.invoiceDate) setForm({ ...form, dueDate: datePlus(form.invoiceDate, Number(f.value)) });
  };

  const openAccount = (a: GeneralAccount) => a.isActive !== false && a.allowTransactions !== false;
  const chosenAccount = form.expenseAccountId ? String(form.expenseAccountId) : "";
  const accountOptions = accounts.filter((a) => openAccount(a) || String(a.id) === chosenAccount).map((a) => ({ id: String(a.id), name: accountLabel(a) }));
  // The accounts could not be read: the bill still keeps the one it has
  if (chosenAccount && !accountOptions.some((o) => o.id === chosenAccount)) accountOptions.push({ id: chosenAccount, name: t("The bill's account") });
  const hasCentres = centres.some((c) => c.active);

  const handleEdit = (invoice: PurchaseInvoice) => {
    setForm({ ...invoice, vendorId: invoice.vendor?.id ? String(invoice.vendor.id) : "" });
    setEditingId(invoice.id);
    setShowFormModal(true);
  };

  const openCreate = () => {
    setShowFormModal(true);
    setForm({ currency: companyCurrency(), vendorId: "" });
    setEditingId(null);
  };

  const closeModal = () => {
    setShowFormModal(false);
    setEditingId(null);
    setForm({});
  };

  const toggleOneOff = async (invoice: PurchaseInvoice) => {
    try {
      const { data } = (await markOneOff("purchase-invoices", invoice.id, !invoice.oneOff)) as { data: PurchaseInvoice };
      ToasterService.success(t(data.oneOff ? "{number} is marked one-off" : "{number} is no longer one-off", { number: invoice.invoiceNumber ?? "" }));
      await fetchPurchaseInvoices();
    } catch (err) {
      ToasterService.error(apiError(err, t("The mark could not be changed")));
    }
  };

  const handleDelete = (invoice: PurchaseInvoice) => {
    setInvoiceToDelete(invoice);
    setShowDeletePopup(true);
  };

  const confirmDelete = async () => {
    if (!invoiceToDelete) return;
    try {
      await axios.delete(`${API_URL}/${invoiceToDelete.id}`, { headers });
      ToasterService.success("Purchase invoice deleted successfully!");
      setShowDeletePopup(false);
      setInvoiceToDelete(null);
      fetchPurchaseInvoices();
    } catch (err) {
      setShowDeletePopup(false);
      ToasterService.error(apiError(err, "Failed to delete purchase invoice"));
    }
  };

  const matches = useTextMatch(search);
  const filteredInvoices = useMemo(() => {
    return purchaseInvoices.filter((invoice) => {
      const matchesSearch = matches(invoice.invoiceNumber, invoice.vendor?.name, invoice.referenceNumber, invoice.purchaseInvoiceStatus);

      let matchesFilter = true;
      if (activeFilter === "PAID") {
        matchesFilter = invoice.purchaseInvoiceStatus === "PAID";
      } else if (activeFilter === "OPEN") {
        matchesFilter = invoice.purchaseInvoiceStatus === "OPEN" || invoice.purchaseInvoiceStatus === "PARTIALLY_PAID";
      } else if (activeFilter === "OVERDUE") {
        matchesFilter = invoice.purchaseInvoiceStatus === "OVERDUE";
      }

      return matchesSearch && matchesFilter;
    });
  }, [purchaseInvoices, search, activeFilter]);

  const stats = useMemo(
    () => ({
      total: purchaseInvoices.length,
      paid: purchaseInvoices.filter((i) => i.purchaseInvoiceStatus === "PAID").length,
      open: purchaseInvoices.filter((i) => i.purchaseInvoiceStatus === "OPEN" || i.purchaseInvoiceStatus === "PARTIALLY_PAID").length,
      // In the company's currency, at each bill's own rate
      totalAmount: purchaseInvoices.reduce((acc, i) => acc + Number(i.totalAmount || 0) * Number(i.exchangeRate ?? 1), 0),
    }),
    [purchaseInvoices]
  );

  const tableColumns: ColumnDef<PurchaseInvoice>[] = [
    {
      key: "invoiceNumber",
      label: "Invoice Number",
      sortable: true,
      headerClassName: "w-[15%] text-left",
      className: "w-[15%]",
      render: (invoice) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-cyan-500/10 to-blue-500/10 border border-cyan-500/10 flex items-center justify-center flex-shrink-0 shadow-sm">
            <DocumentTextIcon className="h-4 w-4 text-cyan-600" />
          </div>
          <span className="text-sm font-semibold text-slate-900 truncate leading-snug">
            {invoice.invoiceNumber || "N/A"}
            {invoice.oneOff && <span className="ms-1.5"><OneOffBadge /></span>}
            {invoice.grnNumber && (
              <span className="block text-xs font-normal text-slate-400">{t("from")} {invoice.grnNumber}{invoice.poNumber ? ` · ${invoice.poNumber}` : ""}</span>
            )}
            {invoice.createdBy && <span className="mt-0.5 block [&>span]:px-1.5"><BilledByRule createdBy={invoice.createdBy} /></span>}
          </span>
        </div>
      ),
    },
    {
      key: "vendor",
      label: "Vendor",
      sortable: true,
      headerClassName: "w-[14%] text-left",
      className: "w-[14%]",
      sortValueGetter: (invoice) => invoice.vendor?.name ?? "",
      render: (invoice) => {
        const account = invoice.expenseAccountId ? accounts.find((a) => a.id === Number(invoice.expenseAccountId)) : undefined;
        return (
          <span className="text-sm text-slate-700">
            {invoice.vendor?.name ?? "—"}
            {account && <span className="block text-xs text-slate-400"><bdi>{accountLabel(account)}</bdi></span>}
          </span>
        );
      },
    },
    {
      key: "invoiceDate",
      label: "Invoice Date",
      sortable: true,
      headerClassName: "w-[10%] text-left",
      className: "w-[10%]",
      render: (invoice) => (
        <span className="text-sm text-slate-600">
          {dateLabel(invoice.invoiceDate)}
        </span>
      ),
    },
    {
      key: "dueDate",
      label: "Due Date",
      sortable: true,
      headerClassName: "w-[10%] text-left",
      className: "w-[10%]",
      render: (invoice) => (
        <span className="text-sm text-slate-600">
          {dateLabel(invoice.dueDate)}
        </span>
      ),
    },
    {
      key: "totalAmount",
      label: "Total Amount",
      sortable: true,
      headerClassName: "w-[13%] text-right",
      className: "w-[13%] text-right",
      sortValueGetter: (invoice) => Number(invoice.totalAmount || 0),
      render: (invoice) => (
        <span className="text-sm font-semibold text-slate-700">
          {money(invoice.totalAmount, invoice.currency)}
        </span>
      ),
    },
    {
      key: "taxAmount",
      label: gstCompany ? billTg("GST") : "VAT",
      sortable: true,
      headerClassName: "w-[10%] text-right",
      className: "w-[10%] text-right",
      sortValueGetter: (invoice) => Number(invoice.taxAmount || 0),
      render: (invoice) => (
        <span className="text-sm text-slate-600" title={invoice.reverseCharge ? "Reverse charge: self-assessed, not paid to the vendor" : undefined}>
          {invoice.taxAmount ? money(invoice.taxAmount, invoice.currency) : "—"}
          {invoice.reverseCharge ? " (RC)" : ""}
          {gstCompany && Boolean(invoice.taxAmount) && !invoice.opening && <BillGstLine gst={invoice.gst} currency={invoice.currency} />}
        </span>
      ),
    },
    {
      key: "purchaseInvoiceStatus",
      label: "Status",
      sortable: true,
      headerClassName: "w-[12%] text-left",
      className: "w-[12%]",
      render: (invoice) => (
        <span className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full border ${statusTone(invoice.purchaseInvoiceStatus)}`}>
          {invoice.purchaseInvoiceStatus ? labelOf(invoice.purchaseInvoiceStatus) : "N/A"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "w-[12%] text-right pr-4",
      className: "w-[12%] text-right",
      render: (invoice) => (
        <div className="flex items-center justify-end gap-0.5">
          {canUpdate && (hasExpense(invoice) || invoice.oneOff) && <OneOffButton marked={Boolean(invoice.oneOff)} onClick={() => void toggleOneOff(invoice)} />}
          {gstCompany && needsSelfInvoice(invoice) && (
            <button
              type="button"
              onClick={() => setSelfInvoiceFor(invoice)}
              className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-50 hover:text-cyan-600"
              title={ti("Self-invoice")}
              aria-label={ti("Self-invoice")}
            >
              <DocumentPlusIcon className="h-4 w-4" />
            </button>
          )}
          {canCreate && ["OPEN", "PARTIALLY_PAID", "OVERDUE"].includes(invoice.purchaseInvoiceStatus ?? "") && (
            <button
              type="button"
              onClick={() => openDebitNote(invoice)}
              className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-amber-50 hover:text-amber-600"
              title={t("Debit note")}
            >
              <ReceiptRefundIcon className="h-4 w-4" />
            </button>
          )}
          {canUpdate && (<button
            type="button"
            onClick={() => handleEdit(invoice)}
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-50 hover:text-cyan-600"
            title={t("Edit Purchase Invoice")}
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>)}
          {canDelete && (<button
            type="button"
            onClick={() => handleDelete(invoice)}
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-50 hover:text-red-600"
            title={t("Delete Purchase Invoice")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Purchase Invoices")} description="Manage purchase invoices" />
      <PageBreadcrumb pageTitle="Purchase Invoices" actions={canCreate ? (
        <>
          <ActionButton icon={TruckIcon} label={t("Bill from GRN")} onClick={() => setBillingFromGrn(true)} />
          <AddButton onClick={openCreate} label={t("Add Purchase Invoice")} />
        </>
      ) : undefined} />

      <div className="w-full max-w-none px-0 sm:px-0 lg:px-0 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatsCard
            label={t("Total Invoices")}
            value={stats.total}
            gradient="from-cyan-50 to-blue-50"
            borderColor="border-cyan-100"
            labelColor="text-cyan-600"
          />
          <StatsCard
            label={t("Paid")}
            value={stats.paid}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
          />
          <StatsCard
            label={t("Open")}
            value={stats.open}
            gradient="from-yellow-50 to-amber-50"
            borderColor="border-yellow-100"
            labelColor="text-yellow-600"
          />
          <StatsCard filterControl={
            <FilterPopover
                  title={t("Filter Purchase Invoices")}
                  buttonLabel="Filters"
                  label={t("Filter by Status")}
                  value={activeFilter}
                  options={[
                    { label: "All Invoices", value: "ALL" },
                    { label: "Paid", value: "PAID" },
                    { label: "Open / Partial", value: "OPEN" },
                    { label: "Overdue", value: "OVERDUE" },
                  ]}
                  onChange={setActiveFilter}
                  onReset={() => setActiveFilter("ALL")}
                  onApply={() => undefined}
                />
          }
            label={t("Total Amount")}
            value={money(stats.totalAmount)}
            gradient="from-purple-50 to-pink-50"
            borderColor="border-purple-100"
            labelColor="text-purple-600"
          />
        </div>


        <ReusableTable
          externalSearch
          data={filteredInvoices}
          loadError={listError}
          onRetry={fetchPurchaseInvoices}
          columns={tableColumns}
          pageSize={PAGE_SIZE}
          defaultSortKey="invoiceNumber"
          defaultSortOrder="asc"
          rowDetailsExtra={(b) => <CustomFieldsPanel record="BILL" id={b.id} />}
          loading={isLoading}
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <DocumentTextIcon className="h-12 w-12 text-gray-400 mb-3" />
              <p className="text-gray-500 text-sm mb-2">{t("No purchase invoices found")}</p>
              {search || activeFilter !== "ALL" ? (
                <p className="text-gray-400 text-xs">{t("Try adjusting your search or filters")}</p>
              ) : (
                canCreate && <button
                  type="button"
                  onClick={() => openCreate()}
                  className="mt-1 text-cyan-600 hover:text-cyan-700 text-xs font-medium"
                >
                  {t("Create your first purchase invoice")}
                </button>
              )}
            </div>
          }
        />

        <PaginatedPopup
          isOpen={showFormModal}
          title={t(editingId !== null ? "Edit Purchase Invoice" : "Create New Purchase Invoice")}
          subtitle={t(editingId !== null ? "Update your invoice details" : "Add a new purchase invoice")}
          onClose={closeModal}
          onSubmit={handleSubmit}
          submitting={submitting}
          submitLabel={t(editingId !== null ? "Update Invoice" : "Create Invoice")}
          maxWidthClassName="max-w-2xl"
          tabs={[
            {
              label: "Basic Info",
              fields: [
                ...(editingId !== null ? [<div key="checks" className="col-span-full empty:hidden"><BillChecks billId={editingId} /></div>] : []),
                <FloatingSelect
                  key="vendorId"
                  label={t("Vendor")}
                  name="vendorId"
                  value={form.vendorId || ""}
                  onChange={(e) => setForm({ ...form, vendorId: e.target.value })}
                  options={vendors.map((vendor) => ({ id: String(vendor.id), name: vendor.name }))}
                  required
                />,
                ...(vendors.length === 0
                  ? [
                      <p key="noVendors" className="text-xs text-amber-700">
                        {t("No vendors yet. Add them under Common → Vendors first.")}
                      </p>,
                    ]
                  : []),
                ...(editingId === null ? [<div key="coding" className="col-span-full empty:hidden"><BillCoding vendorId={form.vendorId} isSet={isCoded} use={useCoding} /></div>] : []),
                <FloatingInput
                  key="invoiceNumber"
                  label={t("Vendor's invoice number")}
                  name="invoiceNumber"
                  value={form.invoiceNumber || ""}
                  onChange={handleChange}
                  required
                />,
                <FloatingInput
                  key="invoiceDate"
                  label={t("Invoice Date")}
                  name="invoiceDate"
                  type="date"
                  value={form.invoiceDate || ""}
                  onChange={handleChange}
                />,
                <FloatingInput
                  key="dueDate"
                  label={t("Due Date")}
                  name="dueDate"
                  type="date"
                  value={form.dueDate || ""}
                  onChange={handleChange}
                />,
                <FloatingInput
                  key="totalAmount"
                  label={form.grnId ? `Bill amount (from ${form.grnNumber}; correct it with a debit note)` : t("Bill amount (incl. tax)")}
                  name="totalAmount"
                  type="number"
                  value={form.totalAmount ?? ""}
                  onChange={handleChange}
                  disabled={Boolean(form.grnId)}
                  required
                />,
                <FloatingInput
                  key="taxAmount"
                  label={gstCompany
                    ? billTg(form.reverseCharge ? "GST you account for (reverse charge)" : "GST on the bill (input tax)")
                    : t(form.reverseCharge ? "VAT you account for (reverse charge)" : "VAT on the bill (input VAT)")}
                  name="taxAmount"
                  type="number"
                  value={form.taxAmount ?? ""}
                  onChange={handleChange}
                  disabled={Boolean(form.grnId)}
                />,
                <label key="reverseCharge" className="flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={Boolean(form.reverseCharge)}
                    disabled={Boolean(form.grnId)}
                    onChange={(e) => setForm({ ...form, reverseCharge: e.target.checked })}
                  />
                  {gstCompany
                    ? billTg("Reverse charge (the supplier has no GSTIN, or it is a service from abroad: you account for the GST)")
                    : "Reverse charge (imported service: the vendor charged no VAT; you account for it)"}
                </label>,
                ...(gstCompany && !form.opening
                  ? [<BillGstField key="gstTreatment" value={form.gstTreatment} onChange={(gstTreatment) => setForm({ ...form, gstTreatment })} />]
                  : []),
                <FloatingInput
                  key="currency"
                  label={t("Currency")}
                  name="currency"
                  value={form.currency || ""}
                  onChange={handleChange}
                  required
                />,
                <FloatingInput
                  key="referenceNumber"
                  label={t("Reference Number")}
                  name="referenceNumber"
                  value={form.referenceNumber || ""}
                  onChange={handleChange}
                />,
                <FloatingInput
                  key="notes"
                  label={t("Notes")}
                  name="notes"
                  value={form.notes || ""}
                  onChange={handleChange}
                />,
                ...(hasExpense(form) ? [
                  <div key="expenseAccountId">
                    <FloatingSelect label={t("Expense account")} name="expenseAccountId" value={chosenAccount} options={accountOptions}
                      onChange={(e) => setForm({ ...form, expenseAccountId: e.target.value })} />
                    <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{t("Posted to this expense account; blank: Purchases and expenses.")}</p>
                  </div>,
                ] : []),
                <FloatingSelect
                  key="costCentreId"
                  label={t("Cost centre")}
                  name="costCentreId"
                  value={form.costCentreId != null ? String(form.costCentreId) : ""}
                  options={centres
                    .filter((c) => c.active || String(c.id) === String(form.costCentreId))
                    .map((c) => ({ id: String(c.id), name: costCentreLabel(c) }))}
                  onChange={(e) => setForm({ ...form, costCentreId: e.target.value })}
                />,
                ...(editingId === null && (hasCentres || accounts.some(openAccount)) ? [
                  <div key="centreAi" className="col-span-full empty:hidden">
                    <BillCodingAi vendorId={form.vendorId} vendorName={vendors.find((v) => String(v.id) === form.vendorId)?.name} notes={form.notes ?? ""} 
                      hasCentre={Boolean(form.costCentreId) || !hasCentres} hasAccount={Boolean(chosenAccount)}
                      isSet={isCoded} use={useCoding} />
                  </div>,
                ] : []),
                ...(hasExpense(form) ? [<OneOffField key="oneOff" checked={Boolean(form.oneOff)} onChange={(oneOff) => setForm({ ...form, oneOff })} />] : []),
              ],
            },
          ]}
        />

        <BillFromGrnDialog
          isOpen={billingFromGrn}
          onClose={() => setBillingFromGrn(false)}
          onCreated={fetchPurchaseInvoices}
        />

        <SelfInvoiceDialog
          bill={selfInvoiceFor && { id: selfInvoiceFor.id, number: selfInvoiceFor.invoiceNumber, vendor: selfInvoiceFor.vendor?.name }}
          onClose={() => setSelfInvoiceFor(null)}
        />

        <PaginatedPopup
          isOpen={Boolean(debitFor)}
          title={`Debit note on ${debitFor?.invoiceNumber ?? "bill"}`}
          subtitle={`${debitFor?.vendor?.name ?? ""} · reduces what is owed on this bill (returned goods get theirs from Purchase Returns)`}
          onClose={() => setDebitFor(null)}
          maxWidthClassName="max-w-lg"
          content={
            <form onSubmit={saveDebitNote} className="flex flex-col">
              <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
                <FloatingInput label={t("Amount")} name="amount" type="number" required value={debitForm.amount}
                  onChange={(event) => setDebitForm((current) => ({ ...current, amount: event.target.value }))} />
                <FloatingInput label={t("Date")} name="noteDate" type="date" value={debitForm.noteDate}
                  onChange={(event) => setDebitForm((current) => ({ ...current, noteDate: event.target.value }))} />
                <div className="sm:col-span-2">
                  <FloatingInput label={t("Reason (price difference, short supply…)")} name="reason" required value={debitForm.reason}
                    onChange={(event) => setDebitForm((current) => ({ ...current, reason: event.target.value }))} />
                </div>
              </div>
              <DialogFooter onCancel={() => setDebitFor(null)} submitLabel={t("Save debit note")} busy={debitBusy} />
            </form>
          }
        />

        <DynamicPopup
          isPopupOpen={showDeletePopup}
          setIsPopupOpen={setShowDeletePopup}
          icon={<TrashIcon className="h-6 w-6 text-red-600" />}
          iconBg="bg-red-100"
          innerText={t("Delete Purchase Invoice")}
          subText={
            invoiceToDelete
              ? `Are you sure you want to delete "${invoiceToDelete.invoiceNumber}"? This action cannot be undone.`
              : "Are you sure you want to delete this purchase invoice?"
          }
          confirmLabel={t("Delete")}
          cancelLabel={t("Cancel")}
          onConfirm={confirmDelete}
          onCancel={() => setInvoiceToDelete(null)}
          confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
        />

      </div>
    </>
  );
};

export default PurchaseInvoices;
