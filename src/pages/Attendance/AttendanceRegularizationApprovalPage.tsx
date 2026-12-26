import { t } from "../../i18n/i18n";
import React from 'react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalDesk from './ApprovalDesk';
import { AttendanceRuleButton } from './AttendanceRule';

const AttendanceRegularizationApprovalPage: React.FC = () => (
  <>
    <PageMeta title={t("Regularization Approvals")} description="Approve or reject attendance regularization requests" />
    <PageBreadcrumb pageTitle="Regularization Approvals" actions={<AttendanceRuleButton kind="correction" />} />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <ApprovalDesk kind="regularization" />
    </div>
  </>
);

export default AttendanceRegularizationApprovalPage;
