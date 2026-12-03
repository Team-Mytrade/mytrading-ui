import { t } from "../../i18n/i18n";
import React from 'react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalTabs from './ApprovalTabs';

// Leave approvals (sidebar "Leave Approvals"); regularization and on-duty have their own desks.
// ?tab=cancellations shows cancellations of approved leave (when the leave policy wants them approved).
const AttendanceApprovalRequestPage: React.FC = () => (
  <>
    <PageMeta title={t("Leave Approvals")} description="Approve or reject employees' leave requests" />
    <PageBreadcrumb pageTitle="Leave Approvals" />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <ApprovalTabs kind="leave" cancelKind="leavecancel" requestsLabel="Leave requests" />
    </div>
  </>
);

export default AttendanceApprovalRequestPage;
