import { t } from "../../i18n/i18n";
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import SignIn from '../AuthPages/SignIn';
import PageLoading from '../../components/common/PageLoading';
import PageMeta from '../../components/common/PageMeta';
import { saveReturnPath } from '../../utils/sessionRecovery';
import { ATTENDANCE_API, apiError } from './attendanceApi';
import { APPROVAL_CONFIG, ApprovalKind } from './approvalDeskConfig';

/**
 * Opened from the Approve / Reject buttons of an approval email: /approval-action?type=LEAVE&id=12&do=approve.
 * Signed out → sign in, then straight back here. Signed in → Approve is done at once (only when the request still
 * waits and is the user's to decide); Reject asks for the reason first. The decision goes through the request's own
 * approve / reject call, so every rule of the approval pages applies. Full screen: it is mostly opened on a phone.
 */
const KIND_OF: Record<string, ApprovalKind> = {
  LEAVE: 'leave',
  ATTENDANCE: 'request',
  REGULARIZATION: 'regularization',
  COMP_OFF: 'compoff',
  LEAVE_CANCEL: 'leavecancel',
  ATTENDANCE_CANCEL: 'requestcancel',
  COMP_OFF_CANCEL: 'compoffcancel',
};

interface View {
  type: string;
  id: number;
  title: string;
  employeeName: string;
  status: string;
  pending: boolean;
  canDecide: boolean;
  cannotDecideReason?: string | null;
  facts: Record<string, string>;
  decidedBy?: string | null;
  decidedAt?: string | null;
  remarks?: string | null;
  viewLink: string;
  /** On-duty / WFH: each day, so some can be decided now and the rest later. */
  lines?: Line[];
}

interface Line {
  id: number;
  label: string;
  status: string;
  pending: boolean;
}

// days: how many days of an on-duty / WFH request were decided (when only some were chosen)
type Outcome = { kind: 'done'; action: 'approve' | 'reject'; days?: number } | { kind: 'error'; message: string } | null;

// More than one day still waiting, or some already decided: the approver picks which days (Approve in the email doesn't
// decide them all at once, and the last day can still be rejected)
const choosesDays = (view: View | null) => {
  const waiting = (view?.lines ?? []).filter((l) => l.pending).length;
  return waiting > 1 || (waiting === 1 && view?.status === 'PARTLY_DECIDED');
};

// The status badge, in words
const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Withdrawn',
  PARTLY_DECIDED: 'Partly decided',
};

// Whole phrases, so each language can word them its own way
const ALREADY: Record<string, string> = {
  APPROVED: 'Already approved',
  REJECTED: 'Already rejected',
  CANCELLED: 'Already withdrawn',
  PARTLY_DECIDED: 'Already partly decided',
};

