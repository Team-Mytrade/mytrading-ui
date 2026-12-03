import { ATTENDANCE_API, formatDays, hoursOf, leaveTypeLabel, timeOf } from './attendanceApi';

/**
 * Leave, regularization, on-duty / work-from-home and comp-off requests, and cancellations of approved leave (when the
 * leave policy wants them approved), waiting for a decision (ApprovalDesk, and the Approvals page). Each kind has its
 * own endpoints; ids are never shared between kinds (a leave cancellation uses its leave's id).
 */
export type ApprovalKind = 'leave' | 'regularization' | 'request' | 'compoff' | 'leavecancel' | 'requestcancel' | 'compoffcancel';
export type Tab = 'pending' | 'approved' | 'rejected';

export interface ApprovalRow {
  id: number;
  employeeId: number;
  employee: string;
  employeeCode: string;
  type: string;
  dates: string;
  days?: string;
  reason: string;
  status: string;
  details: string[];
  decidedBy?: string;
  decidedOn?: string;
  remarks?: string;
  /** Comp-off: a full day was asked for, so the approver may grant only half. */
  canHalve?: boolean;
  /** A warning shown to the approver (e.g. hours worked below the half-day minimum). */
  warning?: string;
}

const REQUEST_TYPE_LABEL: Record<string, string> = { ON_DUTY: 'On duty', WORK_FROM_HOME: 'Work from home' };

const range = (from?: string, to?: string) => (from ? `${from}${to && to !== from ? ` → ${to}` : ''}` : '—');
const dateOnly = (iso?: string | null) => (iso ? iso.slice(0, 10) : undefined);

// Who raised it (HR may raise it for the employee) and who decides it: the reporting manager, or an admin
const routeLines = (approval?: { submittedByName?: string; onBehalf?: boolean; approverEmployeeId?: number | null } | null): string[] =>
  !approval ? [] : [
    approval.onBehalf && `Raised by ${approval.submittedByName || 'HR'} on behalf of the employee`,
    approval.approverEmployeeId ? 'Decided by the reporting manager (or an admin)' : 'Decided by an admin',
  ].filter(Boolean) as string[];

