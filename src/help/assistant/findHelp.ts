import type { HelpFlow, HelpTopic } from "../types";
import { localizeFlow, localizeTopic, type HelpTranslation } from "../translations";

// Which help pages fit a question best (platform.help-assistant), in English or Arabic. The Help Center's own search wants
// every word on a page; a question has words no page has ("how do I…"), so here pages are ranked by the words that matter:
// rare words count more than common ones, and a word in a title more than one in a rule. Pages that hold everything asked
// about in one place come first. All of it runs in the browser on the help that is loaded anyway.

export interface HelpMatch {
  kind: "topic" | "flow";
  id: string;
  score: number;
}

/** One place on a page: a task with its steps, a field, a status, a rule. */
interface Passage {
  /** Each word with the weight of where it stands. */
  words: Map<string, number>;
  /** The words in their order, to find two that belong together ("credit note"). */
  run: string;
  /** As the AI gets it. */
  english: string;
  translated: string | null;
}
interface Page {
  kind: "topic" | "flow";
  id: string;
  title: Map<string, number>;
  titleRun: string;
  /** The title's own words, in each language. */
  names: string[][];
  passages: Passage[];
  /** Every word of the page with its best weight. */
  words: Map<string, number>;
}
interface Index {
  pages: Page[];
  /** On how many pages a word stands. */
  spread: Map<string, number>;
}

/** What the server takes for one page, and what is worth sending. */
const MOST_TEXT = 6000;
const TITLE = 6;
const TASK = 4;
const NAME = 3;
const SUMMARY = 2;
const TEXT = 1;

const STOP = new Set(
  ("a an the i me my we our you your it its he she they them their this that these those is are was were be been am do does did done doing can could should would will may might must shall "
    + "to of in on at by for from with without into onto as and or but if then than so not no yes how what where when which who whom whose why there here have has had get gets got getting "
    + "dont doesnt didnt cant cannot couldnt wont wouldnt isnt arent wasnt havent hasnt im ive id whats wheres hows whos thats theres write "
    + "one two three four five want need needs please tell show me about up out off over any some all each every one something someone thing use using used let make made way work works go going happen happens mean means "
    + "كيف ماذا ما هل اين متي لماذا من في علي الي عن مع هو هي هذا هذه ذلك تلك التي الذي ان او و ثم لا لم لن قد كل اي انا نحن هنا هناك يمكن يمكنني استطيع اريد احتاج اقوم يتم عند بعد قبل لي كان يكون اذا").split(" "));

// People's words for what the app calls something else, and Arabic plurals and verb forms that no ending rule reaches
const SAME: string[] = [
  "vendor supplier", "customer client buyer", "employee staff worker", "payroll salary wage payslip", "leave vacation holiday", "stock inventory", "quotation quote estimate",
  "create add new raise prepare", "record register enter", "remind reminder", "turn switch", "photo picture image", "shop store", "cancel delete remove void", "approve accept authorise authorize", "change edit update modify correct", "receipt grn", "vat tax gst",
  "print pdf download export", "send email share", "warehouse godown", "discount rebate", "user login account", "role permission right access", "bill invoice", "money cash payment",
  "فاتوره فواتير", "عميل عملاء زبون زبائن", "مورد موردين موردون", "موظف موظفين موظفون", "منتج منتجات صنف اصناف", "مخزن مخازن مستودع مستودعات", "راتب رواتب", "اجازه اجازات",
  "عرض عروض", "امر اوامر", "طلب طلبات", "قيد قيود", "تقرير تقارير", "دفعه دفعات مدفوعات سداد ادفع", "ضريبه ضرائب", "سعر اسعار تسعير", "مهمه مهام", "عقد عقود", "مشروع مشاريع", "فرع فروع",
  "دور ادوار صلاحيه صلاحيات", "حساب حسابات", "بنك بنوك", "خصم خصومات", "انشاء انشئ اضافه اضيف ادخل ادخال جديد جديده", "اعتماد اعتمد موافقه اوافق", "الغاء الغي حذف احذف", "تعديل اعدل تغيير اغير",
  "طباعه اطبع تصدير تنزيل", "ارسال ارسل مشاركه", "تسجيل اسجل", "استلام استلم", "مرتجع مرتجعات ارجاع ارجع", "salesman salesperson rep", "bulk mass campaign", "till drawer", "ربح ارباح ربحيه", "ميزانيه موازنه", "عطله عطل", "لغه لغات",
];
// Said in several words, or in short
const SAID: [RegExp, string][] = [
  [/\b(day|days|time) off\b/g, "leave"], [/\b(two|2)[ -]?(step|factor)\b|\b2fa\b|\bmfa\b|\botp\b/g, "authenticator"], [/\b(have ?nt|have not|has not|did not|do not|not|un)[ -]?(yet )?paid\b/g, "overdue collections"],
  [/\bpo\b/g, "purchase order"], [/\brfqs?\b/g, "request quotation"], [/\bcoa\b/g, "chart of accounts"], [/\b(pnl|p&l|p and l)\b/g, "profit loss"], [/\bpunch(ed)? (in|out)\b/g, "punch attendance"],
  [/\bnot paid\b/g, "overdue"], [/\bwho (has |have )?(changed|edited|deleted|did|made|created)\b/g, "audit log changed"], [/\bexcel\b/g, "excel file"], [/لم يدفعوا|لم يسددوا/g, "متاخر تحصيل"],
  [/\b(without|no|bad|poor|lost)( an?| the)? (internet|connection|network|signal)\b/g, "offline"], [/(بدون|دون|بلا) (انترنت|شبكه|نت)/g, "دون اتصال"],
];

