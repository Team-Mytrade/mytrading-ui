import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { createPdf } from "../../utils/pdfDocument";
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
    PencilSquareIcon,
    TrashIcon,
    BuildingOfficeIcon,
    DocumentArrowDownIcon,
    TableCellsIcon,
    CurrencyDollarIcon,
    BanknotesIcon,
    CalendarIcon,
    DocumentTextIcon,
    ChartBarIcon,
} from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import StatsCard from "../../components/common/Statscard";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { todayIso } from "../../utils/localDate";
import { usePermissions } from "../../access/usePermissions";
import { apiError } from "../../utils/apiError";
import { PAGE_BODY, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, STATS_ROW, TOOL_BUTTON } from "./hrmsUi";
import ToolbarSelect from "../../components/common/ToolbarSelect";
import { formatMoney, formatNumber, formatDate } from "../../company/format";

import { cleanLocation, distinctLocations, inLocation } from "../../utils/locations";
import { t } from "../../i18n/i18n";
import { stampCompany } from "../../company/pdfStamp";
import { brandShade } from "../../company/brand";
// Amounts are YEARLY, as payroll stores them; a month pays one twelfth
type SalaryStructure = {
    id: number;
    employeeId: string;
    employeeName?: string;
    basic: number;
    hra: number;
    allowances: number;
    totalDeductions: number;
    netSalary: number;
    ctc: number;
    effectiveFrom: string;
    employeeCode?: string;
    department?: string | null;
    // The employee's location
    location?: string | null;
    // Yearly variable pay target (not in the monthly gross); inside the CTC or on top of it
    variablePay?: number;
    variablePayInCtc?: boolean;
    fixedCtc?: number;
};

type EmployeeOption = { id: number; employeeCode?: string; firstName?: string; lastName?: string; joiningDate?: string };

const API_URL = "/v1/api/payroll/salary-structures";
const EMPLOYEE_API_URL = "/v1/api/common/employee/all";
const PAGE_SIZE = 10;

const emptyForm = { employeeId: '', basic: 0, hra: 0, allowances: 0, ctc: 0, effectiveFrom: todayIso() };

const rupees = (value: number) => formatMoney(Math.round(value || 0));
const lakhs = (value: number) => formatMoney(value || 0, { compact: true });

