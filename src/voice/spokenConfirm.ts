import type { CommandDraft } from "./commandDraft";
import { textLanguage } from "./speechText";

/**
 * A draft in a sentence or two, to be read out (backlog 10.19 LEAD-28 step 3), in the language the person spoke
 * whatever the screen's own language is. It says what is still to choose and that saving is theirs.
 */
export interface ConfirmParts {
  /** The colleague's name, "ME", or null when it is still to choose */
  person: string | "ME" | null;
  /** The customer or lead, or null when it is still to choose (or none was said) */
  record: string | null;
  /** "YYYY-MM-DDTHH:mm" */
  when: string | null;
}

const spokenWhen = (when: string, arabic: boolean): string => {
  const day = new Intl.DateTimeFormat(arabic ? "ar-AE-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${when.slice(0, 10)}T00:00:00Z`));
  return `${day} ${arabic ? "الساعة" : "at"} ${when.slice(11, 16)}`;
};

export const confirmationOf = (draft: CommandDraft, parts: ConfirmParts): string => {
  const arabic = textLanguage(draft.text) === "ar";
  const say = (en: string, ar: string) => (arabic ? ar : en);
  const out: string[] = [];
  if (draft.kind === "UNCLEAR") return say("I couldn't tell what to do. Say it another way.", "لم أفهم المطلوب. قلها بطريقة أخرى.");
  if (draft.kind === "QUESTION") return say("A question. Open it and click Ask.", "سؤال. افتحه وانقر اسأل.");
  if (draft.kind === "QUOTE") {
    out.push(parts.record ? say(`A quotation for ${parts.record}.`, `عرض سعر إلى ${parts.record}.`) : say("A quotation.", "عرض سعر."));
  } else {
    const who = parts.person === "ME" ? say(" for you", " لك") : parts.person ? say(` for ${parts.person}`, ` إلى ${parts.person}`) : "";
    out.push(`${draft.kind === "LOG" ? say("A note of what happened", "تسجيل ما حدث") : say("A task", "مهمة")}${who}: ${draft.title ?? draft.text}.`);
    if (parts.when) out.push(`${spokenWhen(parts.when, arabic)}.`);
    if (parts.record) out.push(say(`About ${parts.record}.`, `بخصوص ${parts.record}.`));
    if (!parts.person) out.push(say("Choose who it is for.", "اختر لمن هي."));
  }
  if (!parts.record && draft.recordNames.length) out.push(say("Choose the customer.", "اختر العميل."));
  if (draft.leftOut) out.push(say("Something else you said isn't in it.", "شيء آخر قلته ليس فيها."));
  out.push(say("Open it, check it and save.", "افتحها وراجعها ثم احفظها."));
  return out.join(" ");
};
