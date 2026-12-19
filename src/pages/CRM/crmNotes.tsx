import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { PaperClipIcon, PencilSquareIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import { formatDateTime } from "../../company/format";
import { ToasterService } from "../../Services/ToasterService";
import DynamicPopup from "../../components/common/Popup";
import { usePermissions } from "../../access/usePermissions";
import { DirectoryUser, useUserDirectory } from "../../access/useUserDirectory";
import { apiError, fieldErrorOf } from "./crmShared";

// Notes on leads, deals and customers (backlog 8.4.5 / A5): what the team wants to remember or ask each other. Naming a
// colleague with @ sends them a bell alert, when they can open the record.

const CRM_NOTES_API = "/v1/api/crm/notes";
const MAX_LENGTH = 4000;
const MAX_FILES = 5;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx";

interface NoteFile {
  id: number;
  fileName?: string | null;
}

interface Note {
  id: number;
  body: string;
  authorName?: string | null;
  createdDate?: string | null;
  editedAt?: string | null;
  mentions: { username: string; name: string }[];
  files: NoteFile[];
  mine: boolean;
  canDelete: boolean;
  notTold: string[];
  mentionsChecked: boolean;
}

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};

const nameOf = (user: DirectoryUser) => user.fullName || user.username;

/** The @name being typed just before the cursor, if any: where it starts and what is typed so far. */
const typingName = (text: string, caret: number) => {
  const match = /(^|[\s(،,])@([^\s@]*)$/.exec(text.slice(0, caret));
  return match ? { start: caret - match[2].length - 1, query: match[2].toLowerCase() } : null;
};

/** The note's text with the colleagues it names shown by their names. */
function Body({ note }: { note: Note }) {
  if (note.mentions.length === 0) return <>{note.body}</>;
  const names = new Map(note.mentions.map((m) => [m.username.toLowerCase(), m.name]));
  const any = [...names.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const parts = note.body.split(new RegExp(`(@(?:${any}))(?![\\p{L}\\p{N}_])`, "giu"));
  return (
    <>
      {parts.map((part, i) => {
        const name = part.startsWith("@") ? names.get(part.slice(1).toLowerCase()) : undefined;
        return name ? <span key={i} className="rounded bg-cyan-50 px-1 font-medium text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200">@{name}</span> : part;
      })}
    </>
  );
}

/** A text box that offers the company's people after an @. */
function NoteBox({ value, onChange, users, label, autoFocus }: {
  value: string; onChange: (text: string) => void; users: DirectoryUser[]; label: string; autoFocus?: boolean;
}) {
  const box = useRef<HTMLTextAreaElement | null>(null);
  const [typing, setTyping] = useState<{ start: number; query: string } | null>(null);
  const [active, setActive] = useState(0);
  const offered = useMemo(() => {
    // The box was emptied (the note was added): nothing is being typed any more
    if (!typing || value[typing.start] !== "@") return [];
    return users
      .filter((u) => u.username.toLowerCase().startsWith(typing.query) || (u.fullName || "").toLowerCase().includes(typing.query))
      .slice(0, 6);
  }, [typing, users, value]);

  const follow = (el: HTMLTextAreaElement) => {
    setTyping(typingName(el.value, el.selectionStart));
    setActive(0);
  };
  const choose = (user: DirectoryUser) => {
    const el = box.current;
    if (!el || !typing) return;
    const text = `${value.slice(0, typing.start)}@${user.username} ${value.slice(el.selectionStart)}`;
    const caret = typing.start + user.username.length + 2;
    onChange(text);
    setTyping(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="relative">
      <textarea
        ref={box}
        rows={3}
        maxLength={MAX_LENGTH}
        value={value}
        aria-label={t(label)}
        autoFocus={autoFocus}
        placeholder={t("Write a note. Type @ to name a colleague.")}
        onChange={(e) => {
          onChange(e.target.value);
          follow(e.target);
        }}
        onClick={(e) => follow(e.currentTarget)}
        onBlur={() => setTimeout(() => setTyping(null), 150)}
        onKeyDown={(e) => {
          if (offered.length === 0) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : offered.length - 1)) % offered.length);
          } else if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            choose(offered[active] ?? offered[0]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setTyping(null);
          }
        }}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
      />
      {offered.length > 0 && (
        <ul role="listbox" aria-label={t("Colleagues")}
          className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-[#333] dark:bg-[#1f1f1f]">
          {offered.map((user, i) => (
            <li key={user.userId} role="option" aria-selected={i === active}
              // Before the box loses the cursor
              onMouseDown={(e) => {
                e.preventDefault();
                choose(user);
              }}
              className={`cursor-pointer px-3 py-1.5 text-sm ${i === active ? "bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200" : "text-slate-700 dark:text-gray-200"}`}>
              {nameOf(user)} <span className="text-xs text-slate-400" dir="ltr">@{user.username}</span>
            </li>
          ))}
        </ul>
      )}
      <DictateButton className="mt-2" value={value} onChange={onChange} maxLength={MAX_LENGTH} />
    </div>
  );
}