const isArabicLetter = (word: string) => /[\u0600-\u06FF]/.test(word);

/** The same word written the same: case, Arabic vowel marks, and letters that are typed either way. */
const plain = (text: string): string =>
  text.toLowerCase().replace(/\u064B\u0627|\u0627\u064B/g, "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/['’]/g, "");

/** A word without its ending ("invoices", "invoicing" → "invoic"); for finding, never for showing. */
const STEMS = new Map<string, string>();
const stem = (word: string): string => {
  let found = STEMS.get(word);
  if (found === undefined) STEMS.set(word, (found = cutEnd(word)));
  return found;
};
const cutEnd = (word: string): string => {
  if (isArabicLetter(word)) {
    let w = word.replace(/ء/g, "");
    const start = /^(وال|بال|كال|فال|لل|ال)/.exec(w)?.[0].length ?? 0;
    if (start && w.length - start >= 3) w = w.slice(start);
    else if (/^[وبلف]/.test(w) && w.length >= 5) w = w.slice(1);
    return w.replace(/(ات|ون|ين|ها|هم|نا|ه|ي)$/, (end) => (w.length - end.length >= 3 ? "" : end));
  }
  let w = word;
  if (w.length > 4) w = w.replace(/ies$/, "y").replace(/(ss|sh|ch|x)es$/, "$1").replace(/([^su])s$/, "$1");
  for (const end of ["ments", "ment", "ation", "ing", "ed", "al"]) {
    if (w.endsWith(end) && w.length - end.length >= 3) {
      w = w.slice(0, -end.length).replace(/([^aeiouls])\1$/, "$1").replace(/ll$/, "l");
      break;
    }
  }
  return w.length > 3 ? w.replace(/[ey]$/, "") : w;
};

const wordsOf = (text: string): string[] => (plain(text).match(/[\p{L}\p{N}&]+/gu) ?? []).filter((w) => w.length > 1 || /\d/.test(w));

const ALIKE = new Map<string, Set<string>>();
for (const line of SAME) {
  const group = line.split(" ").map((w) => stem(plain(w)));
  for (const w of group) ALIKE.set(w, new Set([...(ALIKE.get(w) ?? []), ...group.filter((x) => x !== w)]));
}
const STOPPED = new Set([...STOP].map(plain));

/** The words of a question that say what it is about. */
const wanted = (question: string): string[] => {
  const said = SAID.reduce((text, [their, ours]) => text.replace(their, ours), plain(question));
  return wordsOf(said).filter((w) => !STOPPED.has(w)).map(stem).filter((w) => w.length > 1);
};

/** Adds the words of a text, and gives them back in their order. */
const put = (into: Map<string, number>, text: string | undefined, weight: number): string => {
  let run = " ";
  for (const w of text ? wordsOf(text) : []) {
    if (STOPPED.has(w)) continue;
    const s = stem(w);
    if ((into.get(s) ?? 0) < weight) into.set(s, weight);
    run += `${s} `;
  }
  return run;
};
const passage = (english: string, translated: string | null, parts: [string | undefined, number][]): Passage => {
  const words = new Map<string, number>();
  const run = parts.map(([text, weight]) => put(words, text, weight)).join("|");
  return { words, run, english, translated };
};

const taskText = (task: HelpTopic["tasks"][number]) =>
  `${task.title}${task.who ? ` (${task.who})` : ""}\n${task.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`;

const topicPage = (english: HelpTopic, translation: HelpTranslation | null): Page => {
  const { topic, translated } = localizeTopic(english, translation);
  const both = <T,>(from: (t: HelpTopic) => T[] | undefined, text: (item: T) => string, parts: (item: T) => [string | undefined, number][]) =>
    (from(english) ?? []).map((item, i) => {
      const other = translated ? from(topic)?.[i] : undefined;
      return passage(text(item), other ? text(other) : null, [...parts(item), ...(other ? parts(other) : [])]);
    });
  const passages = [
    passage(english.summary, translated ? topic.summary : null, [[english.summary, SUMMARY], [topic.summary, SUMMARY]]),
    ...both((t) => t.who, (w) => `${w.role}: ${w.can}`, (w) => [[w.can, TEXT]]),
    ...both((t) => t.tasks, taskText, (k) => [[k.title, TASK], ...k.steps.map((s): [string, number] => [s, TEXT])]),
    ...both((t) => [...(t.fields ?? []), ...(t.statuses ?? [])], (f) => `${f.name}: ${f.meaning}`, (f) => [[f.name, NAME], [f.meaning, TEXT]]),
    ...both((t) => t.rules, (r) => r, (r) => [[r, TEXT]]),
  ];
  const title = new Map<string, number>();
  put(title, english.title, TITLE);
  put(title, topic.title, TITLE);
  put(title, english.module, SUMMARY);
  return page("topic", english.id, title, [english.title, topic.title], passages);
};

const flowPage = (english: HelpFlow, translation: HelpTranslation | null): Page => {
  const { flow, translated } = localizeFlow(english, translation);
  const stepText = (s: HelpFlow["steps"][number], i: number) => `${i + 1}. ${s.title}${s.who ? ` (${s.who})` : ""}: ${s.detail}`;
  const title = new Map<string, number>();
  put(title, english.title, TITLE);
  put(title, flow.title, TITLE);
  return page("flow", english.id, title, [english.title, flow.title], [
    passage(english.summary, translated ? flow.summary : null, [[english.summary, SUMMARY], [flow.summary, SUMMARY]]),
    ...english.steps.map((s, i) => passage(stepText(s, i), translated ? stepText(flow.steps[i], i) : null,
      [[s.title, SUMMARY], [s.detail, TEXT], [flow.steps[i].title, SUMMARY], [flow.steps[i].detail, TEXT]])),
  ]);
};

const page = (kind: Page["kind"], id: string, title: Map<string, number>, titles: string[], passages: Passage[]): Page => {
  const words = new Map(title);
  for (const p of passages) p.words.forEach((weight, w) => { if ((words.get(w) ?? 0) < weight) words.set(w, weight); });
  const names = [...new Set(titles)].map((x) => [...new Set(wordsOf(x).filter((w) => !STOPPED.has(w)).map(stem))]).filter((x) => x.length > 0);
  return { kind, id, title, titleRun: names.map((name) => ` ${name.join(" ")} `).join("|"), names, passages, words };
};

const build = (topics: HelpTopic[], flows: HelpFlow[], translation: HelpTranslation | null): Index => {
  const pages = [...topics.map((x) => topicPage(x, translation)), ...flows.map((x) => flowPage(x, translation))];
  const spread = new Map<string, number>();
  for (const p of pages) p.words.forEach((_, w) => spread.set(w, (spread.get(w) ?? 0) + 1));
  return { pages, spread };
};

/** The weight of a word on a page or in a passage: its own, or a little less for a word that means the same. */
const weightIn = (words: Map<string, number>, word: string): number => {
  let best = words.get(word) ?? 0;
  ALIKE.get(word)?.forEach((other) => { best = Math.max(best, 0.7 * (words.get(other) ?? 0)); });
  return best;
};

export interface HelpFinder {
  /** The best pages for a question, best first; none when no page has any of its words. */
  best: (question: string, most: number, mayOpen?: (match: { kind: "topic" | "flow"; id: string }) => boolean) => HelpMatch[];
  /** A page as the AI gets it, in the question's language: all of it, or for a long page the parts that fit the question. */
  text: (match: { kind: "topic" | "flow"; id: string }, question: string, arabic: boolean) => string;
}

export const helpFinder = (topics: HelpTopic[], flows: HelpFlow[], translation: HelpTranslation | null): HelpFinder => {
  const index = build(topics, flows, translation);
  const rarity = (word: string): number => {
    let on = index.spread.get(word) ?? 0;
    ALIKE.get(word)?.forEach((other) => { on = Math.max(on, index.spread.get(other) ?? 0); });
    // A word on a handful of pages tells as much as one on a single page
    return on === 0 ? 0 : 0.1 + Math.min(3.5, Math.log(index.pages.length / on));
  };
  const weighed = (question: string): [string, number][] => [...new Set(wanted(question))].map((w): [string, number] => [w, rarity(w)]).filter(([, r]) => r > 0);
  /** Two words of the question side by side that also stand side by side in the help, with how much they tell. */
  const pairsOf = (question: string): [string, number][] => {
    const words = wanted(question);
    return words.slice(1).map((w, i): [string, number] => {
      const pair = ` ${words[i]} ${w} `;
      const on = index.pages.filter((p) => p.titleRun.includes(pair) || p.passages.some((one) => one.run.includes(pair))).length;
      return [pair, on === 0 ? 0 : 0.7 * Math.log(index.pages.length / on)];
    }).filter(([, r]) => r > 0);
  };

  return {
    best: (question, most, mayOpen = () => true) => {
      const words = weighed(question);
      const pairs = pairsOf(question);
      const all = [...words, ...pairs].reduce((sum, [, r]) => sum + r, 0);
      if (!all) return [];
      const found: HelpMatch[] = [];
      for (const p of index.pages) {
        if (!mayOpen(p)) continue;
        // Where the words stand, how much of the question one place answers together with the page's title, and whether
        // the page is named after what is asked about ("Payslips" before "Payroll statements")
        let stands = 0;
        for (const [w, r] of words) stands += r * weightIn(p.words, w);
        if (!stands) continue;
        let together = 0;
        for (const one of p.passages) {
          let here = 0;
          for (const [w, r] of words) here += r * Math.max(Math.min(1, 0.55 + 0.15 * weightIn(one.words, w)) * (weightIn(one.words, w) > 0 ? 1 : 0), weightIn(p.title, w) > 0 ? 0.9 : 0);
          for (const [pair, r] of pairs) here += r * (p.titleRun.includes(pair) ? 1 : one.run.includes(pair) ? 0.9 : 0);
          together = Math.max(together, here);
        }
        const named = Math.max(...p.names.map((name) => name.reduce((sum, w) => sum + Math.max(...words.map(([q]) => (q === w ? 1 : ALIKE.get(q)?.has(w) ? 0.7 : 0))), 0) / name.length));
        found.push({ kind: p.kind, id: p.id, score: (stands / TITLE + together) / (2 * all) + 0.3 * named });
      }
      found.sort((a, b) => b.score - a.score);
      // A page far behind the best one only adds noise (and cost)
      return found.slice(0, most).filter((m) => m.score >= found[0].score * 0.45);
    },

    text: (match, question, arabic) => {
      const p = index.pages.find((x) => x.kind === match.kind && x.id === match.id);
      if (!p) return "";
      const texts = p.passages.map((one) => (arabic && one.translated) || one.english);
      if (texts.reduce((sum, x) => sum + x.length + 1, 0) <= MOST_TEXT) return texts.join("\n");
      const words = weighed(question);
      const order = p.passages.map((one, i) => ({ i, fit: i === 0 ? Infinity : words.reduce((sum, [w, r]) => sum + r * weightIn(one.words, w), 0) }))
        .sort((a, b) => b.fit - a.fit || a.i - b.i);
      let left = MOST_TEXT;
      const kept = new Set<number>();
      for (const { i } of order) {
        if (texts[i].length + 1 > left) continue;
        kept.add(i);
        left -= texts[i].length + 1;
      }
      return texts.filter((_, i) => kept.has(i)).join("\n");
    },
  };
};
