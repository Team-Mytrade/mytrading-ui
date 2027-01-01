import React, {
  useEffect,
  useMemo,
  useState,
  ChangeEvent,
  FormEvent,
} from "react";
import axios from "axios";
import {
  PencilSquareIcon,
  TrashIcon,
  UsersIcon,
  PhoneIcon,
  EnvelopeIcon,
  CalendarIcon,
  XMarkIcon,
  ChatBubbleLeftIcon,
  ClockIcon,
  UserIcon,
  BuildingOfficeIcon,
  DocumentTextIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { useNavigate, useSearchParams } from "react-router-dom";
import DynamicPopup from "../../components/common/Popup";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import StatsCard from "../../components/common/Statscard";
import { AddButton } from "../../components/common/AddButton";
import {
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
  FloatingTextarea,
} from "../../components/inputfeild/FloatingInput";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import {
  COMMUNICATION_TYPE_OPTIONS,
  apiError,
  contactsOfCustomers,
  toDateTimeInput,
  crmDateTime,
  nowDateTimeInput,
  withZoneOffset,
} from "./crmShared";
import { usePermissions } from "../../access/usePermissions";
import { formatDate as companyFormatDate } from "../../company/format";
import { t } from "../../i18n/i18n";
import FollowUpOffer, { FollowUpTarget, LinkedFollowUps, openTasksOf } from "./FollowUpOffer";
import CallNotesPanel, { callNotesLabel } from "./CallNotesPanel";
import { useMyUsername } from "./crmOwnership";
import DictateButton from "../../voice/DictateButton";
import NoteNextSteps from "./NoteNextSteps";
import { NoteView, readNote } from "./noteText";
import ToneStrip, { ToneLabel, ToneWords, useToneMarks } from "./ToneStrip";
import { toneT } from "./toneText";
interface CommunicationEntry {
  id: number;
  type: string;
  subject: string;
  notes: string;
  communicationTime: string;
  contact?: ContactPerson | null;
  customer?: Customer | null;
  lead?: Lead | null;
  // Sent from here (8.5.3): where it went and from which template. It stays as it was sent
  sentTo?: string | null;
  templateName?: string | null;
  // A WhatsApp conversation (8.5.4): the number it is with
  chatWith?: string | null;
}

interface ContactPerson {
  id: number;
  fullName: string;
  customerId?: number | null;
}

interface Customer {
  id: number;
  name?: string;
  customerName?: string;
  contacts?: ContactPerson[];
}

interface Lead {
  id: number;
  name: string;
  // Converted: the lead became a customer, so interactions go to the customer instead
  converted?: boolean;
  status?: string;
}

const API_BASE = "/v1/api/crm";
const COMMUNICATIONS_API = "/communications";
const CONTACTS_API = "/contacts";
const CUSTOMERS_API = "/customers";
const LEADS_API = "/leads";
const PAGE_SIZE = 10;

const safeText = (v?: string | null) => v?.trim() || "";
const getCustomerLabel = (c?: Customer | null) =>
  c?.customerName || c?.name || "";

const typeLabel = (type: string) => t(String(COMMUNICATION_TYPE_OPTIONS.find((o) => o.id === type)?.name ?? type ?? ""));

const Interactions: React.FC = () => {
  const navigate = useNavigate();
  const { canCreate, canUpdate, canDelete } = usePermissions();
  // Opened from a customer, lead or contact page: only their history
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = {
    customerId: Number(searchParams.get("customerId")) || null,
    leadId: Number(searchParams.get("leadId")) || null,
    contactId: Number(searchParams.get("contactId")) || null,
    name: searchParams.get("name") || "",
  };
  const isScoped = Boolean(scope.customerId || scope.leadId || scope.contactId);
  const [contacts, setContacts] = useState<ContactPerson[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [entries, setEntries] = useState<CommunicationEntry[]>([]);
  // Conversations in which they write that they are unhappy or may leave (smart check crm.sentiment); null while it is off
  const [tones, reloadTones] = useToneMarks("interactions", entries);
  const [form, setForm] = useState<Record<string, string | number>>({
    contactId: "",
    customerId: "",
    leadId: "",
    type: "",
    subject: "",
    communicationTime: "",
    notes: "",
  });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [search] = useState("");
  const [selectedType] = useState<string>("");
  const [selectedEntry, setSelectedEntry] =
    useState<CommunicationEntry | null>(null);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [showDeletePopup, setShowDeletePopup] = useState(false);
  // crm.call-notes: notes read into the interaction, tasks and deal changes
  const [notesOpen, setNotesOpen] = useState(false);
  const me = useMyUsername();
  const [followUp, setFollowUp] = useState<FollowUpTarget | null>(null);
  // Instead of the follow-up offer, with the smart check crm.call-notes on: what the note says to do next
  const [noteSteps, setNoteSteps] = useState<{ view: NoteView; subject: string; id: number } | null>(null);
  const [followUpTasks, setFollowUpTasks] = useState<Awaited<ReturnType<typeof openTasksOf>>>([]);

  useEffect(() => {
    if (showFormModal || showNotesModal || showDeletePopup) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [showFormModal, showNotesModal, showDeletePopup]);

  useEffect(() => {
    fetchAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredEntries = useMemo(() => {
    const term = search.toLowerCase();
    return entries.filter((entry) => {
      const customer = customers.find((c) => c.id === entry.customer?.id);
      const lead = leads.find((l) => l.id === entry.lead?.id);
      const matchesSearch = [
        entry.subject,
        entry.notes,
        entry.type,
        entry.contact?.fullName,
        getCustomerLabel(customer),
        lead?.name,
      ]
        .filter(Boolean)
        .some((t) => String(t ?? "").toLowerCase().includes(term));
      const matchesType = selectedType ? entry.type === selectedType : true;
      const matchesScope =
        (!scope.customerId || entry.customer?.id === scope.customerId) &&
        (!scope.leadId || entry.lead?.id === scope.leadId) &&
        (!scope.contactId || entry.contact?.id === scope.contactId);
      return matchesSearch && matchesType && matchesScope;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, search, selectedType, contacts, customers, leads, scope.customerId, scope.leadId, scope.contactId]);

  // Only the chosen customer's people
  const contactOptions = useMemo(
    () => (form.customerId ? contacts.filter((c) => c.customerId === Number(form.customerId)) : contacts),
    [contacts, form.customerId]
  );

  const fetchAllData = async () => {
    setListError(null);
    try {
      const [comm, cust, lead] = await Promise.all([
        axios.get(`${API_BASE}${COMMUNICATIONS_API}`),
        axios.get(`${API_BASE}${CUSTOMERS_API}`),
        axios.get(`${API_BASE}${LEADS_API}`),
      ]);
      // /contacts may 404 — fallback to contacts nested in customers
      const cont = await axios
        .get(`${API_BASE}${CONTACTS_API}`)
        .catch(() => ({ data: [] as ContactPerson[] }));

      const communicationData = Array.isArray(comm.data) ? comm.data : [];
      const customerData = Array.isArray(cust.data) ? cust.data : [];
      const leadData = Array.isArray(lead.data) ? lead.data : [];
      const contactData = Array.isArray(cont.data) ? cont.data : [];

      setEntries(communicationData);
      const customerContacts = contactsOfCustomers(customerData);
      setContacts(customerContacts.length ? customerContacts : contactData);
      setCustomers(customerData);
      setLeads(leadData);
    } catch (err) {
      setListError(err);
      console.error("Error fetching data:", err);
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      // A lead is not a customer yet: an interaction is with one or the other
      if (name === "leadId" && value) {
        next.customerId = "";
        next.contactId = "";
      }
      if (name === "customerId" && value) next.leadId = "";
      // A contact from another company no longer fits
      if (name === "customerId" && current.contactId) {
        const contact = contacts.find((c) => c.id === Number(current.contactId));
        if (!value || contact?.customerId !== Number(value)) next.contactId = "";
      }
      // Talking to a contact is talking to their company
      if (name === "contactId" && value) {
        const contact = contacts.find((c) => c.id === Number(value));
        if (contact?.customerId) {
          next.customerId = String(contact.customerId);
          next.leadId = "";
        }
      }
      return next;
    });
  };

  const resetForm = () => {
    setForm({
      contactId: "",
      customerId: "",
      leadId: "",
      type: "",
      subject: "",
      communicationTime: "",
      notes: "",
    });
    setEditingId(null);
    setShowFormModal(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const { leadId, customerId, contactId, type, subject, communicationTime, notes } =
      form;

    // Relaxed validation: require lead OR customer. Contact is optional.
    if (!leadId && !customerId) {
      ToasterService.warning(
        "Please select a Lead or a Customer before submitting"
      );
      return;
    }
    if (!type || !subject || !communicationTime) {
      ToasterService.warning("Please fill in type, subject, and date");
      return;
    }
    // An interaction has already happened: a later time is a task to plan (the service refuses it too)
    if (String(communicationTime).slice(0, 16) > nowDateTimeInput()) {
      ToasterService.warning("The date and time can't be in the future. To plan a call or meeting, add a task instead.");
      return;
    }

    try {
      setIsSaving(true);
      const payload: Record<string, unknown> = {
        type: (type as string).toUpperCase(),
        subject,
        notes,
        // The picker shows the display zone's time (the company's, or the person's own): sent with that zone's offset,
        // so the service files it at the right moment whatever zone the browser is in
        communicationTime: withZoneOffset(`${String(communicationTime).slice(0, 16)}:00`),
      };
      if (leadId) payload.lead = { id: Number(leadId) };
      if (customerId) payload.customer = { id: Number(customerId) };
      if (contactId) payload.contact = { id: Number(contactId) };

      let createdId: number | null = null;
      if (editingId !== null) {
        await axios.put(
          `${API_BASE}${COMMUNICATIONS_API}/${editingId}`,
          payload
        );
        ToasterService.success("Interaction updated");
      } else {
        const created = await axios.post(`${API_BASE}${COMMUNICATIONS_API}`, payload);
        createdId = Number(created.data?.id) || null;
        ToasterService.success("Interaction added");
      }
      const isNew = editingId === null;
      await fetchAllData();
      resetForm();
      // A new interaction offers to close the open tasks and plan the next follow-up
      const note = isNew && createdId ? await readNote("interactions", createdId) : null;
      if (note && createdId) {
        setNoteSteps({ view: note, subject: String(subject), id: createdId });
      } else if (isNew) {
        const target: FollowUpTarget = {
          leadId: leadId ? Number(leadId) : null,
          customerId: customerId ? Number(customerId) : null,
          contactId: contactId ? Number(contactId) : null,
          name: leadId
            ? leads.find((l) => l.id === Number(leadId))?.name || ""
            : getCustomerLabel(customers.find((c) => c.id === Number(customerId))),
          subject: String(subject),
          // The follow-up planned next is linked to this interaction
          communicationId: createdId,
        };
        setFollowUpTasks(await openTasksOf(target));
        setFollowUp(target);
      }
    } catch (err: any) {
      console.error("Error saving communication:", err);
      ToasterService.error(apiError(err, "Failed to save communication"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (entry: CommunicationEntry) => {
    setForm({
      contactId: entry.contact?.id ?? "",
      customerId: entry.customer?.id ?? "",
      leadId: entry.lead?.id ?? "",
      type: entry.type,
      subject: entry.subject,
      communicationTime: toDateTimeInput(entry.communicationTime),
      notes: entry.notes || "",
    });
    setEditingId(entry.id);
    setShowFormModal(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await axios.delete(`${API_BASE}${COMMUNICATIONS_API}/${id}`);
      await fetchAllData();
      ToasterService.success("Interaction deleted");
    } catch (err: any) {
      console.error("Error deleting:", err);
      ToasterService.error(apiError(err, "Failed to delete communication"));
    } finally {
      setDeleteId(null);
      setShowDeletePopup(false);
    }
  };

  const openNotesModal = async (entry: CommunicationEntry) => {
    try {
      const res = await axios.get<CommunicationEntry>(
        `${API_BASE}${COMMUNICATIONS_API}/${entry.id}`
      );
      setSelectedEntry(res.data);
    } catch {
      setSelectedEntry(entry);
    }
    setShowNotesModal(true);
  };

  // Opened at one conversation: /communication-history?show=<id>
  const showId = Number(searchParams.get("show")) || null;
  useEffect(() => {
    if (!showId) return;
    axios.get<CommunicationEntry>(`${API_BASE}${COMMUNICATIONS_API}/${showId}`).then((res) => {
      setSelectedEntry(res.data);
      setShowNotesModal(true);
    }).catch((err) => ToasterService.error(toneT(apiError(err, "The interaction could not be opened"))));
  }, [showId]);
  const closeNotes = () => {
    setShowNotesModal(false);
    if (showId) {
      searchParams.delete("show");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "EMAIL":
        return <EnvelopeIcon className="h-4 w-4 text-blue-500" />;
      case "CALL":
        return <PhoneIcon className="h-4 w-4 text-green-500" />;
      case "MEETING":
        return <UsersIcon className="h-4 w-4 text-purple-500" />;
      default:
        return <ChatBubbleLeftIcon className="h-4 w-4 text-gray-500" />;
    }
  };

  const getTypeBadgeColor = (type: string) => {
    switch (type) {
      case "EMAIL":
        return "bg-blue-100 text-blue-800";
      case "CALL":
        return "bg-green-100 text-green-800";
      case "MEETING":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const formatDate = (dateString: string) => crmDateTime(dateString);

  const getContactName = (entry: CommunicationEntry) =>
    safeText(entry.contact?.fullName) ||
    contacts.find((c) => c.id === entry.contact?.id)?.fullName ||
    "N/A";

  const getCustomerName = (entry: CommunicationEntry) =>
    getCustomerLabel(entry.customer) ||
    getCustomerLabel(customers.find((c) => c.id === entry.customer?.id)) ||
    "N/A";

  const getLeadName = (entry: CommunicationEntry) =>
    safeText(entry.lead?.name) ||
    leads.find((l) => l.id === entry.lead?.id)?.name ||
    "N/A";

  const tableColumns: ColumnDef<CommunicationEntry>[] = [
    {
      key: "communicationTime",
      label: "Date & Time",
      sortable: true,
      render: (entry) => (
        <div
          className="flex max-w-[170px] items-center text-xs text-gray-600 truncate"
          title={formatDate(entry.communicationTime)}
        >
          <CalendarIcon className="h-3 w-3 mr-1 text-gray-400 flex-shrink-0" />
          <span className="truncate">
            {formatDate(entry.communicationTime)}
          </span>
        </div>
      ),
    },
    {
      key: "type",
      label: "Type",
      sortable: true,
      render: (entry) => (
        <div className="flex items-center gap-1.5">
          {getTypeIcon(entry.type)}
          <span
            className={`inline-flex max-w-[100px] items-center px-2 py-1 text-xs font-medium rounded-full ${getTypeBadgeColor(
              entry.type
            )}`}
          >
            {typeLabel(entry.type)}
          </span>
        </div>
      ),
    },
    {
      key: "subject",
      label: "Subject",
      sortable: true,
      render: (entry) => (
        <>
          <div
            className="text-sm font-medium text-gray-900"
            title={entry.subject}
          >
            {entry.subject}
          </div>
          {tones?.[entry.id] && <div className="mt-0.5"><ToneLabel level={tones[entry.id].level} /></div>}
          {entry.notes && (
            <div
              className="text-xs text-gray-500 truncate mt-0.5 max-w-[220px]"
              title={entry.notes}
            >
              {entry.notes}
            </div>
          )}
        </>
      ),
    },
    {
      key: "contact",
      label: "Contact",
      sortable: true,
      render: (entry) => (
        <div className="flex items-center text-xs text-gray-600">
          <UserIcon className="h-3 w-3 mr-1 text-gray-400 flex-shrink-0" />
          <span className="truncate max-w-[150px]">
            {getContactName(entry)}
          </span>
        </div>
      ),
    },
    {
      key: "customer",
      label: "Customer",
      sortable: true,
      render: (entry) => {
        const customerName = getCustomerName(entry);
        const customerId = entry.customer?.id;
        return <div className="flex items-center text-xs text-gray-600">
          <BuildingOfficeIcon className="h-3 w-3 mr-1 text-gray-400 flex-shrink-0" />
          {customerId && customerName !== "N/A" ? <button type="button" onClick={(event) => { event.stopPropagation(); navigate(`/customer-management?customerIds=${customerId}&customerName=${encodeURIComponent(customerName)}`); }} className="max-w-[150px] truncate text-left text-cyan-700 hover:text-cyan-800 hover:underline" title={`${t("View")} ${customerName}`}>
            {customerName}
          </button> : <span className="truncate max-w-[150px]">{customerName}</span>}
        </div>;
      },
    },
    {
      key: "lead",
      label: "Lead",
      sortable: true,
      render: (entry) => {
        const leadName = getLeadName(entry);
        const leadId = entry.lead?.id;
        return <div className="flex items-center text-xs text-gray-600">
          <UsersIcon className="h-3 w-3 mr-1 text-gray-400 flex-shrink-0" />
          {leadId && leadName !== "N/A" ? <button type="button" onClick={(event) => { event.stopPropagation(); navigate(`/leads?leadId=${leadId}&leadName=${encodeURIComponent(leadName)}`); }} className="max-w-[150px] truncate text-left text-cyan-700 hover:text-cyan-800 hover:underline" title={`${t("View")} ${leadName}`}>
            {leadName}
          </button> : <span className="truncate max-w-[150px]">{leadName}</span>}
        </div>;
      },
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (entry) => (
        <div
          className="max-w-[120px] flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {canUpdate && !entry.sentTo && !entry.chatWith && (
            <button
              type="button"
              onClick={() => handleEdit(entry)}
              className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
              title={t("Edit")}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => openNotesModal(entry)}
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-blue-50 hover:text-blue-600"
            title={t("View Notes")}
          >
            <DocumentTextIcon className="h-4 w-4" />
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteId(entry.id);
                setShowDeletePopup(true);
              }}
              className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600"
              title={t("Delete")}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta
        title={t("Interactions")}
        description="Manage your communication history"
      />
      <PageBreadcrumb
        pageTitle="Interactions"
        actions={
          <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <button type="button" onClick={() => setNotesOpen(true)} data-open-call-notes
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-600 px-3 py-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-cyan-950/30">
              <SparklesIcon className="h-4 w-4" /> {callNotesLabel()}
            </button>
          )}
          <AddButton
            onClick={() => {
              setEditingId(null);
              // From a customer / lead page the new entry is for them
              setForm({
                contactId: scope.contactId ?? "",
                customerId: scope.customerId ?? "",
                leadId: scope.leadId ?? "",
                type: "",
                subject: "",
                communicationTime: nowDateTimeInput(),
                notes: "",
              });
              setShowFormModal(true);
            }}
            label={t("New Interaction")}
          />
          </div>
        }
      />

      <div className="w-full max-w-none px-0 sm:px-0 lg:px-0 py-4">
        {isScoped && (
          <div className="mb-4 mx-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900">
            <span>{t("Showing communications with")} <strong>{scope.name || "the selected record"}</strong></span>
            <button type="button" onClick={() => navigate("/communication-history")} className="font-semibold text-cyan-700 hover:text-cyan-900 hover:underline">
              {t("View all communications")}
            </button>
          </div>
        )}
        <div className="py-4 px-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-[17px]">
            <StatsCard
              label={t("Total Interactions")}
              value={filteredEntries.length}
              gradient="from-cyan-50 to-blue-50"
              borderColor="border-cyan-100"
              labelColor="text-cyan-600"
            />
            <StatsCard
              label={t("Emails")}
              value={filteredEntries.filter((e) => e.type === "EMAIL").length}
              gradient="from-green-50 to-emerald-50"
              borderColor="border-green-100"
              labelColor="text-green-600"
            />
            <StatsCard
              label={t("Calls")}
              value={filteredEntries.filter((e) => e.type === "CALL").length}
              gradient="from-purple-50 to-pink-50"
              borderColor="border-purple-100"
              labelColor="text-purple-600"
            />
            <StatsCard
              label={t("Meetings")}
              value={filteredEntries.filter((e) => e.type === "MEETING").length}
              gradient="from-orange-50 to-yellow-50"
              borderColor="border-orange-100"
              labelColor="text-orange-600"
            />
          </div>

          <ReusableTable<CommunicationEntry>
            data={filteredEntries}
            loadError={listError}
            onRetry={fetchAllData}
            columns={tableColumns}
            pageSize={PAGE_SIZE}
            defaultSortKey="communicationTime"
            defaultSortOrder="desc"
             enableRowDetails={true}
            rowDetailsTitle={(row) => row.subject || `Interaction #${row.id}`}
             rowDetailsSubtitle={t("Interaction details")}
             hiddenDetailKeys={["id", "tenantId",]}
            rowDetailsExtra={(row) => (
              <LinkedFollowUps communicationId={row.id} leadId={row.lead?.id} customerId={row.customer?.id} />
            )}

            emptyState={
              <div className="flex flex-col items-center justify-center py-12">
                <ChatBubbleLeftIcon className="h-12 w-12 text-gray-400 mb-3" />
                <p className="text-gray-500 text-sm mb-2">
                  {t("No communications found")}
                </p>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setShowFormModal(true)}
                    className="mt-1 text-cyan-600 hover:text-cyan-700 text-xs font-medium"
                  >
                    {t("Add your first communication")}
                  </button>
                )}
              </div>
            }
          />
        </div>

        <PaginatedPopup
  isOpen={showFormModal}
  title={t(editingId ? "Edit Interaction" : "Add New Interaction")}
  subtitle={t(
    editingId
      ? "Update communication details"
      : "Record a new communication with a contact"
  )}
  onClose={resetForm}
  onSubmit={handleSubmit}
  submitLabel={t(editingId ? "Update Interaction" : "Add Interaction")}
  submitting={isSaving}
  maxWidthClassName="max-w-3xl"
  tabs={[
    {
      label: "Recipients",
      fields: [
        <FloatingSelect
          key="leadId"
          label={t("Lead (or Customer below)")}
          name="leadId"
          value={form.leadId}
          onChange={handleChange}
          options={leads
            .filter((l) => !(l.converted || l.status === "CONVERTED") || String(l.id) === String(form.leadId))
            .map((l) => ({ id: l.id, name: l.name }))}
        />,
        <FloatingSelect
          key="customerId"
          label={t("Customer (or Lead above)")}
          name="customerId"
          value={form.customerId}
          onChange={handleChange}
          options={customers.map((c) => ({
            id: c.id,
            name: getCustomerLabel(c),
          }))}
        />,
        <div key="contact" className="md:col-span-2 space-y-2">
          <FloatingSelect
            label={t("Contact (optional)")}
            name="contactId"
            value={form.contactId}
            onChange={handleChange}
            options={contactOptions.map((c) => ({
              id: c.id,
              name: c.fullName,
            }))}
          />
          <p className="rounded-lg bg-blue-50 p-2.5 text-xs text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">
            {t("An interaction is with a lead or with a customer: picking one clears the other, and picking a contact fills in its customer. Clearing a field removes that link when you save. Leads already converted to customers are not listed: choose their customer.")}
          </p>
        </div>,
      ],
    },
    {
      label: "Details",
      fields: [
        <FloatingSelect
          key="type"
          label={t("Type")}
          name="type"
          value={form.type}
          onChange={handleChange}
          options={COMMUNICATION_TYPE_OPTIONS}
          required
        />,
        <FloatingInput
          key="communicationTime"
          type="datetime-local"
          label={t("Date & Time")}
          name="communicationTime"
          value={String(form.communicationTime || "")}
          // Up to now: an interaction is logged once it has happened
          max={nowDateTimeInput()}
          onChange={(e) =>
            setForm({
              ...form,
              communicationTime: e.target.value,
            })
          }
          required
        />,
        <div key="subject" className="md:col-span-2">
          <FloatingInput
            label={t("Subject")}
            name="subject"
            value={form.subject}
            onChange={handleChange}
            required
          />
        </div>,
        <div key="notes" className="md:col-span-2">
          <FloatingTextarea
            label={t("Notes")}
            name="notes"
            value={form.notes}
            onChange={handleChange}
            rows={4}
          />
          <DictateButton className="mt-2" value={String(form.notes ?? "")} disabled={isSaving} onChange={(text) => setForm((f) => ({ ...f, notes: text }))} />
        </div>,
      ],
    },
  ]}
/>

        <FollowUpOffer target={followUp} openTasks={followUpTasks} me={me} onClose={() => setFollowUp(null)} />
        {noteSteps && (
          <NoteNextSteps view={noteSteps.view} subject={noteSteps.subject} communicationId={noteSteps.id} planAnyway onClose={() => setNoteSteps(null)} />
        )}

        <CallNotesPanel
          isOpen={notesOpen}
          onClose={() => setNotesOpen(false)}
          party={scope.customerId ? { kind: "CUSTOMER", id: scope.customerId, name: scope.name, contactId: scope.contactId }
            : scope.leadId ? { kind: "LEAD", id: scope.leadId, name: scope.name } : null}
          customers={customers.map((c) => ({ id: c.id, name: getCustomerLabel(c) }))}
          leads={leads.filter((l) => !l.converted).map((l) => ({ id: l.id, name: l.name }))}
          onSaved={() => void fetchAllData()}
        />

        {/* Notes View Modal */}
        {showNotesModal && selectedEntry && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-50 backdrop-blur-sm p-4 sm:items-center">
            <div data-overlay-panel className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-auto max-h-[90vh] overflow-y-auto">
              <div data-overlay-header className="sticky top-0 bg-white z-10 flex items-center justify-between p-5 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-gray-900">
                  {t("Interaction Notes")}
                </h3>
                <button
                  onClick={closeNotes}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
              <div className="p-5">
                <div className="mb-4 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${getTypeBadgeColor(
                      selectedEntry.type
                    )}`}
                  >
                    {getTypeIcon(selectedEntry.type)} {typeLabel(selectedEntry.type)}
                  </span>
                  <span className="text-xs text-gray-500 flex items-center gap-1">
                    <ClockIcon className="h-3 w-3" />{" "}
                    {formatDate(selectedEntry.communicationTime)}
                  </span>
                </div>
                <h4 className="text-base font-semibold text-gray-900 mb-3">
                  {selectedEntry.subject}
                </h4>
                {selectedEntry.chatWith && <ToneStrip kind="interactions" id={selectedEntry.id} onChanged={reloadTones} className="mb-3" />}
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {selectedEntry.notes ? <ToneWords text={selectedEntry.notes} mark={tones?.[selectedEntry.id]} /> :
                      "No notes available for this communication."}
                  </p>
                </div>
                <div className="mt-4 space-y-2 text-xs text-gray-500">
                  {selectedEntry.chatWith && (
                    <div className="flex items-center gap-2" data-chat-with>
                      {selectedEntry.type === "EMAIL" ? <EnvelopeIcon className="h-3.5 w-3.5" /> : <PhoneIcon className="h-3.5 w-3.5" />}
                      <span>{t(selectedEntry.type === "EMAIL" ? "Email with" : "WhatsApp with")}: <bdi dir="ltr">{selectedEntry.chatWith}</bdi></span>
                    </div>
                  )}
                  {selectedEntry.sentTo && (
                    <div className="flex items-center gap-2" data-sent-to>
                      <EnvelopeIcon className="h-3.5 w-3.5" />
                      <span>{t("Sent to")}: <bdi dir="ltr">{selectedEntry.sentTo}</bdi>{selectedEntry.templateName ? ` · ${selectedEntry.templateName}` : ""}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <UserIcon className="h-3.5 w-3.5" />
                    <span>{t("Contact:")} {getContactName(selectedEntry)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <BuildingOfficeIcon className="h-3.5 w-3.5" />
                    <span>{t("Customer:")} {getCustomerName(selectedEntry)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <UsersIcon className="h-3.5 w-3.5" />
                    <span>{t("Lead:")} {getLeadName(selectedEntry)}</span>
                  </div>
                </div>
                <LinkedFollowUps communicationId={selectedEntry.id} leadId={selectedEntry.lead?.id} customerId={selectedEntry.customer?.id} />
              </div>
              <div className="sticky bottom-0 bg-white flex justify-end p-5 border-t border-gray-100">
                <button
                  onClick={closeNotes}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
                >
                  {t("Close")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <DynamicPopup
        isPopupOpen={showDeletePopup}
        setIsPopupOpen={setShowDeletePopup}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete Interaction")}
        subText={
          deleteId
            ? t('Are you sure you want to delete "{name}"? This action cannot be undone.', { name: String((
                entries.find((e) => e.id === deleteId)?.subject ||
                "this communication"
              ) ?? "") })
            : "Are you sure you want to delete this communication?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={() => deleteId !== null && handleDelete(deleteId)}
        onCancel={() => setDeleteId(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default Interactions;
