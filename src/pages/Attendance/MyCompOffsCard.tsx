import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Gift, Plus } from 'lucide-react';
import { t } from '../../i18n/i18n';
import { ToasterService } from '../../Services/ToasterService';
import { todayIso } from '../../utils/localDate';
import { ATTENDANCE_API, apiError, formatDays } from './attendanceApi';
import { askText } from "../../Services/dialogs";

interface CompOffRequestRow {
  id: number;
  workedDate: string;
  dayKind: string;
  dayLabel?: string | null;
  daysRequested: number;
  daysApproved?: number | null;
  expiresOn?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  approverRemarks?: string | null;
  grantId?: number | null;
  cancellation?: { status?: string | null; remarks?: string | null } | null;
  cancellationAllowed?: boolean;
}

interface CompOffGrantRow {
  id: number;
  workedDate: string;
  days: number;
  expiresOn?: string | null;
  status: 'GRANTED' | 'LAPSED' | 'CANCELLED';
  lapsedDays?: number | null;
  grantedBy?: string | null;
  /** Still to take from this grant (leave uses the oldest grants first); 0 once taken. */
  leftDays?: number | null;
}

interface Item {
  key: string;
  workedDate: string;
  label: string;
  days: number;
  status: 'PENDING' | 'GRANTED' | 'TAKEN' | 'LAPSED' | 'REJECTED' | 'CANCELLED';
  /** Credited grants: what is still to take (less than days once part is used). */
  left?: number | null;
  note?: string;
  expiresOn?: string | null;
  requestId?: number;
  /** A credited comp-off's request: it may be asked to be cancelled (while unused), or such a request is waiting. */
  approvedRequestId?: number;
  cancellationAllowed?: boolean;
  cancellationStatus?: string | null;
}

