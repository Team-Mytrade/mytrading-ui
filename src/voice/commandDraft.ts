/** A spoken sentence as a draft (backlog 10.19 LEAD-28 step 2), and its hand-over to Tasks & Activities. */

/** What POST /v1/api/invoice/ask/command gives; nothing is saved by it. */
export interface CommandDraft {
  kind: "TASK" | "LOG" | "QUOTE" | "QUESTION" | "UNCLEAR";
  text: string;
  title: string | null;
  details: string | null;
  activityType: "CALL" | "MEETING" | "EMAIL" | "TASK" | null;
  priority: "LOW" | "MEDIUM" | "HIGH" | null;
  /** The company's day and wall time, null when not said */
  date: string | null;
  time: string | null;
  forMe: boolean;
  personNames: string[];
  recordNames: string[];
  recordType: "CUSTOMER" | "LEAD" | null;
  leftOut: string | null;
}

/** A new task or activity started elsewhere: the form on /activities opens filled in, to be checked and saved there. */
export interface ActivityStart {
  title: string;
  description?: string;
  activityType?: string;
  priority?: string;
  status: "PENDING" | "COMPLETED";
  /** Wall time in the company's zone, "YYYY-MM-DDTHH:mm:ss" */
  scheduledTime?: string;
  completedTime?: string;
  assignedTo?: string;
  lead?: { id: number; name: string } | null;
  customer?: { id: number; customerName: string } | null;
}

export const ACTIVITIES_PATH = "/activities";
export const activityStartState = (start: ActivityStart) => ({ activityStart: start });

const DAY_START = "10:00";

/**
 * When it is or was. now: "YYYY-MM-DDTHH:mm" in the company's zone. A task with no day gets none; with no time it gets
 * 10:00 (as on the tasks calendar). Something that happened is never put in the future: no time said today means now.
 */
export const draftWhen = (draft: Pick<CommandDraft, "kind" | "date" | "time">, now: string): string | null => {
  const today = now.slice(0, 10);
  if (draft.kind === "LOG") {
    const day = draft.date ?? today;
    const at = `${day}T${draft.time ?? (day === today ? now.slice(11, 16) : DAY_START)}`;
    return at > now ? now : at;
  }
  if (!draft.date && !draft.time) return null;
  return `${draft.date ?? today}T${draft.time ?? DAY_START}`;
};
