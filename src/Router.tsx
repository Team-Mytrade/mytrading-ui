import { ROUTER_BASE } from "./utils/appPath";
import { lazy, Suspense } from "react";
import PageLoadBoundary from "./pwa/PageLoadBoundary";
import PwaNotices from "./pwa/PwaNotices";
import PushKeeper from "./pwa/PushKeeper";
import SyncReporter from "./offline/SyncReporter";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import PageLoading from "./components/common/PageLoading";
import SessionDraftRestorer from "./components/common/SessionDraftRestorer";
import SignIn from "./pages/AuthPages/SignIn";
import SsoComplete from "./pages/AuthPages/SsoComplete";
const Forget = lazy(() => import("./pages/AuthPages/Forget"));
const ResetPasswordPage = lazy(() => import("./pages/AuthPages/ResetPasswordPage"));
const Contact = lazy(() => import("./pages/AuthPages/Contact"));
const Privacy = lazy(() => import("./pages/AuthPages/Privacy"));
const Terms = lazy(() => import("./pages/AuthPages/Terms"));
import NotFound from "./pages/OtherPage/NotFound";
const UserProfiles = lazy(() => import("./pages/UserProfiles"));
const ResetPassword = lazy(() => import("./components/UserProfile/ResetPassword"));
import AppLayout from "./layout/AppLayout";
import DriverLayout from "./layout/DriverLayout";
import { ScrollToTop } from "./components/common/ScrollToTop";
const Home = lazy(() => import("./pages/Dashboard/Home"));
import "react-toastify/dist/ReactToastify.css";
const Customers = lazy(() => import("./pages/common/Customers"));
const Deals = lazy(() => import("./pages/CRM/Deals"));
const KeyContacts = lazy(() => import("./pages/CRM/KeyContacts"));
const Segments = lazy(() => import("./pages/CRM/Segments"));
const Interactions = lazy(() => import("./pages/CRM/Interactions"));
const SalesOrders = lazy(() => import("./pages/Sales/SalesOrders"));
const Quotations = lazy(() => import("./pages/Sales/Quotations"));
const QuoteFromRequest = lazy(() => import("./pages/Sales/QuoteFromRequest"));
const SalesPersons = lazy(() => import("./pages/Sales/SalesPersons"));
const ServiceSchedules = lazy(() => import("./pages/Sales/ServiceSchedules"));
const SalesTargets = lazy(() => import("./pages/Sales/SalesTargets"));
const ServiceScheduleNotify = lazy(() => import("./pages/Sales/ServiceScheduleNotify"));
const ReturnRequests = lazy(() => import("./pages/Sales/ReturnRequests"));
const Refunds = lazy(() => import("./pages/Sales/Refunds"));
const CreditLimit = lazy(() => import("./pages/Sales/CreditLimit"));
const PriceListsPage = lazy(() => import("./pages/Sales/PriceListsPage"));
const PointOfSale = lazy(() => import("./pages/Sales/PointOfSale"));
// 8.7.2: vans and load sheets
const VanSales = lazy(() => import("./pages/Sales/VanSales"));
const OnlineStores = lazy(() => import("./pages/Sales/OnlineStores"));
const CustomerPortal = lazy(() => import("./pages/Portal/CustomerPortal"));
const PortalAccounts = lazy(() => import("./pages/Portal/PortalAccounts"));
const VendorPortal = lazy(() => import("./pages/Portal/VendorPortal"));
const VendorPortalAccounts = lazy(() => import("./pages/Portal/VendorPortalAccounts"));
const Warehouse = lazy(() => import("./pages/Inventory/warehouse"));
const InventoryModule = lazy(() => import("./pages/Inventory/inventory"));
const StockLevel = lazy(() => import("./pages/Inventory/stock-level"));
const QualityInspection = lazy(() => import("./pages/Inventory/quality-inspection"));
const SerialNumber = lazy(() => import("./pages/Inventory/serial-number"));
const DemandForecast = lazy(() => import("./pages/Inventory/DemandForecast"));
const StockOutForecast = lazy(() => import("./pages/Inventory/StockOutForecast"));
const PriceSuggestions = lazy(() => import("./pages/Inventory/PriceSuggestions"));
const StockMovement = lazy(() => import("./pages/Inventory/stock-movement"));
const InventoryReservation = lazy(() => import("./pages/Inventory/inventory-reservation"));
const InventoryReport = lazy(() => import("./pages/reports/inventory-report"));
const StockAdjustment = lazy(() => import("./pages/Inventory/stock-adjustment"));
const StockCount = lazy(() => import("./pages/Inventory/StockCount"));
const ReceiveGoods = lazy(() => import("./pages/purchase-service/receive/ReceiveGoods"));
const CycleCounts = lazy(() => import("./pages/Inventory/CycleCounts"));
const SiteMoves = lazy(() => import("./pages/Inventory/site/SiteMoves"));
const VanCollect = lazy(() => import("./pages/Sales/van/VanCollect"));
const RepMode = lazy(() => import("./pages/Sales/rep/RepMode"));
const MyDayPage = lazy(() => import("./pages/CRM/phone/MyDayPage"));
const Approvals = lazy(() => import("./pages/Approvals/Approvals"));
const PurchaseRequisitions = lazy(() => import("./pages/purchase-service/PurchaseRequisitions"));
const RequisitionLineItems = lazy(() => import("./pages/Purchase/RequisitionLineItems"));
const PurchaseOrders = lazy(() => import("./pages/purchase-service/PurchaseOrders"));
const Vendors = lazy(() => import("./pages/product-catalogue/Vendors"));
const Products = lazy(() => import("./pages/product-catalogue/Products"));
const ProductCategories = lazy(() => import("./pages/product-catalogue/ProductCategories"));
const TermsAndConditions = lazy(() => import("./pages/Purchase/TermsAndConditions"));
const Deliveries = lazy(() => import("./pages/Purchase/Deliveries"));
const GoodsReceiptNotes = lazy(() => import("./pages/purchase-service/GoodsReceiptNotes"));
const PurchaseReturns = lazy(() => import("./pages/purchase-service/PurchaseReturns"));
const LandedCostsPage = lazy(() => import("./pages/purchase-service/LandedCostsPage"));
const InboundShipmentsPage = lazy(() => import("./pages/purchase-service/InboundShipmentsPage"));
const CustomsPage = lazy(() => import("./pages/purchase-service/CustomsPage"));
const CargoInsurancePage = lazy(() => import("./pages/purchase-service/CargoInsurancePage"));
const ReorderSuggestionsPage = lazy(() => import("./pages/purchase-service/ReorderSuggestionsPage"));
const RfqPage = lazy(() => import("./pages/purchase-service/RfqPage"));
const RateContractsPage = lazy(() => import("./pages/purchase-service/RateContractsPage"));
const ApprovalLimits = lazy(() => import("./pages/purchase-service/ApprovalLimits"));
const CostCentres = lazy(() => import("./pages/Invoice/CostCentres"));
const Projects = lazy(() => import("./pages/Invoice/Projects"));
const Budgets = lazy(() => import("./pages/Invoice/Budgets"));
const FixedAssets = lazy(() => import("./pages/Invoice/FixedAssets"));
const MonthClose = lazy(() => import("./pages/Invoice/MonthClose"));
const GovernmentFilings = lazy(() => import("./pages/Invoice/GovernmentFilings"));
const AuditPack = lazy(() => import("./pages/Invoice/AuditPack"));
const ManagementPack = lazy(() => import("./pages/Invoice/ManagementPack"));
const CreditScore = lazy(() => import("./pages/Invoice/CreditScore"));
const DeliveryOrderPage = lazy(() => import("./pages/Delivery/DeliveryOrderPage"));
const TransporterPage = lazy(() => import("./pages/Delivery/TransporterPage"));
const VehiclePage = lazy(() => import("./pages/Delivery/VehiclePage"));
const RouteSchedulePage = lazy(() => import("./pages/Delivery/RouteSchedulePage"));
const DeliveryStatusPage = lazy(() => import("./pages/Delivery/DeliveryStatusPage"));
const BenefitsAllowancesPage = lazy(() => import("./pages/Payroll/BenefitsAllowancesPage"));
const PayrollRunsPage = lazy(() => import("./pages/Payroll/PayrollRunsPage"));
const PayrollTaxDeductionsPage = lazy(() => import("./pages/Payroll/PayrollTaxDeductionsPage"));
const TaxTrackerPage = lazy(() => import("./pages/Payroll/TaxTrackerPage"));
const TaxTrackerEmployeePage = lazy(() => import("./pages/Payroll/TaxTrackerEmployeePage"));
const DepartmentSalaryPage = lazy(() => import("./pages/Payroll/DepartmentSalaryPage"));
const LeaveRequestsPage = lazy(() => import("./pages/Payroll/LeaveRequestsPage"));
const AttendanceLogsPage = lazy(() => import("./pages/Payroll/AttendanceLogsPage"));
const SalaryStructurePage = lazy(() => import("./pages/Payroll/SalaryStructurePage"));
const EmployeeRecordsPage = lazy(() => import("./pages/Payroll/EmployeeRecordsPage"));
const AddEmployeePage = lazy(() => import("./pages/Payroll/addEmployeesPage"));
const AttendanceManagementPage = lazy(() => import("./pages/Payroll/AttendanceManagementPage"));
const DocumentManagementPage = lazy(() => import("./pages/Payroll/DocumentManagementPage"));
const EmployeeSelfDashboard = lazy(() => import("./pages/Payroll/EmployeeSelfDashboard"));
const EmployeeViewPage = lazy(() => import("./pages/Payroll/EmployeeViewPage"));
const ExitManagementPage = lazy(() => import("./pages/Payroll/ExitManagementPage"));
const ExitApprovalsPage = lazy(() => import("./pages/Payroll/ExitApprovalsPage"));
const FinalSettlementPage = lazy(() => import("./pages/Payroll/FinalSettlementPage"));
const ItDeclarationPage = lazy(() => import("./pages/Payroll/ItDeclarationPage"));
const LeaveManagementPage = lazy(() => import("./pages/Payroll/LeaveManagementPage"));
const PerformanceManagementPage = lazy(() => import("./pages/Payroll/PerformanceManagementPage"));
const StatutoryCompliancesPage = lazy(() => import("./pages/Payroll/StatutoryCompliancesPage"));
const PayrollProcessingEnginePage = lazy(() => import("./pages/Payroll/PayrollProcessingEnginePage"));
const PayrollStatementsPage = lazy(() => import("./pages/Payroll/PayrollStatementsPage"));
const PayrollSummaryPage = lazy(() => import("./pages/Payroll/PayrollSummaryPage"));
const GratuityProvisionPage = lazy(() => import("./pages/Payroll/GratuityProvisionPage"));
const GulfPayFilesPage = lazy(() => import("./pages/Payroll/GulfPayFilesPage"));
const CompanyPoliciesPage = lazy(() => import("./pages/Payroll/CompanyPoliciesPage"));
const EmployeeLoansPage = lazy(() => import("./pages/Payroll/EmployeeLoansPage"));
const DepartmentSummaryPage = lazy(() => import("./pages/Payroll/DepartmentSummaryPage"));
const SalesSummary = lazy(() => import("./pages/Dashboard/SalesSummary"));
const Tasks = lazy(() => import("./pages/CRM/Tasks"));
const DashboardOverview = lazy(() => import("./pages/Dashboard/DashboardOverview"));
const KeyMetrics = lazy(() => import("./pages/Dashboard/KeyMetrics"));
const RecentInteractions = lazy(() => import("./pages/Dashboard/RecentInteractions"));
const Leads = lazy(() => import("./pages/CRM/Leads"));
// 8.6.8: the real campaigns page took the place of the demo one (pages/Marketing/CampaignPage)
const Campaigns = lazy(() => import("./pages/CRM/Campaigns"));
// 8.6.4 step 3: annual maintenance contracts
const AmcContracts = lazy(() => import("./pages/CRM/AmcContracts"));
const OperationsOpportunities = lazy(() => import("./pages/CRM/OperationsOpportunities"));
const Tenders = lazy(() => import("./pages/CRM/Tenders"));
const CampaignReports = lazy(() => import("./pages/Marketing/CampaignReports"));
const EmailMarketingPage = lazy(() => import("./pages/Marketing/EmailMarketingPage"));
const SegmentationManager = lazy(() => import("./pages/Marketing/SegmentationManager"));
const SMSCampaignPage = lazy(() => import("./pages/Marketing/SMSCampaignPage"));
const KnowledgeBase = lazy(() => import("./pages/Support/KnowledgeBase"));
const SLAManagement = lazy(() => import("./pages/Support/SLAManagement"));
const SupportReports = lazy(() => import("./pages/Support/SupportReports"));
const TicketsPage = lazy(() => import("./pages/CRM/Tickets"));
const VisitsPage = lazy(() => import("./pages/CRM/Visits"));
const VisitMapPage = lazy(() => import("./pages/CRM/fieldVisits/VisitMap"));
const CustomerHealthPage = lazy(() => import("./pages/CRM/CustomerHealth"));
const MyEarningsPage = lazy(() => import("./pages/CRM/MyEarnings"));
const AutomationLogs = lazy(() => import("./pages/Workflow/AutomationLogs"));
const ScheduledActions = lazy(() => import("./pages/Workflow/ScheduledActions"));
const TriggerSettings = lazy(() => import("./pages/Workflow/TriggerSettings"));
const CustomFieldsManager = lazy(() => import("./pages/Settings/CustomFieldsManager"));
const EmailSmsSettings = lazy(() => import("./pages/Settings/EmailSmsSettings"));
const ImportExportPage = lazy(() => import("./pages/Settings/ImportExportPage"));
const IntegrationsPage = lazy(() => import("./pages/Settings/IntegrationsPage"));
const RolesPage = lazy(() => import("./pages/roleconfig/RolesPage"));
const Alert = lazy(() => import("./pages/Notification/Alerts"));
const UserPreferences = lazy(() => import("./pages/Notification/UserPreferences"));
// Demo-only pages (OPS-6): "Coming soon" or their real replacement, see access/comingSoon.ts
import { Unfinished } from "./pages/ComingSoonPage";
const CrmViewPage = lazy(() => import("./pages/CRM/CrmViewPage"));
const BriefPage = lazy(() => import("./pages/CRM/BriefPage"));
const CustomerViewPage = lazy(() => import("./pages/common/CustomerViewPage"));
const SalesChannels = lazy(() => import("./pages/Sales/SalesChannels"));
const AttendanceRecordPage = lazy(() => import("./pages/Attendance/AttendanceRecordPage"));
const LeaveBalancePage = lazy(() => import("./pages/Attendance/LeaveBalancePage"));
const LeaveRequestPage = lazy(() => import("./pages/Attendance/LeaveRequestPage"));
const LeaveTypePage = lazy(() => import("./pages/Attendance/LeaveTypePage"));
const LeaveYearPage = lazy(() => import("./pages/Attendance/LeaveYearPage"));
const AttendanceMonthLockPage = lazy(() => import("./pages/Attendance/AttendanceMonthLockPage"));
const OfflinePunchesPage = lazy(() => import("./pages/Attendance/OfflinePunchesPage"));
const LeavePolicyPage = lazy(() => import("./pages/Attendance/LeavePolicyPage"));
const LeaveDashboardPage = lazy(() => import("./pages/Attendance/LeaveDashboardPage"));
const LeaveManagerDashboardPage = lazy(() => import("./pages/Attendance/LeaveManagerDashboardPage"));
const NotificationPage = lazy(() => import("./pages/Attendance/NotificationPage"));
const NotificationInboxPage = lazy(() => import("./pages/Attendance/NotificationInboxPage"));
const NotificationDetailPage = lazy(() => import("./pages/Attendance/NotificationDetailPage"));
const AttendancePolicyPage = lazy(() => import("./pages/Attendance/AttendancePolicyPage"));
const HolidayCalendarPage = lazy(() => import("./pages/Attendance/HolidayCalendarPage"));
const AttendancePunchPage = lazy(() => import("./pages/Attendance/AttendancePunchPage"));
const AttendanceReportsPage = lazy(() => import("./pages/Attendance/AttendanceReportsPage"));
const AttendanceTrackingPage = lazy(() => import("./pages/Attendance/AttendanceTrackingPage"));
const AttendanceRequestsPage = lazy(() => import("./pages/Attendance/AttendanceRequestsPage"));
const OnDutyApprovalPage = lazy(() => import("./pages/Attendance/OnDutyApprovalPage"));
const ApprovalActionPage = lazy(() => import("./pages/Attendance/ApprovalActionPage"));
const StaffLinkPage = lazy(() => import("./pages/profile/StaffLinkPage"));
const CompOffApprovalPage = lazy(() => import("./pages/Attendance/CompOffApprovalPage"));
const AttendanceRegularizationApprovalPage = lazy(() => import("./pages/Attendance/AttendanceRegularizationApprovalPage"));
const OvertimeRulePage = lazy(() => import("./pages/Attendance/OvertimeRulePage"));
const PayrollComponentPage = lazy(() => import("./pages/Attendance/PayrollComponentPage"));
const PayrollRecordPage = lazy(() => import("./pages/Attendance/PayrollRecordPage"));
const RemoteAttendanceLogPage = lazy(() => import("./pages/Attendance/RemoteAttendanceLogPage"));
const ShiftPage = lazy(() => import("./pages/Attendance/ShiftPage"));
const EmployeeSelfServicePage = lazy(() => import("./pages/Attendance/EmployeeSelfServicePage"));
const OverTimeEntryPage = lazy(() => import("./pages/Attendance/OverTimeEntryPage"));
const AttendanceViolationPage = lazy(() => import("./pages/Attendance/AttendanceViolationPage"));
const AttendanceApprovalPage = lazy(() => import("./pages/Attendance/AttendanceApprovalRequestPage"));
const ShiftSchedulePage = lazy(() => import("./pages/Attendance/EmployeeShiftSchedulePage"));
const TimesheetManagementPage = lazy(() => import("./pages/Attendance/TimesheetManagementPage"));
const PayrollPage = lazy(() => import("./pages/Payroll/PayrollPage"));
const EmployeeDocumentsPage = lazy(() => import("./pages/Payroll/EmployeeDocumentsPage"));
const ExpiringDocumentsPage = lazy(() => import("./pages/Payroll/ExpiringDocumentsPage"));
const SalesDashboard = lazy(() => import("./pages/Sales/SalesDashboard"));
const CrmDashboardPage = lazy(() => import("./pages/CRM/CrmDashboardPage"));
const CrmSettingsPage = lazy(() => import("./pages/CRM/CrmSettings"));
const ModuleDashboardPage = lazy(() => import("./pages/Dashboard/ModuleDashboardPage"));
const CommonDashboard = lazy(() => import("./pages/Dashboard/CommonDashboard"));
const InventoryDashboard = lazy(() => import("./pages/Dashboard/InventoryDashboard"));
const InvoiceDashboard = lazy(() => import("./pages/Dashboard/InvoiceDashboard"));
const ReportsDashboard = lazy(() => import("./pages/Dashboard/ReportsDashboard"));
const SettingsDashboard = lazy(() => import("./pages/Dashboard/SettingsDashboard"));
const ProcurementDashboard = lazy(() => import("./pages/Purchase/ProcurementDashboard"));
const DeliveryDashboard = lazy(() => import("./pages/Delivery/DeliveryDashboard"));
const PayrollDashboard = lazy(() => import("./pages/Payroll/PayrollDashboard"));
const AttendanceDashboard = lazy(() => import("./pages/Attendance/AttendanceDashboard"));
const UserDashboard = lazy(() => import("./components/UserProfile/UserDashboard"));
const UsersPage = lazy(() => import("./pages/roleconfig/UsersPage"));
const TenantsPage = lazy(() => import("./pages/Platform/TenantsPage"));
const PlansPage = lazy(() => import("./pages/Platform/PlansPage"));
const MonitoringPage = lazy(() => import("./pages/Platform/MonitoringPage"));
const AdoptionPage = lazy(() => import("./pages/company/AdoptionPage"));
const RiskFindingsPage = lazy(() => import("./pages/company/RiskFindingsPage"));
const SmartChecksPage = lazy(() => import("./smartchecks/SmartChecksPage"));
const ShortPathsPage = lazy(() => import("./shortpaths/ShortPathsPage"));
const SyncPage = lazy(() => import("./pages/Sync/SyncPage"));
const CompanyGroupsPage = lazy(() => import("./pages/Platform/CompanyGroupsPage"));
const PartnersPage = lazy(() => import("./pages/Platform/PartnersPage"));
const MyCustomersPage = lazy(() => import("./pages/company/MyCustomersPage"));
const SupportAccessPage = lazy(() => import("./pages/company/SupportAccessPage"));
const SupportRequestsPage = lazy(() => import("./pages/company/SupportRequestsPage"));
const PlatformSupportPage = lazy(() => import("./pages/Platform/PlatformSupportPage"));
const AddOnsPage = lazy(() => import("./pages/company/AddOnsPage"));
const MyAddOnsPage = lazy(() => import("./pages/company/MyAddOnsPage"));
const PlatformAdoptionPage = lazy(() => import("./pages/Platform/PlatformAdoptionPage"));
const SystemHealthPage = lazy(() => import("./pages/company/SystemHealthPage"));
const CompanySettingsPage = lazy(() => import("./pages/company/CompanySettingsPage"));
const DocumentTemplatesPage = lazy(() => import("./pages/company/documentTemplates/DocumentTemplatesPage"));
const MyPreferences = lazy(() => import("./pages/profile/MyPreferences"));
const NotificationSettingsPage = lazy(() => import("./pages/company/NotificationSettingsPage"));
const DataLocationPage = lazy(() => import("./pages/company/DataLocationPage"));
const AuditLogPage = lazy(() => import("./pages/company/AuditLogPage"));
const PrivacyRequestsPage = lazy(() => import("./pages/company/PrivacyRequestsPage"));
const ComplianceUpdatesPage = lazy(() => import("./pages/company/ComplianceUpdatesPage"));
const DataImportPage = lazy(() => import("./pages/company/DataImportPage"));
const GettingStartedPage = lazy(() => import("./pages/company/GettingStartedPage"));
const IndustryEditionPage = lazy(() => import("./pages/company/IndustryEditionPage"));
const GoLiveCheckPage = lazy(() => import("./pages/company/GoLiveCheckPage"));
const BranchesPage = lazy(() => import("./pages/company/BranchesPage"));
const HelpCenterPage = lazy(() => import("./pages/Help/HelpCenterPage"));
const ApiKeysPage = lazy(() => import("./pages/company/ApiKeysPage"));
const WebhooksPage = lazy(() => import("./pages/company/WebhooksPage"));
const Batch = lazy(() => import("./pages/Inventory/batch"));
const EmployeeCompensationPage = lazy(() => import("./pages/Payroll/EmployeeCompensationPage"));
const EmployeeDepartmentsPage = lazy(() => import("./pages/Payroll/EmployeeDepartments"));
const EmployeeSalaryPage = lazy(() => import("./pages/Payroll/EmployeeSalaryPage"));
const CustomerFormPage = lazy(() => import("./pages/common/CustomerFormPage"));
const ShipmentPage = lazy(() => import("./pages/Delivery/Shipment"));
const CustomerAddressPage = lazy(() => import("./pages/Delivery/CustomerAddress"));
const DeliveryNote = lazy(() => import("./pages/Delivery/DeliveryNote"));
const GoodsIssuePage = lazy(() => import("./pages/Delivery/GoodsIssue"));
const Schedule = lazy(() => import("./pages/Delivery/Schedule"));
const LiveTracking = lazy(() => import("./pages/Delivery/LiveTracking"));
const DriverMode = lazy(() => import("./pages/Delivery/DriverMode"));
const DeliveryRuns = lazy(() => import("./pages/Delivery/DeliveryRuns"));
const FuelPage = lazy(() => import("./pages/Delivery/FuelPage"));
const TaxTypesInvoice = lazy(() => import("./pages/common/TaxTypes"));
const TaxDetailsInvoice = lazy(() => import("./pages/common/TaxDetails"));
const PurchaseInvoices = lazy(() => import("./pages/Invoice/PurchaseInvoices"));
const PaymentTermsInvoice = lazy(() => import("./pages/Invoice/PaymentTerms"));
const JournalEntries = lazy(() => import("./pages/Invoice/JournalEntries"));
const InvoicesInvoice = lazy(() => import("./pages/Invoice/Invoices"));
const GeneralAccounts = lazy(() => import("./pages/Invoice/GeneralAccounts"));
const AccountsPayable = lazy(() => import("./pages/Invoice/AccountsPayable"));
const VendorPayments = lazy(() => import("./pages/Invoice/VendorPayments"));
const TaxRecords = lazy(() => import("./pages/Invoice/TaxRecords"));
const PaymentReceipts = lazy(() => import("./pages/Invoice/PaymentReceipts"));
const GeneralLedger = lazy(() => import("./pages/Invoice/GeneralLedger"));
const PostingAccounts = lazy(() => import("./pages/Invoice/PostingAccounts"));
const Consolidation = lazy(() => import("./pages/Invoice/Consolidation"));
const GroupBills = lazy(() => import("./pages/Invoice/GroupBills"));
const FinancialStatements = lazy(() => import("./pages/Invoice/FinancialStatements"));
const BankAccounts = lazy(() => import("./pages/Invoice/BankAccounts"));
const OnlinePayments = lazy(() => import("./pages/Invoice/OnlinePayments"));
const Cheques = lazy(() => import("./pages/Invoice/Cheques"));
const LettersOfCredit = lazy(() => import("./pages/Invoice/LettersOfCredit"));
const InvoiceFinance = lazy(() => import("./pages/Invoice/InvoiceFinance"));
const BankApplications = lazy(() => import("./pages/Invoice/BankApplications"));
const BankGuarantees = lazy(() => import("./pages/Invoice/BankGuarantees"));
const CorporateTax = lazy(() => import("./pages/Invoice/corporateTax/CorporateTax"));
const ExportEvidence = lazy(() => import("./pages/Invoice/ExportEvidence"));
const BinsPutaway = lazy(() => import("./pages/Inventory/BinsPutaway"));
const PickPack = lazy(() => import("./pages/Inventory/PickPack"));
const KitsAssembly = lazy(() => import("./pages/Inventory/KitsAssembly"));
const Consignment = lazy(() => import("./pages/Inventory/Consignment"));
const RecurringInvoices = lazy(() => import("./pages/Invoice/RecurringInvoices"));
const SalesCommission = lazy(() => import("./pages/Invoice/SalesCommission"));
const MarketplacePayouts = lazy(() => import("./pages/Invoice/MarketplacePayouts"));
const CashPosition = lazy(() => import("./pages/Invoice/CashPosition"));
const CashFlowForecast = lazy(() => import("./pages/Invoice/CashFlowForecast"));
const BillReader = lazy(() => import("./pages/Invoice/BillReader"));
const AskPage = lazy(() => import("./pages/Ask/AskPage"));
const BankReconciliation = lazy(() => import("./pages/Invoice/BankReconciliation"));
const ExchangeRates = lazy(() => import("./pages/Invoice/ExchangeRates"));
const ZatcaSettings = lazy(() => import("./pages/Invoice/ZatcaSettings"));
const UaeEInvoicing = lazy(() => import("./pages/Invoice/UaeEInvoicing"));
const TcsPage = lazy(() => import("./pages/Invoice/TcsPage"));
const TdsPage = lazy(() => import("./pages/Invoice/TdsPage"));
const EwayBills = lazy(() => import("./pages/Invoice/EwayBills"));
const IndiaEInvoicing = lazy(() => import("./pages/Invoice/IndiaEInvoicing"));
const ExpenseRevenue = lazy(() => import("./pages/Invoice/ExpenseRevenue"));
const ExpenseClaims = lazy(() => import("./pages/Invoice/ExpenseClaims"));
const MyExpenses = lazy(() => import("./pages/Invoice/MyExpenses"));
const AccountsReceivable = lazy(() => import("./pages/Invoice/AccountsReceivable"));
const Collections = lazy(() => import("./pages/Invoice/Collections"));
const VatReturn = lazy(() => import("./pages/reports/VatReturn"));
const ReportCenter = lazy(() => import("./pages/reports/center/ReportCenter"));
const ReportBuilder = lazy(() => import("./pages/reports/builder/ReportBuilder"));
const CustomDashboards = lazy(() => import("./pages/reports/builder/CustomDashboards"));
const SalesRegister = lazy(() => import("./pages/reports/center/SalesRegister"));
const SalesAnalysis = lazy(() => import("./pages/reports/center/SalesAnalysis"));
const OpenOrdersReport = lazy(() => import("./pages/reports/center/OpenOrders"));
const DispatchedNotInvoiced = lazy(() => import("./pages/reports/center/DispatchedNotInvoiced"));
const QuotationConversion = lazy(() => import("./pages/reports/center/QuotationConversion"));
const ReturnsRefunds = lazy(() => import("./pages/reports/center/ReturnsRefunds"));
const SecondarySales = lazy(() => import("./pages/reports/center/SecondarySales"));
const GrossMargin = lazy(() => import("./pages/reports/center/GrossMargin"));
const ProfitBridge = lazy(() => import("./pages/reports/center/ProfitBridge"));
const PriceVolumeMix = lazy(() => import("./pages/reports/center/PriceVolumeMix"));
const PurchaseRegisterReport = lazy(() => import("./pages/reports/center/PurchaseRegister"));
const PurchaseAnalysisReport = lazy(() => import("./pages/reports/center/PurchaseAnalysis"));
const OpenPurchaseOrdersReport = lazy(() => import("./pages/reports/center/OpenPurchaseOrders"));
const ReceivedNotBilledReport = lazy(() => import("./pages/reports/center/ReceivedNotBilled"));
const VendorPerformanceReport = lazy(() => import("./pages/reports/center/VendorPerformance"));
const DayBookReport = lazy(() => import("./pages/reports/center/DayBook"));
const CashBankBookReport = lazy(() => import("./pages/reports/center/CashBankBook"));
const ReceiptsPaymentsReport = lazy(() => import("./pages/reports/center/ReceiptsPayments"));
const ExpenseAnalysisReport = lazy(() => import("./pages/reports/center/ExpenseAnalysis"));
const DeliveryCostReport = lazy(() => import("./pages/reports/center/DeliveryCost"));
const FailedDeliveriesReport = lazy(() => import("./pages/reports/center/FailedDeliveries"));
const FuelCo2Report = lazy(() => import("./pages/reports/center/FuelCo2"));
const Co2StatementReport = lazy(() => import("./pages/reports/center/Co2Statement"));
const CustomerLedgerReport = lazy(() => import("./pages/reports/center/PartyLedger").then((m) => ({ default: m.CustomerLedger })));
const VendorLedgerReport = lazy(() => import("./pages/reports/center/PartyLedger").then((m) => ({ default: m.VendorLedger })));
const HeadcountReport = lazy(() => import("./pages/reports/center/Headcount"));
const PayrollRegisterReport = lazy(() => import("./pages/reports/center/PayrollRegister"));
const GstReturnsReport = lazy(() => import("./pages/reports/center/GstReturns"));
const GstSummaryReport = lazy(() => import("./pages/reports/center/GstSummary"));
const TdsRegisterReport = lazy(() => import("./pages/reports/center/TdsRegister"));
const LeaveBalancesReport = lazy(() => import("./pages/reports/center/LeaveBalances"));
const StockAgingReport = lazy(() => import("./pages/reports/center/StockAging"));
const NearExpiryReport = lazy(() => import("./pages/reports/center/NearExpiry"));
const StockLossReport = lazy(() => import("./pages/reports/center/StockLoss"));
const TillReport = lazy(() => import("./pages/reports/center/TillReport"));
const OvertimeAbsenceReport = lazy(() => import("./pages/reports/center/OvertimeAbsence"));
const CountAccuracyReport = lazy(() => import("./pages/reports/center/CountAccuracy"));
const AbcAnalysisReport = lazy(() => import("./pages/reports/center/AbcAnalysis"));
const CrmForecastReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmForecast })));
const CrmByOwnerReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmByOwner })));
const CrmBySourceReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmBySource })));
const TenderResultsReport = lazy(() => import("./pages/reports/center/TenderResults"));
const CrmWinLossReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmWinLoss })));
const CrmActivityReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmActivity })));
const CrmExpiringDocuments = lazy(() => import("./pages/reports/center/CrmDocumentsReport"));
const TicketReport = lazy(() => import("./pages/reports/center/TicketReport"));
const VisitReport = lazy(() => import("./pages/reports/center/VisitReport"));
const CrmByTeamReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmByTeam })));
const CrmByTerritoryReport = lazy(() => import("./pages/reports/center/CrmTeamReports").then((m) => ({ default: m.CrmByTerritory })));
const CrmDuplicatesPage = lazy(() => import("./pages/CRM/Duplicates"));
const ConsentsPage = lazy(() => import("./pages/CRM/Consents"));
const MessageTemplatesPage = lazy(() => import("./pages/CRM/MessageTemplates"));
const CrmTeamsPage = lazy(() => import("./pages/CRM/Teams"));
const CrmTerritoriesPage = lazy(() => import("./pages/CRM/Territories"));
const CrmAssignmentPage = lazy(() => import("./pages/CRM/LeadAssignment"));
const WorkflowRulesPage = lazy(() => import("./pages/CRM/WorkflowRules"));
const Reports = lazy(() => import("./pages/CRM/Reports"));
export default function AppRouter() {
  return (
    <BrowserRouter basename={ROUTER_BASE}>
      <ScrollToTop />
      <SessionDraftRestorer />
      <PageLoadBoundary>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Older addresses of the pages before signing in: they are at the top level */}
        <Route path="/auth" element={<Navigate to="/signin" replace />} />
        <Route path="/auth/signin" element={<Navigate to="/signin" replace />} />
        {/* No self sign-up: accounts come from an administrator's invitation (security sweep 7.0.4) */}
        <Route path="/auth/signup" element={<Navigate to="/signin" replace />} />
        <Route path="/auth/forgetpassword" element={<Navigate to="/forgetpassword" replace />} />
        <Route path="/auth/contactus" element={<Navigate to="/contactus" replace />} />
        <Route path="/auth/privacypolicy" element={<Navigate to="/privacypolicy" replace />} />
        <Route path="/auth/termsandconditions" element={<Navigate to="/termsandconditions" replace />} />

        {/* Customers' own window: no sidebar, nothing of the staff application */}
        <Route path="/portal" element={<CustomerPortal />} />
        <Route path="/vendor-portal" element={<VendorPortal />} />

        {/* Approve / Reject from an approval email: full screen, signs in first and comes back */}
        <Route path="/approval-action" element={<ApprovalActionPage />} />
        {/* A short link from a staff WhatsApp message (LEAD-8): signs in first, then opens the record */}
        <Route path="/l/:code" element={<StaffLinkPage />} />

        {/* Driver's, sales rep's and storekeeper's phone: full screen, no sidebar */}
        <Route element={<DriverLayout />}>
          <Route path="/driver" element={<DriverMode />} />
          <Route path="/sales-rep" element={<RepMode />} />
          <Route path="/purchase-service/receive" element={<ReceiveGoods />} />
          <Route path="/site-moves" element={<SiteMoves />} />
          <Route path="/van-collect" element={<VanCollect />} />
        </Route>

        <Route element={<AppLayout />}>
          <Route index element={<Home />} />

          <Route path="/crm-phone" element={<MyDayPage />} />
          <Route path="/customer-management" element={<Customers />} />
          <Route path="/customer-management/:id" element={<Customers />} />
          <Route path="/opportunities" element={<Deals />} />
          <Route path="/contactPerson" element={<KeyContacts />} />
          <Route path="/customer-segment" element={<Segments />} />
          <Route path="/customer-segment/:id" element={<Segments />} />
          <Route path="/communication-history" element={<Interactions />} />
          <Route path="/task" element={<Navigate to="/activities" replace />} />
          {/* Customers have their own view; the other CRM records keep the generic one */}
          <Route path="/crm-view/customers/:id" element={<CustomerViewPage />} />
          <Route path="/crm-view/:requestFrom/:id" element={<CrmViewPage />} />
          <Route path="/crm-brief/:kind/:id" element={<BriefPage />} />
          <Route path="/crm_dashboard" element={<CrmDashboardPage />} />
          <Route path="/customers/new" element={<CustomerFormPage />} />
          <Route path="/customers/edit/:id" element={<CustomerFormPage />} />
          <Route path="/crm-reports" element={<Reports />} />
          <Route path="/crm-settings" element={<CrmSettingsPage />} />
          <Route path="/crm-duplicates" element={<CrmDuplicatesPage />} />
          <Route path="/consents" element={<ConsentsPage />} />
          <Route path="/templates" element={<MessageTemplatesPage />} />
          <Route path="/crm-teams" element={<CrmTeamsPage />} />
          <Route path="/crm-territories" element={<CrmTerritoriesPage />} />
          <Route path="/crm-assignment" element={<CrmAssignmentPage />} />

          <Route path="/role_config" element={<UsersPage />} />
          <Route path="/role_config/*" element={<Navigate to="/role_config" replace />} />
          <Route path="/platform/tenants" element={<TenantsPage />} />
          <Route path="/platform/plans" element={<PlansPage />} />
          <Route path="/platform/monitoring" element={<MonitoringPage />} />
          <Route path="/company-settings" element={<CompanySettingsPage />} />
          <Route path="/document-templates" element={<DocumentTemplatesPage />} />
          <Route path="/notification-settings" element={<NotificationSettingsPage />} />
          <Route path="/platform/adoption" element={<PlatformAdoptionPage />} /><Route path="/platform/groups" element={<CompanyGroupsPage />} />
          <Route path="/adoption" element={<AdoptionPage />} />
          <Route path="/platform/partners" element={<PartnersPage />} />
          <Route path="/my-customers" element={<MyCustomersPage />} />
          <Route path="/support-access" element={<SupportAccessPage />} />
          <Route path="/support-requests" element={<SupportRequestsPage />} />
          <Route path="/platform/support-requests" element={<PlatformSupportPage />} />
          <Route path="/add-ons" element={<AddOnsPage />} />
          <Route path="/my-add-ons" element={<MyAddOnsPage />} />
          <Route path="/risk-findings" element={<RiskFindingsPage />} />
          <Route path="/smart-checks" element={<SmartChecksPage />} />
          <Route path="/short-paths" element={<ShortPathsPage />} />
          <Route path="/sync" element={<SyncPage />} />
          <Route path="/audit-log" element={<AuditLogPage />} />
          <Route path="/data-location" element={<DataLocationPage />} />
          <Route path="/privacy-requests" element={<PrivacyRequestsPage />} />
          <Route path="/compliance-updates" element={<ComplianceUpdatesPage />} />
          <Route path="/system-health" element={<SystemHealthPage />} />
          <Route path="/data-import" element={<DataImportPage />} />
          {/* Go-live is now the HR, payroll & attendance tab of Data Import */}
          <Route path="/go-live" element={<Navigate to="/data-import?tab=hr" replace />} />
          <Route path="/getting-started" element={<GettingStartedPage />} />
          <Route path="/industry-edition" element={<IndustryEditionPage />} />
          {/* The opening data checked before the first transaction (ADO-2) */}
          <Route path="/go-live-check" element={<GoLiveCheckPage />} />
          {/* The company's branches (BR-1) */}
          <Route path="/branches" element={<BranchesPage />} />
          <Route path="/help" element={<HelpCenterPage />} />
          <Route path="/help/flow/:flowId" element={<HelpCenterPage />} />
          <Route path="/help/:topicId" element={<HelpCenterPage />} />
          <Route path="/api-keys" element={<ApiKeysPage />} />
          <Route path="/webhooks" element={<WebhooksPage />} />
          <Route path="/portal-accounts" element={<PortalAccounts />} />
          <Route path="/vendor-portal-accounts" element={<VendorPortalAccounts />} />

          <Route path="/service-schedule-notify" element={<ServiceScheduleNotify />} />
          <Route path="/sales-targets" element={<SalesTargets />} />
          <Route path="/sales-persons" element={<SalesPersons />} />
          <Route path="/sales-orders" element={<SalesOrders />} />
          <Route path="/return-requests" element={<ReturnRequests />} />
          <Route path="/refunds" element={<Refunds />} />
          <Route path="/quotations" element={<Quotations />} />
          <Route path="/quote-from-request" element={<QuoteFromRequest />} />
          <Route path="/credit-limit" element={<CreditLimit />} />
          <Route path="/sales-price-lists" element={<PriceListsPage />} />
          <Route path="/sales-pos" element={<PointOfSale />} />
            <Route path="/van-sales" element={<VanSales />} />
          <Route path="/sales-online-stores" element={<OnlineStores />} />
          <Route path="/sales-channels" element={<SalesChannels />} />
          <Route path="/service-schedules" element={<ServiceSchedules />} />
          <Route path="/sales-dashboard" element={<SalesDashboard />} />
          <Route path="/quote-view/:id" element={<Quotations />} />

          <Route path="/warehouse" element={<Warehouse />} />
          <Route path="/bins" element={<BinsPutaway />} />
          <Route path="/pick-pack" element={<PickPack />} />
          <Route path="/assembly" element={<KitsAssembly />} />
          <Route path="/consignment" element={<Consignment />} />
           <Route path="/products" element={<Navigate to="/common/products" replace />} />
          <Route path="/inventory" element={<InventoryModule />} />
          <Route path="/stock-movement" element={<StockMovement />} />
          <Route path="/stock-level" element={<StockLevel />} />
          <Route path="/stock-adjustment" element={<StockAdjustment />} />
          <Route path="/stock-count" element={<StockCount />} />
          <Route path="/cycle-counts" element={<CycleCounts />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/serial-number" element={<SerialNumber />} />
          <Route path="/demand-forecast" element={<DemandForecast />} />
          <Route path="/stock-out-forecast" element={<StockOutForecast />} />
          <Route path="/price-suggestions" element={<PriceSuggestions />} />
          <Route path="/quality-inspection" element={<QualityInspection />} />
          <Route path="/inventory-reservation" element={<InventoryReservation />} />
          <Route path="/customer" element={<Customers />} />
          <Route path="/batch" element={<Batch />} />
          <Route path="/inventory-report" element={<InventoryReport />} />

          <Route path="/purchase-service/requisitions" element={<PurchaseRequisitions />} />
          <Route path="/requisition-line-items" element={<RequisitionLineItems />} />
          <Route path="/purchase-service/orders" element={<PurchaseOrders />} />
          <Route path="/purchase-service/goods-receipt-notes" element={<GoodsReceiptNotes />} />
          <Route path="/purchase-service/returns" element={<PurchaseReturns />} />
          <Route path="/purchase-service/landed-costs" element={<LandedCostsPage />} />
          <Route path="/purchase-service/shipments" element={<InboundShipmentsPage />} />
          <Route path="/purchase-service/customs" element={<CustomsPage />} />
          <Route path="/purchase-service/cargo-insurance" element={<CargoInsurancePage />} />
          <Route path="/purchase-service/reorder" element={<ReorderSuggestionsPage />} />
          <Route path="/purchase-service/approval-limits" element={<ApprovalLimits />} />
          <Route path="/purchase-service/rfqs" element={<RfqPage />} />
          <Route path="/purchase-service/rfqs/:id" element={<RfqPage />} />
          <Route path="/purchase-service/rate-contracts" element={<RateContractsPage />} />
          <Route path="/purchase-requisitions" element={<Navigate to="/purchase-service/requisitions" replace />} />
          <Route path="/purchase-orders" element={<Navigate to="/purchase-service/orders" replace />} />
          <Route path="/common/vendors" element={<Vendors />} />
          <Route path="/common/products" element={<Products />} />
          <Route path="/common/categories" element={<ProductCategories />} />
          {/* Product Catalogue moved under Common; old links and bookmarks still land on the page */}
          <Route path="/product-catalogue/vendors" element={<Navigate to="/common/vendors" replace />} />
          <Route path="/product-catalogue/products" element={<Navigate to="/common/products" replace />} />
          <Route path="/product-catalogue/categories" element={<Navigate to="/common/categories" replace />} />
          <Route path="/vendors" element={<Navigate to="/common/vendors" replace />} />
          <Route path="/purchase-products" element={<Navigate to="/common/products" replace />} />
          <Route path="/product-categories" element={<Navigate to="/common/categories" replace />} />
          <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
          <Route path="/deliveries" element={<Deliveries />} />
          <Route path="/goods-receipt-notes" element={<Navigate to="/purchase-service/goods-receipt-notes" replace />} />
          <Route path="/purchase-inventory" element={<Navigate to="/inventory" replace />} />
          <Route path="/purchase-reports" element={<Navigate to="/reports/purchase-analysis" replace />} />
          <Route path="/purchase_dashboard" element={<ProcurementDashboard />} />
          <Route path="/common_dashboard" element={<ModuleDashboardPage title="Common Dashboard" description="Customers at a glance"><CommonDashboard /></ModuleDashboardPage>} />
          <Route path="/inventory_dashboard" element={<ModuleDashboardPage title="Inventory Dashboard" description="Stock at a glance"><InventoryDashboard /></ModuleDashboardPage>} />
          <Route path="/invoice_dashboard" element={<ModuleDashboardPage title="Invoice Dashboard" description="Billing, collections and payables at a glance"><InvoiceDashboard /></ModuleDashboardPage>} />
          <Route path="/reports_dashboard" element={<ModuleDashboardPage title="Reports Dashboard" description="Sales, purchases, stock and tax at a glance"><ReportsDashboard /></ModuleDashboardPage>} />
          <Route path="/settings_dashboard" element={<ModuleDashboardPage title="Settings Dashboard" description="Users, roles, use and system health at a glance"><SettingsDashboard /></ModuleDashboardPage>} />

          <Route path="/purchaseRequisition" element={<Navigate to="/purchase-service/requisitions" replace />} />
          <Route path="/purchaseOrder" element={<Navigate to="/purchase-service/orders" replace />} />
          <Route path="/supplier" element={<Navigate to="/common/vendors" replace />} />
          <Route path="/product" element={<Navigate to="/common/products" replace />} />
          <Route path="/term-condition" element={<TermsAndConditions />} />
          <Route path="/deliveryDate" element={<Deliveries />} />
          <Route path="/goodseceiptNote" element={<Navigate to="/purchase-service/goods-receipt-notes" replace />} />

          {/* Finance uses the common vendor list now */}
          <Route path="/invoiceVendors" element={<Navigate to="/common/vendors" replace />} />
          <Route path="/taxTypes" element={<TaxTypesInvoice />} />
          <Route path="/taxDetails" element={<TaxDetailsInvoice />} />
          <Route path="/purchaseInvoices" element={<PurchaseInvoices />} />
          <Route path="/paymentTerms" element={<PaymentTermsInvoice />} />
          <Route path="/journalEntries" element={<JournalEntries />} />
          <Route path="/invoices" element={<InvoicesInvoice />} />
          <Route path="/generalAccounts" element={<GeneralAccounts />} />
          <Route path="/accountsPayable" element={<AccountsPayable />} />
          <Route path="/vendorPayments" element={<VendorPayments />} />
          <Route path="/taxRecords" element={<TaxRecords />} />
          <Route path="/paymentReceipts" element={<PaymentReceipts />} />
          <Route path="/generalLedger" element={<GeneralLedger />} />
          <Route path="/postingAccounts" element={<PostingAccounts />} />
          <Route path="/financialStatements" element={<FinancialStatements />} /><Route path="/consolidation" element={<Consolidation />} /><Route path="/group-bills" element={<GroupBills />} />
          <Route path="/bankAccounts" element={<BankAccounts />} />
          <Route path="/onlinePayments" element={<OnlinePayments />} />
          <Route path="/cheques" element={<Cheques />} />
          <Route path="/lettersOfCredit" element={<LettersOfCredit />} />
          <Route path="/bank-guarantees" element={<BankGuarantees />} />
          <Route path="/invoiceFinance" element={<InvoiceFinance />} />
          <Route path="/bankApplications" element={<BankApplications />} />
          <Route path="/corporateTax" element={<CorporateTax />} />
          <Route path="/exportEvidence" element={<ExportEvidence />} />
          <Route path="/recurringInvoices" element={<RecurringInvoices />} />
          <Route path="/salesCommission" element={<SalesCommission />} />
              <Route path="/marketplacePayouts" element={<MarketplacePayouts />} />
          <Route path="/cashPosition" element={<CashPosition />} />
          <Route path="/cashFlowForecast" element={<CashFlowForecast />} />
          <Route path="/billReader" element={<BillReader />} />
          <Route path="/ask" element={<AskPage />} />
          <Route path="/bankAccounts/:id/reconcile" element={<BankReconciliation />} />
          <Route path="/exchangeRates" element={<ExchangeRates />} />
          <Route path="/costCentres" element={<CostCentres />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/fixedAssets" element={<FixedAssets />} />
          <Route path="/monthClose" element={<MonthClose />} />
          <Route path="/government-filings" element={<GovernmentFilings />} />
          <Route path="/auditPack" element={<AuditPack />} />
          <Route path="/managementPack" element={<ManagementPack />} />
          <Route path="/creditScore" element={<CreditScore />} />
              <Route path="/zatca" element={<ZatcaSettings />} />
          <Route path="/uae-einvoicing" element={<UaeEInvoicing />} />
          <Route path="/tcs" element={<TcsPage />} />
          <Route path="/tds" element={<TdsPage />} />
          <Route path="/eway-bills" element={<EwayBills />} />
          <Route path="/india-einvoicing" element={<IndiaEInvoicing />} />
          <Route path="/expenseRevenue" element={<ExpenseRevenue />} />
          <Route path="/expenseClaims" element={<ExpenseClaims />} />
          <Route path="/myExpenses" element={<MyExpenses />} />
          <Route path="/accountsReceivable" element={<AccountsReceivable />} /><Route path="/collections" element={<Collections />} />
          <Route path="/taxReport" element={<Navigate to="/vatReturn" replace />} />
          <Route path="/vatReturn" element={<VatReturn />} />
          <Route path="/financeReport" element={<Navigate to="/accountsReceivable" replace />} />
          <Route path="/reports" element={<ReportCenter />} />
          <Route path="/report-builder" element={<ReportBuilder />} />
          <Route path="/custom-dashboards" element={<CustomDashboards />} />
          <Route path="/reports/sales" element={<ReportCenter module="sales" />} />
          <Route path="/reports/purchase" element={<ReportCenter module="purchase" />} />
          <Route path="/reports/inventory" element={<ReportCenter module="inventory" />} />
          <Route path="/reports/finance" element={<ReportCenter module="finance" />} />
          <Route path="/reports/hr" element={<ReportCenter module="hr" />} />
          <Route path="/reports/delivery" element={<ReportCenter module="delivery" />} />
          <Route path="/reports/delivery-cost" element={<DeliveryCostReport />} />
          <Route path="/reports/failed-deliveries" element={<FailedDeliveriesReport />} />
          <Route path="/reports/fuel-co2" element={<FuelCo2Report />} />
          <Route path="/reports/co2-statement" element={<Co2StatementReport />} />
          <Route path="/reports/sales-register" element={<SalesRegister />} />
          <Route path="/reports/sales-analysis" element={<SalesAnalysis />} />
          <Route path="/reports/open-orders" element={<OpenOrdersReport />} />
          <Route path="/reports/dispatched-not-invoiced" element={<DispatchedNotInvoiced />} />
          <Route path="/reports/quotation-conversion" element={<QuotationConversion />} />
          <Route path="/reports/returns-refunds" element={<ReturnsRefunds />} />
          <Route path="/reports/secondary-sales" element={<SecondarySales />} />
          <Route path="/reports/gross-margin" element={<GrossMargin />} />
          <Route path="/reports/profit-bridge" element={<ProfitBridge />} />
          <Route path="/reports/price-volume-mix" element={<PriceVolumeMix />} />
          <Route path="/reports/purchase-register" element={<PurchaseRegisterReport />} />
          <Route path="/reports/purchase-analysis" element={<PurchaseAnalysisReport />} />
          <Route path="/reports/open-purchase-orders" element={<OpenPurchaseOrdersReport />} />
          <Route path="/reports/received-not-billed" element={<ReceivedNotBilledReport />} />
          <Route path="/reports/vendor-performance" element={<VendorPerformanceReport />} />
          <Route path="/reports/sales-forecast" element={<CrmForecastReport />} />
          <Route path="/reports/sales-team" element={<CrmByOwnerReport />} />
          <Route path="/reports/lead-sources" element={<CrmBySourceReport />} />
          <Route path="/reports/win-loss" element={<CrmWinLossReport />} />
          <Route path="/reports/tender-results" element={<TenderResultsReport />} />
          <Route path="/reports/crm-activity" element={<CrmActivityReport />} />
          <Route path="/reports/crm-documents" element={<CrmExpiringDocuments />} />
          <Route path="/reports/tickets" element={<TicketReport />} />
          <Route path="/reports/visits" element={<VisitReport />} />
          <Route path="/reports/crm-teams" element={<CrmByTeamReport />} />
          <Route path="/reports/crm-territories" element={<CrmByTerritoryReport />} />
          <Route path="/reports/day-book" element={<DayBookReport />} />
          <Route path="/reports/cash-bank-book" element={<CashBankBookReport />} />
          <Route path="/reports/receipts-payments" element={<ReceiptsPaymentsReport />} />
          <Route path="/reports/expenses" element={<ExpenseAnalysisReport />} />
          <Route path="/reports/customer-ledger" element={<CustomerLedgerReport />} />
          <Route path="/reports/vendor-ledger" element={<VendorLedgerReport />} />
          <Route path="/reports/headcount" element={<HeadcountReport />} />
          <Route path="/reports/payroll-register" element={<PayrollRegisterReport />} />
          <Route path="/reports/gst-returns" element={<GstReturnsReport />} />
          <Route path="/reports/gst-summary" element={<GstSummaryReport />} />
          <Route path="/reports/tds-register" element={<TdsRegisterReport />} />
          <Route path="/reports/leave-balances" element={<LeaveBalancesReport />} />
          <Route path="/reports/stock-aging" element={<StockAgingReport />} />
          <Route path="/reports/near-expiry" element={<NearExpiryReport />} />
          <Route path="/reports/stock-loss" element={<StockLossReport />} />
          <Route path="/reports/till-report" element={<TillReport />} />
          <Route path="/reports/overtime-absence" element={<OvertimeAbsenceReport />} />
          <Route path="/reports/count-accuracy" element={<CountAccuracyReport />} />
          <Route path="/reports/abc-analysis" element={<AbcAnalysisReport />} />

          <Route path="/deliveryOrder" element={<DeliveryOrderPage />} />
          <Route path="/transporter" element={<TransporterPage />} />
          <Route path="/vechile" element={<Navigate to="/vehicle" replace />} />
          <Route path="/shipment" element={<ShipmentPage />} />
          <Route path="/delivery-note" element={<DeliveryNote />} />
          <Route path="/customerAddress" element={<CustomerAddressPage />} />
        
         <Route path="/vehicle" element={<VehiclePage />} />
          <Route path="/route" element={<RouteSchedulePage />} />
          {/* Former mock pages: routes now live under Routes and Customer Address */}
          <Route path="/productDelivery" element={<Navigate to="/route" replace />} />
          <Route path="/deliveryAddress" element={<Navigate to="/customerAddress" replace />} />
          <Route path="/deliveryStatus" element={<DeliveryStatusPage />} />
          <Route path="/delivery_dashboard" element={<DeliveryDashboard />} />
          <Route path="/schedule" element={<Schedule />} />
          <Route path="/goodsIssue" element={<GoodsIssuePage />} />
          <Route path="/vehicle-tracking" element={<LiveTracking />} />
          <Route path="/delivery-runs" element={<DeliveryRuns />} />
          <Route path="/fuel" element={<FuelPage />} />


          <Route path="/employeeRecords" element={<EmployeeRecordsPage />} />
          <Route path="/addEmployee" element={<AddEmployeePage />} />
          <Route path="/employee-view/:id" element={<EmployeeViewPage />} />
          <Route path="/employee-self-dashboard" element={<EmployeeSelfDashboard />} />
          <Route path="/employeeSalary" element={<EmployeeSalaryPage />} />
          <Route path="/employeeCompensation" element={<EmployeeCompensationPage />} />
          <Route path="/employeeDepartments" element={<EmployeeDepartmentsPage />} />
          <Route path="/employeePayroll" element={<PayrollPage />} />
          <Route path="/employeePayslips" element={<PayrollPage />} />
          <Route path="/salaryStructure" element={<SalaryStructurePage />} />
          <Route path="/attendance-management" element={<AttendanceManagementPage />} />
          <Route path="/attendanceLogs" element={<AttendanceLogsPage />} />
          <Route path="/leave-management" element={<LeaveManagementPage />} />
          <Route path="/leaveRequests" element={<LeaveRequestsPage />} />
          <Route path="/it-declaration" element={<ItDeclarationPage />} />
          <Route path="/taxDeductions" element={<PayrollTaxDeductionsPage />} />
          <Route path="/taxTracker" element={<TaxTrackerPage />} />
          <Route path="/taxTracker/:employeeId" element={<TaxTrackerEmployeePage />} />
          <Route path="/mySalary" element={<TaxTrackerEmployeePage />} />
          <Route path="/departmentSalary" element={<DepartmentSalaryPage />} />
          <Route path="/payrollRuns" element={<PayrollRunsPage />} />
          <Route path="/benefits" element={<BenefitsAllowancesPage />} />
          <Route path="/document-management" element={<DocumentManagementPage />} />
          <Route path="/employeeDocuments" element={<EmployeeDocumentsPage />} />
          <Route path="/expiring-documents" element={<ExpiringDocumentsPage />} />
          <Route path="/employee-documents" element={<EmployeeDocumentsPage />} />
          <Route path="/performance-management" element={<PerformanceManagementPage />} />
          <Route path="/exit-management" element={<ExitManagementPage />} />
          <Route path="/exitApprovals" element={<ExitApprovalsPage />} />
          <Route path="/fullAndFinal" element={<FinalSettlementPage />} />
          <Route path="/statutoryCompliances" element={<StatutoryCompliancesPage />} />
          <Route path="/employees/:employeeId/documents" element={<EmployeeDocumentsPage />} />
          <Route path="/payroll_dashboard" element={<PayrollDashboard />} />
          <Route path="/payrollEngine" element={<PayrollProcessingEnginePage />} />
          <Route path="/payrollStatements" element={<PayrollStatementsPage />} />
          <Route path="/payrollSummary" element={<PayrollSummaryPage />} />
          <Route path="/gratuityProvision" element={<GratuityProvisionPage />} />
          <Route path="/gulfPayFiles" element={<GulfPayFilesPage />} />
          <Route path="/employeeLoans" element={<EmployeeLoansPage />} />
          <Route path="/company-policies" element={<CompanyPoliciesPage />} />
          <Route path="/departmentSummary" element={<DepartmentSummaryPage />} />

          <Route path="/att_attendanceApproval" element={<AttendanceApprovalPage />} />
          <Route path="/att_attendanceRecord" element={<AttendanceRecordPage />} />
          <Route path="/att_attendanceViolation" element={<AttendanceViolationPage />} />
          <Route path="/att_shiftSchedule" element={<ShiftSchedulePage />} />
          <Route path="/att_leaveBalance" element={<LeaveBalancePage />} />
          <Route path="/att_leaveRequest" element={<LeaveRequestPage />} />
          <Route path="/att_leavePolicy" element={<LeavePolicyPage />} />
          <Route path="/att_leaveDashboard" element={<Navigate to="/att_selfService" replace />} />
          <Route path="/att_selfService" element={<EmployeeSelfServicePage />} />
          <Route path="/att_leaveManagerDashboard" element={<LeaveManagerDashboardPage />} />
          <Route path="/att_attendanceTracking" element={<AttendanceTrackingPage />} />
          <Route path="/att_overtimeEntry" element={<OverTimeEntryPage />} />
          <Route path="/att_leaveType" element={<LeaveTypePage />} />
          <Route path="/att_leaveYear" element={<LeaveYearPage />} />
          <Route path="/att_monthLock" element={<AttendanceMonthLockPage />} />
          <Route path="/att_offlinePunches" element={<OfflinePunchesPage />} />
          <Route path="/att_overtimeRule" element={<OvertimeRulePage />} />
          <Route path="/att_payrollComponent" element={<PayrollComponentPage />} />
          <Route path="/att_payrollRecord" element={<PayrollRecordPage />} />
          <Route path="/att_remoteAttendanceLog" element={<RemoteAttendanceLogPage />} />
          {/* Work from home is requested on On-Duty Requests (the old page posted sample data for a fixed employee) */}
          <Route path="/att_workFromHomeRequests" element={<Navigate to="/att_requests" replace />} />
          <Route path="/att_shift" element={<ShiftPage />} />
          <Route path="/att_notifications" element={<NotificationPage />} />
          <Route path="/att_attendancePolicy" element={<AttendancePolicyPage />} />
          <Route path="/att_holidayCalendar" element={<HolidayCalendarPage />} />
          <Route path="/att_punch" element={<AttendancePunchPage />} />
          <Route path="/att_reports" element={<AttendanceReportsPage />} />
          <Route path="/att_requests" element={<AttendanceRequestsPage />} />
          <Route path="/att_onDutyApproval" element={<OnDutyApprovalPage />} />
          <Route path="/att_compOffApproval" element={<CompOffApprovalPage />} />
          <Route path="/att_regularizationApproval" element={<AttendanceRegularizationApprovalPage />} />
          <Route path="/att_timesheetManagement" element={<TimesheetManagementPage />} />
          <Route path="/notifications" element={<NotificationInboxPage />} />
          <Route path="/notifications/:id" element={<NotificationDetailPage />} />
          <Route path="/attendance_dashboard" element={<AttendanceDashboard />} />

          <Route path="/sales-summary" element={<Unfinished path="/sales-summary" page={<SalesSummary />} />} />
          <Route path="/activities" element={<Tasks />} />
          <Route path="/dashboard-overview" element={<Unfinished path="/dashboard-overview" page={<DashboardOverview />} />} />
          <Route path="/keyMetrics" element={<Unfinished path="/keyMetrics" page={<KeyMetrics />} />} />
          <Route path="/recentInteractions" element={<Unfinished path="/recentInteractions" page={<RecentInteractions />} />} />

          <Route path="/leads" element={<Leads />} />
          {/* Old CRM demo screens (hard-coded sample data) open the live CRM pages instead */}
          <Route path="/contacts" element={<Navigate to="/contactPerson" replace />} />
          <Route path="/accounts" element={<Navigate to="/customer-management" replace />} />

          <Route path="/opportunities-deal" element={<Navigate to="/opportunities" replace />} />
          <Route path="/salesPipeline" element={<Navigate to="/opportunities" replace />} />
          <Route path="/stagesManagement" element={<Navigate to="/opportunities" replace />} />
          <Route path="/forecastPage" element={<Navigate to="/crm-reports" replace />} />
          <Route path="/wonLostAnalysis" element={<Navigate to="/crm-reports" replace />} />

          <Route path="/taskPage" element={<Navigate to="/activities" replace />} />
          <Route path="/meetingsPage" element={<Navigate to="/activities" replace />} />
          <Route path="/callsPage" element={<Navigate to="/activities" replace />} />
          <Route path="/remindersPage" element={<Navigate to="/activities" replace />} />
          <Route path="/activityCalendar" element={<Navigate to="/activities" replace />} />

          <Route path="/campaigns" element={<Campaigns />} />
          <Route path="/emailMarketing" element={<Unfinished path="/emailMarketing" page={<EmailMarketingPage />} />} />
          <Route path="/sms" element={<Unfinished path="/sms" page={<SMSCampaignPage />} />} />
          <Route path="/segmentation" element={<Unfinished path="/segmentation" page={<SegmentationManager />} />} />
          <Route path="/campaignReports" element={<Unfinished path="/campaignReports" page={<CampaignReports />} />} />

          <Route path="/tickets" element={<TicketsPage />} />
            <Route path="/amc-contracts" element={<AmcContracts />} />
            <Route path="/operations-opportunities" element={<OperationsOpportunities />} />
            <Route path="/tenders" element={<Tenders />} />
          <Route path="/crm-visits" element={<VisitsPage />} />
          <Route path="/crm-visit-map" element={<VisitMapPage />} />
          <Route path="/crm-customer-health" element={<CustomerHealthPage />} />
          <Route path="/my-earnings" element={<MyEarningsPage />} />
          <Route path="/knowledgeBase" element={<KnowledgeBase />} />
          <Route path="/sLAManagement" element={<Unfinished path="/sLAManagement" page={<SLAManagement />} />} />
          <Route path="/SupportReports" element={<Unfinished path="/SupportReports" page={<SupportReports />} />} />

          {/* Workflow rules (8.6.1); the other three demo pages go to it */}
          <Route path="/workflowRules" element={<WorkflowRulesPage />} />
          <Route path="/triggerSettings" element={<Unfinished path="/triggerSettings" page={<TriggerSettings />} />} />
          <Route path="/automationLogs" element={<Unfinished path="/automationLogs" page={<AutomationLogs />} />} />
          <Route path="/scheduledActions" element={<Unfinished path="/scheduledActions" page={<ScheduledActions />} />} />

          <Route path="/activityReports" element={<Navigate to="/crm-reports" replace />} />
          <Route path="/customReports" element={<Navigate to="/crm-reports" replace />} />
          <Route path="/customerRetention" element={<Navigate to="/crm-reports" replace />} />
          <Route path="/leadReports" element={<Navigate to="/crm-reports" replace />} />
          <Route path="/performanceReports" element={<Navigate to="/crm-reports" replace />} />
          <Route path="/salesReports" element={<Navigate to="/sales-dashboard" replace />} />

          <Route path="/customFields" element={<CustomFieldsManager />} />
          <Route path="/emailSMS" element={<Unfinished path="/emailSMS" page={<EmailSmsSettings />} />} />
          <Route path="/importExport" element={<Unfinished path="/importExport" page={<ImportExportPage />} />} />
          <Route path="/integrations" element={<Unfinished path="/integrations" page={<IntegrationsPage />} />} />
          <Route path="/rolesPermissions" element={<RolesPage />} />

          <Route path="/user_dashboard" element={<Unfinished path="/user_dashboard" page={<UserDashboard />} />} />

          <Route path="/preference" element={<Unfinished path="/preference" page={<UserPreferences />} />} />
          <Route path="/alert" element={<Unfinished path="/alert" page={<Alert />} />} />

          <Route path="/profile" element={<UserProfiles />} />
          <Route path="/my-preferences" element={<MyPreferences />} />
          <Route path="/resetpassword" element={<ResetPassword />} />
        </Route>

        <Route path="/signin" element={<SignIn />} />
        <Route path="/sso-complete" element={<SsoComplete />} />
        <Route path="/signup" element={<Navigate to="/signin" replace />} />
        <Route path="/forgetpassword" element={<Forget />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/contactus" element={<Contact />} />
        <Route path="/termsandconditions" element={<Terms />} />
        <Route path="/privacypolicy" element={<Privacy />} />

        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </PageLoadBoundary>
      <PwaNotices />
      <PushKeeper />
      <SyncReporter />
    </BrowserRouter>
  );
}