export const APPROVAL_CONFIG: Record<ApprovalKind, {
  list: (tab: Tab) => string;
  act: (id: number, action: 'approve' | 'reject') => string;
  /** halfDay: the approver chose to grant only half of a full-day comp-off. */
  body: (action: 'approve' | 'reject', remarks: string, halfDay?: boolean) => unknown;
  toRows: (data: any[]) => ApprovalRow[];
}> = {
  leave: {
    list: (tab) => `${ATTENDANCE_API}/leave-approvals/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/leave-approvals/${id}/${action}`,
    body: (_action, remarks) => ({ remarks }),
    toRows: (data) => data.map((l) => ({
      id: l.id,
      employeeId: l.employeeId,
      employee: l.employeeName || `Employee #${l.employeeId}`,
      employeeCode: l.employeeCode || '',
      type: `${leaveTypeLabel(l.leaveType)} leave${l.halfDay ? ` (${l.halfDaySession === 'SECOND_HALF' ? 'second' : 'first'} half)` : ''}`,
      dates: range(l.fromDate, l.toDate),
      days: `${formatDays(l.totalDays)} day(s)`,
      reason: l.reason || '',
      status: l.approvalStatus,
      details: routeLines(l.approval),
      decidedBy: l.actionBy || undefined,
      decidedOn: dateOnly(l.actionDate),
      remarks: l.approverRemarks || undefined,
    })),
  },
  regularization: {
    list: (tab) => `${ATTENDANCE_API}/regularization/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/regularization/${id}/${action}`,
    body: (action, remarks) => (action === 'reject' ? { reason: remarks } : undefined),
    toRows: (data) => data.map((r) => ({
      id: r.id,
      employeeId: r.employeeId,
      employee: r.employeeName || `Employee #${r.employeeId}`,
      employeeCode: r.employeeCode || '',
      type: 'Regularization',
      dates: r.attendanceDate,
      reason: r.reason || '',
      status: r.status,
      details: [`Correct check-in: ${timeOf(r.requestedInTime) || 'unchanged'}`, `Correct check-out: ${timeOf(r.requestedOutTime) || 'unchanged'}`, ...routeLines(r.approval)],
      decidedBy: r.actionBy || undefined,
      decidedOn: dateOnly(r.actionDate),
      remarks: r.rejectionReason || undefined,
    })),
  },
  request: {
    list: (tab) => `${ATTENDANCE_API}/attendance-approvals/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/attendance-approvals/${id}/${action}`,
    body: (_action, remarks) => ({ remarks, approveAll: true }),
    toRows: (data) => data.map((r) => {
      // One detail per day (each with its own shift and working times); the visit / work notes are shared
      const details: any[] = (Array.isArray(r.responseDetails) ? [...r.responseDetails] : [])
        .sort((a, b) => String(a.fromDate).localeCompare(String(b.fromDate)));
      const first = details[0] || {};
      const shared = [
        first.clientName && `Client: ${first.clientName}`,
        first.visitLocation && `Location: ${first.visitLocation}`,
        first.purpose && `Purpose: ${first.purpose}`,
        first.projectTaskName && `Work: ${first.projectTaskName}`,
      ].filter(Boolean) as string[];
      const perDay = details
        .filter((d) => d.checkInTime || d.shiftInTime)
        .map((d) => `${String(d.fromDate).split('-').reverse().join('/')}: work ${timeOf(d.checkInTime) || '—'}–${timeOf(d.checkOutTime) || '—'} (shift ${timeOf(d.shiftInTime) || '—'}–${timeOf(d.shiftOutTime) || '—'})`);
      return {
        id: r.id,
        employeeId: r.employeeId,
        employee: r.employeeName || `Employee #${r.employeeId}`,
        employeeCode: r.employeeCode || '',
        type: REQUEST_TYPE_LABEL[first.requestType] || first.requestType || 'Request',
        dates: `${range(first.fromDate, details[details.length - 1]?.toDate)}${details.length > 1 ? ` (${details.length} days)` : ''}`,
        reason: first.reason || '',
        status: r.overallStatus,
        details: [...shared, ...perDay, ...routeLines(r.approval)],
        decidedOn: dateOnly(r.actionDate),
        remarks: r.approverRemarks || undefined,
      };
    }),
  },
  compoff: {
    list: (tab) => `${ATTENDANCE_API}/comp-off-requests/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/comp-off-requests/${id}/${action}`,
    body: (action, remarks, halfDay) => (action === 'approve' ? { remarks: remarks || null, days: halfDay ? 0.5 : null } : { remarks }),
    toRows: (data) => data.map((r) => {
      const days = r.daysApproved ?? r.daysRequested;
      return {
        id: r.id,
        employeeId: r.employeeId,
        employee: r.employeeName || `Employee #${r.employeeId}`,
        employeeCode: r.employeeCode || '',
        type: `Comp off (${r.dayKind === 'HOLIDAY' ? `Holiday: ${r.dayLabel || 'holiday'}` : 'Weekly off'})`,
        dates: r.workedDate,
        days: `${formatDays(days)} day${days === 1 ? '' : 's'}${r.daysApproved != null && r.daysApproved < r.daysRequested ? ` (asked ${formatDays(r.daysRequested)})` : ''}`,
        reason: r.reason || '',
        status: r.status,
        details: [
          `Worked ${timeOf(r.checkIn) || '—'}–${timeOf(r.checkOut) || '—'} · ${hoursOf(r.workedMinutes)}`,
          r.hoursHint === 'FULL_DAY' && 'Meets the full-day hours',
          r.hoursHint === 'HALF_DAY' && 'Meets the half-day hours, not the full day',
          r.overtimeMinutes ? `${hoursOf(r.overtimeMinutes)} overtime that day will not be paid` : null,
          r.expiresOn && `${r.status === 'APPROVED' ? 'Valid' : 'Would be valid'} till ${r.expiresOn}`,
          ...routeLines(r.approval),
        ].filter(Boolean) as string[],
        decidedBy: r.actionBy || undefined,
        decidedOn: dateOnly(r.actionDate),
        remarks: r.approverRemarks || undefined,
        canHalve: r.status === 'PENDING' && r.daysRequested === 1,
        warning: r.hoursHint === 'BELOW_HALF_DAY' ? 'Hours worked are below the half-day minimum' : undefined,
      };
    }),
  },
  leavecancel: {
    list: (tab) => `${ATTENDANCE_API}/leave-approvals/cancellations/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/leave-approvals/${id}/cancellation/${action}`,
    body: (_action, remarks) => ({ remarks: remarks || null }),
    toRows: (data) => data.map((l) => ({
      id: l.id,
      employeeId: l.employeeId,
      employee: l.employeeName || `Employee #${l.employeeId}`,
      employeeCode: l.employeeCode || '',
      type: `Cancel ${leaveTypeLabel(l.leaveType)} leave`,
      dates: range(l.fromDate, l.toDate),
      days: `${formatDays(l.totalDays)} day(s)`,
      reason: l.cancellationReason || '',
      status: l.cancellationStatus,
      details: [
        l.actionDate && `Leave approved on ${dateOnly(l.actionDate)}${l.actionBy ? ` by ${l.actionBy}` : ''}`,
        l.reason && `Leave reason: ${l.reason}`,
        'Approving cancels the leave and gives the days back',
        ...routeLines(l.approval),
      ].filter(Boolean) as string[],
      decidedBy: l.cancellationDecidedBy || undefined,
      decidedOn: dateOnly(l.cancellationDecidedAt),
      remarks: l.cancellationRemarks || undefined,
    })),
  },
  // Cancelling approved on-duty / WFH days still to come (when the attendance policy allows it)
  requestcancel: {
    list: (tab) => `${ATTENDANCE_API}/attendance-approvals/cancellations/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/attendance-approvals/${id}/cancellation/${action}`,
    body: (_action, remarks) => ({ remarks: remarks || null }),
    toRows: (data) => data.map((r) => {
      const details: any[] = (Array.isArray(r.responseDetails) ? [...r.responseDetails] : [])
        .sort((a, b) => String(a.fromDate).localeCompare(String(b.fromDate)));
      const first = details[0] || {};
      const c = r.cancellation || {};
      return {
        id: r.id,
        employeeId: r.employeeId,
        employee: r.employeeName || `Employee #${r.employeeId}`,
        employeeCode: r.employeeCode || '',
        type: `Cancel ${(REQUEST_TYPE_LABEL[first.requestType] || first.requestType || 'request').toLowerCase()}`,
        dates: `${range(first.fromDate, details[details.length - 1]?.toDate)}${details.length > 1 ? ` (${details.length} days)` : ''}`,
        reason: c.reason || '',
        status: c.status,
        details: [
          ...details.map((d) => `${String(d.fromDate)}: ${String(d.approvalStatus || '').toLowerCase()}`),
          'Approving cancels the approved days still to come',
          ...routeLines(r.approval),
        ],
        decidedBy: c.decidedBy || undefined,
        decidedOn: dateOnly(c.decidedAt),
        remarks: c.remarks || undefined,
      };
    }),
  },
  // Cancelling an approved comp-off while unused (when the leave policy allows it)
  compoffcancel: {
    list: (tab) => `${ATTENDANCE_API}/comp-off-requests/cancellations/${tab}`,
    act: (id, action) => `${ATTENDANCE_API}/comp-off-requests/${id}/cancellation/${action}`,
    body: (_action, remarks) => ({ remarks: remarks || null }),
    toRows: (data) => data.map((r) => {
      const c = r.cancellation || {};
      const days = r.daysApproved ?? r.daysRequested;
      return {
        id: r.id,
        employeeId: r.employeeId,
        employee: r.employeeName || `Employee #${r.employeeId}`,
        employeeCode: r.employeeCode || '',
        type: 'Cancel comp off',
        dates: r.workedDate,
        days: `${formatDays(days)} day${days === 1 ? '' : 's'}`,
        reason: c.reason || '',
        status: c.status,
        details: [
          r.dayLabel && `Worked: ${r.dayLabel}`,
          'Approving takes the credit back off the balance',
          ...routeLines(r.approval),
        ].filter(Boolean) as string[],
        decidedBy: c.decidedBy || undefined,
        decidedOn: dateOnly(c.decidedAt),
        remarks: c.remarks || undefined,
      };
    }),
  },
};
