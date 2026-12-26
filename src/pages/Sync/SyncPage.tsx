import { useCallback, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { RefreshCw, Send } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant, hasPermission } from "../../access/access";
import { errorText } from "../../access/accessApi";
import { formatDateTime } from "../../company/format";
import { offlineOwner } from "../../offline/store";
import { lastSentAt, PackInfo, packsOf, reportDevice, retryItem, sendEverything, SYNC_PAGES, SyncItem, SyncKind, useSyncItems } from "../../offline/sync";
import { usePwa } from "../../pwa/pwa";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";

const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900";
const OLD_PACK_DAYS = 3;

// This page's own Arabic (the shared dictionary holds only the menu name)
const SYNC_AR: Record<string, string> = {
  "It couldn't be loaded.": "تعذّر التحميل.",
  "Sync": "المزامنة",
  "Send now": "أرسل الآن",
  "Sending…": "جارٍ الإرسال…",
  "On this device": "على هذا الجهاز",
  "Nothing waits to be sent on this device.": "لا شيء بانتظار الإرسال على هذا الجهاز.",
  "Goods receipts": "إيصالات الاستلام",
  "Counter sales": "مبيعات نقطة البيع",
  "Site moves": "حركات مخزن الموقع",
  "Van collections": "تحصيلات الشاحنة",
  "Item counts": "عمليات الجرد الدوري",
  "Cycle Counts": "الجرد الدوري",
  "Van Collect": "تحصيل الشاحنة",
  "Attendance punches": "بصمات الحضور",
  "Rep Mode": "وضع المندوب",
  "Waiting for a connection": "بانتظار الاتصال",
  "Unsure: sent, no answer yet. Sent again by itself, never saved twice.": "غير مؤكد: أُرسل ولم يصل رد بعد. يُرسل مجددًا تلقائيًا ولا يُحفظ مرتين.",
  "Open Rep Mode to settle it": "افتح وضع المندوب لحسمه",
  "Refused": "مرفوض",
  "Send again": "أرسل مجددًا",
  "Open": "فتح",
  "You're offline. What waits is kept here and sent when the connection is back.": "أنت دون اتصال. ما ينتظر محفوظ هنا ويُرسل عند عودة الاتصال.",
  "Last sent {when}.": "آخر إرسال {when}.",
  "{count} sent.": "أُرسل {count}.",
  "Downloaded for offline": "المُنزّل للعمل دون اتصال",
  "Nothing is downloaded for offline on this device.": "لم يُنزّل شيء للعمل دون اتصال على هذا الجهاز.",
  "Downloaded {when}": "نُزّل {when}",
  "Older than 3 days: download it again on its page before you rely on it.": "أقدم من 3 أيام: نزّله مجددًا من صفحته قبل الاعتماد عليه.",
  "Receive Goods": "استلام البضائع بالهاتف",
  "Site Store": "مخزن الموقع",
  "Stock Count": "جرد المخزون",
  "Till {id}": "نقطة البيع {id}",
  "Site moves to check": "حركات مخزن الموقع للمراجعة",
  "Nothing to check.": "لا شيء للمراجعة.",
  "Not moved: {why}": "لم يُنقل: {why}",
  "Put aside": "ضعه جانبًا",
  "What was done about it": "ما الذي اتُّخذ بشأنه",
  "Devices": "الأجهزة",
  "No device has worked offline in the last 30 days.": "لم يعمل أي جهاز دون اتصال خلال آخر 30 يومًا.",
  "Person": "الشخص",
  "Device": "الجهاز",
  "Last in reach": "آخر اتصال",
  "Waiting": "بانتظار",
  "Not in reach for a day": "دون اتصال منذ يوم",
  "Issue to project": "صرف لمشروع",
  "Return from site": "مرتجع من الموقع",
  "Transfer": "تحويل",
};
const st = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? SYNC_AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const KIND_NAME: Record<SyncKind, string> = { receipts: "Goods receipts", sales: "Counter sales", moves: "Site moves", rep: "Rep Mode", punches: "Attendance punches", collections: "Van collections", counts: "Item counts" };

interface MoveLine { id: number; productCode?: string; productName?: string; quantity: number; movementId?: number | null; error?: string | null }
interface Move { id: number; moveNumber: string; kind: string; costCode?: string | null; madeAt: string; madeBy?: string; reviewNote?: string | null; lines: MoveLine[] }
interface DeviceRow { id: number; userName?: string; userId: string; deviceName?: string; lastSeenAt: string; waiting: number; refused: number; late: boolean }

// The server keeps UTC without a zone
const utc = (at: string) => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(at) ? at : `${at}Z`);

