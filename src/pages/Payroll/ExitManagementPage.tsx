import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { ExitManagementService, ExitRequest, ExitStatus } from '../../Services/ExitManagementService';
import { LogOut, CheckCircle2, Circle } from 'lucide-react';
import {
    ArrowUturnLeftIcon,
    CalendarDaysIcon,
    ClockIcon,
    ExclamationTriangleIcon,
    FlagIcon,
} from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';
import { usePermissions } from '../../access/usePermissions';
import PageMeta from '../../components/common/PageMeta';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import { AddButton } from '../../components/common/AddButton';
import StatsCard from '../../components/common/Statscard';
import ReusableTable, { ColumnDef } from '../../components/common/Table';
import LoadProblem from '../../components/common/LoadProblem';
import PaginatedPopup from '../../components/common/unpopup';
import { FloatingInput, FloatingSelect1 as FloatingSelect, FloatingTextarea } from '../../components/inputfeild/FloatingInput';
import { ToasterService } from '../../Services/ToasterService';
import { toLocalIsoDate, todayIso } from "../../utils/localDate";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { useActingEmployee } from "../../access/useActingEmployee";
import { useCurrentEmployee } from "../../access/useCurrentEmployee";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON, STATS_ROW, TOOL_BUTTON } from './hrmsUi';

const EXIT_REASONS = [
    'Transfer/Inter Company Movement/India',
    'Involuntary/Disciplinary/Not Served Notice Period',
    'Contract/Contract Termination',
    'Contract/Internship Termination',
    'Involuntary/Deceased',
    'Voluntary/No projects',
    'Better Career Opportunity',
    'Personal / Family Reasons',
    'Higher Studies',
    'Relocation',
    'Health Issues',
    'Other'
];

// Still open: the employee may withdraw (before approval at once, afterwards HR decides)
const OPEN: ExitStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'NOTICE_PERIOD'];

const STATUS_LABEL: Record<ExitStatus, string> = {
    SUBMITTED: 'Awaiting HR',
    UNDER_REVIEW: 'Under review',
    APPROVED: 'Approved',
    NOTICE_PERIOD: 'Notice period',
    REJECTED: 'Rejected',
    REVERTED: 'Withdrawn',
    COMPLETED: 'Exit completed',
    CANCELLED: 'Cancelled',
};

// Dates come as yyyy-MM-dd; shown as dd/MM/yyyy without shifting the day
const showDate = (iso?: string | null) => (iso ? iso.split('-').reverse().join('/') : '-');

const statusBadge = (status: ExitStatus) =>
    ['SUBMITTED', 'UNDER_REVIEW'].includes(status) ? 'bg-amber-50 text-amber-600 border-amber-100'
    : ['APPROVED', 'NOTICE_PERIOD', 'COMPLETED'].includes(status) ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
    : status === 'REJECTED' ? 'bg-red-50 text-red-600 border-red-100'
    : 'bg-gray-100 text-gray-500 border-gray-200';

// What became of a request: who decided what, when, and their note
const outcome = (r: ExitRequest) =>
    r.status === 'COMPLETED' ? `Relieved ${showDate(r.relievedDate || r.lastWorkingDay)}`
    : r.status === 'REJECTED' ? `Rejected ${showDate(r.rejectedDate)}${r.rejectedReason ? `: ${r.rejectedReason}` : ''}`
    : r.status === 'REVERTED' ? `Withdrawn ${showDate(r.revertedDate)}${r.revertReason ? `: ${r.revertReason}` : ''}`
    : r.withdrawalRequested ? 'Withdrawal waiting for HR'
    : r.approvedDate ? `Approved ${showDate(r.approvedDate)}`
    : 'Waiting for HR';

