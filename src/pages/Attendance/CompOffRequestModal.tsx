import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Gift, Loader2, X } from 'lucide-react';
import { t } from '../../i18n/i18n';
import { ToasterService } from '../../Services/ToasterService';
import { ATTENDANCE_API, apiError, hoursOf, timeOf } from './attendanceApi';
import SubmitButton from '../../components/common/SubmitButton';

/** A weekly off / holiday worked, as /comp-off-requests/eligible-days returns it. */
export interface EligibleDay {
  workedDate: string;
  dayKind: 'WEEKLY_OFF' | 'HOLIDAY';
  dayLabel?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  workedMinutes?: number | null;
  overtimeMinutes?: number | null;
  hoursHint?: 'FULL_DAY' | 'HALF_DAY' | 'BELOW_HALF_DAY' | null;
  expiresOn?: string | null;
  requestable: boolean;
  blockedReason?: string | null;
  requestStatus?: string | null;
}

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const HINT: Record<string, string> = {
  FULL_DAY: 'Meets the full-day hours',
  HALF_DAY: 'Meets the half-day hours',
  BELOW_HALF_DAY: 'Below the half-day hours',
};

interface Props {
  onClose: () => void;
  onSubmitted: () => void;
  /** HR raising it for someone else (needs ATTENDANCE:ADMIN); empty for the signed-in employee. */
  employeeId?: number;
  employeeName?: string;
  /** Pre-select this worked day (e.g. picked on the calendar). */
  date?: string;
}

/**
 * Ask for compensatory off for a weekly off or holiday worked. Only days the server says were worked are offered;
 * the employee picks a full or half day, and the reporting manager decides (it may be lowered to half).
 */
