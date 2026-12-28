import { useState } from "react";
import axios from "axios";
import { PHONE_INPUT, PHONE_LABEL, PHONE_PRIMARY, Sheet } from "../../../components/phone/PhoneUi";
import { t } from "../../../i18n/i18n";
import { ToasterService } from "../../../Services/ToasterService";
import DictateButton from "../../../voice/DictateButton";
import { apiError, nowDateTimeInput, withZoneOffset } from "../crmShared";
import NoteNextSteps from "../NoteNextSteps";
import { nt, NoteView, readNote } from "../noteText";

// My day, after a call or meeting is ticked done (smart check crm.call-notes): how it went, kept as an interaction with the
// customer or lead, and then what the note says to do next.

const MAX = 1000;

export interface NotedTask { title: string; type?: string | null; about?: string | null; contactId?: number | null; brief?: { kind: "customers" | "leads"; id: number } | null }

/** onSaved: the note is kept. onClose: all done, or left without a note. */
export default function TaskNote({ task, onSaved, onClose }: { task: NotedTask; onSaved: () => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<{ view: NoteView; id: number } | null>(null);
  const party = task.brief;

  const save = async () => {
    if (!party) return;
    setBusy(true);
    try {
      const params = party.kind === "leads" ? { leadId: party.id } : { customerId: party.id, ...(task.contactId ? { contactId: task.contactId } : {}) };
      const res = await axios.post<{ id?: number }>("/v1/api/crm/communications", {
        type: task.type === "MEETING" ? "MEETING" : "CALL", subject: task.title, notes: text.trim(), communicationTime: withZoneOffset(`${nowDateTimeInput()}:00`),
      }, { params });
      onSaved();
      ToasterService.success(nt("Note added"));
      const id = Number(res.data?.id) || null;
      const view = id ? await readNote("interactions", id) : null;
      if (view && id) setNext({ view, id });
      else onClose();
    } catch (err) {
      ToasterService.error(t(apiError(err, nt("The note couldn't be saved. Try again."))));
    } finally {
      setBusy(false);
    }
  };

  if (next) return <NoteNextSteps view={next.view} subject={task.title} communicationId={next.id} onClose={onClose} />;
  return (
    <Sheet title={nt("How did it go?")} onClose={onClose}>
      <p className="mb-3 break-words text-sm text-slate-500 dark:text-gray-400">{[task.title, task.about].filter(Boolean).join(" · ")}</p>
      <label className="block">
        <span className={PHONE_LABEL}>{nt("Note")}</span>
        <textarea className={`${PHONE_INPUT} min-h-[110px]`} maxLength={MAX} value={text} disabled={busy} placeholder={nt("What was agreed, what to do next")}
          onChange={(e) => setText(e.target.value)} data-task-note />
      </label>
      <DictateButton className="mt-2" value={text} maxLength={MAX} disabled={busy} onChange={setText} />
      <button type="button" className={`${PHONE_PRIMARY} mt-3`} disabled={busy || !text.trim()} onClick={() => void save()} data-save-note>
        {busy ? t("Saving...") : nt("Save note")}
      </button>
    </Sheet>
  );
}
