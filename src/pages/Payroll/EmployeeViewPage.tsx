import React, { useContext, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  Briefcase,
  MapPin,
  CreditCard,
  Mail,
  Phone,
  Calendar,
  Building2,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Shield,
  FileText,
  Clock,
  Calculator,
  FileSignature,
  Star,
  DoorOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Copy,
  CheckCircle,
  XCircle,
  Printer,
  Edit,
  UserCheck,
  UserX,
  Globe,
  IndianRupee,
  Home,
  MapPinned,
  FileSpreadsheet,
  FolderOpen,
  Gift,
  HeartHandshake,
  LucideIcon
} from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import MyPayslipsTab from "./MyPayslipsTab";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatNumber, formatDate as companyFormatDate, companyCurrency } from "../../company/format";
import { GULF_LABELS, PAYROLL_COUNTRIES, contributionSummary, gulfFromCountryData, gulfToCountryData, gulfValueLabel, isGcc } from "./gulfPayroll";

import { t } from "../../i18n/i18n";
import { AuthContext } from "../../context/AuthContext";
import { documentTypeLabel } from "./documentTypes";
const EMPLOYEE_API_URL = "/v1/api/common/employee";

interface EmployeeData {
  id: number;
  employeeCode: string;
  firstName: string;
  lastName: string;
  personalEmail: string;
  officialEmail: string;
  maritalStatus: string;
  fatherName: string | null;
  phone: string;
  gender: string;
  dateOfBirth: string;
  employmentType: string;
  department: { id: number; name: string };
  designation: string;
  location: string;
  managerId: string;
  joiningDate: string;
  exitDate: string | null;
  bankAccountNumber: string;
  bankName: string;
  ifscCode: string;
  countryCode: string;
  active: boolean;
  salary: {
    id: number;
    ctc: number;
    currency: string;
    country: string;
    basic: number;
    hra: number;
    grossSalary: number | null;
    earnings: Record<string, number>;
    additionalBenefits: Record<string, number>;
    // Yearly targets on top of the fixed CTC (not paid by payroll)
    variablePayStructure?: Record<string, { targetAmount?: number; frequency?: string; payoutBasis?: string }>;
    totalTargetVariablePay?: number | null;
    countrySpecificData: {
      uan: string;
      pf_number: string;
    eps_member?: string;
      esi_number?: string;
      isMetrocity: boolean;
      esi_applicable: boolean;
    };
  };
  permanentAddress: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  currentAddress: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  // PAN and Aadhaar for India; nationality, IDs and IBAN for the Gulf
  countrySpecificData: {
    pan: string;
    aadhaar: string;
  } & Record<string, string | undefined>;
  userDto: {
    userId: string;
    username: string;
    email: string;
    active: boolean;
    tenantId: string;
    roles: Array<{ id: number; role: { roleName: string } }>;
  };
}