const when = (iso?: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

const ApprovalActionPage: React.FC = () => {
  const { isLoggedIn, loading: authLoading } = useContext(AuthContext);
  const [params] = useSearchParams();

  // Come back here after signing in (password or SSO)
  useEffect(() => {
    if (!authLoading && !isLoggedIn) saveReturnPath();
  }, [authLoading, isLoggedIn]);

  if (authLoading) return <PageLoading />;
  if (!isLoggedIn) return <SignIn />;
  // A fresh page for each link (another email's button opened in the same tab)
  return <ApprovalAction key={params.toString()} />;
};

const ApprovalAction: React.FC = () => {
  const [params] = useSearchParams();
  const type = (params.get('type') || '').toUpperCase();
  const id = Number(params.get('id')) || 0;
  const wanted = params.get('do') === 'reject' ? 'reject' : params.get('do') === 'approve' ? 'approve' : null;
  const kind = KIND_OF[type];

  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  const [remarks, setRemarks] = useState('');
  // The days ticked (on-duty / WFH): every waiting day to start with
  const [chosen, setChosen] = useState<number[]>([]);
  // Approve runs once per page open, whatever re-renders happen
  const autoApproved = useRef(false);

  const load = useCallback(async () => {
    if (!kind || !id) {
      setLoadError(t('This link is incomplete. Open the request from MyTrade instead.'));
      return null;
    }
    try {
      const { data } = await axios.get<View>(`${ATTENDANCE_API}/approval-actions/${type}/${id}`, { quiet: true } as object);
      setView(data);
      setChosen((data.lines ?? []).filter((l) => l.pending).map((l) => l.id));
      setLoadError(null);
      return data;
    } catch (err: unknown) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      setLoadError(status === 404
        ? t("This request wasn't found in the company you're signed in to. Sign in with the right account, or open it from MyTrade.")
        : status === 403
          ? t("You don't have access to approve requests.")
          : apiError(err, t('Could not load the request.')));
      return null;
    }
  }, [kind, type, id]);

  // days: only these days of an on-duty / WFH request; otherwise the whole request
  const decide = useCallback(async (action: 'approve' | 'reject', text: string, days?: number[]) => {
    if (!kind) return;
    const config = APPROVAL_CONFIG[kind];
    setBusy(true);
    try {
      const body = days ? { remarks: text || null, approveAll: false, detailIds: days } : config.body(action, text);
      await axios.put(config.act(id, action), body, { quiet: true } as object);
      setOutcome({ kind: 'done', action, days: days?.length });
    } catch (err) {
      setOutcome({ kind: 'error', message: apiError(err, action === 'approve' ? t('Could not approve the request.') : t('Could not reject the request.')) });
    } finally {
      setBusy(false);
      await load();
    }
  }, [kind, id, load]);

  useEffect(() => {
    load().then((data) => {
      if (data && wanted === 'approve' && data.pending && data.canDecide && !choosesDays(data) && !autoApproved.current) {
        autoApproved.current = true;
        decide('approve', '');
      }
    });
    // Only when the link changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, id]);

  const submitReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarks.trim()) return;
    decide('reject', remarks.trim());
  };

  const submitDays = (action: 'approve' | 'reject') => {
    if (chosen.length === 0 || (action === 'reject' && !remarks.trim())) return;
    decide(action, remarks.trim(), chosen);
  };

  const card = 'w-full max-w-md bg-white dark:bg-[#191919] rounded-2xl shadow-xl border border-gray-100 dark:border-transparent p-5 space-y-4 text-slate-900 dark:text-white';

  let body: React.ReactNode;
  if (loadError) {
    body = (
      <Message icon={<ShieldAlert className="w-6 h-6 text-amber-500" />} title={t('Request not available')} text={loadError} />
    );
  } else if (!view || (busy && !outcome)) {
    body = <p className="text-sm text-slate-500 dark:text-gray-400 py-6 text-center">{busy ? t('Approving…') : t('Loading the request…')}</p>;
  } else {
    const done = outcome?.kind === 'done';
    const picking = choosesDays(view);
    // Days picked: the heading counts them (the request may hold days decided either way)
    const someDays = done && outcome.days != null && view.pending;
    const header = done && outcome.days != null
      ? <Message icon={outcome.action === 'approve' ? <CheckCircle2 className="w-6 h-6 text-emerald-600" /> : <XCircle className="w-6 h-6 text-rose-600" />}
          title={t(outcome.action === 'approve' ? '{count} day(s) approved' : '{count} day(s) rejected', { count: outcome.days ?? 0 })}
          text={view.pending
            ? t('{name} has been told. The other days still wait for a decision.', { name: view.employeeName })
            : t('{name} has been told.', { name: view.employeeName })} />
      : done
      ? outcome.action === 'approve'
        ? <Message icon={<CheckCircle2 className="w-6 h-6 text-emerald-600" />} title={t('{title} approved', { title: t(view.title) })} text={t('{name} has been told.', { name: view.employeeName })} />
        : <Message icon={<XCircle className="w-6 h-6 text-rose-600" />} title={t('{title} rejected', { title: t(view.title) })} text={t('{name} has been told.', { name: view.employeeName })} />
      : outcome?.kind === 'error'
        ? <Message icon={<ShieldAlert className="w-6 h-6 text-rose-600" />} title={t('Not done')} text={outcome.message} />
        : !view.pending
          ? <Message icon={<Clock className="w-6 h-6 text-slate-500" />}
              title={t(ALREADY[view.status] || 'Already decided')}
              text={[view.decidedBy && t('by {name}', { name: view.decidedBy }), view.decidedAt && t('on {date}', { date: when(view.decidedAt) })].filter(Boolean).join(' ') || t('Nothing is left to decide.')} />
          : !view.canDecide
            ? <Message icon={<ShieldAlert className="w-6 h-6 text-amber-500" />} title={t("This request isn't yours to decide")} text={view.cannotDecideReason || ''} />
            : null;

    body = (
      <>
        {header}
        <div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">{t(view.title)}</h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border border-slate-200 dark:border-[#303030] text-slate-600 dark:text-gray-300">
              {t(STATUS_LABEL[view.status] || view.status.replace(/_/g, ' '))}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-xs bg-slate-50 dark:bg-[#222222] rounded-xl p-3 border border-slate-200/80 dark:border-[#303030]">
            {Object.entries(view.facts || {})
              // The days are listed below, one by one
              .filter(([name]) => !(view.lines?.length && /^(Request( \d+)?|More)$/.test(name)))
              .map(([name, value]) => (
              <React.Fragment key={name}>
                <dt className="text-slate-500 dark:text-gray-400 font-semibold">{t(name)}</dt>
                <dd className="break-words">{value}</dd>
              </React.Fragment>
            ))}
            {!view.pending && view.remarks && (
              <>
                <dt className="text-slate-500 dark:text-gray-400 font-semibold">{t('Remarks')}</dt>
                <dd className="break-words">“{view.remarks}”</dd>
              </>
            )}
          </dl>
        </div>

        {(view.lines?.length ?? 0) > 0 && (
          <ul className="space-y-1.5 text-xs" aria-label={t('Days')}>
            {view.lines!.map((line) => (
              <li key={line.id} className="flex items-start gap-2 rounded-lg border border-slate-200/80 dark:border-[#303030] px-3 py-2">
                {line.pending && picking && view.canDecide ? (
                  <input type="checkbox" className="mt-0.5 rounded text-cyan-600" checked={chosen.includes(line.id)} aria-label={line.label}
                    onChange={(e) => setChosen((c) => e.target.checked ? [...c, line.id] : c.filter((x) => x !== line.id))} />
                ) : null}
                <span className="flex-1 break-words">{line.label}</span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-gray-400 whitespace-nowrap">
                  {t(STATUS_LABEL[line.status] || line.status)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {view.pending && view.canDecide && picking && (
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
              {t('Remarks (required to reject)')}
              <textarea rows={2} value={remarks} maxLength={1000} autoFocus={wanted === 'reject'}
                onChange={(e) => setRemarks(e.target.value)} placeholder={t('Tell the employee why')}
                className="mt-1 w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs text-gray-800 dark:text-white focus:ring-1 focus:ring-cyan-500 outline-none resize-none" />
            </label>
            <div className="flex items-center justify-end gap-2">
              <button type="button" disabled={busy || chosen.length === 0 || !remarks.trim()} onClick={() => submitDays('reject')}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                {t('Reject selected ({count})', { count: chosen.length })}
              </button>
              <button type="button" disabled={busy || chosen.length === 0} onClick={() => submitDays('approve')}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                {t('Approve selected ({count})', { count: chosen.length })}
              </button>
            </div>
          </div>
        )}

        {view.pending && view.canDecide && !picking && (!done || someDays) && (
          wanted === 'reject' || outcome?.kind === 'error' ? (
            <form onSubmit={submitReject} className="space-y-3">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                {t('Reason for rejecting *')}
                <textarea rows={3} value={remarks} maxLength={1000} required autoFocus={wanted === 'reject'}
                  onChange={(e) => setRemarks(e.target.value)} placeholder={t('Tell the employee why')}
                  className="mt-1 w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs text-gray-800 dark:text-white focus:ring-1 focus:ring-cyan-500 outline-none resize-none" />
              </label>
              <div className="flex items-center justify-end gap-2">
                <button type="button" disabled={busy} onClick={() => decide('approve', remarks.trim())}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-emerald-700 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer">
                  {wanted === 'reject' ? t('Approve instead') : t('Try approving again')}
                </button>
                <button type="submit" disabled={busy || !remarks.trim()}
                  className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                  {busy ? t('Rejecting…') : t('Reject')}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => decide('approve', '')}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
                {t('Approve')}
              </button>
            </div>
          )
        )}

        <div className="pt-3 border-t border-gray-100 dark:border-[#2a2a2a] flex items-center justify-between text-xs">
          <Link to={view.viewLink} className="font-semibold text-cyan-700 dark:text-cyan-400 hover:underline">{t('Open in approvals')}</Link>
          <Link to="/" className="text-slate-500 dark:text-gray-400 hover:underline">{t('Go to MyTrade')}</Link>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen flex items-start sm:items-center justify-center p-4 bg-slate-100 dark:bg-[#111111]">
      <PageMeta title={t('Approval')} description="Approve or reject a request from an approval email" />
      <div className={card}>{body}</div>
    </div>
  );
};

const Message: React.FC<{ icon: React.ReactNode; title: string; text: string }> = ({ icon, title, text }) => (
  <div className="flex items-start gap-3" role="status">
    <div className="shrink-0 mt-0.5">{icon}</div>
    <div>
      <p className="text-sm font-bold">{title}</p>
      {text && <p className="text-xs text-slate-600 dark:text-gray-300 mt-0.5">{text}</p>}
    </div>
  </div>
);

export default ApprovalActionPage;