const STATUS: Record<Item['status'], { text: string; cls: string }> = {
  PENDING: { text: 'Waiting for approval', cls: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900' },
  GRANTED: { text: 'Credited', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900' },
  TAKEN: { text: 'Taken', cls: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/30 dark:text-sky-300 dark:ring-sky-900' },
  LAPSED: { text: 'Lapsed', cls: 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-[#222222] dark:text-gray-400 dark:ring-[#303030]' },
  REJECTED: { text: 'Rejected', cls: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:ring-rose-900' },
  CANCELLED: { text: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-[#222222] dark:text-gray-400 dark:ring-[#303030]' },
};

const daysBetween = (from: string, to: string) =>
  Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);

/**
 * The employee's compensatory off: what is waiting for approval (can be withdrawn), what was credited and when it
 * lapses, and what was rejected. Grants HR gave directly appear too.
 */
const MyCompOffsCard: React.FC<{
  employeeId: number;
  /** Comp off days free in the balance (from the leave balances already loaded). */
  available?: number | null;
  onRequest: () => void;
  /** Bump to reload (after a request is sent). */
  refreshKey?: number;
}> = ({ employeeId, available, onRequest, refreshKey }) => {
  const [items, setItems] = useState<Item[] | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [reqRes, grantRes] = await Promise.allSettled([
      axios.get<CompOffRequestRow[]>(`${ATTENDANCE_API}/comp-off-requests/my`),
      axios.get<CompOffGrantRow[]>(`${ATTENDANCE_API}/leave-lifecycle/comp-offs/employee/${employeeId}`),
    ]);
    const requests = reqRes.status === 'fulfilled' && Array.isArray(reqRes.value.data) ? reqRes.value.data : [];
    const grants = grantRes.status === 'fulfilled' && Array.isArray(grantRes.value.data) ? grantRes.value.data : [];
    const labelOf = new Map(requests.map((r) => [r.workedDate, r.dayKind === 'HOLIDAY' ? r.dayLabel || 'Holiday' : 'Weekly off']));
    const requestOfGrant = new Map(requests.filter((r) => r.grantId != null).map((r) => [r.grantId as number, r]));
    const list: Item[] = [
      ...requests.filter((r) => r.status === 'PENDING' || r.status === 'REJECTED').map((r): Item => ({
        key: `r${r.id}`, workedDate: r.workedDate, label: labelOf.get(r.workedDate) || '', days: r.daysRequested,
        status: r.status === 'PENDING' ? 'PENDING' : 'REJECTED', note: r.approverRemarks || undefined,
        expiresOn: r.status === 'PENDING' ? r.expiresOn : null, requestId: r.status === 'PENDING' ? r.id : undefined,
      })),
      ...grants.map((g): Item => ({
        key: `g${g.id}`, workedDate: g.workedDate, label: labelOf.get(g.workedDate) || '', days: g.days,
        // A grant whose days leave has used up is Taken; leftDays empty (unknown) keeps it Credited
        status: g.status === 'GRANTED' && g.leftDays === 0 ? 'TAKEN' : g.status, expiresOn: g.expiresOn,
        left: g.status === 'GRANTED' ? g.leftDays : null,
        note: g.status === 'LAPSED' && g.lapsedDays ? `${formatDays(g.lapsedDays)} ${t('day(s) lapsed')}` : undefined,
        approvedRequestId: requestOfGrant.get(g.id)?.id,
        cancellationAllowed: !!requestOfGrant.get(g.id)?.cancellationAllowed,
        cancellationStatus: requestOfGrant.get(g.id)?.cancellation?.status ?? null,
      })),
    ].sort((a, b) => b.workedDate.localeCompare(a.workedDate));
    setItems(list);
    if (reqRes.status === 'rejected') ToasterService.error(apiError(reqRes.reason, 'Could not load your comp-off requests.'));
  }, [employeeId]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const cancel = async (id: number) => {
    setCancelling(id);
    try {
      await axios.put(`${ATTENDANCE_API}/comp-off-requests/${id}/cancel`);
      ToasterService.success(t('Comp-off request withdrawn'));
      load();
    } catch (err) {
      ToasterService.error(apiError(err, 'The request was not withdrawn.'));
    } finally {
      setCancelling(null);
    }
  };

  // A credited, unused comp-off: asked to be cancelled (the approver decides), or that request taken back
  const askCancel = async (id: number) => {
    const reason = await askText(t('Why cancel this comp off? Your approver decides; until then it stays credited.'));
    if (reason == null) return;
    if (!reason.trim()) {
      ToasterService.error(t('Give a reason for cancelling.'));
      return;
    }
    setCancelling(id);
    try {
      await axios.post(`${ATTENDANCE_API}/comp-off-requests/${id}/cancellation-request`, { reason: reason.trim() });
      ToasterService.success(t('Cancellation requested. The comp off stays credited until your approver agrees.'));
      load();
    } catch (err) {
      ToasterService.error(apiError(err, 'Could not request the cancellation.'));
    } finally {
      setCancelling(null);
    }
  };

  const withdrawCancel = async (id: number) => {
    setCancelling(id);
    try {
      await axios.put(`${ATTENDANCE_API}/comp-off-requests/${id}/cancellation-request/withdraw`);
      ToasterService.success(t('Cancellation request taken back.'));
      load();
    } catch (err) {
      ToasterService.error(apiError(err, 'Could not take back the cancellation request.'));
    } finally {
      setCancelling(null);
    }
  };

  const today = todayIso();
  const shown = (items || []).slice(0, 6);

  return (
    <div className="bg-white dark:bg-[#191919] p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-[#303030] shadow-2xs space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#303030] pb-2.5">
        <h3 className="text-xs font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
          <Gift className="w-3.5 h-3.5" /> {t('My comp offs')}
        </h3>
        <div className="flex items-center gap-2">
          {available != null && (
            <span className="text-xs text-slate-600 dark:text-gray-300">
              <strong className="font-bold tabular-nums text-violet-700 dark:text-violet-300">{formatDays(available)}</strong> {t('day(s) to take')}
            </span>
          )}
          <button type="button" onClick={onRequest}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-[#222222] hover:bg-slate-50 dark:hover:bg-[#2a2a2a] border border-slate-200 dark:border-[#303030] text-slate-700 dark:text-gray-200 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> {t('Request')}
          </button>
        </div>
      </div>

      {items === null ? (
        <p className="text-xs text-slate-400">{t('Loading…')}</p>
      ) : shown.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t('Worked on a weekly off or holiday? Request comp off for it and take it as leave later.')}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-[#303030]">
          {shown.map((item) => {
            const look = STATUS[item.status];
            const left = item.status === 'GRANTED' && item.expiresOn ? daysBetween(today, item.expiresOn) : null;
            return (
              <li key={item.key} className="py-2 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-white">
                    {item.workedDate}{item.label && <span className="font-normal text-slate-500 dark:text-gray-400"> · {t(item.label)}</span>}
                    <span className="font-normal text-slate-500 dark:text-gray-400"> · {formatDays(item.days)} {t('day(s)')}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-gray-400">
                    {item.status === 'GRANTED' && item.left != null && item.left < item.days && (
                      <span className="block">{t('{left} of {days} day(s) left', { left: formatDays(item.left), days: formatDays(item.days) })}</span>
                    )}
                    {item.status === 'GRANTED' && item.expiresOn && (
                      <span className={left != null && left <= 7 ? 'font-semibold text-amber-700 dark:text-amber-400' : ''}>
                        {t('Take before {date}', { date: item.expiresOn })}{left != null && left <= 7 ? ` · ${t('lapsing soon')}` : ''}
                      </span>
                    )}
                    {item.status === 'TAKEN' && t('Used as leave')}
                    {item.status === 'PENDING' && item.expiresOn && t('Would be valid till {date}', { date: item.expiresOn })}
                    {item.note && <span className="block">“{item.note}”</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${look.cls}`}>{t(look.text)}</span>
                  {item.requestId && (
                    <button type="button" disabled={cancelling === item.requestId} onClick={() => cancel(item.requestId!)}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 disabled:opacity-60 cursor-pointer">
                      {t('Withdraw')}
                    </button>
                  )}
                  {item.approvedRequestId && item.cancellationStatus === 'PENDING' ? (
                    <>
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900">
                        {t('Cancellation pending')}
                      </span>
                      <button type="button" disabled={cancelling === item.approvedRequestId} onClick={() => withdrawCancel(item.approvedRequestId!)}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-800 dark:text-gray-300 disabled:opacity-60 cursor-pointer">
                        {t('Withdraw cancellation')}
                      </button>
                    </>
                  ) : item.approvedRequestId && item.cancellationAllowed && item.status === 'GRANTED' ? (
                    <button type="button" disabled={cancelling === item.approvedRequestId} onClick={() => askCancel(item.approvedRequestId!)}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 disabled:opacity-60 cursor-pointer">
                      {t('Request cancellation')}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default MyCompOffsCard;