/**
 * The record's notes, newest first, with a box to add one (by the person's CRM rights). variant "drawer" sits in a row's
 * details panel like its other sections; "plain" is for a page's own card or a popup.
 */
export function CrmNotes({ ownerType, ownerId, variant = "plain" }: {
  ownerType: "LEAD" | "DEAL" | "CUSTOMER"; ownerId: number; variant?: "drawer" | "plain";
}) {
  const { canCreate, canUpdate, canDelete } = usePermissions("CRM");
  const { users } = useUserDirectory();
  const [notes, setNotes] = useState<Note[] | null | "failed">(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Note | null>(null);

  const load = useCallback(() => {
    axios
      .get<Note[]>(CRM_NOTES_API, { params: { ownerType, ownerId } })
      .then((res) => setNotes(Array.isArray(res.data) ? res.data : []))
      .catch(() => setNotes("failed"));
  }, [ownerType, ownerId]);

  useEffect(() => {
    setNotes(null);
    setText("");
    setFiles([]);
    setEditing(null);
    load();
  }, [load]);

  // Saved, but someone it names wasn't told: say so, or the writer waits for an answer that never comes
  const tellWho = (note: Note, done: string) => {
    if (!note.mentionsChecked && note.body.includes("@")) {
      ToasterService.warning(t("The note is saved, but your colleagues couldn't be looked up, so nobody was told."));
    } else if (note.notTold.length > 0) {
      ToasterService.warning(t("The note is saved. Not told, because they can't open this record: {names}", { names: note.notTold.join(", ") }));
    } else {
      ToasterService.success(t(done));
    }
  };

  const add = async () => {
    try {
      setSaving(true);
      const form = new FormData();
      form.append("ownerType", ownerType);
      form.append("ownerId", String(ownerId));
      form.append("body", text);
      files.forEach((file) => form.append("files", file));
      const res = await axios.post<Note>(CRM_NOTES_API, form);
      setText("");
      setFiles([]);
      tellWho(res.data, "Note added");
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The note could not be saved"));
    } finally {
      setSaving(false);
    }
  };

  const change = async () => {
    if (!editing) return;
    try {
      setSaving(true);
      const res = await axios.put<Note>(`${CRM_NOTES_API}/${editing.id}`, { body: editing.text });
      setEditing(null);
      tellWho(res.data, "Note saved");
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The note could not be saved"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const note = deleting;
    setDeleting(null);
    if (!note) return;
    try {
      await axios.delete(`${CRM_NOTES_API}/${note.id}`);
      ToasterService.success(t("Note deleted"));
      load();
    } catch (err) {
      ToasterService.error(messageOf(err, "The note could not be deleted"));
    }
  };

  const download = async (note: Note, file: NoteFile) => {
    try {
      const res = await axios.get(`${CRM_NOTES_API}/${note.id}/files/${file.id}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data as Blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.fileName || "file";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      ToasterService.error(apiError(err, "The file could not be downloaded"));
    }
  };

  const tooLarge = files.reduce((sum, f) => sum + f.size, 0) > 10 * 1024 * 1024;

  const body = (
    <div className="space-y-3">
      {canCreate && (
        <div className="space-y-2" data-crm-note-form>
          <NoteBox value={text} onChange={setText} users={users} label="New note" />
          {files.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {files.map((file, i) => (
                <li key={`${file.name}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-white/10 dark:text-gray-200">
                  <span className="truncate">{file.name}</span>
                  <button type="button" aria-label={t("Remove {name}", { name: file.name })} onClick={() => setFiles(files.filter((_f, j) => j !== i))}>
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {tooLarge && <p className="text-xs text-rose-600">{t("The files of a note can be up to 10 MB together")}</p>}
          <div className="flex items-center justify-between gap-2">
            <label className={`inline-flex items-center gap-1 text-xs font-medium ${files.length >= MAX_FILES ? "cursor-not-allowed text-slate-300" : "cursor-pointer text-slate-600 hover:text-cyan-700 dark:text-gray-300"}`}>
              <PaperClipIcon className="h-4 w-4" /> {t("Attach files")}
              <input type="file" multiple accept={ACCEPT} className="sr-only" disabled={files.length >= MAX_FILES}
                onChange={(e) => {
                  setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, MAX_FILES));
                  e.target.value = "";
                }} />
            </label>
            <button type="button" disabled={saving || tooLarge || !text.trim()} onClick={add}
              className="h-8 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving && !editing ? t("Saving…") : t("Add note")}
            </button>
          </div>
        </div>
      )}
      {notes === null ? (
        <p className="py-2 text-xs text-slate-400">{t("Loading…")}</p>
      ) : notes === "failed" ? (
        <p className="py-2 text-xs text-slate-400">{t("The notes could not be loaded.")}</p>
      ) : notes.length === 0 ? (
        <p className="py-2 text-xs text-slate-500">{t("No notes yet.")}</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li key={note.id} className="rounded-xl border border-slate-200 px-3 py-2.5 dark:border-[#333]" data-crm-note={note.id}>
              <p className="text-[11px] text-slate-500 dark:text-gray-400">
                <span className="font-semibold text-slate-700 dark:text-gray-200">{note.authorName}</span>
                {note.createdDate ? ` · ${formatDateTime(note.createdDate)}` : ""}
                {note.editedAt ? ` · ${t("edited")}` : ""}
              </p>
              {editing?.id === note.id ? (
                <div className="mt-1.5 space-y-2">
                  <NoteBox value={editing.text} onChange={(value) => setEditing({ id: note.id, text: value })} users={users} label="Edit note" autoFocus />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditing(null)} className="h-8 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50">
                      {t("Cancel")}
                    </button>
                    <button type="button" disabled={saving || !editing.text.trim()} onClick={change}
                      className="h-8 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-50">
                      {saving ? t("Saving…") : t("Save")}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800 dark:text-gray-100" dir="auto"><Body note={note} /></p>
              )}
              {note.files.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                  {note.files.map((file) => (
                    <button key={file.id} type="button" onClick={() => download(note, file)}
                      className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-300">
                      <PaperClipIcon className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{file.fileName}</span>
                    </button>
                  ))}
                </div>
              )}
              {editing?.id !== note.id && ((note.mine && canUpdate) || (note.canDelete && canDelete)) && (
                <div className="mt-1.5 flex gap-3 text-xs">
                  {note.mine && canUpdate && (
                    <button type="button" className="inline-flex items-center gap-1 text-slate-600 hover:text-cyan-700 dark:text-gray-300" onClick={() => setEditing({ id: note.id, text: note.body })}>
                      <PencilSquareIcon className="h-3.5 w-3.5" /> {t("Edit")}
                    </button>
                  )}
                  {note.canDelete && canDelete && (
                    <button type="button" className="inline-flex items-center gap-1 text-slate-600 hover:text-rose-700 dark:text-gray-300" onClick={() => setDeleting(note)}>
                      <TrashIcon className="h-3.5 w-3.5" /> {t("Delete")}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete the note?")}
        subText={t("The note and its files will be deleted. This cannot be undone.")}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </div>
  );

  if (variant === "drawer") {
    return (
      <section className="record-detail-dashboard__section" aria-labelledby={`crm-notes-${ownerType}-${ownerId}`} data-crm-notes>
        <div className="record-detail-dashboard__section-heading">
          <div>
            <p>{t("What the team should know")}</p>
            <h3 id={`crm-notes-${ownerType}-${ownerId}`}>{t("Notes")}</h3>
          </div>
        </div>
        <div className="px-1 pb-2">{body}</div>
      </section>
    );
  }
  return <div data-crm-notes>{body}</div>;
}
