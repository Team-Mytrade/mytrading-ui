// Smart check field.shelf-photo: the photo of a visit read by AI for facings, gaps and price tags; which goods are the
// company's own is told by fixed rules on the server (crm-service ShelfPhotoService). Nothing is saved: while checked in, the
// rep can take the finding over into the visit's outcome and change it there.
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Notice, PHONE_PLAIN, PHONE_PRIMARY, Sheet } from "../../../components/phone/PhoneUi";
import { formatNumber } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";
import { apiError } from "../../../utils/apiError";
import { smallerPhoto } from "../../product-catalogue/smallerPhoto";

const API = "/v1/api/crm/visits";
/** The most the AI looks at; price tags are small print. */
const LONGEST_SIDE = 2576;
const MOST_OUTCOME = 1000;
const MOST_NAMED = 8;

export interface ShelfStatus { on: boolean; message: string | null }
export const SHELF_STATUS = `${API}/shelf-check/status`;
interface Goods { brand: string; name: string; facings: number; price: string; ours: boolean; productId: number | null; productName: string | null }
interface Gap { where: string; tag: string; ours: boolean; productName: string | null }
interface Reading {
  shelf: boolean; clear: boolean; known: boolean; goods: Goods[]; gaps: Gap[]; ourFacings: number; allFacings: number; usedThisMonth: number; monthlyLimit: number | null;
}

