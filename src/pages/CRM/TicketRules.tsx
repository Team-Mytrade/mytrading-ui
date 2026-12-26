// Short path C4: a new ticket goes to the right person by rule, and an answered one is closed on the customer's word or
// after days without one. The switch (Off, Try, On), the rules and what they did. CRM admins only, reading too.
import { useCallback, useMemo, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import { useUserDirectory } from "../../access/useUserDirectory";
import { CrmPicker } from "./crmPicker";
import { useTerritories } from "./crmTerritories";

interface Person { username: string; name: string }
interface Route { id: number | null; name: string; categories: string[]; words: string[]; territoryIds: number[]; people: Person[] }
interface Settings extends ShortPathSettings { resolvedDays: number | null; waitingDays: number | null; keepCategories: string[]; routes: Route[] }
interface Run extends ShortPathRun {
  sourceId: number; ticketNumber: string | null; subject: string | null; step: "ROUTE" | "SILENCE" | "CONFIRM"; personName: string | null; ruleName: string | null;
}
/** A rule while it is changed: its words as typed, and a key that stays while rules move. */
interface Draft { key: number; id: number | null; name: string; categories: string[]; words: string; territoryIds: number[]; people: Person[] }

const CATEGORIES: [string, string][] = [
  ["COMPLAINT", "Complaint"], ["REPAIR", "Repair"], ["INSTALLATION", "Installation"], ["MAINTENANCE", "Maintenance"], ["QUESTION", "Question"], ["RETURN", "Return"], ["OTHER", "Other"],
];

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Ticket rules": "قواعد التذاكر",
  "Tickets given and closed by rule": "تذاكر تُسنَد وتُغلَق بقاعدة",
  "A new ticket nobody is assigned to goes to the right person by your rules. An answered ticket is closed when the customer says it is solved, or after some days without a word from them.":
    "التذكرة الجديدة غير المسندة إلى أحد تذهب إلى الشخص المناسب وفق قواعدك. والتذكرة التي رُدّ عليها تُغلق عندما يقول العميل إنها حُلّت، أو بعد أيام دون كلمة منه.",
  "People assign and close every ticket.": "يسند الأشخاص كل تذكرة ويغلقونها.",
  "No ticket is changed by the rules. The list shows what they would have done.": "لا تغيّر القواعد أي تذكرة. تعرض القائمة ما كانت ستفعله.",
  "Tickets are given to people and closed without anyone looking at them first.": "تُسنَد التذاكر وتُغلَق دون أن يراجعها أحد أولًا.",
  "Most tickets a day": "أقصى عدد تذاكر في اليوم",
  "Always left to a person: a ticket no rule fits, visits a maintenance contract opens, a customer who was never answered in writing, and one who is waiting for an answer. Any comment, answer or change on a ticket starts its days again.":
    "يُترك دائمًا لشخص: التذكرة التي لا تنطبق عليها أي قاعدة، والزيارات التي يفتحها عقد الصيانة، والعميل الذي لم يُرَدّ عليه كتابةً قط، والعميل الذي ينتظر ردًّا. وأي تعليق أو رد أو تغيير على التذكرة يبدأ أيامها من جديد.",
  "Only CRM admins can change this.": "لا يغيّر هذا إلا مسؤولو علاقات العملاء.",
  "Nothing yet. New tickets and tickets that fall silent appear here.": "لا شيء بعد. تظهر هنا التذاكر الجديدة والتذاكر التي تصمت.",
  "Would do": "كانت ستفعل",
  "Done": "تم",
  "Waiting": "بالانتظار",
  "From now on, tickets are given to people and closed by these rules, without anyone looking first. A customer can still write on a resolved ticket to open it again, but not on a closed one. Switch it on?":
    "من الآن فصاعدًا تُسنَد التذاكر وتُغلَق وفق هذه القواعد دون أن يراجعها أحد أولًا. يمكن للعميل أن يكتب على تذكرة محلولة ليفتحها من جديد، لا على تذكرة مغلقة. هل تريد التشغيل؟",
  "Who gets a new ticket": "من يحصل على التذكرة الجديدة",
  "The first rule that fits is used, and its people take turns. A ticket is left alone when someone is chosen in Assigned to.":
    "تُستخدم أول قاعدة تنطبق، ويتناوب أشخاصها. ولا تُمَس التذكرة التي اختير لها شخص في «مكلّف إلى».",
  "No rules yet: new tickets are left as they are.": "لا قواعد بعد: تبقى التذاكر الجديدة كما هي.",
  "Add a rule": "إضافة قاعدة",
  "New rule": "قاعدة جديدة",
  "Rule name": "اسم القاعدة",
  "Move up": "نقل لأعلى",
  "Move down": "نقل لأسفل",
  "Delete rule": "حذف القاعدة",
  "For these kinds (none ticked: every kind)": "لهذه الأنواع (بلا تحديد: كل الأنواع)",
  "The product, subject or description has one of these words": "في المنتج أو الموضوع أو الوصف إحدى هذه الكلمات",
  "One a line; empty: any ticket": "واحدة في كل سطر؛ فارغ: أي تذكرة",
  "Customer's territory (none ticked: any)": "منطقة العميل (بلا تحديد: أي منطقة)",
  "Goes to these people, in turn": "تذهب إلى هؤلاء بالتناوب",
  "{count} people": "{count} أشخاص",
  "Every ticket": "كل تذكرة",
  "Closing": "الإغلاق",
  "Close a resolved ticket after … days without a word": "أغلق التذكرة المحلولة بعد … يومًا دون كلمة",
  "Close one waiting on the customer after … days": "أغلق التذكرة المنتظرة للعميل بعد … يومًا",
  "Empty: never": "فارغ: أبدًا",
  "Never closed after silence": "لا تُغلق أبدًا بعد الصمت",
  "While this is on, customers also get an “It's solved” button on the portal, and a message that only says so (“it works now, thanks”) closes a resolved ticket instead of opening it again.":
    "عند التشغيل يحصل العملاء أيضًا على زر «تم الحل» في البوابة، والرسالة التي لا تقول إلا ذلك («يعمل الآن، شكرًا») تغلق التذكرة المحلولة بدل فتحها من جديد.",
  "Open the ticket": "افتح التذكرة",
  "To {name}, by the rule {rule}": "إلى {name}، وفق القاعدة {rule}",
  "New ticket": "تذكرة جديدة",
  "Days without a word from the customer": "أيام دون كلمة من العميل",
  "The customer says it is solved": "يقول العميل إنها حُلّت",
  // The reasons the service gives
  "No rule fits it": "لا تنطبق عليها أي قاعدة",
  "Nobody of its rule may work on tickets any more": "لم يعد يحق لأحد من قاعدتها العمل على التذاكر",
  "The rules have done their most for the day": "بلغت القواعد أقصى عدد لهذا اليوم",
  "Who may have it couldn't be checked": "تعذّر التحقق ممن يحق له استلامها",
  "The customer was never answered in writing": "لم يُرَدّ على العميل كتابةً قط",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Tickets given and closed by rule",
  intro: "A new ticket nobody is assigned to goes to the right person by your rules. An answered ticket is closed when the customer says it is solved, or after some days without a word from them.",
  modes: {
    OFF: "People assign and close every ticket.",
    TRY: "No ticket is changed by the rules. The list shows what they would have done.",
    ON: "Tickets are given to people and closed without anyone looking at them first.",
  },
  perDay: "Most tickets a day",
  always: "Always left to a person: a ticket no rule fits, visits a maintenance contract opens, a customer who was never answered in writing, and one who is waiting for an answer. Any comment, answer or change on a ticket starts its days again.",
  noRight: "Only CRM admins can change this.",
  empty: "Nothing yet. New tickets and tickets that fall silent appear here.",
  outcomes: { WOULD: "Would do", DONE: "Done", WAITING: "Waiting" },
  confirm: "From now on, tickets are given to people and closed by these rules, without anyone looking first. A customer can still write on a resolved ticket to open it again, but not on a closed one. Switch it on?",
};