// Every resignation of the employee, newest first (GET /exit/my)
const HISTORY_COLUMNS: ColumnDef<ExitRequest>[] = [
    { key: 'resignationDate', label: 'Applied On', sortable: true, render: (r) => <span className="text-xs">{showDate(r.resignationDate)}</span> },
    { key: 'lastWorkingDay', label: 'Last Working Day', sortable: true, render: (r) => <span className="text-xs">{showDate(r.lastWorkingDay)}</span> },
    {
        key: 'reason', label: 'Reason',
        render: (r) => <p className="max-w-[260px] truncate text-xs text-slate-600 dark:text-gray-300" title={r.reason}>{r.reason || '-'}</p>,
    },
    {
        key: 'status', label: 'Status', sortable: true,
        render: (r) => (
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide dark:border-transparent dark:bg-transparent dark:text-gray-300 ${statusBadge(r.status)}`}>
                {STATUS_LABEL[r.status] || r.status}
            </span>
        ),
    },
    {
        key: 'outcome', label: 'Outcome',
        render: (r) => <p className="max-w-[280px] truncate text-xs text-slate-600 dark:text-gray-300" title={outcome(r)}>{outcome(r)}</p>,
    },
];

const addDays = (isoDate: string, days: number) => {
    const [y, m, d] = isoDate.split('-').map(Number);
    return toLocalIsoDate(new Date(y, m - 1, d + days));
};

// Days from one yyyy-MM-dd date to another (as UTC dates, so no DST drift)
const daysBetween = (fromIso: string, toIso: string) => {
    const [fy, fm, fd] = fromIso.split('-').map(Number);
    const [ty, tm, td] = toIso.split('-').map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
};

const weekday = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' });
};

const DEFAULT_NOTICE_DAYS = 90;

const emptyForm = () => ({ resignationDate: todayIso(), proposedLastWorkingDay: '', reason: '', comment: '' });

const ExitManagementPage: React.FC = () => {
    const { canApprove } = usePermissions();
    // Admins may raise an exit for another employee (e.g. one who absconded); it goes to their manager
    const { employee: acting, onBehalf, picker } = useActingEmployee("HRM");
    // The signed-in login's own employee record (none for e.g. the company admin)
    const self = useCurrentEmployee();
    const [loading, setLoading] = useState(false);
    const [notLinked, setNotLinked] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [requests, setRequests] = useState<ExitRequest[]>([]);
    const [isResigning, setIsResigning] = useState(false);
    const [withdrawing, setWithdrawing] = useState(false);
    const [withdrawReason, setWithdrawReason] = useState('');
    const [formData, setFormData] = useState(emptyForm);
    // Fixed by the payroll config (default-notice-period-days); the employee can't change it
    const [noticePeriodDays, setNoticePeriodDays] = useState(DEFAULT_NOTICE_DAYS);

    // The open resignation if there is one, else the latest (closed) one
    const resignation = useMemo(
        () => requests.find(r => r.active && OPEN.includes(r.status)) || requests[0] || null,
        [requests]
    );
    const isOpen = !!resignation && !!resignation.active && OPEN.includes(resignation.status);

    // Where the notice period ends, counting the submission day as day 1 (90 days end 89 days after it);
    // the employee proposes a day on or before it
    const noticeLWD = useMemo(
        () => (formData.resignationDate ? addDays(formData.resignationDate, noticePeriodDays - 1) : ''),
        [formData.resignationDate, noticePeriodDays]
    );
    // Notice days not served when leaving on the proposed day
    const recoveryDays = formData.proposedLastWorkingDay && noticeLWD
        ? Math.max(0, daysBetween(formData.proposedLastWorkingDay, noticeLWD)) : null;

    useEffect(() => {
        fetchMyRequests();
    }, [onBehalf, acting.id, self.hasEmployee]);

    useEffect(() => {
        ExitManagementService.getExitConfig()
            .then(c => { if (c?.defaultNoticePeriodDays > 0) setNoticePeriodDays(c.defaultNoticePeriodDays); })
            .catch(() => { /* keep the 90-day default; the server checks the dates anyway */ });
    }, []);

    const fetchMyRequests = async () => {
        // A login with no employee record behind it (e.g. the company admin) has no resignation: say so without
        // asking the server, which would answer 403
        if (!onBehalf && !self.hasEmployee) {
            setRequests([]);
            setNotLinked("No employee record is linked to your account, so there is no resignation to show. Exits of employees are handled under Exit Approvals.");
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            setRequests(onBehalf ? await ExitManagementService.getExitRequestByEmployeeId(acting.id) : await ExitManagementService.getMyExitRequests());
            setNotLinked(null);
            setLoadError(null);
        } catch (error) {
            // An account without an employee record can't resign here
            if (axios.isAxiosError(error) && error.response?.status === 403) setNotLinked(apiError(error, "No employee record is linked to your account."));
            else {
                setLoadError(apiError(error, "Could not load your resignation"));
                ToasterService.error(apiError(error, "Could not load your resignation"));
            }
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value,
            // A new resignation date moves the notice period, so the proposed day is picked again
            ...(name === 'resignationDate' ? { proposedLastWorkingDay: '' } : {}),
        }));
    };

    const handleResignSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.reason.trim()) {
            ToasterService.error("Please select a reason for leaving.");
            return;
        }
        if (!formData.comment.trim()) {
            ToasterService.error("Please add a comment or handover details.");
            return;
        }
        if (!formData.proposedLastWorkingDay) {
            ToasterService.error("Please select your proposed last working day.");
            return;
        }
        if (formData.proposedLastWorkingDay < formData.resignationDate || formData.proposedLastWorkingDay > noticeLWD) {
            ToasterService.error(`The proposed last working day must be between ${showDate(formData.resignationDate)} and ${showDate(noticeLWD)}.`);
            return;
        }
        setLoading(true);

        try {
            await ExitManagementService.submitExitRequest({
                employeeId: onBehalf ? acting.id : undefined,
                resignationDate: formData.resignationDate || todayIso(),
                proposedLastWorkingDay: formData.proposedLastWorkingDay,
                reason: formData.reason + (formData.comment.trim() ? ` - ${formData.comment.trim()}` : ''),
            });
            setIsResigning(false);
            setFormData(emptyForm());
            ToasterService.success(onBehalf ? `Exit request raised for ${acting.name}` : "Resignation submitted",
                onBehalf ? "Their reporting manager decides it, and they are notified." : "HR will review it.");
            await fetchMyRequests();
        } catch (error) {
            ToasterService.error(apiError(error, "Failed to submit the resignation"));
        } finally {
            setLoading(false);
        }
    };

    const handleWithdraw = async () => {
        if (!resignation) return;
        setLoading(true);
        try {
            const updated = await ExitManagementService.withdrawMyResignation(withdrawReason.trim() || undefined);
            ToasterService.success(updated.status === 'REVERTED' ? "Resignation withdrawn" : "Withdrawal requested",
                updated.status === 'REVERTED' ? undefined : "HR will decide on it.");
            setWithdrawing(false);
            setWithdrawReason('');
            await fetchMyRequests();
        } catch (error) {
            ToasterService.error(apiError(error, "Failed to withdraw the resignation"));
        } finally {
            setLoading(false);
        }
    };

    // What happens between the resignation and the exit, as HR records it
    const steps = resignation ? [
        { title: 'HR approval', description: 'HR accepts the resignation and the last working day.', done: ['APPROVED', 'NOTICE_PERIOD', 'COMPLETED'].includes(resignation.status) },
        { title: 'Notice period', description: `Work until your last working day (${showDate(resignation.lastWorkingDay)}).`, done: ['NOTICE_PERIOD', 'COMPLETED'].includes(resignation.status) },
        { title: 'Clearance', description: 'Assets returned, knowledge handed over, dues cleared.', done: !!resignation.clearanceCompleted },
        { title: 'Final settlement', description: 'Your last month is paid through payroll.', done: !!resignation.finalSettlementProcessed },
        { title: 'Relieved', description: 'The exit is complete and your login is switched off.', done: resignation.status === 'COMPLETED' },
    ] : [];

    const canStart = !notLinked && !isOpen && resignation?.status !== 'COMPLETED';

    return (
        <>
            <PageMeta title={t("Exit Management")} description="Manage your resignation and offboarding" />
            <PageBreadcrumb
                pageTitle="Exit Management"
                actions={
                    canStart ? (
                        <AddButton label={t("Start Resignation")} permission={null} disabled={loading} onClick={() => setIsResigning(true)} />
                    ) : isOpen && !onBehalf && !resignation?.withdrawalRequested ? (
                        <button type="button" className={TOOL_BUTTON} disabled={loading} onClick={() => setWithdrawing(true)}>
                            <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                            {t("Withdraw Resignation")}
                        </button>
                    ) : undefined
                }
            />

            <div className={PAGE_BODY}>
                {picker}
                {/* This page is the user's own resignation; approvers handle everyone's on Exit Approvals */}
                {canApprove && (
                    <p className="mb-3 rounded-lg border border-[rgb(var(--brand-100,178_235_242))] bg-[rgb(var(--brand-50,224_247_250))] px-3 py-2 text-xs text-slate-700">
                        {t("This page is for your own resignation. To review, edit or approve employees' exit requests, open")}{' '}
                        <Link to="/exitApprovals" className="font-semibold text-[rgb(var(--brand-700,0_111_122))] hover:underline">{t("Exit Approvals")}</Link>.
                    </p>
                )}
                {loadError && !notLinked && !requests.length ? (
                    <LoadProblem message={loadError} onRetry={fetchMyRequests} size="page" card />
                ) : notLinked || !isOpen ? (
                    // Nothing open: the standard empty state, with the last resignation's outcome
                    <div className={`${CARD} flex flex-col items-center justify-center px-6 py-14 text-center`}>
                        <LogOut className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
                        {notLinked ? (
                            <p className="text-sm text-gray-500 dark:text-slate-400">{notLinked}</p>
                        ) : (
                            <>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("No open resignation")}</p>
                                <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
                                    {resignation
                                        ? <>Your last resignation ({showDate(resignation.resignationDate)}) was{' '}
                                            <span className="font-semibold">{STATUS_LABEL[resignation.status]?.toLowerCase() || resignation.status}</span>
                                            {resignation.status === 'REJECTED' && resignation.rejectedReason ? `: ${resignation.rejectedReason}` : '.'}</>
                                        : 'Start a resignation to begin your offboarding.'}
                                </p>
                                {canStart && (
                                    <button type="button" onClick={() => setIsResigning(true)} className="mt-3 text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300">
                                        {t("Start resignation")}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                ) : resignation && (
                    <>
                        <div className={STATS_ROW}>
                            <StatsCard
                                label={t("Status")}
                                value={resignation.withdrawalRequested ? 'Withdrawal requested' : (STATUS_LABEL[resignation.status] || resignation.status)}
                                gradient={resignation.status === 'APPROVED' || resignation.status === 'NOTICE_PERIOD' ? "from-green-50 to-emerald-50" : "from-amber-50 to-yellow-50"}
                                borderColor={resignation.status === 'APPROVED' || resignation.status === 'NOTICE_PERIOD' ? "border-green-100" : "border-amber-100"}
                                labelColor={resignation.status === 'APPROVED' || resignation.status === 'NOTICE_PERIOD' ? "text-green-600" : "text-amber-600"}
                                icon={<FlagIcon className="h-5 w-5" />}
                            />
                            <StatsCard label={t("Applied On")} value={showDate(resignation.resignationDate)} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<CalendarDaysIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Notice Period")} value={resignation.noticeDays != null ? `${resignation.noticeDays} days` : '-'} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" icon={<ClockIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Last Working Day")} value={showDate(resignation.lastWorkingDay)} gradient="from-blue-50 to-cyan-50" borderColor="border-blue-100" labelColor="text-blue-600" icon={<CalendarDaysIcon className="h-5 w-5" />} onRefresh={fetchMyRequests} />
                        </div>

                        {withdrawing && (
                            <div className={`${CARD} mb-4 p-4`}>
                                <h3 className={CARD_TITLE}>{t("Withdraw your resignation")}</h3>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
                                    {resignation.status === 'SUBMITTED' || resignation.status === 'UNDER_REVIEW'
                                        ? 'HR hasn\'t decided yet, so it is withdrawn at once.'
                                        : 'It is already approved, so HR decides on the withdrawal.'}
                                </p>
                                <div className="mt-3">
                                    <FloatingTextarea
                                        label={t("Why are you withdrawing? (optional)")}
                                        rows={2}
                                        value={withdrawReason}
                                        onChange={e => setWithdrawReason(e.target.value)}
                                    />
                                </div>
                                <div className="mt-3 flex justify-end gap-2">
                                    <button type="button" className={SECONDARY_BUTTON} onClick={() => { setWithdrawing(false); setWithdrawReason(''); }}>
                                        {t("Cancel")}
                                    </button>
                                    <button type="button" className={PRIMARY_BUTTON} disabled={loading} onClick={handleWithdraw}>
                                        {t("Confirm Withdrawal")}
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            {/* Exit steps, as HR records them */}
                            <div className={`${CARD} p-4 lg:col-span-2`}>
                                <div className="mb-3 flex items-center justify-between">
                                    <h3 className={CARD_TITLE}>{t("Exit Steps")}</h3>
                                    <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                                        {steps.filter(s => s.done).length} of {steps.length} done
                                    </span>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-[#2a2a2a]">
                                    {steps.map(step => (
                                        <div key={step.title} className="flex items-start gap-3 py-3">
                                            <div className={`mt-0.5 ${step.done ? 'text-green-500' : 'text-gray-300 dark:text-gray-600'}`}>
                                                {step.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                                            </div>
                                            <div>
                                                <p className={`text-sm font-medium ${step.done ? 'text-slate-500 dark:text-gray-400' : 'text-slate-900 dark:text-white'}`}>{step.title}</p>
                                                <p className="text-xs text-slate-500 dark:text-gray-400">{step.description}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* The request itself */}
                            <div className={`${CARD} p-4`}>
                                <h3 className={`${CARD_TITLE} mb-3`}>{t("Your Request")}</h3>
                                <dl className="space-y-3 text-sm">
                                    <div>
                                        <dt className="text-xs text-slate-500 dark:text-gray-400">{t("Reason")}</dt>
                                        <dd className="text-slate-900 dark:text-white">{resignation.reason || '-'}</dd>
                                    </div>
                                    {resignation.noticeLastWorkingDay && (
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-gray-400">{t("Notice period ends")}</dt>
                                            <dd className="text-slate-900 dark:text-white">{showDate(resignation.noticeLastWorkingDay)}{resignation.noticePeriodDays != null ? ` (${resignation.noticePeriodDays} days)` : ''}</dd>
                                        </div>
                                    )}
                                    {resignation.proposedLastWorkingDay && (
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-gray-400">{t("Proposed LWD")}</dt>
                                            <dd className="text-slate-900 dark:text-white">{showDate(resignation.proposedLastWorkingDay)}</dd>
                                        </div>
                                    )}
                                    {resignation.noticeRecoveryDays != null && resignation.noticeRecoveryDays > 0 && (
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-gray-400">{t("Notice recovery days")}</dt>
                                            <dd className="text-amber-600 dark:text-amber-400">{resignation.noticeRecoveryDays} days</dd>
                                        </div>
                                    )}
                                    {resignation.approvedDate && (
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-gray-400">{t("Approved On")}</dt>
                                            <dd className="text-slate-900 dark:text-white">{showDate(resignation.approvedDate)}</dd>
                                        </div>
                                    )}
                                    {resignation.withdrawalRequested && (
                                        <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-700 dark:border-transparent dark:bg-blue-950/40 dark:text-blue-300">
                                            {t("Your withdrawal is waiting for HR.")}
                                        </p>
                                    )}
                                    {resignation.rejectedReason && (
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-gray-400">{t("HR's note")}</dt>
                                            <dd className="text-slate-900 dark:text-white">{resignation.rejectedReason}</dd>
                                        </div>
                                    )}
                                </dl>
                            </div>
                        </div>
                    </>
                )}

                {/* Every resignation so far, including withdrawn and rejected ones */}
                {!notLinked && requests.length > 0 && (
                    <div className={`${CARD} mt-4 p-4`}>
                        <h3 className={`${CARD_TITLE} mb-3`}>{t("Request History")} ({requests.length})</h3>
                        <ReusableTable
                            data={requests}
                            columns={HISTORY_COLUMNS}
                            loading={loading}
                            pageSize={10}
                            defaultSortKey="resignationDate"
                            defaultSortOrder="desc"
                            rowDetailsTitle={(r) => `Resignation of ${showDate(r.resignationDate)}`}
                            rowDetailsSubtitle={t("Your resignation")}
                        />
                    </div>
                )}
            </div>

            <PaginatedPopup
                requireComplete
                isOpen={isResigning}
                title={t("Resignation")}
                subtitle={t("Your request goes to HR for approval")}
                onClose={() => setIsResigning(false)}
                onSubmit={handleResignSubmit}
                submitting={loading}
                submitLabel={t("Submit Resignation")}
                maxWidthClassName="max-w-2xl"
                tabs={[
                    {
                        label: "Details",
                        fields: [
                            <FloatingInput key="resignationDate" label={t("Resignation Date")} name="resignationDate" type="date" value={formData.resignationDate} onChange={handleChange} required />,
                            <FloatingInput key="noticePeriod" label={t("Notice Period (days)")} name="noticePeriod" type="number" value={noticePeriodDays} readOnly disabled />,
                            <div key="lastWorkingDay">
                                <FloatingInput label={t("Last Working Date (LWD)")} name="lastWorkingDay" type="date" value={noticeLWD} readOnly disabled />
                                {noticeLWD && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{t("Calendar day")} - {weekday(noticeLWD)}</p>}
                            </div>,
                            <FloatingSelect key="reason" label={t("Reason")} name="reason" value={formData.reason} onChange={handleChange} options={EXIT_REASONS.map(r => ({ id: r, name: r }))} required />,
                            <FloatingInput key="proposedLastWorkingDay" label={t("Proposed LWD")} name="proposedLastWorkingDay" type="date" min={formData.resignationDate} max={noticeLWD} value={formData.proposedLastWorkingDay} onChange={handleChange} required />,
                            <FloatingInput key="noticeRecoveryDays" label={t("Notice recovery days")} name="noticeRecoveryDays" type="number" value={recoveryDays ?? ''} readOnly disabled />,
                            ...(recoveryDays ? [
                                <div key="disclaimer" className="md:col-span-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-900 dark:bg-amber-950/40">
                                    <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                                    <div>
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("Disclaimer")}</p>
                                        <p className="text-xs text-slate-600 dark:text-gray-300">{t("Recovery amount applicable if notice period not completed, subject to HR approval")}</p>
                                    </div>
                                </div>,
                            ] : []),
                            <div key="comment" className="md:col-span-2">
                                <FloatingTextarea label={t("Comment / handover details")} name="comment" rows={3} value={formData.comment} onChange={handleChange} required />
                            </div>,
                        ],
                    },
                ]}
            />
        </>
    );
};

export default ExitManagementPage;
