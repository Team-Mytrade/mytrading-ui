// India's tax deducted from vendor payments (TAX-6, backlog 9.2.4): the register, the vendors it is deducted from, the sections.
import React, { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { t } from "../../i18n/i18n";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import TdsCustomers from "./TdsCustomers";
import TdsDeposits from "./TdsDeposits";
import TdsReturn from "./TdsReturn";
import { TDS_API, tt } from "./tdsShared";

interface Section {
  id: number; code: string; name: string; rateIndividual: number; rateOther: number; rateNoPan: number; singleLimit?: number | null; monthLimit?: number | null;
  yearLimit?: number | null; onlyAbove?: boolean | null; active?: boolean | null;
}
interface TdsVendor {
  id: number; vendorId: number; vendorName?: string | null; section: Section; pan?: string | null; certificateNo?: string | null; certificateRate?: number | null;
  certificateFrom?: string | null; certificateTo?: string | null; certificateLimit?: number | null;
}
interface RegisterRow {
  date: string; vendorName?: string | null; vendorId: number; pan?: string | null; section: string; reference?: string | null; sourceType: string; base: number; taxed: number;
  rate: number; tax: number; certificateNo?: string | null; skipReason?: string | null; pending: boolean;
}
interface Register { rows: RegisterRow[]; sections: { section: string; deductions: number; taxed: number; tax: number }[]; tax: number }
interface Vendor { id: number; name: string; gstNumber?: string | null }

const right = { headerClassName: "text-right", className: "text-right" };
const text = "text-sm text-slate-700 dark:text-gray-200";
const limit = (value?: number | null) => (value == null ? "—" : money(value, "INR"));
const monthStart = () => `${todayInput().slice(0, 7)}-01`;
const emptyVendor = { vendorId: "", sectionId: "", pan: "", certificateNo: "", certificateRate: "", certificateFrom: "", certificateTo: "", certificateLimit: "" };
const emptySection = { code: "", name: "", rateIndividual: "", rateOther: "", rateNoPan: "20", singleLimit: "", monthLimit: "", yearLimit: "", onlyAbove: false, active: true };
const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value));
const show = (value?: number | null) => (value == null ? "" : String(value));