const EmployeeViewPage: React.FC = () => {
  const { canUpdate } = usePermissions();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { access } = useContext(AuthContext);
  const [employee, setEmployee] = useState<EmployeeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSensitive, setShowSensitive] = useState({
    account: false,
    aadhaar: false,
    pan: false,
  });
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    personal: false,
    employment: false,
    permanentAddress: false,
    currentAddress: false,
    banking: false,
    compliance: false,
    salary: false,
    earnings: false,
    benefits: false,
  });

  // Expired documents, and those expiring within 30 days, highlighted at the top (HR-1)
  const [expiringDocs, setExpiringDocs] = useState<{ id: number; documentType: string; documentNumber?: string | null; expiryDate: string; daysToExpiry: number }[]>([]);

  useEffect(() => {
    if (id) {
      fetchEmployeeDetails();
      axios.get(`/v1/api/payroll/empdocuments/employee/${id}`)
        .then((r) => {
          const docs = Array.isArray(r.data) ? r.data : [];
          // The latest copy of each kind: an older renewed one is no longer a concern
          const latest = new Map<string, any>();
          docs.filter((d: any) => d.expiryDate).forEach((d: any) => {
            const seen = latest.get(d.documentType);
            if (!seen || d.expiryDate > seen.expiryDate) latest.set(d.documentType, d);
          });
          setExpiringDocs([...latest.values()].filter((d) => d.daysToExpiry != null && d.daysToExpiry <= 30)
            .sort((a, b) => a.daysToExpiry - b.daysToExpiry));
        })
        .catch(() => setExpiringDocs([]));
    }
  }, [id]);

  const fetchEmployeeDetails = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${EMPLOYEE_API_URL}/read/${id}`);
      // The salary is payroll's; an employee may not have one yet
      const salary = await axios.get(`/v1/api/payroll/employee-salaries/${id}`).then((r) => r.data).catch(() => null);
      setEmployee({ ...res.data, salary });
    } catch (err: any) {
      console.error("Error fetching employee details:", err);
      setError("Failed to load employee details.");
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const toggleSensitiveData = (field: 'account' | 'aadhaar' | 'pan') => {
    setShowSensitive(prev => ({ ...prev, [field]: !prev[field] }));
  };

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      ToasterService.success(`${label} copied to clipboard!`);
    } catch {
      ToasterService.error("Failed to copy to clipboard");
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/A";
    return companyFormatDate(dateStr);
  };

  const maskValue = (value: string, isVisible: boolean, visibleChars: number = 4) => {
    if (!value) return "N/A";
    if (isVisible) return value;
    if (value.length <= visibleChars) return "*".repeat(value.length);
    return "*".repeat(value.length - visibleChars) + value.slice(-visibleChars);
  };

  const getCurrencySymbol = (currency: string) => {
    const symbols: Record<string, string> = {
      INR: "₹",
      USD: "$",
      EUR: "€",
      GBP: "£",
    };
    return symbols[currency] || currency;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-gray-200 border-t-cyan-600 rounded-full animate-spin"></div>
          <div className="text-sm text-gray-500">{t("Loading employee details...")}</div>
        </div>
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center">
        <div className="text-red-500 text-xl mb-4">{error || "Employee not found"}</div>
        <button onClick={() => navigate(-1)} className="px-6 py-2.5 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition">
          {t("Go Back")}
        </button>
      </div>
    );
  }

  const currencySymbol = getCurrencySymbol(employee.salary?.currency || companyCurrency());
  const totalEarnings = employee.salary?.earnings
    ? Object.values(employee.salary.earnings).reduce((a, b) => a + b, 0)
    : 0;
  const totalBenefits = employee.salary?.additionalBenefits
    ? Object.values(employee.salary.additionalBenefits).reduce((a, b) => a + b, 0)
    : 0;

  const SectionHeader = ({ icon: Icon, title, section, badge }: { icon: LucideIcon; title: string; section: string; badge?: string }) => (
    <button
      onClick={() => toggleSection(section)}
      className="w-full flex items-center justify-between p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl hover:bg-gray-50 transition-all duration-200 group"
    >
      <div className="flex items-center gap-3">
        <div className="p-2 bg-cyan-100 rounded-lg group-hover:bg-cyan-200 transition">
          <Icon className="w-5 h-5 text-cyan-600" />
        </div>
        <div className="text-left">
          <h3 className="font-semibold text-gray-900">{title}</h3>
          {badge && <p className="text-xs text-gray-500">{badge}</p>}
        </div>
      </div>
      <div className="text-gray-400 group-hover:text-cyan-600 transition">
        {expandedSections[section] ? <ChevronRight className="w-5 h-5 rotate-90" /> : <ChevronRight className="w-5 h-5" />}
      </div>
    </button>
  );

  interface InfoRowProps {
    label: string;
    value: string | undefined | null;
    copyable?: boolean;
    sensitive?: boolean;
    sensitiveField?: 'account' | 'aadhaar' | 'pan';
    onToggleSensitive?: (field: 'account' | 'aadhaar' | 'pan') => void;
  }

  const formatValue = (val: string | undefined | null) => {
    if (!val) return "N/A";
    if (val === "MALE") return "Male";
    if (val === "FEMALE") return "Female";
    return val;
  };

  const InfoRow = ({ label, value, copyable = false, sensitive = false, sensitiveField, onToggleSensitive }: InfoRowProps) => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 border-b border-gray-100 last:border-0 gap-2 hover:bg-slate-50/50 px-2 rounded-lg transition-colors">
      <span className="text-sm text-gray-500 font-medium">{label}</span>
      <div className="flex items-center gap-2">
        {sensitive && onToggleSensitive && sensitiveField ? (
          <>
            <span className="text-sm text-gray-900 font-semibold">{maskValue(String(value), showSensitive[sensitiveField], 4)}</span>
            <button
              type="button"
              onClick={() => onToggleSensitive(sensitiveField)}
              className="p-1 text-gray-400 hover:text-cyan-600 transition rounded hover:bg-gray-100"
              title={t(showSensitive[sensitiveField] ? "Hide" : "Show")}
            >
              {showSensitive[sensitiveField] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            {copyable && (
              <button
                type="button"
                onClick={() => handleCopy(String(value), label)}
                className="p-1 text-gray-400 hover:text-cyan-600 transition rounded hover:bg-gray-100"
                title={t("Copy to clipboard")}
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
          </>
        ) : (
          <>
            <span className="text-sm text-gray-900 font-semibold">{formatValue(value)}</span>
            {copyable && value && (
              <button
                type="button"
                onClick={() => handleCopy(value, label)}
                className="p-1 text-gray-400 hover:text-cyan-600 transition rounded hover:bg-gray-100"
                title={t("Copy to clipboard")}
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );

  const AddressCard = ({ title, address }: { title: string; address: EmployeeData['permanentAddress'] }) => (
    <div className="bg-gray-50 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        {title === "Permanent Address" ? <Home className="w-4 h-4 text-cyan-600" /> : <MapPinned className="w-4 h-4 text-cyan-600" />}
        <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
      </div>
      <div className="space-y-1 text-sm text-gray-600">
        <p>{address.line1}</p>
        {address.line2 && <p>{address.line2}</p>}
        <p>{address.city}, {address.state}</p>
        <p>{t("Postal Code:")} {address.postalCode}</p>
        <p className="font-medium text-gray-700">{address.country}</p>
      </div>
    </div>
  );

  return (
    <>
      <PageMeta title={`${employee.firstName} ${employee.lastName} - Employee Profile`} description="Employee profile details" />
      <PageBreadcrumb pageTitle={`Employee Profile`} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
        {expiringDocs.length > 0 && (
          <div role="alert" className={`mb-4 rounded-xl border p-3 text-sm ${expiringDocs.some((d) => d.daysToExpiry < 0)
            ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
            : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"}`}>
            <p className="font-semibold">{t(expiringDocs.some((d) => d.daysToExpiry < 0) ? "Expired documents" : "Documents expiring soon")}</p>
            <ul className="mt-1 space-y-0.5">
              {expiringDocs.map((d) => (
                <li key={d.id}>
                  {documentTypeLabel(d.documentType)}{d.documentNumber ? ` ${d.documentNumber}` : ""}:{" "}
                  {d.daysToExpiry < 0 ? `${t("expired on")} ${companyFormatDate(d.expiryDate)}` : `${t("expires on")} ${companyFormatDate(d.expiryDate)} (${d.daysToExpiry} ${t(d.daysToExpiry === 1 ? "day left" : "days left")})`}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => navigate(`/employees/${id}/documents`)} className="mt-2 text-xs font-semibold underline">
              {t("Open the employee's documents")}
            </button>
          </div>
        )}
        {/* Header Section */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => navigate("/employeeRecords")}
                className="h-10 w-10 border border-gray-200 bg-gray-50 hover:bg-gray-100 rounded-xl inline-flex items-center justify-center text-gray-600 transition-colors shadow-2xs shrink-0"
                title={t("Back to Employee Records")}
              >
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              </button>
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white text-2xl font-bold shadow-md shadow-cyan-500/20 shrink-0">
                {employee.firstName.charAt(0)}{employee.lastName.charAt(0)}
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                  {employee.firstName} {employee.lastName}
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span className="text-sm font-medium text-gray-500">{employee.employeeCode}</span>
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${employee.active
                    ? "bg-green-100 text-green-700"
                    : "bg-red-100 text-red-700"
                    }`}>
                    {employee.active ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    {t(employee.active ? "Active" : "Inactive")}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {canUpdate && (<button
                type="button"
                onClick={() => navigate(`/addEmployee?editId=${employee.id}`)}
                className="h-10 px-4 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 !text-white text-sm font-semibold rounded-xl shadow-sm transition-all duration-200 focus:outline-none shrink-0"
              >
                <Edit className="w-4 h-4 !text-white shrink-0" />
                <span className="!text-white whitespace-nowrap">{t("Edit Employee")}</span>
              </button>)}
              <button
                type="button"
                onClick={() => {/* Handle status toggle */ }}
                className={`h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium rounded-xl transition-all duration-200 focus:outline-none border shrink-0 ${employee.active
                  ? "bg-red-50 text-red-600 hover:bg-red-100 border-red-200"
                  : "bg-green-50 text-green-600 hover:bg-green-100 border-green-200"
                  }`}
              >
                {employee.active ? <UserX className="w-4 h-4 shrink-0" /> : <UserCheck className="w-4 h-4 shrink-0" />}
                <span className="whitespace-nowrap">{t(employee.active ? "Deactivate" : "Activate")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Personal & Contact */}
          <div className="lg:col-span-1 space-y-4">
            {/* Personal Information */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={User} title={t("Personal Information")} section="personal" />
              <AnimatePresence>
                {expandedSections.personal && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <InfoRow label={t("First Name")} value={employee.firstName} />
                    <InfoRow label={t("Last Name")} value={employee.lastName} />
                    <InfoRow label={t("Date of Birth")} value={formatDate(employee.dateOfBirth)} />
                    <InfoRow label={t("Gender")} value={employee.gender} />
                    <InfoRow label={t("Marital Status")} value={employee.maritalStatus} />
                    <InfoRow label={t("Father's Name")} value={employee.fatherName || "N/A"} />
                    <InfoRow
                      label={t("Personal Email")}
                      value={employee.personalEmail}
                      copyable
                    />
                    <InfoRow
                      label={t("Official Email")}
                      value={employee.officialEmail}
                      copyable
                    />
                    <InfoRow
                      label={t("Phone Number")}
                      value={employee.phone}
                      copyable
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Employment Information */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={Briefcase} title={t("Employment Details")} section="employment" />
              <AnimatePresence>
                {expandedSections.employment && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <InfoRow label={t("Employee Code")} value={employee.employeeCode} copyable />
                    <InfoRow label={t("Designation")} value={employee.designation} />
                    <InfoRow label={t("Department")} value={employee.department?.name} />
                    <InfoRow label={t("Employment Type")} value={employee.employmentType} />
                    <InfoRow label={t("Location")} value={employee.location} />
                    <InfoRow label={t("Joining Date")} value={formatDate(employee.joiningDate)} />
                    {employee.exitDate && <InfoRow label={t("Exit Date")} value={formatDate(employee.exitDate)} />}
                    {employee.userDto?.roles && employee.userDto.roles.length > 0 && (
                      <InfoRow
                        label={t("Roles")}
                        value={employee.userDto.roles.map(r => r.role.roleName).join(", ")}
                      />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Permanent Address */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={Home} title={t("Permanent Address")} section="permanentAddress" />
              <AnimatePresence>
                {expandedSections.permanentAddress && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <AddressCard title={t("Permanent Address")} address={employee.permanentAddress} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Current Address */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={MapPinned} title={t("Current Address")} section="currentAddress" />
              <AnimatePresence>
                {expandedSections.currentAddress && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <AddressCard title={t("Current Address")} address={employee.currentAddress} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Column - Banking, Salary, Compliance */}
          <div className="lg:col-span-2 space-y-4">
            {/* Banking Information */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={CreditCard} title={t("Banking Information")} section="banking" />
              <AnimatePresence>
                {expandedSections.banking && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <InfoRow label={t("Bank Name")} value={employee.bankName} />
                        <InfoRow
                          label={t("Account Number")}
                          value={employee.bankAccountNumber}
                          sensitive
                          sensitiveField="account"
                          onToggleSensitive={toggleSensitiveData}
                          copyable
                        />
                      </div>
                      <div className="space-y-3">
                        <InfoRow label={t("IFSC Code")} value={employee.ifscCode} copyable />
                        <InfoRow label={t("Branch")} value={(employee as any).bankBranch || (employee as any).branch || employee.location} />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Gulf payroll: nationality, IDs and the IBAN the salary goes to */}
            {isGcc(employee.countryCode) && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <SectionHeader icon={Shield} title={t("Gulf payroll details")} section="compliance"
                  badge={t(PAYROLL_COUNTRIES.find((c) => c.code === employee.countryCode?.toUpperCase())?.label ?? "")} />
                <AnimatePresence>
                  {expandedSections.compliance && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="px-4 pb-4"
                    >
                      {(() => {
                        const country = employee.countryCode.toUpperCase();
                        const gulf = gulfFromCountryData(employee.countrySpecificData);
                        const rows = Object.entries(gulfToCountryData(country, gulf)).filter(([, value]) => value);
                        const summary = contributionSummary(country, gulf.nationality, gulf.pensionFund);
                        return (
                          <>
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
                              {rows.map(([key, value]) => (
                                <InfoRow key={key} label={t(GULF_LABELS[key] ?? key)} value={gulfValueLabel(key, value)}
                                  copyable={key !== "nationality" && key !== "pensionFund"} />
                              ))}
                            </div>
                            {rows.length <= 1 && (
                              <p className="mt-3 text-sm text-amber-700">{t("Add the nationality, IDs and IBAN on the employee form (Bank & Salary step).")}</p>
                            )}
                            {summary && <p className="mt-3 text-xs text-gray-600">{t(summary)}</p>}
                          </>
                        );
                      })()}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Compliance (India-specific) */}
            {!isGcc(employee.countryCode) && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={Shield} title={t("Statutory Compliance")} section="compliance" badge="India-specific" />
              <AnimatePresence>
                {expandedSections.compliance && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <InfoRow
                          label={t("PAN Number")}
                          value={employee.countrySpecificData?.pan}
                          sensitive
                          sensitiveField="pan"
                          onToggleSensitive={toggleSensitiveData}
                          copyable
                        />
                        <InfoRow
                          label={t("Aadhaar Number")}
                          value={employee.countrySpecificData?.aadhaar}
                          sensitive
                          sensitiveField="aadhaar"
                          onToggleSensitive={toggleSensitiveData}
                          copyable
                        />
                      </div>
                      <div className="space-y-3">
                        <InfoRow label={t("UAN")} value={employee.salary?.countrySpecificData?.uan} copyable />
                        <InfoRow label={t("PF Number")} value={employee.salary?.countrySpecificData?.pf_number} copyable />
                        <InfoRow label={t("ESI number")} value={employee.salary?.countrySpecificData?.esi_number} copyable />
                        <InfoRow label={t("Pension fund (EPS) member")} value={t(employee.salary?.countrySpecificData?.eps_member === "NO" ? "Not a member"
                          : employee.salary?.countrySpecificData?.eps_member === "YES" ? "Yes, until 60 (pension deferred)" : "Yes, until 58")} />
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 border-b border-gray-100">
                          <span className="text-sm text-gray-500">{t("Metro City")}</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${employee.salary?.countrySpecificData?.isMetrocity
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-500"
                            }`}>
                            {t(employee.salary?.countrySpecificData?.isMetrocity ? "Yes" : "No")}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 border-b border-gray-100">
                          <span className="text-sm text-gray-500">{t("ESI Applicable")}</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${employee.salary?.countrySpecificData?.esi_applicable
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-500"
                            }`}>
                            {t(employee.salary?.countrySpecificData?.esi_applicable ? "Yes" : "No")}
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            )}

            {/* Salary Overview */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <SectionHeader icon={DollarSign} title={t("Salary Overview")} section="salary" />
              <AnimatePresence>
                {expandedSections.salary && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="px-4 pb-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                      <div className="bg-gradient-to-br from-cyan-50 to-cyan-100 rounded-xl p-4 text-center">
                        <span className="text-sm text-cyan-700">{t("Total CTC")}</span>
                        <h2 className="text-2xl font-bold text-cyan-900">
                          {currencySymbol} {formatNumber(employee.salary?.ctc)}
                        </h2>
                      </div>
                      <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-4 text-center">
                        <span className="text-sm text-purple-700">{t("Gross Salary (Annual)")}</span>
                        <h2 className="text-2xl font-bold text-purple-900">
                          {currencySymbol} {formatNumber((totalEarnings + totalBenefits))}
                        </h2>
                      </div>
                    </div>

                    <div className="mb-6">
                      <div className="flex items-center gap-2 mb-3">
                        <TrendingUp className="w-4 h-4 text-green-600" />
                        <h4 className="text-sm font-semibold text-gray-900">{t("Earnings Breakdown")}</h4>
                      </div>
                      <div className="space-y-2">
                        {employee.salary?.earnings && Object.entries(employee.salary.earnings).map(([name, amount]) => (
                          <div key={name} className="flex justify-between py-2 border-b border-gray-100">
                            <span className="text-sm text-gray-600">{name}</span>
                            <span className="text-sm font-medium text-gray-900">{currencySymbol} {formatNumber(amount)}</span>
                          </div>
                        ))}
                        {(!employee.salary?.earnings || Object.keys(employee.salary.earnings).length === 0) && (
                          <div className="text-sm text-gray-500 italic">{t("No earnings configured")}</div>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-3">
                        <Gift className="w-4 h-4 text-cyan-600" />
                        <h4 className="text-sm font-semibold text-gray-900">{t("Additional Benefits")}</h4>
                      </div>
                      <div className="space-y-2">
                        {employee.salary?.additionalBenefits && Object.entries(employee.salary.additionalBenefits).map(([name, amount]) => (
                          <div key={name} className="flex justify-between py-2 border-b border-gray-100">
                            <span className="text-sm text-gray-600">{name}</span>
                            <span className="text-sm font-medium text-gray-900">{currencySymbol} {formatNumber(amount)}</span>
                          </div>
                        ))}
                        {(!employee.salary?.additionalBenefits || Object.keys(employee.salary.additionalBenefits).length === 0) && (
                          <div className="text-sm text-gray-500 italic">{t("No additional benefits configured")}</div>
                        )}
                      </div>
                    </div>

                    {employee.salary?.variablePayStructure && Object.keys(employee.salary.variablePayStructure).length > 0 && (
                      <div className="mt-6">
                        <div className="flex items-center gap-2 mb-1">
                          <TrendingUp className="w-4 h-4 text-violet-600" />
                          <h4 className="text-sm font-semibold text-gray-900">{t("Variable Pay")}</h4>
                        </div>
                        <p className="mb-2 text-[11px] text-gray-500">{t("Yearly targets on top of the fixed CTC; not paid through payroll runs.")}</p>
                        <div className="space-y-2">
                          {Object.entries(employee.salary.variablePayStructure).map(([name, v]) => (
                            <div key={name} className="flex justify-between py-2 border-b border-gray-100">
                              <span className="text-sm text-gray-600">
                                {name}
                                {v?.frequency && <span className="ml-2 text-xs text-gray-400">{v.frequency.replace("_", "-").toLowerCase()}</span>}
                              </span>
                              <span className="text-sm font-medium text-gray-900">{currencySymbol} {formatNumber(Number(v?.targetAmount ?? 0))}</span>
                            </div>
                          ))}
                          <div className="flex justify-between py-2 text-sm font-semibold text-gray-900">
                            <span>{t("CTC incl. variable")}</span>
                            <span>
                              {currencySymbol} {formatNumber((Number(employee.salary?.ctc ?? 0) + Number(employee.salary?.totalTargetVariablePay ?? 0)))}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* My Payslips Section - Commented out */}
        {/* <div className="mt-8">
          <MyPayslipsTab employeeId={employee.id} employeeName={`${employee.firstName ?? ""} ${employee.lastName ?? ""}`.trim()} />
        </div> */}

        {/* Requests an admin raises for this employee (e.g. they can't sign in); their manager decides them */}
        {(access.superAdmin || access.permissions.includes("ATTENDANCE:ADMIN") || access.permissions.includes("HRM:ADMIN")) && employee.active && (
          <div className="mt-8">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-cyan-600" />
                {t("Act on behalf of")} {employee.firstName}
              </h3>
              <p className="text-sm text-gray-500 mb-4">{t("The request goes to their reporting manager, and they are notified.")}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { icon: Calendar, title: "Apply leave", link: "/att_leaveRequest", permission: "ATTENDANCE:ADMIN" },
                  { icon: Clock, title: "On duty / WFH request", link: "/att_requests", permission: "ATTENDANCE:ADMIN" },
                  { icon: FileText, title: "Regularize attendance", link: "/att_timesheetManagement", permission: "ATTENDANCE:ADMIN" },
                  { icon: DoorOpen, title: "Raise exit request", link: "/exit-management", permission: "HRM:ADMIN" },
                ].filter((a) => access.superAdmin || access.permissions.includes(a.permission)).map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.link}
                      onClick={() => navigate(`${action.link}?employeeId=${employee.id}`)}
                      className="flex flex-col items-center gap-2 p-3 rounded-xl border border-gray-200 hover:border-cyan-300 hover:bg-cyan-50 transition-all group"
                    >
                      <div className="w-10 h-10 rounded-lg bg-gray-100 group-hover:bg-cyan-100 flex items-center justify-center transition">
                        <Icon className="w-5 h-5 text-gray-600 group-hover:text-cyan-600" />
                      </div>
                      <span className="text-xs font-medium text-gray-700 group-hover:text-cyan-700 text-center">{t(action.title)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Navigation Cards - Quick Links */}
        <div className="mt-8">
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-cyan-600" />
              {t("Management & Operations")}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {[
                { icon: DollarSign, title: "Salary Management", link: "/employeePayroll" },
                { icon: Calendar, title: "Leave Management", link: "/leave-management" },
                { icon: Clock, title: "Attendance", link: "/attendance-management" },
                { icon: FileText, title: "Statutory Compliance", link: "/statutoryCompliances" },
                { icon: FolderOpen, title: "Documents", link: "/document-management" },
                { icon: Calculator, title: "Payroll Processing", link: "/payrollRuns" },
                { icon: FileSignature, title: "Payslips", link: "/employeePayroll" },
                { icon: FileSignature, title: "IT Declaration", link: "/it-declaration" },
                { icon: Star, title: "Performance", link: "/performance-management" },
                { icon: DoorOpen, title: "Exit Management", link: "/exit-management" },
              ].map((nav, idx) => {
                const Icon = nav.icon;
                const exportData = {
                  id: employee.id,
                  employeeCode: employee.employeeCode,
                  firstName: employee.firstName,
                  lastName: employee.lastName,
                  department: employee.department?.name,
                  designation: employee.designation,
                  countryCode: employee.countryCode
                };
                const params = new URLSearchParams({
                  id: exportData.id.toString(),
                  employeeCode: exportData.employeeCode,
                  employeeName: `${exportData.firstName} ${exportData.lastName}`,
                  department: exportData.department || '',
                  position: exportData.designation || '',
                  countryCode: exportData.countryCode
                });
                return (
                  <button
                    key={idx}
                    onClick={() => navigate(`${nav.link}?${params.toString()}`)}
                    className="flex flex-col items-center gap-2 p-3 rounded-xl border border-gray-200 hover:border-cyan-300 hover:bg-cyan-50 transition-all group"
                  >
                    <div className="w-10 h-10 rounded-lg bg-gray-100 group-hover:bg-cyan-100 flex items-center justify-center transition">
                      <Icon className="w-5 h-5 text-gray-600 group-hover:text-cyan-600" />
                    </div>
                    <span className="text-xs font-medium text-gray-700 group-hover:text-cyan-700 text-center">
                      {nav.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default EmployeeViewPage;