import { t } from "../../i18n/i18n";
import React, { useContext, useState } from 'react';
import { ScaleIcon } from '@heroicons/react/24/outline';
import { AuthContext } from '../../context/AuthContext';
import { hasPermission } from '../../access/access';
import { ActionButton } from '../Invoice/invoiceUi';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalTabs from './ApprovalTabs';
import LeaveRule, { leaveRuleLabel } from './LeaveRule';

// Leave approvals (sidebar "Leave Approvals"); regularization and on-duty have their own desks.
// ?tab=cancellations shows cancellations of approved leave (when the leave policy wants them approved).
const AttendanceApprovalRequestPage: React.FC = () => {
  const { access } = useContext(AuthContext);
  // The rule decides for every team, so only attendance administrators see it
  const isAdmin = hasPermission(access, 'ATTENDANCE:ADMIN');
  const [showRule, setShowRule] = useState(false);
  return (
  <>
    <PageMeta title={t("Leave Approvals")} description="Approve or reject employees' leave requests" />
    <PageBreadcrumb pageTitle="Leave Approvals" actions={isAdmin ? <ActionButton icon={ScaleIcon} label={leaveRuleLabel()} onClick={() => setShowRule(true)} /> : undefined} />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <ApprovalTabs kind="leave" cancelKind="leavecancel" requestsLabel="Leave requests" />
    </div>
    {showRule && <LeaveRule open onClose={() => setShowRule(false)} />}
  </>
  );
};

export default AttendanceApprovalRequestPage;