const TdsPage: React.FC = () => {
  const { access } = useContext(AuthContext);
  const canAdmin = hasPermission(access, "INVOICE:ADMIN");
  const [view, setView] = useState<"register" | "deposits" | "return" | "customers" | "vendors" | "sections">("register");
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(todayInput);
  const [listError, setListError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [register, setRegister] = useState<Register | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [tdsVendorsError, setTdsVendorsError] = useState<unknown>(null);
  const [tdsVendors, setTdsVendors] = useState<TdsVendor[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [vendorForm, setVendorForm] = useState<(typeof emptyVendor & { editing: boolean }) | null>(null);
  const [sectionForm, setSectionForm] = useState<(typeof emptySection & { id: number | null }) | null>(null);
  const [stopping, setStopping] = useState<TdsVendor | null>(null);

  const loadSetup = useCallback(async () => {
    setTdsVendorsError(null);
    try {
      const [sectionRes, vendorRes] = await Promise.all([axios.get<Section[]>(`${TDS_API}/sections`), axios.get<TdsVendor[]>(`${TDS_API}/vendors`)]);
      setSections(Array.isArray(sectionRes.data) ? sectionRes.data : []);
      setTdsVendors(Array.isArray(vendorRes.data) ? vendorRes.data : []);
    } catch (err) {
      setTdsVendorsError(err);
      ToasterService.error(apiError(err, tt("Could not load")));
    }
  }, []);

  useEffect(() => {
    loadSetup();
    axios.get<Vendor[]>("/v1/api/common/vendors").then((res) => setVendors(Array.isArray(res.data) ? res.data : [])).catch(() => setVendors([]));
  }, [loadSetup]);

  useEffect(() => {
    setListError(null);
    if (!from || !to) return;
    let stale = false;
    setLoading(true);
    axios.get<Register>(`${TDS_API}/register`, { params: { from, to } })
      .then((res) => { if (!stale) setRegister(res.data && Array.isArray(res.data.rows) ? res.data : null); })
      .catch((err) => { if (!stale) { setListError(err); setRegister(null); ToasterService.error(apiError(err, tt("Could not load"))); } })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [from, to, retry]);

  const send = async (request: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    try {
      await request();
      ToasterService.success(tt("Saved"));
      done();
      await loadSetup();
    } catch (err) {
      ToasterService.error(apiError(err, tt("Could not save")));
    } finally {
      setBusy(false);
    }
  };

  const saveVendor = (event: React.FormEvent) => {
    event.preventDefault();
    if (!vendorForm) return;
    if (!vendorForm.vendorId) return ToasterService.error(tt("Choose the vendor"));
    if (!vendorForm.sectionId) return ToasterService.error(tt("Choose the section"));
    return send(() => axios.put(`${TDS_API}/vendors/${vendorForm.vendorId}`, {
      sectionId: Number(vendorForm.sectionId), pan: vendorForm.pan.trim() || null, certificateNo: vendorForm.certificateNo.trim() || null,
      certificateRate: numberOrNull(vendorForm.certificateRate), certificateFrom: vendorForm.certificateFrom || null, certificateTo: vendorForm.certificateTo || null,
      certificateLimit: numberOrNull(vendorForm.certificateLimit),
    }), () => setVendorForm(null));
  };

  const saveSection = (event: React.FormEvent) => {
    event.preventDefault();
    if (!sectionForm) return;
    const body = {
      code: sectionForm.code.trim(), name: sectionForm.name.trim(), rateIndividual: numberOrNull(sectionForm.rateIndividual), rateOther: numberOrNull(sectionForm.rateOther),
      rateNoPan: numberOrNull(sectionForm.rateNoPan), singleLimit: numberOrNull(sectionForm.singleLimit), monthLimit: numberOrNull(sectionForm.monthLimit),
      yearLimit: numberOrNull(sectionForm.yearLimit), onlyAbove: sectionForm.onlyAbove, active: sectionForm.active,
    };
    void send(() => (sectionForm.id ? axios.put(`${TDS_API}/sections/${sectionForm.id}`, body) : axios.post(`${TDS_API}/sections`, body)), () => setSectionForm(null));
  };

  // The PAN is inside the GSTIN
  const chooseVendor = (vendorId: string) => {
    const gstin = (vendors.find((v) => String(v.id) === vendorId)?.gstNumber ?? "").trim().toUpperCase();
    const pan = /^\d{2}[A-Z]{5}\d{4}[A-Z]/.test(gstin) ? gstin.slice(2, 12) : "";
    setVendorForm((f) => f && { ...f, vendorId, pan });
  };

  const registerRows = (register?.rows ?? []).map((r, i) => ({ ...r, id: i }));
  type R = (typeof registerRows)[number];
  const registerColumns: ColumnDef<R>[] = [
    { key: "date", label: t("Date"), sortable: true, render: (r) => <span className={text}>{dateLabel(r.date)}</span> },
    {
      key: "vendorName", label: t("Vendor"), sortable: true,
      render: (r) => <span className={text}>{r.vendorName ?? "—"}<span className={`block text-xs ${r.pan ? "text-slate-500" : "text-amber-700"}`} dir="ltr">{r.pan ?? tt("No PAN")}</span></span>,
    },
    { key: "section", label: tt("Section"), sortable: true, render: (r) => <span className={text}>{r.section}</span> },
    { key: "reference", label: tt("Paid for"), render: (r) => <span className={text}>{r.sourceType === "ADVANCE" ? `${tt("Advance")} ${r.reference ?? ""}` : r.reference ?? "—"}</span> },
    { key: "taxed", label: tt("Taxed amount"), sortable: true, ...right, sortValueGetter: (r) => Number(r.taxed), render: (r) => <span className={text}>{money(r.taxed, "INR")}</span> },
    {
      key: "rate", label: tt("Rate"), ...right,
      render: (r) => <span className={text}>{Number(r.rate)}%{r.certificateNo && <span className="block text-xs text-slate-500">{tt("Certificate")} {r.certificateNo}</span>}</span>,
    },
    {
      key: "tax", label: tt("Tax"), sortable: true, ...right, sortValueGetter: (r) => Number(r.tax),
      render: (r) => (
        <span className={`${text} font-semibold`}>
          {money(r.tax, "INR")}
          {r.skipReason && <span className="block text-xs font-normal text-amber-700">{tt("Not deducted")}: {r.skipReason}</span>}
          {r.pending && <span className="block text-xs font-normal text-amber-700">{tt("Awaiting approval")}</span>}
        </span>
      ),
    },
  ];
  const vendorColumns: ColumnDef<TdsVendor>[] = [
    { key: "vendorName", label: t("Vendor"), sortable: true, render: (r) => <span className={`${text} font-medium`}>{r.vendorName ?? r.vendorId}</span> },
    { key: "section", label: tt("Section"), sortValueGetter: (r) => r.section.code, filterValueGetter: (r) => r.section.code, render: (r) => <span className={text}>{r.section.code} · {tt(r.section.name)}</span> },
    { key: "pan", label: "PAN", render: (r) => <span className={r.pan ? text : "text-sm text-amber-700"} dir="ltr">{r.pan ?? tt("No PAN")}</span> },
    {
      key: "certificateNo", label: tt("Certificate"),
      render: (r) => <span className={text}>{r.certificateNo ? `${r.certificateNo} · ${Number(r.certificateRate)}% · ${dateLabel(r.certificateFrom ?? undefined)} – ${dateLabel(r.certificateTo ?? undefined)}` : "—"}</span>,
    },
    ...(canAdmin ? [{
      key: "actions", label: t("Actions"), ...right,
      render: (r: TdsVendor) => (
        <div className="flex justify-end gap-0.5">
          <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600" title={t("Edit")} aria-label={t("Edit")}
            onClick={() => setVendorForm({
              editing: true, vendorId: String(r.vendorId), sectionId: String(r.section.id), pan: r.pan ?? "", certificateNo: r.certificateNo ?? "", certificateRate: show(r.certificateRate),
              certificateFrom: r.certificateFrom ?? "", certificateTo: r.certificateTo ?? "", certificateLimit: show(r.certificateLimit),
            })}><PencilSquareIcon className="h-4 w-4" /></button>
          <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={tt("Stop deducting from this vendor")}
            aria-label={tt("Stop deducting from this vendor")} onClick={() => setStopping(r)}><TrashIcon className="h-4 w-4" /></button>
        </div>
      ),
    } as ColumnDef<TdsVendor>] : []),
  ];
  const sectionColumns: ColumnDef<Section>[] = [
    {
      key: "code", label: tt("Section"), sortable: true,
      render: (r) => <span className={`${text} font-medium`}>{r.code}<span className="block text-xs font-normal text-slate-500">{tt(r.name)}{r.active === false ? ` · ${tt("Not in use")}` : ""}</span></span>,
    },
    { key: "rateIndividual", label: tt("Individual / HUF %"), ...right, render: (r) => <span className={text}>{Number(r.rateIndividual)}</span> },
    { key: "rateOther", label: tt("Others %"), ...right, render: (r) => <span className={text}>{Number(r.rateOther)}</span> },
    { key: "rateNoPan", label: tt("Without PAN %"), ...right, render: (r) => <span className={text}>{Number(r.rateNoPan)}</span> },
    { key: "singleLimit", label: tt("Above, one payment"), ...right, render: (r) => <span className={text}>{limit(r.singleLimit)}</span> },
    { key: "monthLimit", label: tt("Above, a month"), ...right, render: (r) => <span className={text}>{limit(r.monthLimit)}</span> },
    { key: "yearLimit", label: tt("Above, a year"), ...right, render: (r) => <span className={text}>{limit(r.yearLimit)}</span> },
    ...(canAdmin ? [{
      key: "actions", label: t("Actions"), ...right,
      render: (r: Section) => (
        <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600" title={t("Edit")} aria-label={t("Edit")}
          onClick={() => setSectionForm({
            id: r.id, code: r.code, name: r.name, rateIndividual: show(r.rateIndividual), rateOther: show(r.rateOther), rateNoPan: show(r.rateNoPan), singleLimit: show(r.singleLimit),
            monthLimit: show(r.monthLimit), yearLimit: show(r.yearLimit), onlyAbove: Boolean(r.onlyAbove), active: r.active !== false,
          })}><PencilSquareIcon className="h-4 w-4" /></button>
      ),
    } as ColumnDef<Section>] : []),
  ];
  const dateInput = "h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
  const add = !canAdmin ? undefined : view === "vendors" ? <AddButton onClick={() => setVendorForm({ ...emptyVendor, editing: false })} label={tt("Add vendor")} />
    : view === "sections" ? <AddButton onClick={() => setSectionForm({ ...emptySection, id: null })} label={tt("Add section")} /> : undefined;
  const empty = (label: string) => <p className="py-8 text-center text-sm text-gray-500">{tt(label)}</p>;

  return (
    <>
      <PageMeta title={tt("TDS on payments")} description="India's tax deducted from vendor payments" />
      <PageBreadcrumb pageTitle={tt("TDS on payments")} actions={view === "register" ? (
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" aria-label={tt("From")} className={dateInput} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" aria-label={tt("To")} className={dateInput} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      ) : add} />
      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {([["register", "Register"], ["deposits", "Deposits"], ["return", "26Q"], ["customers", "Deducted by customers"], ["vendors", "Vendors"], ["sections", "Sections and rates"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
              className={`filter-button h-9 rounded-lg border px-3 text-sm font-medium ${view === key ? "border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-300 dark:hover:bg-gray-800"}`}>
              {tt(label)}
            </button>
          ))}
        </div>
        {view === "register" ? (
          <>
            <section className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-200">
              <p className="flex justify-between font-semibold"><span>{tt("Tax deducted")}</span><span>{money(register?.tax ?? 0, "INR")}</span></p>
              {register?.sections.map((s) => (
                <p key={s.section} className="flex flex-wrap justify-between gap-x-4 pt-1">
                  <span>{s.section} · {s.deductions} {tt("Deductions")} · {money(s.taxed, "INR")}</span><span>{money(s.tax, "INR")}</span>
                </p>
              ))}
            </section>
            <ReusableTable key="register" data={registerRows} loadError={listError} onRetry={() => setRetry((n) => n + 1)} columns={registerColumns} pageSize={10} loading={loading} searchable
              searchFields={["vendorName", "pan", "section", "reference"]} emptyState={empty("Nothing was deducted in this period.")} />
          </>
        ) : view === "deposits" ? <TdsDeposits /> : view === "return" ? <TdsReturn /> : view === "customers" ? <TdsCustomers /> : view === "vendors" ? (
          <>
            <p className="text-xs text-slate-500">{tt("Tax is deducted when a payment or advance is recorded, without GST shown on the bill. A change here doesn't change earlier deductions.")}</p>
            <ReusableTable key="vendors" data={tdsVendors} loadError={tdsVendorsError} onRetry={loadSetup} columns={vendorColumns} pageSize={10} searchable searchFields={["vendorName", "pan"]}
              emptyState={empty("No vendor is set up. Tax is deducted only from the vendors listed here.")} />
          </>
        ) : (
          <>
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {tt("Check these with your accountant: they are the usual rates and limits, and the law changes them. The financial year is April to March.")}
            </p>
            <ReusableTable key="sections" data={sections} loadError={tdsVendorsError} onRetry={loadSetup} columns={sectionColumns} pageSize={10} />
          </>
        )}
      </div>

      <PaginatedPopup isOpen={Boolean(vendorForm)} title={tt("Tax from a vendor")} onClose={() => setVendorForm(null)} maxWidthClassName="max-w-2xl" content={vendorForm && (
        <form onSubmit={saveVendor} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            {vendorForm.editing
              ? <FloatingInput label={t("Vendor")} name="tdsVendorName" disabled value={tdsVendors.find((v) => String(v.vendorId) === vendorForm.vendorId)?.vendorName ?? ""} onChange={() => undefined} />
              : <FloatingSelect1 label={t("Vendor")} name="tdsVendorId" required value={vendorForm.vendorId}
                options={vendors.filter((v) => !tdsVendors.some((x) => x.vendorId === v.id)).map((v) => ({ id: String(v.id), name: v.name }))} onChange={(e) => chooseVendor(e.target.value)} />}
            <FloatingSelect1 label={tt("Section of income tax")} name="sectionId" required value={vendorForm.sectionId}
              options={sections.filter((s) => s.active !== false || String(s.id) === vendorForm.sectionId).map((s) => ({ id: String(s.id), name: `${s.code} · ${s.name}` }))}
              onChange={(e) => setVendorForm({ ...vendorForm, sectionId: e.target.value })} />
            <FloatingInput label="PAN" name="pan" value={vendorForm.pan} onChange={(e) => setVendorForm({ ...vendorForm, pan: e.target.value.toUpperCase() })} />
            <FloatingInput label={tt("Lower rate certificate number")} name="certificateNo" value={vendorForm.certificateNo} onChange={(e) => setVendorForm({ ...vendorForm, certificateNo: e.target.value })} />
            {vendorForm.certificateNo.trim() !== "" && (
              <>
                <FloatingInput label={tt("Certificate rate %")} name="certificateRate" type="number" required value={vendorForm.certificateRate} onChange={(e) => setVendorForm({ ...vendorForm, certificateRate: e.target.value })} />
                <FloatingInput label={tt("Certificate amount limit")} name="certificateLimit" type="number" value={vendorForm.certificateLimit} onChange={(e) => setVendorForm({ ...vendorForm, certificateLimit: e.target.value })} />
                <FloatingInput label={tt("Certificate from")} name="certificateFrom" type="date" required value={vendorForm.certificateFrom} onChange={(e) => setVendorForm({ ...vendorForm, certificateFrom: e.target.value })} />
                <FloatingInput label={tt("Certificate to")} name="certificateTo" type="date" required value={vendorForm.certificateTo} onChange={(e) => setVendorForm({ ...vendorForm, certificateTo: e.target.value })} />
              </>
            )}
          </div>
          <DialogFooter onCancel={() => setVendorForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(sectionForm)} title={tt("Section of income tax")} onClose={() => setSectionForm(null)} maxWidthClassName="max-w-2xl" content={sectionForm && (
        <form onSubmit={saveSection} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <FloatingInput label={tt("Section code")} name="code" required value={sectionForm.code} onChange={(e) => setSectionForm({ ...sectionForm, code: e.target.value })} />
            <FloatingInput label={tt("What for")} name="name" required value={sectionForm.name} onChange={(e) => setSectionForm({ ...sectionForm, name: e.target.value })} />
            {([["rateIndividual", "Individual / HUF %"], ["rateOther", "Others %"], ["rateNoPan", "Without PAN %"], ["singleLimit", "Above, one payment"], ["monthLimit", "Above, a month"], ["yearLimit", "Above, a year"]] as const).map(([key, label]) => (
              <FloatingInput key={key} label={tt(label)} name={key} type="number" required={key.startsWith("rate")} value={sectionForm[key]} onChange={(e) => setSectionForm({ ...sectionForm, [key]: e.target.value })} />
            ))}
            <label className={`flex items-center gap-2 ${text}`}><input type="checkbox" checked={sectionForm.onlyAbove} onChange={(e) => setSectionForm({ ...sectionForm, onlyAbove: e.target.checked })} />{tt("Only on what is above the year's limit")}</label>
            <label className={`flex items-center gap-2 ${text}`}><input type="checkbox" checked={sectionForm.active} onChange={(e) => setSectionForm({ ...sectionForm, active: e.target.checked })} />{tt("In use")}</label>
          </div>
          <DialogFooter onCancel={() => setSectionForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />

      <ConfirmDialog isOpen={Boolean(stopping)} title={tt("Stop deducting from this vendor")} message={`${stopping?.vendorName ?? ""}. ${tt("What was deducted stays.")}`}
        confirmLabel={tt("Stop")} variant="danger" onCancel={() => setStopping(null)}
        onConfirm={() => { if (stopping) void send(() => axios.delete(`${TDS_API}/vendors/${stopping.vendorId}`), () => setStopping(null)); }} />
    </>
  );
};

export default TdsPage;