const AR: Record<string, string> = {
  "Check the shelf": "افحص الرف",
  "Shelf check": "فحص الرف",
  "The photo of the visit": "صورة الزيارة",
  "AI reads the photo: how many facings each product has, empty places and price tags. MyTrade then marks your own products by their names and brands.":
    "يقرأ الذكاء الاصطناعي الصورة: عدد واجهات كل منتج والأماكن الفارغة وبطاقات الأسعار. ثم يعلّم MyTrade منتجاتك من أسمائها وعلاماتها التجارية.",
  "One AI use. Only the photo goes to Anthropic's AI, not your products or the customer's name. The reading isn't saved.":
    "استخدام واحد للذكاء الاصطناعي. تُرسل الصورة وحدها إلى الذكاء الاصطناعي من Anthropic، لا منتجاتك ولا اسم العميل. ولا تُحفظ القراءة.",
  "Read the shelf": "اقرأ الرف",
  "Reading the shelf…": "جارٍ قراءة الرف…",
  "The photo couldn't be opened": "تعذّر فتح الصورة",
  "The shelf couldn't be read; try again": "تعذّرت قراءة الرف؛ حاول مرة أخرى",
  "No shelf with goods could be made out. Take a photo straight from the front, closer to the shelf.": "لم يتضح رف عليه بضاعة. التقط صورة من الأمام مباشرة وأقرب إلى الرف.",
  "Much of the photo is hard to read, so this may be wrong or incomplete.": "جزء كبير من الصورة غير واضح، وقد يكون هذا خاطئًا أو ناقصًا.",
  "Read by AI, which can miscount and misread. Compare it with the shelf.": "قرأه الذكاء الاصطناعي وقد يخطئ في العدّ والقراءة. قارنه بالرف.",
  "Your products couldn't be read just now, so none are marked as yours.": "تعذّرت قراءة منتجاتك الآن، فلم يُعلَّم أي منها.",
  "Your share": "حصتك",
  "{ours} of {all} facings ({percent}%)": "{ours} من {all} واجهة ({percent}٪)",
  "Your products": "منتجاتك",
  "None of your products were recognised on this photo.": "لم يُتعرّف على أي من منتجاتك في هذه الصورة.",
  "Other goods": "بضائع أخرى",
  "Empty places": "أماكن فارغة",
  "No empty places seen": "لا أماكن فارغة ظاهرة",
  "Facings: {n}": "الواجهات: {n}",
  "no price seen": "لا سعر ظاهر",
  "your brand, product not certain": "علامتك التجارية، والمنتج غير مؤكد",
  "In your catalogue: {name}": "في قائمة منتجاتك: {name}",
  "Tag: {name}": "البطاقة: {name}",
  "yours": "لك",
  "Not readable": "غير مقروء",
  "Use in the outcome": "استخدمه في النتيجة",
  "It opens the check-out with this text; change it before you save.": "يفتح تسجيل المغادرة بهذا النص؛ عدّله قبل الحفظ.",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "Shelf": "الرف",
  "Ours": "لنا",
  "Empty": "فارغ",
  "Others": "غيرنا",
  "and {n} more": "و{n} أخرى",
  "Add a photo to the visit first": "أضف صورة إلى الزيارة أولًا",
  "This month's AI uses are used up.": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "Your plan doesn't include AI features.": "لا تشمل باقتك ميزات الذكاء الاصطناعي.",
  "AI features are off for your company. An administrator can turn them on in Company Settings.": "ميزات الذكاء الاصطناعي متوقفة لشركتك. يمكن لمسؤول تشغيلها من إعدادات الشركة.",
  "Your company's AI settings can't be read right now; try again shortly.": "تتعذّر قراءة إعدادات الذكاء الاصطناعي لشركتك الآن؛ حاول بعد قليل.",
  "Your company's AI allowance can't be checked right now; try again shortly": "يتعذّر التحقق من رصيد الذكاء الاصطناعي لشركتك الآن؛ حاول بعد قليل",
  "AI isn't set up on this server yet: an administrator adds an Anthropic API key": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic API",
};
export const shelfText = (text: string, vars?: Record<string, string | number>) => {
  const own = (language() === "ar" ? AR[text] : undefined) ?? t(text);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const s = shelfText;

const n = (value: number) => formatNumber(value, 0);
const nameOf = (g: Goods) => [g.brand, g.name].filter(Boolean).join(" ") || s("Not readable");
const percent = (r: Reading) => (r.allFacings ? Math.round((r.ourFacings / r.allFacings) * 100) : 0);

/** The finding as the outcome's first words; whole items only, as many as fit. */
const outcomeOf = (r: Reading): string => {
  const list = (title: string, items: string[]) =>
    items.length ? `${s(title)}: ${items.slice(0, MOST_NAMED).join("; ")}${items.length > MOST_NAMED ? `; ${s("and {n} more", { n: n(items.length - MOST_NAMED) })}` : ""}.` : "";
  const line = (g: Goods) => `${n(g.facings)} × ${g.productName ?? nameOf(g)}${g.price ? ` (${g.price})` : ""}`;
  const parts = [
    r.known ? `${s("Shelf")}: ${s("{ours} of {all} facings ({percent}%)", { ours: n(r.ourFacings), all: n(r.allFacings), percent: n(percent(r)) })}.` : "",
    list("Ours", r.goods.filter((g) => g.ours).map(line)),
    list("Empty", r.gaps.map((g) => g.productName ?? (g.tag || g.where)).filter(Boolean)),
    list("Others", r.goods.filter((g) => !g.ours).map(line)),
  ];
  return parts.filter(Boolean).reduce((text, part) => (text.length + part.length + 1 <= MOST_OUTCOME ? (text ? `${text}\n${part}` : part) : text), "");
};

const HEAD = "text-sm font-semibold text-slate-800 dark:text-gray-100";
const NOTE = "text-xs text-slate-500 dark:text-gray-400";

function GoodsList({ goods }: { goods: Goods[] }) {
  return (
    <ul className="divide-y divide-slate-200 dark:divide-gray-800">
      {goods.map((g, i) => (
        <li key={i} className="flex items-start justify-between gap-3 py-2 text-sm">
          <div className="min-w-0">
            <p className="text-slate-800 dark:text-gray-100"><bdi>{nameOf(g)}</bdi></p>
            {g.ours && <p className={NOTE}>{g.productName ? s("In your catalogue: {name}", { name: g.productName }) : s("your brand, product not certain")}</p>}
          </div>
          <div className="shrink-0 text-end">
            <p className="font-medium text-slate-800 dark:text-gray-100">{s("Facings: {n}", { n: n(g.facings) })}</p>
            <p className={NOTE}>{g.price ? <bdi>{g.price}</bdi> : s("no price seen")}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** onUse: while the visit is open, takes the finding as text into the outcome. */
export default function ShelfCheck({ visitId, message, onUse, onClose }: { visitId: number; message: string | null; onUse?: (text: string) => void; onClose: () => void }) {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  useEffect(() => {
    let url: string | null = null;
    let current = true;
    axios.get<Blob>(`${API}/${visitId}/photo`, { responseType: "blob" }).then(({ data }) => {
      if (!current) return;
      url = URL.createObjectURL(data);
      setPhoto({ blob: data, url });
    }).catch(() => { if (current) setError(s("The photo couldn't be opened")); });
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [visitId]);

  const read = async () => {
    if (!photo || busy) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      // Drawn again, which turns a phone's sideways photo upright: the AI doesn't see the camera's note about that
      form.append("photo", await smallerPhoto(photo.blob, LONGEST_SIDE), "photo.jpg");
      form.append("language", language());
      // quiet: nothing is saved, so the app's own "Saved successfully" would be wrong
      const { data } = await axios.post<Reading>(`${API}/${visitId}/shelf-check`, form, { quiet: true } as object);
      if (live.current) setReading(data);
    } catch (e) {
      if (live.current) setError(s(apiError(e, "The shelf couldn't be read; try again").replace(/^photo: /, "")));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const ours = reading?.goods.filter((g) => g.ours) ?? [];
  const others = reading?.goods.filter((g) => !g.ours) ?? [];
  return (
    <Sheet title={s("Shelf check")} onClose={onClose}>
      <div className="space-y-4" data-smart-check="field.shelf-photo">
        {photo && <img src={photo.url} alt={s("The photo of the visit")} className="max-h-[40vh] w-full rounded-xl bg-slate-100 object-contain dark:bg-gray-800" />}
        {message ? <Notice tone="slate">{s(message)}</Notice> : !reading && (
          <div className="space-y-2">
            <p className="text-sm text-slate-700 dark:text-gray-200">{s("AI reads the photo: how many facings each product has, empty places and price tags. MyTrade then marks your own products by their names and brands.")}</p>
            <button type="button" className={PHONE_PRIMARY} disabled={busy || !photo} onClick={() => void read()}>{s(busy ? "Reading the shelf…" : "Read the shelf")}</button>
            <p className={NOTE}>{s("One AI use. Only the photo goes to Anthropic's AI, not your products or the customer's name. The reading isn't saved.")}</p>
          </div>
        )}
        {error && <Notice tone="red">{error}</Notice>}
        <div aria-live="polite" className="space-y-4">
          {reading && (!reading.shelf || (reading.goods.length === 0 && reading.gaps.length === 0)) && (
            <Notice tone="amber">{s("No shelf with goods could be made out. Take a photo straight from the front, closer to the shelf.")}</Notice>
          )}
          {reading && reading.shelf && (reading.goods.length > 0 || reading.gaps.length > 0) && (
            <>
              {reading.clear ? <p className={NOTE}>{s("Read by AI, which can miscount and misread. Compare it with the shelf.")}</p>
                : <Notice tone="amber">{s("Much of the photo is hard to read, so this may be wrong or incomplete.")}</Notice>}
              {reading.known ? (
                <>
                  <p className={HEAD}>{s("Your share")}: {s("{ours} of {all} facings ({percent}%)", { ours: n(reading.ourFacings), all: n(reading.allFacings), percent: n(percent(reading)) })}</p>
                  <section>
                    <h3 className={HEAD}>{s("Your products")}</h3>
                    {ours.length ? <GoodsList goods={ours} /> : <p className="py-2 text-sm text-slate-600 dark:text-gray-300">{s("None of your products were recognised on this photo.")}</p>}
                  </section>
                </>
              ) : <Notice tone="amber">{s("Your products couldn't be read just now, so none are marked as yours.")}</Notice>}
              <section>
                <h3 className={HEAD}>{s("Empty places")}</h3>
                {reading.gaps.length === 0 ? <p className="py-2 text-sm text-slate-600 dark:text-gray-300">{s("No empty places seen")}</p> : (
                  <ul className="divide-y divide-slate-200 dark:divide-gray-800">
                    {reading.gaps.map((g, i) => (
                      <li key={i} className="py-2 text-sm">
                        <p className="text-slate-800 dark:text-gray-100"><bdi>{g.where || "—"}</bdi></p>
                        {g.tag && <p className={g.ours ? "text-xs font-medium text-amber-800 dark:text-amber-200" : NOTE}>{s("Tag: {name}", { name: g.productName ?? g.tag })}{g.ours ? ` · ${s("yours")}` : ""}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {others.length > 0 && <section><h3 className={HEAD}>{s("Other goods")}</h3><GoodsList goods={others} /></section>}
              {onUse && (
                <div className="space-y-1">
                  <button type="button" className={PHONE_PLAIN} onClick={() => onUse(outcomeOf(reading))}>{s("Use in the outcome")}</button>
                  <p className={NOTE}>{s("It opens the check-out with this text; change it before you save.")}</p>
                </div>
              )}
            </>
          )}
          {reading && reading.monthlyLimit !== null && <p className={NOTE}>{s("AI uses this month: {used} of {limit}", { used: n(reading.usedThisMonth), limit: n(reading.monthlyLimit) })}</p>}
        </div>
      </div>
    </Sheet>
  );
}