const CompOffRequestModal: React.FC<Props> = ({ onClose, onSubmitted, employeeId, employeeName, date }) => {
  const [days, setDays] = useState<EligibleDay[] | null>(null);
  const [workedDate, setWorkedDate] = useState(date || '');
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios.get<EligibleDay[]>(`${ATTENDANCE_API}/comp-off-requests/eligible-days`, {
      params: employeeId ? { employeeId } : undefined, signal: controller.signal,
    }).then((res) => {
      const list = Array.isArray(res.data) ? res.data : [];
      setDays(list);
      setWorkedDate((current) => {
        if (current && list.some((d) => d.workedDate === current && d.requestable)) return current;
        return list.find((d) => d.requestable)?.workedDate || '';
      });
    }).catch((err) => {
      if (axios.isCancel(err)) return;
      setDays([]);
      ToasterService.error(apiError(err, 'Could not load the days you worked.'));
    });
    return () => controller.abort();
  }, [employeeId]);

  // Escape closes the form (unless it is sending)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const selected = useMemo(() => days?.find((d) => d.workedDate === workedDate), [days, workedDate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!reason.trim()) {
      ToasterService.error(t('Give a reason for the compensatory off'));
      return;
    }
    setSaving(true);
    try {
      await axios.post(`${ATTENDANCE_API}/comp-off-requests`, {
        employeeId: employeeId ?? null, workedDate: selected.workedDate, days: halfDay ? 0.5 : 1, reason: reason.trim(),
      });
      ToasterService.success(t('Comp-off request sent'), t('It waits for the reporting manager.'));
      onSubmitted();
      onClose();
    } catch (err) {
      ToasterService.error(apiError(err, 'The comp-off request was not sent.'));
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full text-xs px-3 py-2 border border-gray-200 dark:border-[#303030] rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-600 bg-white dark:bg-[#222222] text-gray-900 dark:text-white';

  return createPortal(
    <div data-overlay-dim data-overlay
      className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="comp-off-title"
        className="bg-white dark:bg-[#191919] rounded-2xl shadow-2xl border border-gray-200 dark:border-[#303030] max-w-md w-full overflow-hidden ring-1 ring-black/10 animate-in zoom-in-95 duration-200">
        <div data-overlay-header className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 dark:border-[#303030] bg-gray-50/70 dark:bg-[#222222]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center">
              <Gift className="w-4 h-4" />
            </div>
            <div>
              <h3 id="comp-off-title" className="text-sm font-bold text-gray-900 dark:text-white">{t('Request comp off')}</h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                {employeeName ? `${t('On behalf of')} ${employeeName}` : t('For a weekly off or holiday you worked')}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} title={t('Close')}
            className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#222222] transition cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4">
          {days === null ? (
            <p className="flex items-center gap-2 text-xs text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> {t('Loading the days worked…')}</p>
          ) : days.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-gray-300 bg-slate-50 dark:bg-[#222222] p-3 rounded-xl border border-slate-200/60 dark:border-[#303030]">
              {t('No weekly off or holiday worked in the request window. A day needs a check-in to be requested.')}
            </p>
          ) : (
            <>
              <fieldset>
                <legend className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('Day worked')}</legend>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {days.map((d) => {
                    const active = d.workedDate === workedDate;
                    return (
                      <label key={d.workedDate}
                        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs ${d.requestable ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} ${active
                          ? 'border-cyan-500 bg-cyan-50/60 dark:bg-cyan-950/20 dark:border-cyan-700'
                          : 'border-gray-200 dark:border-[#303030] hover:bg-gray-50 dark:hover:bg-[#222222]'}`}>
                        <input type="radio" name="workedDate" className="mt-0.5 accent-cyan-600" value={d.workedDate}
                          checked={active} disabled={!d.requestable} onChange={() => setWorkedDate(d.workedDate)} />
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-gray-900 dark:text-white">{longDate(d.workedDate)}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${d.dayKind === 'HOLIDAY'
                              ? 'bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-[#303030] dark:text-gray-300'}`}>
                              {d.dayKind === 'HOLIDAY' ? d.dayLabel || t('Holiday') : t('Weekly off')}
                            </span>
                          </span>
                          <span className="block text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                            {timeOf(d.checkIn) || '—'}–{timeOf(d.checkOut) || '—'} · {hoursOf(d.workedMinutes)}
                            {d.hoursHint && ` · ${t(HINT[d.hoursHint])}`}
                          </span>
                          {!d.requestable && d.blockedReason && (
                            <span className="block text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">{d.blockedReason}</span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <span className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('Days')}</span>
                <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#303030] overflow-hidden text-xs font-semibold">
                  {[false, true].map((half) => (
                    <button key={String(half)} type="button" onClick={() => setHalfDay(half)} aria-pressed={halfDay === half}
                      className={`px-3 py-1.5 cursor-pointer ${halfDay === half ? 'bg-cyan-600 text-white' : 'bg-white dark:bg-[#222222] text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#2a2a2a]'}`}>
                      {half ? t('Half day (0.5)') : t('Full day (1)')}
                    </button>
                  ))}
                </div>
                {selected?.overtimeMinutes ? (
                  <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                    {t('The {hours} overtime on this day will not be paid while comp off is requested.', { hours: hoursOf(selected.overtimeMinutes) })}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="comp-off-reason" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t('Reason')} *</label>
                <textarea id="comp-off-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} required
                  placeholder={t('e.g. Stock count on Sunday')} className={`${field} resize-none`} />
              </div>

              {selected?.expiresOn && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {employeeName
                    ? t("Credited to {name}'s Comp off balance after approval · valid till {date}", { name: employeeName, date: selected.expiresOn })
                    : t('Credited to your Comp off balance after approval · valid till {date}', { date: selected.expiresOn })}
                </p>
              )}
            </>
          )}

          <div className="pt-3 border-t border-gray-100 dark:border-[#303030] flex items-center justify-end gap-2">
            <button type="button" onClick={onClose}
              className="px-4 py-2 border border-gray-200 dark:border-[#303030] bg-white dark:bg-[#222222] rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#2a2a2a] cursor-pointer">
              {t('Cancel')}
            </button>
            <SubmitButton disabled={saving || !selected?.requestable}
              className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer">
              {saving ? t('Sending...') : t('Send request')}
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

export default CompOffRequestModal;