const SalaryStructurePage: React.FC = () => {
  // Pay set-up (components, pay splits, salary structures, statutory components) is for HR approvers (HRM:APPROVE), as
  // the payroll service requires: everyone else reads it
  const { canExport, canApprove } = usePermissions();
  const canUpdate = canApprove;
  const canDelete = canApprove;
    const [listError, setListError] = useState<unknown>(null);
    const [data, setData] = useState<SalaryStructure[]>([]);
    const [employees, setEmployees] = useState<EmployeeOption[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const { confirmState, confirm, handleConfirm, handleCancel } = useConfirmDialog();
    const [form, setForm] = useState(emptyForm);
    // "" = all departments
    const [department, setDepartment] = useState("");
    // "" = all locations; works with the department filter
    const [location, setLocation] = useState("");

    useEffect(() => {
        fetchAll();
        axios.get(EMPLOYEE_API_URL)
            .then(res => setEmployees(Array.isArray(res.data) ? res.data : []))
            .catch(() => setEmployees([]));
    }, []);

    const fetchAll = async () => {
        setListError(null);
        setLoading(true);
        try {
            const response = await axios.get(API_URL);
            setData(Array.isArray(response.data) ? response.data : []);
        } catch (err) {
            setListError(err);
            ToasterService.error(apiError(err, "Failed to load salary structures"));
            setData([]);
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name === 'employeeId' || name === 'effectiveFrom') {
            setForm(prev => ({ ...prev, [name]: value }));
            return;
        }
        const raw = String(value).replace(/^0+(?=\d)/, "");
        const num = raw === "" ? 0 : Number(raw);
        setForm(prev => {
            const next = { ...prev, [name]: isNaN(num) ? 0 : num };
            // CTC follows the components until it is typed in (it may include employer contributions)
            const prevSum = prev.basic + prev.hra + prev.allowances;
            if (name !== 'ctc' && (prev.ctc === 0 || prev.ctc === prevSum)) {
                next.ctc = next.basic + next.hra + next.allowances;
            }
            return next;
        });
    };

    const gross = form.basic + form.hra + form.allowances;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.employeeId) {
            ToasterService.error("Choose the employee");
            return;
        }
        if (form.basic <= 0) {
            ToasterService.error("Enter the yearly basic salary");
            return;
        }
        // The CTC is worked out by the service (basic + HRA + allowances + employer PF in the CTC + variable pay
        // in the CTC), so it can never disagree with the components
        const payload = { ...form, ctc: null, totalDeductions: 0 };
        setSaving(true);
        try {
            if (editingId !== null) {
                await axios.put(`${API_URL}/${editingId}`, payload);
                ToasterService.success("Salary structure updated");
            } else {
                await axios.post(API_URL, payload);
                ToasterService.success("Salary structure saved");
            }
            await fetchAll();
            closeForm();
        } catch (err) {
            ToasterService.error(apiError(err, "Save failed"));
        } finally {
            setSaving(false);
        }
    };

    const openCreate = () => {
        setEditingId(null);
        setForm({ ...emptyForm, effectiveFrom: todayIso() });
        setShowForm(true);
    };

    const openEdit = (record: SalaryStructure) => {
        setForm({
            employeeId: record.employeeId,
            basic: record.basic,
            hra: record.hra,
            allowances: record.allowances,
            ctc: record.ctc,
            effectiveFrom: record.effectiveFrom || todayIso(),
        });
        setEditingId(record.id);
        setShowForm(true);
    };

    const closeForm = () => {
        setShowForm(false);
        setEditingId(null);
        setForm({ ...emptyForm, effectiveFrom: todayIso() });
    };

    const handleDelete = async (id: number) => {
        const ok = await confirm({
            message: "Are you sure you want to delete this salary structure? This action cannot be undone.",
            confirmLabel: "Delete",
            variant: "danger",
        });
        if (!ok) return;

        try {
            await axios.delete(`${API_URL}/${id}`);
            ToasterService.success("Salary structure deleted");
            await fetchAll();
        } catch (err) {
            ToasterService.error(apiError(err, "Delete failed"));
        }
    };

    const label = (s: SalaryStructure) => s.employeeName || `Employee ${s.employeeId}`;

    const exportPDF = async (record: SalaryStructure) => {
        const doc = await createPdf();
        doc.setFontSize(18);
        doc.setTextColor(31, 41, 55);
        doc.text("Compensation Schedule", 14, 20);
        doc.setFontSize(10);
        doc.text(`Employee: ${label(record)}`, 14, 28);
        doc.text(`Effective From: ${record.effectiveFrom ? formatDate(record.effectiveFrom) : "-"}`, 14, 34);
        doc.text(`Generated: ${formatDate(new Date())}`, 14, 40);

        const monthly = (value: number) => formatNumber(Math.round((value || 0) / 12));
        autoTable(doc, {
            head: [['Component', 'Monthly Value (INR)', 'Annual Value (INR)']],
            body: [
                ['Basic Salary', monthly(record.basic), formatNumber(record.basic)],
                ['House Rent Allowance (HRA)', monthly(record.hra), formatNumber(record.hra)],
                ['Other Allowances', monthly(record.allowances), formatNumber(record.allowances)],
                ['Gross Earnings', monthly(record.netSalary), formatNumber(record.netSalary)],
                ...(Number(record.variablePay) > 0
                    ? [[`Variable Pay (${record.variablePayInCtc ? 'in CTC' : 'on top of CTC'}, paid separately)`, '', formatNumber(record.variablePay)]]
                    : []),
                ['Annual CTC', '', formatNumber(record.ctc)],
            ],
            startY: 50,
            theme: 'striped',
            headStyles: { fillColor: brandShade(600) },
            styles: { fontSize: 10 },
        });
        await stampCompany(doc);
        doc.save(`Salary_Structure_${record.employeeId}_${todayIso()}.pdf`);
    };

    const exportAllPDF = async () => {
        const doc = await createPdf();
        doc.setFontSize(18);
        doc.setTextColor(31, 41, 55);
        doc.text("Salary Structures Report (yearly amounts)", 14, 20);
        doc.setFontSize(10);
        doc.text(`Generated: ${formatDate(new Date())}`, 14, 28);
        doc.text(`Total Records: ${rows.length}${department || location ? ` (${[department, location].filter(Boolean).join(", ")})` : ""}`, 14, 34);

        autoTable(doc, {
            head: [['Employee', 'Department', 'Location', 'Basic', 'HRA', 'Allowances', 'Gross', 'Variable', 'CTC', 'Effective From']],
            body: rows.map(s => [
                label(s),
                s.department || "-",
                cleanLocation(s.location) || "-",
                formatNumber(s.basic),
                formatNumber(s.hra),
                formatNumber(s.allowances),
                formatNumber(s.netSalary),
                Number(s.variablePay) > 0 ? `${formatNumber(s.variablePay)} (${s.variablePayInCtc ? 'in CTC' : 'on top'})` : "-",
                formatNumber(s.ctc),
                s.effectiveFrom ? formatDate(s.effectiveFrom) : "-",
            ]),
            startY: 45,
            styles: { fontSize: 8 },
            headStyles: { fillColor: brandShade(600) },
        });
        await stampCompany(doc);
        doc.save(`All_Salary_Structures_${todayIso()}.pdf`);
        setShowExportMenu(false);
    };

    const exportExcel = () => {
        const worksheet = XLSX.utils.json_to_sheet(rows.map(s => ({
            'Employee': label(s),
            'Employee ID': s.employeeId,
            'Employee Code': s.employeeCode || "",
            'Department': s.department || "",
            'Location': cleanLocation(s.location),
            'Basic (yearly)': s.basic,
            'HRA (yearly)': s.hra,
            'Other Allowances (yearly)': s.allowances,
            'Gross (yearly)': s.netSalary,
            'Variable Pay (yearly)': Number(s.variablePay) || 0,
            'Variable Pay': Number(s.variablePay) > 0 ? (s.variablePayInCtc ? 'In CTC' : 'On top of CTC') : '',
            'Annual CTC': s.ctc,
            'Effective From': s.effectiveFrom ? formatDate(s.effectiveFrom) : "",
        })));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Salary Structures');
        XLSX.writeFile(workbook, `Salary_Structures_${todayIso()}.xlsx`);
        setShowExportMenu(false);
    };

    // Adding: only employees without a salary structure (each has one; it is edited, never replaced)
    const withStructure = useMemo(() => new Set(data.map(s => String(s.employeeId))), [data]);
    const employeeOptions = useMemo(() => employees
        .filter(e => editingId !== null || !withStructure.has(String(e.id)))
        .map(e => ({
        id: String(e.id),
        name: `${`${e.firstName || ''} ${e.lastName || ''}`.trim() || `Employee ${e.id}`}${e.employeeCode ? ` (${e.employeeCode})` : ''}`,
    })), [employees, editingId, withStructure]);

    const departments = useMemo(() => Array.from(new Set(data.map(s => s.department || t("No department"))))
        .sort((a, b) => a.localeCompare(b)), [data]);
    const locations = useMemo(() => distinctLocations(data.map(s => s.location)), [data]);
    const rows = useMemo(() => data.filter(s => (!department || (s.department || t("No department")) === department) && inLocation(s.location, location)),
        [data, department, location]);

    const columns: ColumnDef<SalaryStructure>[] = [
        {
            key: "employeeName",
            label: "Employee",
            sortable: true,
            sortValueGetter: (row) => label(row),
            render: (row) => (
                <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-50 text-xs font-medium text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
                        {label(row).charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{label(row)}</p>
                        <p className="text-xs text-slate-400 dark:text-slate-500">{row.employeeCode || `${t("ID: #")}${row.employeeId}`}</p>
                    </div>
                </div>
            )
        },
        {
            key: "department",
            label: "Department",
            sortable: true,
            sortValueGetter: (row) => row.department || "",
            render: (row) => row.department
                ? <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-[#222222] dark:text-gray-300">{row.department}</span>
                : <span className="text-xs text-slate-400">–</span>
        },
        {
            key: "location",
            label: "Location",
            sortable: true,
            sortValueGetter: (row) => cleanLocation(row.location),
            render: (row) => <span className="text-xs text-slate-700 dark:text-gray-300">{cleanLocation(row.location) || "–"}</span>
        },
        {
            key: "basic",
            label: "Basic (yearly)",
            sortable: true,
            render: (row) => <span className="text-sm text-slate-700 dark:text-slate-300">{rupees(row.basic)}</span>
        },
        {
            key: "hra",
            label: "HRA",
            sortable: true,
            render: (row) => <span className="text-sm text-slate-700 dark:text-slate-300">{rupees(row.hra)}</span>
        },
        {
            key: "allowances",
            label: "Allowances",
            sortable: true,
            render: (row) => <span className="text-sm text-slate-700 dark:text-slate-300">{rupees(row.allowances)}</span>
        },
        {
            key: "netSalary",
            label: "Gross (yearly)",
            sortable: true,
            render: (row) => (
                <div>
                    <p className="text-sm font-semibold text-cyan-600 dark:text-cyan-400">{rupees(row.netSalary)}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{rupees(row.netSalary / 12)} / month</p>
                </div>
            )
        },
        {
            // Paid separately, not in the monthly gross: inside the CTC (fixed salary = CTC less it) or on top of it
            key: "variablePay",
            label: "Variable Pay",
            sortable: true,
            sortValueGetter: (row) => Number(row.variablePay) || 0,
            render: (row) => Number(row.variablePay) > 0 ? (
                <div>
                    <p className="text-sm font-medium text-violet-700 dark:text-violet-300">{rupees(Number(row.variablePay))}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{row.variablePayInCtc ? t("in CTC") : t("on top of CTC")}</p>
                </div>
            ) : <span className="text-sm text-slate-400">—</span>
        },
        {
            key: "ctc",
            label: "Annual CTC",
            sortable: true,
            render: (row) => <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{lakhs(row.ctc)}</span>
        },
        {
            key: "effectiveFrom",
            label: "Effective From",
            sortable: true,
            render: (row) => (
                <span className="inline-flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400">
                    <CalendarIcon className="h-4 w-4 text-slate-400" />
                    {row.effectiveFrom ? formatDate(row.effectiveFrom) : "-"}
                </span>
            )
        },
        {
            key: "actions",
            label: "Actions",
            headerClassName: "text-right",
            className: "text-right",
            render: (row) => (
                <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    {canExport && (
                        <button type="button" onClick={() => exportPDF(row)} className={ROW_ICON_BUTTON} title={t("Export PDF")}>
                            <DocumentArrowDownIcon className="h-4 w-4" />
                        </button>
                    )}
                    {canUpdate && (
                        <button type="button" onClick={() => openEdit(row)} className={ROW_ICON_BUTTON} title={t("Edit")}>
                            <PencilSquareIcon className="h-4 w-4" />
                        </button>
                    )}
                    {canDelete && (
                        <button type="button" onClick={() => handleDelete(row.id)} className={ROW_ICON_BUTTON_DANGER} title={t("Delete")}>
                            <TrashIcon className="h-4 w-4" />
                        </button>
                    )}
                </div>
            )
        }
    ];

    // Stats for the department chosen (or everyone)
    const totalCTC = rows.reduce((sum, s) => sum + s.ctc, 0);
    const avgBasic = rows.length > 0 ? rows.reduce((sum, s) => sum + s.basic, 0) / rows.length : 0;
    const avgGross = rows.length > 0 ? rows.reduce((sum, s) => sum + s.netSalary, 0) / rows.length : 0;

    return (
        <>
            <PageMeta title={t("Salary Structures")} description="Manage employee salary structures and compensation" />
            <PageBreadcrumb
                pageTitle="Salary Structures"
                actions={
                    <div className="flex items-center gap-2">
                        <ToolbarSelect aria-label={t("Department")} value={department} onChange={(e) => setDepartment(e.target.value)}>
                            <option value="">{t("All departments")}</option>
                            {departments.map(d => <option key={d} value={d}>{d}</option>)}
                        </ToolbarSelect>
                        <ToolbarSelect aria-label={t("Location")} value={location} onChange={(e) => setLocation(e.target.value)}>
                            <option value="">{t("All locations")}</option>
                            {locations.map(l => <option key={l} value={l}>{l}</option>)}
                        </ToolbarSelect>
                        {canExport && (
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setShowExportMenu(!showExportMenu)}
                                    className={TOOL_BUTTON}
                                    disabled={rows.length === 0}
                                >
                                    <DocumentArrowDownIcon className="h-3.5 w-3.5" />
                                    {t("Export")}
                                </button>
                                {showExportMenu && (
                                    <div className="absolute right-0 top-9 z-50 w-48 rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-transparent dark:bg-[#191919]">
                                        <button
                                            type="button"
                                            onClick={exportAllPDF}
                                            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-[#222222]"
                                        >
                                            <DocumentArrowDownIcon className="h-4 w-4 text-red-600" />
                                            {t("All Records (PDF)")}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={exportExcel}
                                            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-[#222222]"
                                        >
                                            <TableCellsIcon className="h-4 w-4 text-green-600" />
                                            {t("Export to Excel")}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                        {canApprove && <AddButton label={t("Add Structure")} onClick={openCreate} />}
                    </div>
                }
            />

            <div className={PAGE_BODY}>
                <div className={STATS_ROW}>
                    <StatsCard label={t("Total Structures")} value={rows.length} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<DocumentTextIcon className="h-5 w-5" />} />
                    <StatsCard label={t("Total CTC Value")} value={lakhs(totalCTC)} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<ChartBarIcon className="h-5 w-5" />} />
                    <StatsCard label={t("Avg Basic (yearly)")} value={rupees(avgBasic)} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" icon={<CurrencyDollarIcon className="h-5 w-5" />} />
                    <StatsCard label={t("Avg Gross / Month")} value={rupees(avgGross / 12)} gradient="from-blue-50 to-cyan-50" borderColor="border-blue-100" labelColor="text-blue-600" icon={<BanknotesIcon className="h-5 w-5" />} />
                </div>

                <ReusableTable
                    data={rows}
                    loadError={listError}
                    onRetry={fetchAll}
                    columns={columns}
                    loading={loading}
                    pageSize={PAGE_SIZE}
                    defaultSortKey="effectiveFrom"
                    defaultSortOrder="desc"
                    emptyState={
                        <div className="flex flex-col items-center justify-center py-12">
                            <BuildingOfficeIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
                            <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">{t("No salary structures found")}</p>
                            <p className="text-xs text-gray-400 dark:text-slate-500">Click "Add Structure" to create one</p>
                        </div>
                    }
                />
            </div>

            <PaginatedPopup
                requireComplete
                isOpen={showForm}
                title={t(editingId ? "Edit Salary Structure" : "Add Salary Structure")}
                subtitle={t("Yearly amounts; payroll pays one twelfth each month")}
                onClose={closeForm}
                onSubmit={handleSubmit}
                submitting={saving}
                submitLabel={t(editingId ? "Update Structure" : "Save Structure")}
                maxWidthClassName="max-w-2xl"
                tabs={[
                    {
                        label: "Salary Details",
                        fields: [
                            <FloatingSelect
                                key="employeeId"
                                label={t("Employee")}
                                name="employeeId"
                                value={form.employeeId}
                                onChange={handleChange}
                                options={employeeOptions}
                                disabled={editingId !== null}
                                required
                            />,
                            <FloatingInput key="effectiveFrom" label={t("Effective From")} name="effectiveFrom" type="date" min={employees.find(e => String(e.id) === String(form.employeeId))?.joiningDate?.slice(0, 10) || undefined} value={form.effectiveFrom} onChange={handleChange} required />,
                            <FloatingInput key="basic" label={t("Basic (yearly)")} name="basic" type="number" min={0} value={form.basic === 0 ? "" : form.basic} onChange={handleChange} required />,
                            <FloatingInput key="hra" label={t("HRA (yearly)")} name="hra" type="number" min={0} value={form.hra === 0 ? "" : form.hra} onChange={handleChange} />,
                            <FloatingInput key="allowances" label={t("Other Allowances (yearly)")} name="allowances" type="number" min={0} value={form.allowances === 0 ? "" : form.allowances} onChange={handleChange} />,
                            <div key="ctc">
                                <FloatingInput label={t("Annual CTC (worked out on save)")} name="ctc" type="number" value={gross === 0 ? "" : gross} readOnly disabled />
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{t("Basic + HRA + allowances, plus the employer PF when the company counts it inside the CTC.")}</p>
                            </div>,
                            <div key="preview" className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-gray-700 dark:bg-[#222222]">
                                <div className="flex justify-between text-slate-600 dark:text-gray-400">
                                    <span>{t("Gross per year")}</span>
                                    <span className="font-medium text-slate-900 dark:text-white">{rupees(gross)}</span>
                                </div>
                                <div className="mt-1 flex justify-between text-slate-600 dark:text-gray-400">
                                    <span>{t("Gross per month")}</span>
                                    <span className="font-semibold text-cyan-600 dark:text-cyan-400">{rupees(gross / 12)}</span>
                                </div>
                            </div>,
                        ],
                    },
                ]}
            />

            <ConfirmDialog
                isOpen={confirmState.isOpen}
                title={confirmState.title}
                message={confirmState.message}
                confirmLabel={confirmState.confirmLabel}
                cancelLabel={confirmState.cancelLabel}
                variant={confirmState.variant}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
            />
        </>
    );
};

export default SalaryStructurePage;
