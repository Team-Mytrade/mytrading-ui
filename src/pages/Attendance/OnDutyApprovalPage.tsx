import { t } from "../../i18n/i18n";
import React from 'react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalTabs from './ApprovalTabs';
import { AttendanceRuleButton } from './AttendanceRule';

// ?tab=cancellations: requests to cancel approved days to come (when the attendance policy allows them)
const OnDutyApprovalPage: React.FC = () => (
  <>
    <PageMeta title={t("On-Duty Approvals")} description="Approve or reject on-duty and work-from-home requests" />
    <PageBreadcrumb pageTitle="On-Duty Approvals" actions={<AttendanceRuleButton kind="away" />} />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <ApprovalTabs kind="request" cancelKind="requestcancel" requestsLabel="On-duty / WFH requests" />
    </div>
  </>
);

export default OnDutyApprovalPage;
