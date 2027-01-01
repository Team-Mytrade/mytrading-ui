import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowUturnLeftIcon, BanknotesIcon, BoltIcon, EyeIcon, SparklesIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import StatsCard from "../../components/common/Statscard";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1, FloatingTextarea } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import {
  INVOICE_API,
  Invoice,
  PAYMENT_METHOD_OPTIONS,
  apiError,
  chequeStatusLabel,
  dateLabel,
  isOpenInvoice,
  labelOf,
  money,
  paymentMethodLabel,
  todayInput,
} from "./invoiceShared";
import { ActionButton, DialogFooter, StatusBadge } from "./invoiceUi";
import { bankAccountName, defaultBankAccountId, useBankAccounts } from "./bankShared";
import BankAccountField from "./BankAccountField";
import { RecordedByRule } from "./AutoReceipt";
import SmallDifferences, { WrittenOffByRule, smallDifferencesLabel } from "./SmallDifferences";
import PaymentAdviceReader, { AdviceDraft } from "./PaymentAdviceReader";
import ChequeBatchReader, { readChequesLabel } from "./ChequeBatchReader";
import { companyCurrency } from "../../company/format";

import { t } from "../../i18n/i18n";
const API_URL = `${INVOICE_API}/receipts`;
const PAGE_SIZE = 10;

const RECEIPT_STATUS_TONES: Record<string, string> = {
  POSTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REVERSED: "bg-gray-100 text-gray-500 border-gray-200 line-through",
};

interface Allocation {
  id: number;
  invoiceId: number;
  invoiceNumber: string;
  allocatedAmount: number;
  invoiceBalance?: number;
  invoiceStatus?: string;
}

interface Receipt {
  id: number;
  receiptNumber: string;
  paymentDate?: string;
  customerId: number;
  totalAmountReceived: number;
  totalAllocated: number;
  unallocatedAmount: number;
  paymentMethod?: string;
  referenceNumber?: string;
  // Bank account / cash box it went into (none on older receipts)
  bankAccountId?: number | null;
  // The money's currency (its invoices'), and the company-currency rate on the payment date
  currency?: string | null;
  exchangeRate?: number | null;
  // A post-dated cheque (dated after the payment date): IN_HAND, DEPOSITED, CLEARED, BOUNCED or CANCELLED
  chequeDate?: string | null;
  chequeBank?: string | null;
  chequeStatus?: string | null;
  receivedBy?: string;
  notes?: string;
  allocations?: Allocation[];
  status: string;
  reversedAt?: string;
  reversalReason?: string;
  // India: income tax the customer kept back (TDS); it settles invoices with the money
  tdsAmount?: number | null;
  tdsSection?: string | null;
}

// The sections customers deduct under most often when paying a supplier (any other can be typed)
const CUSTOMER_TDS_SECTIONS = ["194Q", "194C", "194J(a)", "194J(b)", "194H", "194I(a)", "194I(b)", "194A", "194O"];

const emptyForm = () => ({
  customerId: "",
  paymentDate: todayInput(),
  amount: "",
  paymentMethod: "BANK_TRANSFER",
  bankAccountId: "",
  // The customer's open invoices decide it; an advance can be in any currency
  currency: companyCurrency(),
  referenceNumber: "",
  // Cheques only: a date after the payment date makes it post-dated (held until it clears)
  chequeDate: "",
  chequeBank: "",
  // India, rupee receipts only: TDS the customer deducted, and its section
  tdsAmount: "",
  tdsSection: "",
  notes: "",
});

