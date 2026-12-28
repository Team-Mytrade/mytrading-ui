import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios, { AxiosRequestConfig } from "axios";
import { AlertTriangle, ArrowLeft, ChevronDown, Phone, Printer } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import { canAccessPath } from "../../access/access";
import { formatDate, formatDateTime, formatMoney, formatTime } from "../../company/format";
import { NothingAtAll } from "../../consent/ContactConsent";
import { addressesOf, canSeeConsent, useBlocked } from "../../consent/consentApi";
import { AuthContext } from "../../context/AuthContext";
import { t } from "../../i18n/i18n";
import { phoneDigits } from "../Sales/rep/repApi";
import { Brief, BriefKind, BriefMoney, days, orderLeft, pointText, quantity } from "./briefText";
import { COMMUNICATION_TYPE_OPTIONS, CONTACT_ROLE_OPTIONS, CUSTOMER_TYPE_OPTIONS, DEAL_STAGE_LABELS, LEAD_STATUS_LABELS, apiError } from "./crmShared";
import { HealthPill } from "./healthShared";

// The meeting brief (smart check crm.meeting-brief): one page before a call or visit to a customer, lead or deal, and what
// to talk about. Read when it is opened, with the reader's own rights; it changes nothing.

const SMALL = "text-xs text-slate-500 dark:text-gray-400";
const LATE = "text-xs font-semibold text-rose-600 dark:text-rose-400";
const LINK = "font-semibold text-cyan-700 hover:underline dark:text-cyan-400";
const MISSING: Record<string, string> = { ORDERS: "Orders couldn't be read just now.", QUOTES: "Quotations and usual items couldn't be read just now.",
  MONEY: "What they owe couldn't be read just now.", HEALTH: "How they buy couldn't be read just now." };

const nameIn = (options: { id: string; name: string }[], id?: string | null) => (id ? t(options.find((o) => o.id === id)?.name ?? id) : "");

/** On paper everything is open and in black and white. */
const OnPaper = createContext(false);

