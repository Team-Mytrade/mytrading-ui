import React, { useContext, useEffect, useState, useMemo } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  TrashIcon,
  PencilSquareIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  BuildingOfficeIcon,
  CheckCircleIcon,
  DocumentArrowDownIcon,
  TableCellsIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  UserGroupIcon,
  BriefcaseIcon,
} from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { usePermissions } from "../../access/usePermissions";
import { canAccessPath } from "../../access/access";
import { AuthContext } from "../../context/AuthContext";
import { useUserDirectory } from "../../access/useUserDirectory";
import { apiError } from "../../utils/apiError";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { PAGE_BODY, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, STATS_ROW } from "./hrmsUi";
import { formatDate as companyFormatDate } from "../../company/format";

import { t } from "../../i18n/i18n";
const API_URL = "/v1/api/common/department";


interface Department {
  id: number;
  name: string;
  employees?: any[];
  createdDate?: string;
  updatedDate?: string;
  /** User ids: shown as names (useUserDirectory). */
  createdBy?: string | null;
  updatedBy?: string | null;
  [key: string]: any;
}

const EmployeeDepartmentsPage: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const navigate = useNavigate();
  const { access, user } = useContext(AuthContext);
  const { users } = useUserDirectory();
  // A role can hide the Employees page: the cards that open it are then plain figures
  const seesEmployees = canAccessPath(access, "/employeeRecords");
  // The Average card: only the departments with at least that many people
  const [atLeastAverage, setAtLeastAverage] = useState(false);
  const [listError, setListError] = useState<unknown>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptName, setDeptName] = useState("");
  const [showExportMenu, setShowExportMenu] = useState(false);
  const { confirmState, confirm, handleConfirm, handleCancel } = useConfirmDialog();

  // Fetch departments
  const fetchDepartments = async () => {
    setListError(null);
    setLoading(true);
    try {
      const res = await axios.get(`${API_URL}/listAll`);
      const data = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
      setDepartments(data);
    } catch (err) {
      setListError(err);
      console.error("Error loading departments:", err);
      ToasterService.error("Failed to load departments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, []);

  // Search and sort logic is handled by ReusableTable

  const handleCreate = async () => {
    if (!deptName.trim()) {
      ToasterService.error("Department name is required");
      return;
    }

    try {
      const res = await axios.post(`${API_URL}/create`, { name: deptName.trim() });
      if (res.status === 200 || res.status === 201) {
        ToasterService.success("Department created successfully");
        setShowForm(false);
        setDeptName("");
        setEditingDept(null);
        fetchDepartments();
      }
    } catch (err: any) {
      ToasterService.error(apiError(err, "Failed to create department"));
    }
  };

  const handleUpdate = async () => {
    if (!deptName.trim()) {
      ToasterService.error("Department name is required");
      return;
    }

    if (!editingDept) return;

    try {
      const res = await axios.put(`${API_URL}/update`, {
        id: editingDept.id,
        name: deptName.trim()
      });
      if (res.status === 200) {
        ToasterService.success("Department updated successfully");
        setShowForm(false);
        setDeptName("");
        setEditingDept(null);
        fetchDepartments();
      }
    } catch (err: any) {
      ToasterService.error(apiError(err, "Failed to update department"));
    }
  };

  const handleDelete = async (id: number, name: string) => {
    const ok = await confirm({
      message: `Are you sure you want to delete department "${name}"? This action cannot be undone.`,
      confirmLabel: "Delete",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await axios.delete(`${API_URL}/delete/${id}`);
      ToasterService.success("Department deleted successfully");
      fetchDepartments();
    } catch (err: any) {
      ToasterService.error(apiError(err, "Failed to delete department"));
    }
  };

  const closeModal = () => {
    setShowForm(false);
    setEditingDept(null);
    setDeptName("");
  };

  const openCreateModal = () => {
    setEditingDept(null);
    setDeptName("");
    setShowForm(true);
  };

  const openEditModal = (department: Department) => {
    setEditingDept(department);
    setDeptName(department.name);
    setShowForm(true);
  };

  const normalizedDepartments = useMemo(() => {
    // The directory holds the company's active staff: not someone who left, and not MyTrade's own people
    const nameOf = (userId?: string | null) => {
      if (!userId) return "—";
      const person = users.find((u) => String(u.userId) === String(userId))
        ?? (String(user?.userId) === String(userId) ? user : undefined);
      if (person) return person.fullName || person.username;
      return users.length ? t("Not on the staff list") : "—";
    };
    return departments.map((dept: any, index: number) => {
      const id = dept.id || index + 1;
      const name = dept.name || `Department #${id}`;
      const rawEmployees = Array.isArray(dept.employees) ? dept.employees : [];
      const empCount = rawEmployees.length;

      const formatDate = (dStr?: string) => {
        if (!dStr) return "—";
        const d = new Date(dStr);
        return isNaN(d.getTime()) ? dStr : companyFormatDate(d);
      };

      const createdDateStr = formatDate(dept.createdDate);

      // Extract clean team member labels if employees exist
      const memberNames: string[] = rawEmployees
        .map((e: any) => {
          if (typeof e === 'string') return e;
          const n = `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.name || e.username;
          const code = e.employeeCode || (e.id ? `ID: ${e.id}` : '');
          return n ? `${n}${code ? ` (${code})` : ''}` : null;
        })
        .filter(Boolean) as string[];

      // Enumerable properties visible in Table & drawer:
      // First 4: name, employees, created date and by -> top 4 summary metric cards
      const rowItem: Record<string, any> = {
        name: name,
        employees: `${empCount} ${empCount === 1 ? 'Member' : 'Members'}`,
        createdDate: createdDateStr,
        createdByName: nameOf(dept.createdBy),
        updatedDate: formatDate(dept.updatedDate),
        updatedByName: nameOf(dept.updatedBy),
        status: "Active",
      };

      if (memberNames.length > 0) {
        rowItem.teamMembers = memberNames.slice(0, 8);
        if (memberNames.length > 8) {
          rowItem.teamMembers.push(`+${memberNames.length - 8} more`);
        }
      }

      // Non-enumerable properties: accessible by code, modals, and actions, but hidden from drawer Object.keys()
      Object.defineProperties(rowItem, {
        id: { value: id, enumerable: false },
        _raw: { value: dept, enumerable: false, writable: true },
        numericId: { value: Number(id) || 1, enumerable: false, writable: true },
        rawEmployees: { value: rawEmployees, enumerable: false, writable: true },
      });

      return rowItem;
    });
  }, [departments, users, user]);

  const columns: ColumnDef<any>[] = [
    {
      key: "name",
      label: "Department Name",
      sortable: true,
      render: (row) => (
        <div className="flex items-center">
          <div className="h-8 w-8 rounded-full bg-cyan-100 dark:bg-[#222222] flex items-center justify-center mr-3 shrink-0">
            <span className="text-xs font-medium text-cyan-700 dark:text-cyan-300">
              {String(row.name).charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <div className="text-xs font-semibold text-gray-900 dark:text-white">
              {row.name}
            </div>
          </div>
        </div>
      )
    },
    {
      key: "employees",
      label: "Employees",
      sortable: true,
      sortValueGetter: (row) => parseInt(String(row.employees)) || 0,
      render: (row) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-50 dark:bg-transparent text-cyan-700 dark:text-gray-300 border border-cyan-100 dark:border-transparent">
          <UserGroupIcon className="h-3 w-3 mr-1 shrink-0 text-cyan-600 dark:text-gray-400" />
          {row.employees}
        </span>
      )
    },
    {
      key: "createdDate",
      label: "Created Date",
      sortable: true,
      sortValueGetter: (row) => row._raw.createdDate ?? "",
      render: (row) => (
        <span className="text-xs text-gray-500 dark:text-gray-400 font-mono">
          {row.createdDate}
        </span>
      )
    },
    {
      key: "createdByName",
      label: "Created By",
      sortable: true,
      render: (row) => <span className="text-xs text-gray-700 dark:text-gray-300">{row.createdByName}</span>
    },
    {
      key: "updatedDate",
      label: "Updated Date",
      sortable: true,
      sortValueGetter: (row) => row._raw.updatedDate ?? "",
      render: (row) => (
        <span className="text-xs text-gray-500 dark:text-gray-400 font-mono">
          {row.updatedDate}
        </span>
      )
    },
    {
      key: "updatedByName",
      label: "Updated By",
      sortable: true,
      render: (row) => <span className="text-xs text-gray-700 dark:text-gray-300">{row.updatedByName}</span>
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right w-32",
      className: "text-right w-32",
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (<button
            type="button"
            onClick={() => openEditModal(row._raw || { id: row.numericId, name: row.name })}
            className={ROW_ICON_BUTTON}
            title={t("Edit Department")}
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>)}
          {canDelete && (<button
            type="button"
            onClick={() => handleDelete(row.numericId, row.name)}
            className={ROW_ICON_BUTTON_DANGER}
            title={t("Delete Department")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </div>
      )
    }
  ];


  // Calculate stats
  const totalEmployees = departments.reduce((acc, curr) => acc + (curr.employees?.length || 0), 0);
  const avgEmployeesPerDept = departments.length > 0 ? Math.round(totalEmployees / departments.length) : 0;
  const largest = departments.reduce<Department | null>(
    (best, d) => (!best || (d.employees?.length || 0) > (best.employees?.length || 0) ? d : best), null);
  const shownDepartments = atLeastAverage ? normalizedDepartments.filter((d) => d.rawEmployees.length >= avgEmployeesPerDept) : normalizedDepartments;

  return (
    <>
      <PageMeta title={t("Departments")} description="Manage employee departments" />
      <PageBreadcrumb pageTitle="Departments" showAddButton={true} addButtonLabel="Add Department" onAddClick={openCreateModal} />

      <div className={PAGE_BODY}>

        <div className={STATS_ROW}>
          <StatsCard label={t("Total Departments")} value={departments.length} onClick={() => setAtLeastAverage(false)} selected={!atLeastAverage} title={t("Show all departments")} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<BuildingOfficeIcon className="h-5 w-5" />} />
          <StatsCard label={t("Total Employees")} value={totalEmployees} onClick={seesEmployees ? () => navigate("/employeeRecords") : undefined} title={seesEmployees ? t("Open the employee list") : undefined} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<UserGroupIcon className="h-5 w-5" />} />
          <StatsCard label={t("Average per Dept")} value={avgEmployeesPerDept} onClick={() => setAtLeastAverage((on) => !on)} selected={atLeastAverage} title={t("Show the departments with at least this many people")} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" icon={<BriefcaseIcon className="h-5 w-5" />} />
          <StatsCard label={t("Largest")} value={largest ? `${largest.name} (${largest.employees?.length || 0})` : "—"}
            onClick={largest && seesEmployees ? () => navigate(`/employeeRecords?department=${encodeURIComponent(largest.name)}`) : undefined} title={largest && seesEmployees ? t("Open the people in this department") : undefined}
            gradient="from-emerald-50 to-green-50" borderColor="border-emerald-100" labelColor="text-emerald-600" icon={<CheckCircleIcon className="h-5 w-5" />} onRefresh={fetchDepartments} />
        </div>

        {/* Table */}
        <ReusableTable
          data={shownDepartments}
          loadError={listError}
          onRetry={fetchDepartments}
          columns={columns}
          loading={loading}
          searchable={false}
          rowDetailsTitle={(row) => `${row.name} Department`}
          rowDetailsSubtitle={t("Department profile, headcount, and operational status")}
          emptyState={
            <div className="flex flex-col items-center">
              <BuildingOfficeIcon className="h-12 w-12 text-gray-400 dark:text-gray-600 mb-3" />
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-2">{t("No departments found")}</p>
              {canCreate && (<button
                onClick={openCreateModal}
                className="mt-1 text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 text-xs font-medium cursor-pointer"
              >
                {t("Create your first department")}
              </button>)}
            </div>
          }
        />

        <PaginatedPopup
          requireComplete
          isOpen={showForm}
          title={t(editingDept ? "Edit Department" : "Create Department")}
          subtitle={t(editingDept ? "Update department information" : "Add a new department to the organization")}
          onClose={closeModal}
          onSubmit={(e) => {
            e.preventDefault();
            if (editingDept) handleUpdate();
            else handleCreate();
          }}
          submitLabel={t(editingDept ? "Update Department" : "Create Department")}
          maxWidthClassName="max-w-lg"
          tabs={[
            {
              label: "Department Details",
              fields: [
                <div key="name" className="md:col-span-2">
                  <FloatingInput
                    label={t("Department Name")}
                    name="name"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    required
                    autoFocus
                  />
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
      </div>
    </>
  );
};

export default EmployeeDepartmentsPage;