const PaymentReceipts: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canCreate, canApprove } = usePermissions();
  // Short path R2: small differences written off by rule
  const [ruleOpen, setRuleOpen] = useState(false);

  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Receipt | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showReverse, setShowReverse] = useState(false);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState(emptyForm);
  const [outstanding, setOutstanding] = useState<Invoice[]>([]);
  const [allocations, setAllocations] = useState<Record<number, string>>({});
  const [reverseReason, setReverseReason] = useState("");
  // 10.8: a payment advice read with AI fills the form
  const [showAdvice, setShowAdvice] = useState(false);
  // Several cheques at once (a set of post-dated cheques): one receipt each
  const [showCheques, setShowCheques] = useState(false);
  const bankAccounts = useBankAccounts();
  const setBankAccount = useCallback((bankAccountId: string) => setForm((current) => ({ ...current, bankAccountId })), []);

  const [listError, setListError] = useState<unknown>(null);
  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [receiptRes, invoiceRes] = await Promise.allSettled([axios.get<Receipt[]>(API_URL), axios.get<Invoice[]>(`${INVOICE_API}/invoices`)]);
    setListError(receiptRes.status === "rejected" ? receiptRes.reason : null);
    if (receiptRes.status === "fulfilled") setReceipts(Array.isArray(receiptRes.value.data) ? receiptRes.value.data : []);
    else ToasterService.error(apiError(receiptRes.reason, "Failed to load payment receipts"));
    if (invoiceRes.status === "fulfilled") setInvoices(Array.isArray(invoiceRes.value.data) ? invoiceRes.value.data : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Customer names come with the invoices (receipts only carry the id)
  const customers = useMemo(() => {
    const byId = new Map<number, string>();
    invoices.forEach((invoice) => {
      if (invoice.customerId != null && invoice.status !== "DRAFT") byId.set(invoice.customerId, invoice.customerName || `Customer #${invoice.customerId}`);
    });
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({ id: String(id), name }));
  }, [invoices]);
  const customerName = (id?: number) => customers.find((customer) => customer.id === String(id))?.name ?? `Customer #${id}`;

  const loadOutstanding = async (customerId: string, preselectInvoiceId?: number, presetAmount?: boolean) => {
    setOutstanding([]);
    setAllocations({});
    if (!customerId) return;
    try {
      const res = await axios.get<Invoice[]>(`${INVOICE_API}/invoices/outstanding`, { params: { customerId } });
      const open = (Array.isArray(res.data) ? res.data : [])
        .filter((invoice) => isOpenInvoice(invoice.status) && Number(invoice.balanceAmount || 0) > 0)
        .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
      setOutstanding(open);
      // Paying invoices in another currency: the receipt is in theirs
      const currencies = [...new Set(open.map((invoice) => invoice.currencyCode).filter(Boolean))];
      if (currencies.length === 1) setForm((current) => ({ ...current, currency: currencies[0] as string }));
      const preselected = open.find((invoice) => invoice.id === preselectInvoiceId);
      if (preselected) {
        setAllocations({ [preselected.id]: String(preselected.balanceAmount) });
        if (presetAmount) setForm((current) => ({ ...current, amount: String(preselected.balanceAmount) }));
      }
    } catch (err) {
      ToasterService.error(apiError(err, "Could not load the customer's open invoices"));
    }
  };

  const openForm = (customerId = "", invoiceId?: number) => {
    const fresh = emptyForm();
    setForm({ ...fresh, customerId, bankAccountId: bankAccounts ? defaultBankAccountId(bankAccounts, fresh.paymentMethod) : "" });
    setShowForm(true);
    loadOutstanding(customerId, invoiceId, true);
  };

  const openFromAdvice = async (draft: AdviceDraft) => {
    setShowAdvice(false);
    const fresh = emptyForm();
    const paymentMethod = draft.paymentMethod || fresh.paymentMethod;
    setForm({
      ...fresh,
      customerId: String(draft.customerId),
      paymentDate: draft.paymentDate || fresh.paymentDate,
      amount: String(draft.amount),
      currency: draft.currency || fresh.currency,
      paymentMethod,
      bankAccountId: bankAccounts ? defaultBankAccountId(bankAccounts, paymentMethod) : "",
      referenceNumber: draft.referenceNumber,
      chequeDate: draft.chequeDate,
      chequeBank: draft.chequeBank,
      tdsAmount: draft.tdsAmount ? String(draft.tdsAmount) : "",
      notes: draft.notes,
    });
    setShowForm(true);
    await loadOutstanding(String(draft.customerId));
    setAllocations(Object.fromEntries(Object.entries(draft.allocations).map(([id, value]) => [Number(id), String(Math.round(value * 100) / 100)])));
  };

  // From the list of a rule: ?receipt= opens that receipt
  useEffect(() => {
    const wanted = Number(searchParams.get("receipt"));
    const found = wanted ? receipts.find((receipt) => receipt.id === wanted) : undefined;
    if (!found) return;
    setSelected(found);
    setSearchParams({}, { replace: true });
  }, [receipts, searchParams, setSearchParams]);

  // From an invoice: ?customerId=&invoiceId= opens the form for that invoice; from a proforma invoice also
  // &amount=&currency=&reference=&notes= (an advance, kept as the customer's credit)
  useEffect(() => {
    const customerId = searchParams.get("customerId");
    if (!customerId || !canCreate) return;
    openForm(customerId, Number(searchParams.get("invoiceId")) || undefined);
    const preset = {
      amount: searchParams.get("amount"),
      currency: searchParams.get("currency"),
      referenceNumber: searchParams.get("reference"),
      notes: searchParams.get("notes"),
    };
    if (Object.values(preset).some(Boolean)) {
      setForm((current) => ({
        ...current,
        ...(preset.amount ? { amount: preset.amount } : {}),
        ...(preset.currency ? { currency: preset.currency.toUpperCase() } : {}),
        ...(preset.referenceNumber ? { referenceNumber: preset.referenceNumber } : {}),
        ...(preset.notes ? { notes: preset.notes } : {}),
      }));
    }
    ["customerId", "invoiceId", "amount", "currency", "reference", "notes"].forEach((key) => searchParams.delete(key));
    setSearchParams(searchParams, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const amountReceived = Number(form.amount) || 0;
  // TAX-6: an Indian company's rupee receipt can carry the tax the customer kept back
  const tdsAllowed = companyCurrency() === "INR" && (form.currency || companyCurrency()).toUpperCase() === "INR";
  const tdsDeducted = tdsAllowed ? Math.round((Number(form.tdsAmount) || 0) * 100) / 100 : 0;
  const settles = amountReceived + Math.max(0, tdsDeducted);
  const totalAllocated = Object.values(allocations).reduce((sum, value) => sum + (Number(value) || 0), 0);
  const advance = Math.max(0, settles - totalAllocated);

  // Oldest due first, up to what was received (with any tax deducted)
  const autoAllocate = () => {
    let left = settles;
    const next: Record<number, string> = {};
    outstanding.forEach((invoice) => {
      const take = Math.min(left, Number(invoice.balanceAmount || 0));
      if (take > 0) {
        next[invoice.id] = String(Math.round(take * 100) / 100);
        left -= take;
      }
    });
    setAllocations(next);
  };

  const recordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.customerId) return ToasterService.error("Choose the customer");
    if (amountReceived <= 0) return ToasterService.error("Enter the amount received");
    if (tdsDeducted < 0) return ToasterService.error("The tax deducted can't be negative");
    if (tdsDeducted > 0 && tdsDeducted >= amountReceived) return ToasterService.error("The tax deducted is more than the money received");
    if (totalAllocated - settles > 0.001)
      return ToasterService.error(tdsDeducted > 0 ? "The allocations add up to more than the money and the tax deducted" : "The allocations add up to more than the amount received");
    const over = outstanding.find((invoice) => (Number(allocations[invoice.id]) || 0) - Number(invoice.balanceAmount || 0) > 0.001);
    if (over) return ToasterService.error(`${over.invoiceNumber} has only ${money(over.balanceAmount)} due`);

    setBusy(true);
    try {
      const res = await axios.post<Receipt>(API_URL, {
        customerId: Number(form.customerId),
        paymentDate: form.paymentDate || null,
        totalAmountReceived: amountReceived,
        paymentMethod: form.paymentMethod,
        bankAccountId: form.bankAccountId ? Number(form.bankAccountId) : null,
        // Only an advance (no invoices) takes it; otherwise it must be the invoices' own
        currency: form.currency.trim().toUpperCase() || null,
        referenceNumber: form.referenceNumber.trim() || null,
        chequeDate: form.paymentMethod === "CHEQUE" && form.chequeDate ? form.chequeDate : null,
        chequeBank: form.paymentMethod === "CHEQUE" ? form.chequeBank.trim() || null : null,
        tdsAmount: tdsDeducted > 0 ? tdsDeducted : null,
        tdsSection: tdsDeducted > 0 ? form.tdsSection.trim() || null : null,
        notes: form.notes.trim() || null,
        allocations: Object.entries(allocations)
          .filter(([, value]) => Number(value) > 0)
          .map(([invoiceId, value]) => ({ invoiceId: Number(invoiceId), allocatedAmount: Number(value) })),
      });
      ToasterService.success(
        res.data.unallocatedAmount > 0
          ? `Receipt ${res.data.receiptNumber} recorded; ${money(res.data.unallocatedAmount)} kept as customer credit`
          : `Receipt ${res.data.receiptNumber} recorded`
      );
      setShowForm(false);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not record the payment"));
    } finally {
      setBusy(false);
    }
  };

  const reverse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    if (!reverseReason.trim()) return ToasterService.error("Enter why the payment is reversed");
    setBusy(true);
    try {
      const res = await axios.post<Receipt>(`${API_URL}/${selected.id}/reverse`, { reason: reverseReason.trim() });
      ToasterService.success(`Receipt ${res.data.receiptNumber} reversed; its invoices are open again`);
      setShowReverse(false);
      setSelected(res.data);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not reverse the payment"));
    } finally {
      setBusy(false);
    }
  };

  const stats = useMemo(() => {
    const posted = receipts.filter((receipt) => receipt.status === "POSTED");
    const month = todayInput().slice(0, 7);
    return {
      count: posted.length,
      thisMonth: posted.filter((receipt) => receipt.paymentDate?.startsWith(month)).reduce((sum, receipt) => sum + Number(receipt.totalAmountReceived || 0) * Number(receipt.exchangeRate ?? 1), 0),
      advances: posted.reduce((sum, receipt) => sum + Number(receipt.unallocatedAmount || 0) * Number(receipt.exchangeRate ?? 1), 0),
      reversed: receipts.length - posted.length,
    };
  }, [receipts]);

  const columns: ColumnDef<Receipt>[] = [
    {
      key: "receiptNumber",
      label: "Receipt",
      sortable: true,
      render: (receipt) => (
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">{receipt.receiptNumber}<RecordedByRule receivedBy={receipt.receivedBy} /><WrittenOffByRule receivedBy={receipt.receivedBy} /></span>
      ),
    },
    { key: "paymentDate", label: "Date", sortable: true, render: (receipt) => <span className="text-sm text-slate-600">{dateLabel(receipt.paymentDate)}</span> },
    {
      key: "customerId",
      label: "Customer",
      sortable: true,
      sortValueGetter: (receipt) => customerName(receipt.customerId),
      filterValueGetter: (receipt) => customerName(receipt.customerId),
      render: (receipt) => <span className="text-sm text-slate-700">{customerName(receipt.customerId)}</span>,
    },
    {
      key: "paymentMethod",
      label: "Method",
      sortable: true,
      render: (receipt) => (
        <span className="text-sm text-slate-600">
          {paymentMethodLabel(receipt.paymentMethod)}
          {receipt.referenceNumber ? <span className="block text-xs text-slate-400">{receipt.referenceNumber}</span> : null}
          {receipt.chequeStatus ? (
            <span className="block text-xs text-amber-700">
              {t("Post-dated")} {dateLabel(receipt.chequeDate)} · {t(chequeStatusLabel(receipt.chequeStatus))}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "totalAmountReceived",
      label: "Received",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      render: (receipt) => (
        <span className="text-sm font-medium text-slate-800">
          {money(receipt.totalAmountReceived, receipt.currency)}
          {Number(receipt.tdsAmount) > 0 ? (
            <span className="block text-xs font-normal text-slate-500">
              + {t("TDS")} {money(receipt.tdsAmount, receipt.currency)}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "unallocatedAmount",
      label: "Advance",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      render: (receipt) => <span className="text-sm text-slate-600">{Number(receipt.unallocatedAmount) > 0 ? money(receipt.unallocatedAmount, receipt.currency) : "—"}</span>,
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (receipt) => <StatusBadge status={receipt.status} tones={RECEIPT_STATUS_TONES} />,
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (receipt) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => setSelected(receipt)} className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600" title={t("View receipt")}>
            <EyeIcon className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Payment Receipts")} description="Customer payments and how they settle invoices" />
      <PageBreadcrumb pageTitle="Payment Receipts" actions={canCreate ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setRuleOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 py-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50">
            <BoltIcon className="h-4 w-4" /> {smallDifferencesLabel()}
          </button>
          <button type="button" onClick={() => setShowAdvice(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 py-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50">
            <SparklesIcon className="h-4 w-4" /> {t("Read payment advice")}
          </button>
          <button type="button" onClick={() => setShowCheques(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 py-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50">
            <SparklesIcon className="h-4 w-4" /> {readChequesLabel()}
          </button>
          <AddButton onClick={() => openForm()} label={t("Record payment")} />
        </div>
      ) : undefined} />
      <SmallDifferences open={ruleOpen} canChange={canApprove && canCreate} onClose={() => setRuleOpen(false)}
        onOpenReceipt={(id) => { const made = receipts.find((r) => r.id === id); if (made) { setRuleOpen(false); setSelected(made); } }} />
      <PaymentAdviceReader isOpen={showAdvice} onClose={() => setShowAdvice(false)} customers={customers} onOpen={openFromAdvice} />
      <ChequeBatchReader isOpen={showCheques} onClose={() => setShowCheques(false)} customers={customers} onRecorded={fetchAll} />

      <div className="w-full max-w-none space-y-4 py-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard label={t("Received this month")} value={money(stats.thisMonth)} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" />
          <StatsCard label={t("Receipts")} value={stats.count} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" />
          <StatsCard label={t("Kept as advance")} value={money(stats.advances)} gradient="from-amber-50 to-yellow-50" borderColor="border-amber-100" labelColor="text-amber-600" />
          <StatsCard label={t("Reversed")} value={stats.reversed} gradient="from-red-50 to-rose-50" borderColor="border-red-100" labelColor="text-red-600" />
        </div>

        <ReusableTable
          data={receipts}
          loadError={listError}
          onRetry={fetchAll}
          columns={columns}
          pageSize={PAGE_SIZE}
          searchable
          searchPlaceholder={t("Search by receipt or reference…")}
          searchFields={["receiptNumber", "referenceNumber", "paymentMethod"]}
          onRowClick={setSelected}
          loading={loading}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <BanknotesIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{t("No payments recorded yet")}</p>
            </div>
          }
        />
      </div>

      {/* Record a payment */}
      <PaginatedPopup
        isOpen={showForm}
        title={t("Record payment")}
        subtitle={t("Allocate the money to the customer's open invoices. Anything left over is kept as an advance they can use later.")}
        onClose={() => setShowForm(false)}
        maxWidthClassName="max-w-3xl"
        content={
          <form onSubmit={recordPayment} className="flex flex-col">
            <div className="max-h-[65dvh] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <FloatingSelect1
                  label={t("Customer")}
                  name="customerId"
                  required
                  value={form.customerId}
                  options={customers}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, customerId: event.target.value }));
                    loadOutstanding(event.target.value);
                  }}
                />
                <FloatingInput label={`${t("Amount received")} (${form.currency || companyCurrency()})`} name="amount" type="number" required value={form.amount}
                  onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} />
                <FloatingInput label={t("Currency")} name="currency" value={form.currency}
                  onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value.toUpperCase().slice(0, 3) }))} />
                <FloatingInput label={t("Payment date")} name="paymentDate" type="date" value={form.paymentDate}
                  onChange={(event) => setForm((current) => ({ ...current, paymentDate: event.target.value }))} />
                <FloatingSelect1 label={t("Method")} name="paymentMethod" value={form.paymentMethod} options={PAYMENT_METHOD_OPTIONS} includeEmptyOption={false}
                  onChange={(event) => {
                    const paymentMethod = event.target.value;
                    setForm((current) => ({ ...current, paymentMethod, bankAccountId: defaultBankAccountId(bankAccounts ?? [], paymentMethod) }));
                  }} />
                <BankAccountField accounts={bankAccounts} label={t("Deposit to")} value={form.bankAccountId} onChange={setBankAccount} />
                <FloatingInput label={t(form.paymentMethod === "CHEQUE" ? "Cheque number" : "Reference (UTR, cheque no.)")} name="referenceNumber" value={form.referenceNumber}
                  onChange={(event) => setForm((current) => ({ ...current, referenceNumber: event.target.value }))} />
                {form.paymentMethod === "CHEQUE" && (
                  <>
                    <FloatingInput label={t("Cheque date")} name="chequeDate" type="date" value={form.chequeDate}
                      onChange={(event) => setForm((current) => ({ ...current, chequeDate: event.target.value }))} />
                    <FloatingInput label={t("Drawn on (bank)")} name="chequeBank" value={form.chequeBank}
                      onChange={(event) => setForm((current) => ({ ...current, chequeBank: event.target.value }))} />
                    {form.chequeDate && form.chequeDate > (form.paymentDate || todayInput()) && (
                      <p className="text-xs text-amber-700 sm:col-span-2">
                        {t("Post-dated: the invoices are settled now, and the cheque is held in Post-dated cheques received until it clears. Clear or bounce it under Banking → Cheques.")}
                      </p>
                    )}
                  </>
                )}
                {tdsAllowed && (
                  <>
                    <FloatingInput label={`${t("TDS deducted by the customer")} (INR)`} name="tdsAmount" type="number" min={0} step="0.01" value={form.tdsAmount}
                      onChange={(event) => setForm((current) => ({ ...current, tdsAmount: event.target.value }))} />
                    <FloatingInput label={t("TDS section")} name="tdsSection" list="customer-tds-sections" maxLength={20} value={form.tdsSection}
                      onChange={(event) => setForm((current) => ({ ...current, tdsSection: event.target.value }))} />
                    <datalist id="customer-tds-sections">
                      {CUSTOMER_TDS_SECTIONS.map((section) => <option key={section} value={section} />)}
                    </datalist>
                    {tdsDeducted > 0 && (
                      <p className="text-xs text-slate-600 sm:col-span-2 dark:text-gray-400">
                        {t("The tax kept back settles the invoices with the money and is booked as TDS receivable (1520). Check it against the customer's Form 16A and your Form 26AS under Invoice → TDS on payments → Deducted by customers.")}
                      </p>
                    )}
                  </>
                )}
                <FloatingInput label={t("Notes")} name="notes" value={form.notes}
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
              </div>

              {form.customerId && (
                <div className="rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
                    <span className="text-sm font-semibold text-slate-800">{t("Open invoices")}</span>
                    {outstanding.length > 0 && amountReceived > 0 && (
                      <button type="button" onClick={autoAllocate} className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline">
                        <SparklesIcon className="h-4 w-4" /> {t("Allocate oldest first")}
                      </button>
                    )}
                  </div>
                  {outstanding.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-slate-500">{t("No open invoices. The whole amount will be kept as an advance.")}</p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2 text-left">{t("Invoice")}</th>
                          <th className="px-3 py-2 text-left">{t("Due")}</th>
                          <th className="px-3 py-2 text-right">{t("Balance")}</th>
                          <th className="w-40 px-3 py-2 text-right">{t("Allocate")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {outstanding.map((invoice) => (
                          <tr key={invoice.id}>
                            <td className="px-3 py-2 font-medium text-slate-800">{invoice.invoiceNumber}</td>
                            <td className="px-3 py-2 text-slate-600">{dateLabel(invoice.dueDate)} {invoice.status === "OVERDUE" && <span className="text-xs font-semibold text-red-600">{t("overdue")}</span>}</td>
                            <td className="px-3 py-2 text-right">{money(invoice.balanceAmount, invoice.currencyCode)}</td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={allocations[invoice.id] ?? ""}
                                onChange={(event) => setAllocations((current) => ({ ...current, [invoice.id]: event.target.value }))}
                                className="w-32 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm focus:border-cyan-500 focus:outline-none"
                                aria-label={`Amount for ${invoice.invoiceNumber}`}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t border-slate-100 px-3 py-2 text-sm">
                    {tdsDeducted > 0 && (
                      <span className="text-slate-500">{t("Money + TDS")} <strong className="text-slate-800">{money(settles)}</strong></span>
                    )}
                    <span className="text-slate-500">{t("Allocated")} <strong className="text-slate-800">{money(totalAllocated)}</strong></span>
                    <span className={totalAllocated > settles + 0.001 ? "font-semibold text-red-600" : "text-slate-500"}>
                      {t("Advance")} <strong className="text-slate-800">{money(advance)}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
            <DialogFooter onCancel={() => setShowForm(false)} submitLabel={t("Record payment")} busy={busy} />
          </form>
        }
      />

      {/* Receipt detail */}
      <PaginatedPopup
        isOpen={Boolean(selected) && !showReverse}
        title={`${t("Receipt")} ${selected?.receiptNumber ?? ""}`}
        subtitle={selected ? `${customerName(selected.customerId)} · ${dateLabel(selected.paymentDate)}` : ""}
        onClose={() => setSelected(null)}
        maxWidthClassName="max-w-2xl"
        content={
          selected ? (
            <div className="flex flex-col">
              <div className="space-y-4 px-4 py-4 sm:px-5">
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-slate-500">{t("Received")}</dt><dd className="font-semibold text-slate-900">{money(selected.totalAmountReceived)}</dd></div>
                  <div><dt className="text-xs text-slate-500">{t("Method")}</dt><dd className="text-slate-800">{paymentMethodLabel(selected.paymentMethod)}</dd></div>
                  <div><dt className="text-xs text-slate-500">{t("Reference")}</dt><dd className="text-slate-800">{selected.referenceNumber || "—"}</dd></div>
                  {Number(selected.tdsAmount) > 0 && (
                    <div><dt className="text-xs text-slate-500">{t("TDS deducted by the customer")}</dt>
                      <dd className="text-slate-800">{money(selected.tdsAmount, selected.currency)}{selected.tdsSection ? ` · ${selected.tdsSection}` : ""}</dd></div>
                  )}
                  {selected.chequeStatus && (
                    <div><dt className="text-xs text-slate-500">{t("Post-dated cheque")}</dt>
                      <dd className="text-slate-800">{dateLabel(selected.chequeDate)}{selected.chequeBank ? ` · ${selected.chequeBank}` : ""} · {t(chequeStatusLabel(selected.chequeStatus))}</dd></div>
                  )}
                  {bankAccountName(bankAccounts, selected.bankAccountId) && (
                    <div><dt className="text-xs text-slate-500">{t("Deposited to")}</dt><dd className="text-slate-800">{bankAccountName(bankAccounts, selected.bankAccountId)}</dd></div>
                  )}
                  <div><dt className="text-xs text-slate-500">{t("Status")}</dt><dd className="flex flex-wrap items-center gap-2"><StatusBadge status={selected.status} tones={RECEIPT_STATUS_TONES} /><RecordedByRule receivedBy={selected.receivedBy} /><WrittenOffByRule receivedBy={selected.receivedBy} /></dd></div>
                </dl>
                <div className="rounded-xl border border-slate-200">
                  <div className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-800">{t("Allocated to")}</div>
                  {selected.allocations?.length ? (
                    <ul className="divide-y divide-slate-100 text-sm">
                      {selected.allocations.map((allocation) => (
                        <li key={allocation.id} className="flex items-center justify-between px-3 py-2">
                          <button type="button" className="font-medium text-cyan-700 hover:underline" onClick={() => navigate(`/invoices?invoiceId=${allocation.invoiceId}`)}>
                            {allocation.invoiceNumber}
                          </button>
                          <span>{money(allocation.allocatedAmount)} <span className="text-xs text-slate-500">{t("· now")} {labelOf(allocation.invoiceStatus)}</span></span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-3 py-3 text-sm text-slate-500">{t("Not allocated to invoices.")}</p>
                  )}
                  {Number(selected.unallocatedAmount) > 0 && (
                    <p className="border-t border-slate-100 px-3 py-2 text-sm text-slate-600">
                      {money(selected.unallocatedAmount)} kept as customer credit (advance).
                    </p>
                  )}
                </div>
                {selected.notes && <p className="text-sm text-slate-600">{selected.notes}</p>}
                {selected.status === "REVERSED" && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                    {t("Reversed")} {dateLabel(selected.reversedAt)}: {selected.reversalReason}
                  </p>
                )}
              </div>
              {selected.status === "POSTED" && canCreate && (
                <div className="flex justify-end border-t border-gray-100 px-4 py-3 sm:px-5">
                  <ActionButton tone="danger" icon={ArrowUturnLeftIcon} label={t("Reverse payment")} onClick={() => {
                    setReverseReason("");
                    setShowReverse(true);
                  }} />
                </div>
              )}
            </div>
          ) : undefined
        }
      />

      <PaginatedPopup
        isOpen={showReverse}
        title={`${t("Reverse")} ${selected?.receiptNumber ?? ""}`}
        subtitle={t("For a bounced cheque or a payment recorded by mistake. The invoices it paid become due again and any advance it created is cancelled.")}
        onClose={() => setShowReverse(false)}
        maxWidthClassName="max-w-lg"
        content={
          <form onSubmit={reverse} className="flex flex-col">
            <div className="px-4 py-4 sm:px-5">
              <FloatingTextarea label={t("Reason")} name="reason" rows={3} required value={reverseReason} onChange={(event) => setReverseReason(event.target.value)} />
            </div>
            <DialogFooter onCancel={() => setShowReverse(false)} submitLabel={t("Reverse payment")} busy={busy} danger />
          </form>
        }
      />
    </>
  );
};

export default PaymentReceipts;