const packName = (name: string): string => {
  if (name === "receive") return st("Receive Goods");
  if (name === "site-moves") return st("Site Store");
  if (name.startsWith("pos:")) return st("Till {id}", { id: name.slice(4) });
  if (name.startsWith("van:")) return st("Van Collect");
  if (name.startsWith("cycle-count:")) return st("Cycle Counts");
  return st("Stock Count");
};
const packPage = (name: string) => (name === "receive" ? "/purchase-service/receive" : name === "site-moves" ? "/site-moves" : name.startsWith("van:") ? "/van-collect"
  : name.startsWith("pos:") ? "/sales-pos" : name.startsWith("cycle-count:") ? "/cycle-counts" : "/stock-count");

/**
 * Sync (backlog 10.15 LEAD-13 step 2): everything this device keeps to send, of every kind, with why something was
 * refused; what is downloaded for offline and how old it is; site moves a supervisor has to look at; and, for
 * administrators, every device that worked offline and when it was last in reach.
 */
export default function SyncPage() {
  const { access, user } = useContext(AuthContext);
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const userId = String(user?.userId || user?.id || "");
  const owner = tenant && userId ? offlineOwner(tenant, userId) : null;
  const items = useSyncItems(owner, tenant, userId);
  const { offline } = usePwa();
  const [packs, setPacks] = useState<PackInfo[]>([]);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(owner ? lastSentAt(owner) : null);
  const checker = hasPermission(access, "INVENTORY:APPROVE");
  const admin = hasPermission(access, "USERS:ADMIN");

  useEffect(() => {
    if (owner) void packsOf(owner).then(setPacks);
  }, [owner, items.length]);

  const sendNow = async () => {
    if (!owner) return;
    setSending(true);
    setResult(null);
    try {
      const sent = await sendEverything(owner);
      setResult(st("{count} sent.", { count: sent }));
      setSentAt(lastSentAt(owner));
      await reportDevice(owner, items, packs.length > 0);
    } finally {
      setSending(false);
    }
  };

  const groups = (Object.keys(KIND_NAME) as SyncKind[]).map((kind) => [kind, items.filter((i) => i.kind === kind)] as const).filter(([, list]) => list.length);

  return (
    <>
      <PageMeta title={st("Sync")} description="What this device keeps to send, what is downloaded for offline, and devices out of reach" />
      <PageBreadcrumb pageTitle={st("Sync")} actions={(
        <button type="button" className={PRIMARY_BUTTON} disabled={sending || offline || !owner} onClick={() => void sendNow()}>
          <Send className="h-4 w-4" /> {sending ? st("Sending…") : st("Send now")}
        </button>
      )} />
      <div className={`${PAGE_BODY} space-y-4`}>
        {offline && <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{st("You're offline. What waits is kept here and sent when the connection is back.")}</div>}

        <section className={`${CARD} p-4`} aria-label={st("On this device")}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={CARD_TITLE}>{st("On this device")}</h2>
            <p className="text-xs text-slate-500">{result ? `${result} ` : ""}{sentAt ? st("Last sent {when}.", { when: formatDateTime(new Date(sentAt)) }) : ""}</p>
          </div>
          {groups.length === 0 ? <p className="text-sm text-slate-500">{st("Nothing waits to be sent on this device.")}</p> : (
            <div className="space-y-4">
              {groups.map(([kind, list]) => (
                <div key={kind}>
                  <h3 className="mb-1 text-sm font-semibold">{st(KIND_NAME[kind])} <span className="font-normal text-slate-500">· {list.length}</span>
                    <Link to={SYNC_PAGES[kind]} className="ms-2 text-xs font-medium text-cyan-700 hover:underline">{st("Open")}</Link></h3>
                  <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                    {list.map((item) => <ItemRow key={item.reference} item={item} owner={owner!} />)}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`${CARD} p-4`} aria-label={st("Downloaded for offline")}>
          <h2 className={`${CARD_TITLE} mb-3`}>{st("Downloaded for offline")}</h2>
          {packs.length === 0 ? <p className="text-sm text-slate-500">{st("Nothing is downloaded for offline on this device.")}</p> : (
            <ul className="divide-y divide-slate-100 dark:divide-gray-800">
              {packs.map((p) => {
                const old = Date.now() - p.at > OLD_PACK_DAYS * 24 * 60 * 60 * 1000;
                return (
                  <li key={p.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span><Link to={packPage(p.name)} className="font-medium text-cyan-700 hover:underline">{packName(p.name)}</Link>
                      <span className="ms-2 text-slate-500">{st("Downloaded {when}", { when: formatDateTime(new Date(p.at)) })}</span></span>
                    {old && <span className="text-xs text-amber-700">{st("Older than 3 days: download it again on its page before you rely on it.")}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {checker && <MovesToCheck />}
        {admin && <Devices />}
      </div>
    </>
  );
}

function ItemRow({ item, owner }: { item: SyncItem; owner: string }) {
  const title = item.kind === "rep" ? t(item.title) : item.title;
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm" data-sync={item.kind}>
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {item.at > 0 && <p className="text-xs text-slate-500">{formatDateTime(new Date(item.at))}</p>}
        {item.refused ? <p className="mt-1 text-xs text-rose-700">{st("Refused")}: {item.refused}</p>
          : item.kind === "rep" ? <p className="mt-1 text-xs text-amber-700">{st("Open Rep Mode to settle it")}</p>
            : <p className="mt-1 text-xs text-amber-700">{item.tries > 0 ? st("Unsure: sent, no answer yet. Sent again by itself, never saved twice.") : st("Waiting for a connection")}</p>}
      </div>
      {item.refused && (
        <div className="flex gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={() => void retryItem(owner, item)}>{st("Send again")}</button>
          <Link to={SYNC_PAGES[item.kind]} className={SECONDARY_BUTTON}>{st("Open")}</Link>
        </div>
      )}
    </li>
  );
}

function MovesToCheck() {
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(async () => {
    try {
      setMoves((await axios.get<Move[]>("/v1/api/inventory/site-moves/to-check")).data);
      setProblem(null);
    } catch (error) {
      setProblem(errorText(error, st("It couldn't be loaded.")));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const act = async (move: Move, how: "retry" | "checked") => {
    setBusy(move.id);
    try {
      if (how === "retry") await axios.post(`/v1/api/inventory/site-moves/${move.id}/retry`, {});
      else await axios.post(`/v1/api/inventory/site-moves/${move.id}/checked`, { note: notes[move.id] ?? "" });
      await load();
    } catch (error) {
      setProblem(errorText(error, st("It couldn't be loaded.")));
    } finally {
      setBusy(null);
    }
  };
  const kindName = (kind: string) => st(kind === "ISSUE" ? "Issue to project" : kind === "RETURN" ? "Return from site" : "Transfer");
  return (
    <section className={`${CARD} p-4`} aria-label={st("Site moves to check")}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className={CARD_TITLE}>{st("Site moves to check")}</h2>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => void load()} aria-label={t("Refresh")}><RefreshCw className="h-4 w-4" /></button>
      </div>
      {problem && <p className="mb-2 text-sm text-rose-700">{problem}</p>}
      {moves && moves.length === 0 && <p className="text-sm text-slate-500">{st("Nothing to check.")}</p>}
      <ul className="space-y-3">
        {(moves ?? []).map((m) => (
          <li key={m.id} className="rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-move={m.moveNumber}>
            <p className="text-sm font-semibold">{m.moveNumber} · {kindName(m.kind)}{m.costCode ? ` · ${m.costCode}` : ""}</p>
            <p className="text-xs text-slate-500">{formatDateTime(new Date(m.madeAt))}{m.madeBy ? ` · ${m.madeBy}` : ""}{m.reviewNote ? ` · ${m.reviewNote}` : ""}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {m.lines.filter((l) => l.movementId == null).map((l) => (
                <li key={l.id}>{l.productName ?? l.productCode} × {l.quantity} <span className="text-xs text-rose-700">{st("Not moved: {why}", { why: l.error ?? "" })}</span></li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy === m.id} onClick={() => void act(m, "retry")}>{st("Send again")}</button>
              <input className={`${INPUT} max-w-xs`} placeholder={st("What was done about it")} aria-label={st("What was done about it")}
                value={notes[m.id] ?? ""} onChange={(e) => setNotes((all) => ({ ...all, [m.id]: e.target.value }))} />
              <button type="button" className={SECONDARY_BUTTON} disabled={busy === m.id || !(notes[m.id] ?? "").trim()} onClick={() => void act(m, "checked")}>{st("Put aside")}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Devices() {
  const [rows, setRows] = useState<DeviceRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    axios.get<DeviceRow[]>("/v1/api/user/devices").then((r) => setRows(r.data)).catch((error) => setProblem(errorText(error, st("It couldn't be loaded."))));
  }, []);
  return (
    <section className={`${CARD} p-4`} aria-label={st("Devices")}>
      <h2 className={`${CARD_TITLE} mb-3`}>{st("Devices")}</h2>
      {problem && <p className="mb-2 text-sm text-rose-700">{problem}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-slate-500">{st("No device has worked offline in the last 30 days.")}</p>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead><tr><th className={TH}>{st("Person")}</th><th className={TH}>{st("Device")}</th><th className={TH}>{st("Last in reach")}</th>
              <th className={TH}>{st("Waiting")}</th><th className={TH}>{st("Refused")}</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className={TD}>{d.userName || d.userId}</td>
                  <td className={TD}>{d.deviceName || "—"}</td>
                  <td className={TD}>{formatDateTime(utc(d.lastSeenAt))}
                    {d.late && <span className="ms-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">{st("Not in reach for a day")}</span>}</td>
                  <td className={TD}>{d.waiting}</td>
                  <td className={TD}>{d.refused}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