/** fold: on a phone only the title and how many there are, until it is tapped. */
function Section({ title, total, shown, count, fold = true, children }: { title: string; total?: number; shown?: number; count?: number; fold?: boolean; children: ReactNode }) {
  const paper = useContext(OnPaper);
  const [open, setOpen] = useState(false);
  const folds = fold && !paper;
  const many = count ?? total;
  const hidden = folds && !open ? "hidden md:block" : "";
  return (
    <section data-brief-section={title} className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <h2 className={`text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400 ${folds ? "hidden md:block" : ""}`}>{t(title)}</h2>
      {folds && (
        <button type="button" data-brief-fold aria-expanded={open} onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between text-start text-sm font-semibold text-slate-700 dark:text-gray-200 md:hidden">
          <span>{t(title)}{many ? ` · ${many}` : ""}</span><ChevronDown className={`h-5 w-5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
      <div className={hidden}>
        <ul className="mt-1 divide-y divide-slate-100 text-sm text-slate-800 dark:divide-gray-800 dark:text-gray-100">{children}</ul>
        {total != null && shown != null && total > shown && <p className={`mt-1 ${SMALL}`}>{t("And {n} more.", { n: String(total - shown) })}</p>}
      </div>
    </section>
  );
}

// The page's copy for the printer sits outside the app's frame; nothing else of the screen is printed
const PRINT_CSS = `@media print {
  @page { size: A4; margin: 12mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body > *:not([data-brief-print]) { display: none !important; }
  [data-brief-print] { display: block !important; }
  [data-brief-print], [data-brief-print] * { color: #000 !important; background: transparent !important; border-color: #999 !important; box-shadow: none !important; }
}`;

const Fresh = () => <span data-brief-new className="ms-2 rounded-full bg-cyan-100 px-1.5 py-0.5 text-[11px] font-semibold text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200">{t("New")}</span>;

function Money({ m }: { m: BriefMoney }) {
  const money = (v: number | null | undefined, currency?: string | null) => <bdi>{formatMoney(v, currency || undefined)}</bdi>;
  return (
    <Section title="Money" count={m.lateInvoices}>
      <li className="py-2">
        {m.lateInvoices > 0
          ? <span className="font-medium text-rose-700 dark:text-rose-300">{t("Late invoices: {n}. The oldest is {days} late.", { n: String(m.lateInvoices), days: days(m.days) })}</span>
          : t("No late invoices.")}
        {m.overdue != null && m.overdue > 0 && <span className="block">{t("Late amount")}: {money(m.overdue, m.currency)}</span>}
        {m.outstanding != null && <span className={`block ${SMALL}`}>{t("Owes in all")}: {money(m.outstanding, m.currency)}{m.limit != null && m.limit > 0 && <> · {t("Credit limit")}: {money(m.limit, m.currency)}</>}</span>}
      </li>
      {(m.invoices ?? []).map((i) => (
        <li key={i.id} className="flex items-baseline justify-between gap-3 py-2">
          <span><bdi>{i.number}</bdi>{i.fresh && <Fresh />}<span className={`block ${LATE}`}>{t("{days} late", { days: days(i.daysLate) })}</span></span>{money(i.balance, i.currency)}
        </li>
      ))}
      {(m.cheques ?? []).map((c, i) => (
        <li key={`c${i}`} className="flex items-baseline justify-between gap-3 py-2">
          <span>{t("Cheque in hand")} <bdi>{c.number}</bdi><span className={`block ${SMALL}`}>{[formatDate(c.date, ""), c.bank].filter(Boolean).join(" · ")}</span></span>{money(c.amount, c.currency)}
        </li>
      ))}
      {m.promise && <li className="py-2">{t("Last promise to pay: {date}", { date: formatDate(m.promise.day) })}{m.promise.amount != null && <> · {money(m.promise.amount, m.currency)}</>}</li>}
    </Section>
  );
}

export default function BriefPage() {
  const { kind, id } = useParams<{ kind: BriefKind; id: string }>();
  const { access, user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [b, setB] = useState<Brief | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let live = true;
    setB(null);
    setError(null);
    axios.get<Brief>(`/v1/api/crm/brief/${kind}/${id}`, { quiet: true } as AxiosRequestConfig)
      .then((res) => live && setB(res.data)).catch((err) => live && setError(apiError(err, "The brief couldn't be read")));
    return () => { live = false; };
  }, [kind, id, turn]);

  const phones = useMemo(() => addressesOf([], [b?.who.lead?.phone, ...(b?.contacts ?? []).map((c) => c.phone)]), [b]);
  const nothing = useBlocked(phones, canSeeConsent(access));
  const back = useCallback(() => {
    // Opened in its own tab (from a deal's form) there is no page to go back to
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(kind === "deals" ? `/opportunities?editId=${id}` : `/crm-view/${kind}/${id}`);
  }, [navigate, kind, id]);

  const record = (path: string, text: string) => (canAccessPath(access, path.split("?")[0])
    ? <Link to={path} className={LINK}><bdi>{text}</bdi></Link> : <bdi className="font-semibold">{text}</bdi>);
  const call = (phone: string | null | undefined, paper: boolean) => {
    const digits = phoneDigits(phone);
    if (!digits) return null;
    if (paper) return <bdi className="shrink-0 text-sm" dir="ltr">{phone}</bdi>;
    if (nothing("CALL", phone)) return <NothingAtAll calls />;
    return (
      <a href={`tel:${digits}`} data-call className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700"
        aria-label={t("Call {name}", { name: phone ?? "" })}><Phone className="h-3.5 w-3.5" />{t("Call")}</a>
    );
  };

  const lead = b?.who.lead;
  const about = !b ? [] : lead
    ? [lead.company, lead.jobTitle, lead.city, lead.source && t("Source: {source}", { source: t(lead.source) }), lead.status && t(LEAD_STATUS_LABELS[lead.status] ?? lead.status),
      lead.grade && t("Grade {grade}", { grade: lead.grade })]
    : [nameIn(CUSTOMER_TYPE_OPTIONS, b.who.type), b.who.firstPurchase && t("First bought {date}", { date: formatDate(b.who.firstPurchase) }),
      b.who.daysSince != null && (b.who.daysSince === 0 ? t("Last bought today") : t("Last bought {days} ago", { days: days(b.who.daysSince) }))];
  const page = b ? `/crm-view/${b.who.kind}/${b.who.id}` : "";
  const missing = (part: string) => b?.missing.includes(part) && <p data-brief-missing={part} className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-gray-700 dark:text-gray-400">{t(MISSING[part])}</p>;

  const sheet = (paper: boolean) => (
    <OnPaper.Provider value={paper}>
      <div className={paper ? "space-y-3" : "mx-auto max-w-4xl space-y-4 p-4"} data-brief={paper ? "paper" : "screen"}>
        <div className="flex items-start gap-3">
          {!paper && <button type="button" onClick={back} aria-label={t("Back")} className="mt-0.5 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800"><ArrowLeft className="h-5 w-5 rtl:rotate-180" /></button>}
          <div className="min-w-0 flex-1">
            {b && <p className={SMALL}>{t("Meeting brief")} · {formatDate(b.readAt)}</p>}
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900 dark:text-white">
              {b ? <Link to={page} className="hover:underline"><bdi>{b.who.name || t(b.who.kind === "leads" ? "Lead" : "Customer")}</bdi></Link> : t("Meeting brief")}
              {b?.who.health && <HealthPill status={b.who.health} />}
            </h1>
            {about.some(Boolean) && <p className="text-sm text-slate-600 dark:text-gray-300">{about.filter(Boolean).join(" · ")}</p>}
            {b?.missing.includes("HEALTH") && <p data-brief-missing="HEALTH" className={SMALL}>{t(MISSING.HEALTH)}</p>}
            {lead?.interest && <p className="text-sm text-slate-600 dark:text-gray-300">{t("Interested in: {interest}", { interest: lead.interest })}</p>}
            {lead?.value != null && <p className="text-sm text-slate-600 dark:text-gray-300">{t("Expected value")}: <bdi>{formatMoney(lead.value, lead.currency || undefined)}</bdi></p>}
          </div>
          {call(lead?.phone, paper)}
          {b && !paper && (
            <button type="button" data-brief-print-button onClick={() => window.print()}
              className="hidden h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 md:inline-flex">
              <Printer className="h-3.5 w-3.5" />{t("Print")}
            </button>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            {t(error)} <button type="button" onClick={() => setTurn((x) => x + 1)} className="font-semibold underline">{t("Try again")}</button>
          </div>
        )}
        {!b && !error && <p role="status" className="py-10 text-center text-sm text-slate-500">{t("Loading...")}</p>}

        {b && (
          <>
            {b.contacts.length > 0 && (
              <ul className="space-y-2" data-brief-contacts>
                {b.contacts.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 text-sm text-slate-800 dark:text-gray-100">
                    <span><bdi className="font-medium">{c.name}</bdi>
                      <span className={SMALL}> {[c.jobTitle, nameIn(CONTACT_ROLE_OPTIONS, c.role), c.main && t("Main contact")].filter(Boolean).join(" · ")}</span></span>
                    {call(c.phone, paper)}
                  </li>
                ))}
              </ul>
            )}

            {b.warning && (
              <p data-brief-warning className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t("Before you promise anything:")} {[b.warning.overLimit && t("They are over their credit limit."),
                  b.warning.invoices > 0 && t("Late invoices: {n}. The oldest is {days} late.", { n: String(b.warning.invoices), days: days(b.warning.days) })].filter(Boolean).join(" ")}</span>
              </p>
            )}

            <section data-brief-points className="rounded-xl border border-cyan-200 bg-cyan-50/60 p-4 dark:border-cyan-900 dark:bg-cyan-950/20">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-300">{t("What to talk about")}</h2>
              <ol className="mt-2 space-y-2.5">
                {b.points.map((point, i) => {
                  const { title, reason } = pointText(point);
                  return (
                    <li key={point.code} data-brief-point={point.code} className="flex gap-3">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cyan-600 text-xs font-semibold text-white">{i + 1}</span>
                      <span className="min-w-0"><span className="block text-sm font-semibold text-slate-900 dark:text-white">{title}</span>
                        <span className="block text-sm text-slate-600 dark:text-gray-300">{reason}</span></span>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className={paper ? "grid grid-cols-2 items-start gap-3" : "grid items-start gap-4 md:grid-cols-2"}>
              {b.talks.length > 0 && (
                <Section title="Last contact" fold={false}>
                  {b.talks.map((c, i) => (
                    <li key={i} className="py-2"><span className={SMALL}>{[formatDate(c.day), c.type === "VISIT" ? t("Visit") : nameIn(COMMUNICATION_TYPE_OPTIONS, c.type), c.by].filter(Boolean).join(" · ")}</span>
                      <span className="block" dir="auto">{c.text}</span></li>
                  ))}
                </Section>
              )}
              {b.tasks.total > 0 && (
                <Section title="Still to do" total={b.tasks.total} shown={b.tasks.rows.length}>
                  {b.tasks.rows.map((x) => (
                    <li key={x.id} className="py-2">{record(`/activities?openId=${x.id}`, x.title)}
                      {x.due && <span className={`block ${x.late ? LATE : SMALL}`}>{t(x.late ? "Was due {date}" : "Due {date}", { date: formatDateTime(x.due) })}</span>}</li>
                  ))}
                </Section>
              )}
              {missing("ORDERS")}
              {b.orders && b.orders.total > 0 && (
                <Section title={b.orders.rows[0].open ? "Orders" : "Last order"} total={b.orders.total} shown={b.orders.rows.length}>
                  {b.orders.rows.map((o) => (
                    <li key={o.id} className="py-2">
                      <span className="flex items-baseline justify-between gap-3"><span>{record(`/sales-orders?order=${o.id}`, o.number)}{o.fresh && <Fresh />}</span>
                        <bdi>{formatMoney(o.total, o.currency || undefined)}</bdi></span>
                      <span className={`block ${o.late ? LATE : SMALL}`}>{o.open
                        ? o.expectedOn ? t(o.late ? "Late, expected {date}" : "Expected {date}", { date: formatDate(o.expectedOn) }) : t("Ordered {date}", { date: formatDate(o.orderedOn) })
                        : t("Ordered {date}", { date: formatDate(o.orderedOn) })}</span>
                      {o.open && orderLeft(o) && <span className={`block ${SMALL}`}>{[o.product, orderLeft(o)].filter(Boolean).join(": ")}</span>}
                    </li>
                  ))}
                </Section>
              )}
              {missing("QUOTES")}
              {b.quotes && b.quotes.total > 0 && (
                <Section title="Quotations without an answer" total={b.quotes.total} shown={b.quotes.rows.length}>
                  {b.quotes.rows.map((q) => (
                    <li key={q.id} className="py-2">
                      <span className="flex items-baseline justify-between gap-3"><span>{record(`/quotations?approval=${q.id}`, q.number)}{q.fresh && <Fresh />}</span>
                        <bdi>{formatMoney(q.total, q.currency || undefined)}</bdi></span>
                      <span className={`block ${SMALL}`}>{[t("Sent {date}", { date: formatDate(q.sentOn) }), q.validUntil && t("Valid until {date}", { date: formatDate(q.validUntil) })].filter(Boolean).join(" · ")}</span>
                    </li>
                  ))}
                </Section>
              )}
              {missing("MONEY")}
              {b.money && (b.money.lateInvoices > 0 || b.money.outstanding != null || !!b.money.cheques?.length || b.money.promise) && <Money m={b.money} />}
              {b.tickets.total > 0 && (
                <Section title="Tickets" total={b.tickets.total} shown={b.tickets.rows.length}>
                  {b.tickets.rows.map((x) => (
                    <li key={x.id} className="py-2">{record(`/tickets?show=${x.id}`, x.number)}{x.fresh && <Fresh />}
                      <span className="block" dir="auto">{x.subject}</span>
                      <span className={`block ${x.waiting ? LATE : SMALL}`}>{[x.waiting && t("Waiting for our answer"), x.days === 0 ? t("Opened today") : t("Opened {days} ago", { days: days(x.days) })].filter(Boolean).join(" · ")}</span></li>
                  ))}
                </Section>
              )}
              {b.deals.total > 0 && (
                <Section title="Deals" total={b.deals.total} shown={b.deals.rows.length}>
                  {b.deals.rows.map((d) => (
                    <li key={d.id} className="py-2">
                      <span className="flex items-baseline justify-between gap-3"><span>{record(`/opportunities?editId=${d.id}`, d.name)}{d.fresh && <Fresh />}</span>
                        {d.value != null && <bdi>{formatMoney(d.value, d.currency || undefined)}</bdi>}</span>
                      <span className={`block ${SMALL}`}>{[d.focus && t("This deal"), d.stage && t(DEAL_STAGE_LABELS[d.stage] ?? d.stage), d.closes && t("Expected to close {date}", { date: formatDate(d.closes) })].filter(Boolean).join(" · ")}</span>
                    </li>
                  ))}
                </Section>
              )}
              {b.usual && b.usual.rows.length > 0 && (
                <Section title="Usually bought, due again" total={b.usual.total} shown={b.usual.rows.length}>
                  {b.usual.rows.map((u) => (
                    <li key={u.productId} className="py-2"><bdi>{u.name}</bdi>
                      <span className={`block ${SMALL}`}>{t("Usually {quantity} every {every}; the last time was {ago} ago", { quantity: quantity(u.quantity, u.unit), every: days(u.everyDays), ago: days(u.daysAgo) })}</span></li>
                  ))}
                </Section>
              )}
              {b.contracts.length > 0 && (
                <Section title="Maintenance contracts ending soon" count={b.contracts.length}>
                  {b.contracts.map((c) => (
                    <li key={c.id} className="py-2">{record("/amc-contracts", c.number)} <span dir="auto">{c.name}</span>
                      <span className={`block ${SMALL}`}>{t("Ends {date}", { date: formatDate(c.ends) })}</span></li>
                  ))}
                </Section>
              )}
              {b.notes.length > 0 && (
                <Section title="Notes" count={b.notes.length}>
                  {b.notes.map((n, i) => (
                    <li key={i} className="py-2"><span className={SMALL}>{[formatDate(n.day, ""), n.by].filter(Boolean).join(" · ")}</span><span className="block" dir="auto">{n.text}</span></li>
                  ))}
                </Section>
              )}
            </div>
            <p className={SMALL}>{t("Read at {time}.", { time: formatTime(b.readAt) })}{b.lastMet && ` ${t("New marks what came after the last call, meeting or visit.")}`}</p>
            {paper && <p className={SMALL}>{t("Printed by {name}", { name: user?.fullName || user?.username || "" })}</p>}
          </>
        )}
      </div>
    </OnPaper.Provider>
  );

  return (
    <>
      <PageMeta title="Meeting brief" description="What to know before a call or visit" />
      <style>{PRINT_CSS}</style>
      {sheet(false)}
      {b && createPortal(<div data-brief-print className="hidden" aria-hidden="true">{sheet(true)}</div>, document.body)}
    </>
  );
}
