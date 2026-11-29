import { ATTENDANCE_API, formatDays, leaveTypeLabel, timeOf } from './attendanceApi';

/**
 * Leave, regularization and on-duty / work-from-home requests waiting for a decision (ApprovalDesk, and the Approvals
 * page). Each kind has its own endpoints; ids are never shared between kinds.
 */
export type ApprovalKind = 'leave' | 'regularization' | 'request';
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
  body: (action: 'approve' | 'reject', remarks: string) => unknown;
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
};