export const ticketRulesLabel = () => td("Ticket rules");

const flip = <T,>(list: T[], one: T) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);
const wordsOf = (text: string) => text.split("\n").map((w) => w.trim()).filter(Boolean);

function Kinds({ picked, editable, onChange }: { picked: string[]; editable: boolean; onChange: (list: string[]) => void }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
      {CATEGORIES.map(([id, label]) => (
        <label key={id} className="flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={picked.includes(id)} disabled={!editable} onChange={() => onChange(flip(picked, id))} />{td(label)}
        </label>
      ))}
    </div>
  );
}

export default function TicketRules({ open, onClose, onOpenTicket }: { open: boolean; onClose: () => void; onOpenTicket: (id: number) => void }) {
  const { users } = useUserDirectory();
  const territories = useTerritories();
  const [resolved, setResolved] = useState("");
  const [waiting, setWaiting] = useState("");
  const [keep, setKeep] = useState<string[]>([]);
  const [routes, setRoutes] = useState<Draft[]>([]);
  const [shown, setShown] = useState<number | null>(null);

  const onSettings = useCallback((s: Settings) => {
    setResolved(s.resolvedDays == null ? "" : String(s.resolvedDays));
    setWaiting(s.waitingDays == null ? "" : String(s.waitingDays));
    setKeep(s.keepCategories ?? []);
    setRoutes((s.routes ?? []).map((r, i) => ({ ...r, key: i, words: r.words.join("\n") })));
    setShown(null);
  }, []);

  const change = (key: number, patch: Partial<Draft>) => setRoutes((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (at: number, by: number) => setRoutes((list) => {
    const next = [...list];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    return next;
  });
  const add = () => {
    const key = Math.max(-1, ...routes.map((r) => r.key)) + 1;
    setRoutes([...routes, { key, id: null, name: td("New rule"), categories: [], words: "", territoryIds: [], people: [] }]);
    setShown(key);
  };
  const names = useMemo(() => new Map(users.map((u) => [u.username, u.fullName || u.username])), [users]);
  // One who left stays in the list of their rule until they are taken out
  const peopleOf = (r: Draft) => [...users.map((u) => ({ id: u.username, name: u.fullName || u.username })),
    ...r.people.filter((p) => !names.has(p.username)).map((p) => ({ id: p.username, name: p.name || p.username }))];
  const about = (r: Draft) => [
    r.categories.map((c) => td(CATEGORIES.find(([id]) => id === c)?.[1] ?? c)).join(", "), wordsOf(r.words).join(", "),
    r.territoryIds.map((id) => territories.find((x) => x.id === id)?.name ?? "—").join(", "),
  ].filter(Boolean).join(" · ") || td("Every ticket");

  const tool = "rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30";
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange onClose={onClose} api="/v1/api/crm/ticket-rules" texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({
        resolvedDays: resolved === "" ? null : Number(resolved), waitingDays: waiting === "" ? null : Number(waiting), keepCategories: keep,
        routes: routes.map((r) => ({ id: r.id, name: r.name, categories: r.categories, words: wordsOf(r.words), territoryIds: r.territoryIds, people: r.people.map((p) => p.username) })),
      })}
      extra={(editable) => (
        <div className="w-full space-y-4">
          <section data-ticket-routes>
            <h4 className="text-sm font-semibold text-slate-800">{td("Who gets a new ticket")}</h4>
            <p className="mb-2 text-xs text-slate-500">{td("The first rule that fits is used, and its people take turns. A ticket is left alone when someone is chosen in Assigned to.")}</p>
            {routes.length === 0 && <p className="mb-2 text-sm text-slate-500">{td("No rules yet: new tickets are left as they are.")}</p>}
            <ol className="space-y-2">
              {routes.map((r, i) => (
                <li key={r.key} className="rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button type="button" aria-expanded={shown === r.key} onClick={() => setShown(shown === r.key ? null : r.key)} className="min-w-0 flex-1 text-start">
                      <span className="block text-sm font-medium text-cyan-700">{i + 1}. {r.name || "—"}</span>
                      <span className="block truncate text-xs text-slate-500">{about(r)} → {r.people.length > 3 ? td("{count} people", { count: r.people.length }) : r.people.map((p) => names.get(p.username) ?? p.name).join(", ") || "—"}</span>
                    </button>
                    <button type="button" className={tool} disabled={!editable || i === 0} aria-label={`${td("Move up")}: ${r.name}`} onClick={() => move(i, -1)}><ArrowUpIcon className="h-4 w-4" /></button>
                    <button type="button" className={tool} disabled={!editable || i === routes.length - 1} aria-label={`${td("Move down")}: ${r.name}`} onClick={() => move(i, 1)}><ArrowDownIcon className="h-4 w-4" /></button>
                    <button type="button" className={tool} disabled={!editable} aria-label={`${td("Delete rule")}: ${r.name}`} onClick={() => setRoutes(routes.filter((x) => x.key !== r.key))}><TrashIcon className="h-4 w-4" /></button>
                  </div>
                  {shown === r.key && (
                    <div className="space-y-3 border-t border-slate-200 px-3 py-3">
                      <label className="block text-xs text-slate-600">{td("Rule name")}
                        <input className={PATH_INPUT} maxLength={100} dir="auto" value={r.name} disabled={!editable} onChange={(e) => change(r.key, { name: e.target.value })} />
                      </label>
                      <div className="text-xs text-slate-600">{td("For these kinds (none ticked: every kind)")}
                        <Kinds picked={r.categories} editable={editable} onChange={(categories) => change(r.key, { categories })} />
                      </div>
                      <label className="block text-xs text-slate-600">{td("The product, subject or description has one of these words")}
                        <textarea className={PATH_INPUT} rows={3} dir="auto" value={r.words} disabled={!editable} placeholder={td("One a line; empty: any ticket")} onChange={(e) => change(r.key, { words: e.target.value })} />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <CrmPicker label={td("Goes to these people, in turn")} options={peopleOf(r)} picked={r.people.map((p) => p.username)}
                          onChange={(ids) => change(r.key, { people: ids.map((id) => r.people.find((p) => p.username === id) ?? { username: id, name: names.get(id) ?? id }) })} />
                        {(territories.length > 0 || r.territoryIds.length > 0) && (
                          <CrmPicker label={td("Customer's territory (none ticked: any)")} picked={r.territoryIds} onChange={(territoryIds) => change(r.key, { territoryIds })}
                            options={[...territories.map((x) => ({ id: x.id, name: x.name })), ...r.territoryIds.filter((id) => !territories.some((x) => x.id === id)).map((id) => ({ id, name: "—" }))]} />
                        )}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <button type="button" disabled={!editable || routes.length >= 50} onClick={add} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-cyan-700 hover:underline disabled:opacity-50">
              <PlusIcon className="h-4 w-4" />{td("Add a rule")}
            </button>
          </section>
          <section data-ticket-closing className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-800">{td("Closing")}</h4>
            <div className="grid items-end gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-600">{td("Close a resolved ticket after … days without a word")}
                <input type="number" min={1} max={90} className={PATH_INPUT} value={resolved} disabled={!editable} placeholder={td("Empty: never")} onChange={(e) => setResolved(e.target.value)} />
              </label>
              <label className="text-xs text-slate-600">{td("Close one waiting on the customer after … days")}
                <input type="number" min={1} max={90} className={PATH_INPUT} value={waiting} disabled={!editable} placeholder={td("Empty: never")} onChange={(e) => setWaiting(e.target.value)} />
              </label>
            </div>
            <div className="text-xs text-slate-600">{td("Never closed after silence")}
              <Kinds picked={keep} editable={editable} onChange={setKeep} />
            </div>
            <p className="text-xs text-slate-500">{td("While this is on, customers also get an “It's solved” button on the portal, and a message that only says so (“it works now, thanks”) closes a resolved ticket instead of opening it again.")}</p>
          </section>
        </div>
      )}
      describe={(r) => ({
        source: [r.ticketNumber, r.subject].filter(Boolean).join(" ") || null, document: r.ticketNumber ? td("Open the ticket") : null,
        notes: [r.step === "SILENCE" ? td("Days without a word from the customer") : r.step === "CONFIRM" ? td("The customer says it is solved")
          : r.personName ? td("To {name}, by the rule {rule}", { name: r.personName, rule: r.ruleName ?? "" }) : td("New ticket")],
      })}
      onOpenDocument={(r) => onOpenTicket(r.sourceId)}
    />
  );
}
