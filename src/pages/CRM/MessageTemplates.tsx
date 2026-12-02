import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { ArrowPathIcon, DocumentDuplicateIcon, EnvelopeIcon, PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import DynamicPopup from "../../components/common/Popup";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { crmDateTime } from "./crmShared";
import TemplateDialog from "../../messages/TemplateDialog";
import { Chip } from "../../messages/messageUi";
import {
  KIND_SHORT, META_CATEGORY, MergeField, MessageTemplate, MetaState, MetaTemplate, PURPOSE_LABELS, RECORD_LABELS, TEMPLATES_API, languageName, metaProblem, problemText,
} from "../../messages/messagesApi";

// CRM → Message templates (backlog 8.5.3): CRM and company administrators.

const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";
const BUTTON = "inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-50";
const MAIN = `${BUTTON} bg-cyan-600 text-white hover:bg-cyan-700`;
const QUIET = `${BUTTON} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200`;

type MetaRow = MetaTemplate & { id: string };

/** A language it is written in: green when it can be sent, with why not otherwise. */
function Languages({ template }: { template: MessageTemplate }) {
  return (
    <span className="flex flex-wrap gap-1">
      {Object.keys(template.texts).map((l) => {
        const problem = template.problems[l];
        return <Chip key={`${l} ${problem ?? ""}`} text={languageName(l)} tone={problem ? "red" : "green"} title={problem ? problemText(problem) : undefined} />;
      })}
    </span>
  );
}

export default function MessageTemplates() {
  const { access } = useContext(AuthContext);
  const [rows, setRows] = useState<MessageTemplate[] | null | "failed">(null);
  const [fields, setFields] = useState<MergeField[]>([]);
  const [meta, setMeta] = useState<MetaState | null>(null);
  const [editing, setEditing] = useState<{ template: MessageTemplate | null } | null>(null);
  const [deleting, setDeleting] = useState<MessageTemplate | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    let live = true;
    axios.get<MessageTemplate[]>(TEMPLATES_API).then((res) => live && setRows(Array.isArray(res.data) ? res.data : [])).catch(() => live && setRows("failed"));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => load(), [load]);
  useEffect(() => {
    let live = true;
    axios.get<MergeField[]>(`${TEMPLATES_API}/fields`).then((res) => live && setFields(Array.isArray(res.data) ? res.data : [])).catch(() => undefined);
    axios.get<MetaState>(`${TEMPLATES_API}/whatsapp`).then((res) => live && setMeta(res.data)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const run = async (work: () => Promise<void>, failed: string) => {
    try {
      setBusy(true);
      await work();
    } catch (err) {
      ToasterService.error(t(apiError(err, failed)));
    } finally {
      setBusy(false);
    }
  };
  const starters = () => run(async () => {
    setRows((await axios.post<MessageTemplate[]>(`${TEMPLATES_API}/starters`)).data);
    ToasterService.success(t("Ready-made templates added. Change them as you like."));
  }, "The templates could not be added");
  const sync = () => run(async () => {
    const { data } = await axios.post<MetaState>(`${TEMPLATES_API}/whatsapp/sync`);
    setMeta(data);
    load();
    if (data.problem) ToasterService.error(t(data.problem));
    else ToasterService.success(t("WhatsApp templates read"));
  }, "The WhatsApp templates could not be read");
  const remove = (id: number) => run(async () => {
    await axios.delete(`${TEMPLATES_API}/${id}`);
    load();
    ToasterService.success(t("Template deleted"));
  }, "The template could not be deleted");

  const list = Array.isArray(rows) ? rows : [];
  const columns: ColumnDef<MessageTemplate>[] = [
    { key: "name", label: "Name", sortable: true, minWidth: 180, render: (r) => <button type="button" className="text-start font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setEditing({ template: r })}><bdi>{r.name}</bdi></button> },
    { key: "kind", label: "By", sortable: true, sortValueGetter: (r) => t(KIND_SHORT[r.kind]), exportValueGetter: (r) => t(KIND_SHORT[r.kind]), render: (r) => t(KIND_SHORT[r.kind]) },
    { key: "languages", label: "Languages", minWidth: 150, exportValueGetter: (r) => Object.keys(r.texts).map(languageName).join(", "), render: (r) => <Languages template={r} /> },
    { key: "usedFor", label: "Used on", exportValueGetter: (r) => r.usedFor.map((x) => t(RECORD_LABELS[x])).join(", "), render: (r) => r.usedFor.map((x) => t(RECORD_LABELS[x])).join(", ") },
    { key: "purpose", label: "Kind of message", sortable: true, minWidth: 210, sortValueGetter: (r) => t(PURPOSE_LABELS[r.purpose]), exportValueGetter: (r) => t(PURPOSE_LABELS[r.purpose]), render: (r) => <Chip text={t(PURPOSE_LABELS[r.purpose])} tone={r.purpose === "MARKETING" ? "amber" : "grey"} /> },
    { key: "active", label: "Status", sortable: true, sortValueGetter: (r) => (r.active ? 0 : 1), exportValueGetter: (r) => t(r.active ? "Can be chosen" : "Switched off"), render: (r) => <Chip text={t(r.active ? "Can be chosen" : "Switched off")} tone={r.active ? "green" : "grey"} /> },
    { key: "changedAt", label: "Changed", sortable: true, exportValueGetter: (r) => crmDateTime(r.changedAt ?? ""), render: (r) => <span>{r.changedAt ? crmDateTime(r.changedAt) : ""} <span className="block text-xs text-slate-500">{r.changedBy ?? ""}</span></span> },
    {
      key: "actions", label: "Actions", render: (r) => (
        <span className="flex gap-2">
          <button type="button" aria-label={t("Edit")} title={t("Edit")} onClick={() => setEditing({ template: r })} className="text-slate-400 hover:text-cyan-700"><PencilSquareIcon className="h-4 w-4" /></button>
          <button type="button" aria-label={t("Delete")} title={t("Delete")} onClick={() => setDeleting(r)} className="text-slate-400 hover:text-rose-600"><TrashIcon className="h-4 w-4" /></button>
        </span>
      ),
    },
  ];
  const metaRows: MetaRow[] = (meta?.templates ?? []).map((m) => ({ ...m, id: `${m.name} ${m.language}` }));
  const metaColumns: ColumnDef<MetaRow>[] = [
    { key: "name", label: "Name", sortable: true, minWidth: 180, render: (m) => <bdi>{m.name}</bdi> },
    { key: "language", label: "Language", sortable: true, exportValueGetter: (m) => languageName(m.language), render: (m) => languageName(m.language) },
    { key: "category", label: "Category", sortable: true, exportValueGetter: (m) => t(META_CATEGORY[m.category ?? ""] ?? m.category ?? ""), render: (m) => t(META_CATEGORY[m.category ?? ""] ?? m.category ?? "") },
    { key: "state", label: "Status", minWidth: 180, exportValueGetter: (m) => t(metaProblem(m) || "Can be used"), render: (m) => <Chip text={t(metaProblem(m) || "Can be used")} tone={metaProblem(m) ? (m.status === "PENDING" && !m.gone && !m.problem ? "amber" : "red") : "green"} /> },
    { key: "body", label: "Text", minWidth: 260, render: (m) => <span className="line-clamp-2" dir="auto">{m.body}</span> },
  ];

  return (
    <>
      <PageMeta title={t("Message templates")} description="Email and WhatsApp templates" />
      <PageBreadcrumb pageTitle="Message templates" />
      <div className="w-full space-y-4 px-3 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
            {t("What your people write often, in English and Arabic. It is filled in for each person when they choose \"Send a message\" on a lead, contact, deal or customer.")}
          </p>
          <span className="flex flex-wrap gap-2">
            <button type="button" className={QUIET} disabled={busy} onClick={starters}><DocumentDuplicateIcon className="h-4 w-4" /> {t("Add ready-made templates")}</button>
            <button type="button" className={MAIN} disabled={busy} onClick={() => setEditing({ template: null })}><PlusIcon className="h-4 w-4" /> {t("Add template")}</button>
          </span>
        </div>
        <section className={CARD}>
          {rows === "failed" ? <p className="text-sm text-gray-500">{t("The templates could not be loaded.")}</p> : (
            <ReusableTable<MessageTemplate> data={list} columns={columns} loading={rows === null} pageSize={10} enableRowDetails={false}
              emptyState={(
                <div className="flex flex-col items-center py-8">
                  <EnvelopeIcon className="mb-2 h-10 w-10 text-gray-300" />
                  <p className="text-sm text-gray-500">{t("No templates yet. Start with the ready-made ones.")}</p>
                </div>
              )} />
          )}
        </section>
        {meta && (
          <section className={CARD} data-whatsapp>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="max-w-3xl space-y-1">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{t("Templates in WhatsApp Manager")}</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">{t("From your company's number only templates that Meta approved can start a conversation. They are written in WhatsApp Manager and read from there every night.")}</p>
                {!meta.ready && (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    {t("Enter the WhatsApp Business Account ID on the WhatsApp channel first.")}{" "}
                    {hasPermission(access, "USERS:ADMIN") && <Link to="/notification-settings" className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300">{t("Notification Settings")}</Link>}
                  </p>
                )}
                {meta.ready && !meta.on && <p className="text-sm text-amber-700 dark:text-amber-300">{t("The WhatsApp channel is switched off: nothing is sent from your number.")}</p>}
                {meta.problem && <p className="text-sm text-rose-700 dark:text-rose-300" data-problem>{t(meta.problem)}</p>}
                {meta.syncedAt && <p className="text-xs text-gray-500">{t("Last read")}: {crmDateTime(meta.syncedAt)}</p>}
              </div>
              <button type="button" className={QUIET} disabled={busy || !meta.ready} onClick={sync}><ArrowPathIcon className="h-4 w-4" /> {t("Read now")}</button>
            </div>
            {metaRows.length > 0 && <div className="mt-4"><ReusableTable<MetaRow> data={metaRows} columns={metaColumns} pageSize={10} enableRowDetails={false} /></div>}
          </section>
        )}
      </div>
      {editing && <TemplateDialog key={editing.template?.id ?? "new"} template={editing.template} fields={fields} meta={meta} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {deleting && (
        <DynamicPopup isPopupOpen setIsPopupOpen={(open) => { if (!open) setDeleting(null); }} icon={<TrashIcon className="h-6 w-6 text-rose-600" />} iconBg="bg-rose-100 dark:bg-rose-950/50"
          innerText={t("Delete {name}?", { name: deleting.name })} subText={t("What was sent with it stays among the interactions.")} confirmLabel={t("Delete")} cancelLabel={t("Cancel")}
          confirmBtnClass="bg-rose-600 hover:bg-rose-700 focus:ring-rose-500 text-white" onConfirm={() => remove(deleting.id)} />
      )}
    </>
  );
}
