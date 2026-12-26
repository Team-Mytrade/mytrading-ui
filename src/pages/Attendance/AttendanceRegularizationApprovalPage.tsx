import { t } from "../../i18n/i18n";
import React from 'react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalDesk from './ApprovalDesk';
import { AttendanceRuleButton } from './AttendanceRule';
import MissingPunches from '../../smartchecks/MissingPunches';

const AttendanceRegularizationApprovalPage: React.FC = () => {
  // A correction raised from the forgotten check-outs shows in the list at once
  const [raised, setRaised] = React.useState(0);
  return (
  <>
    <PageMeta title={t("Regularization Approvals")} description="Approve or reject attendance regularization requests" />
    <PageBreadcrumb pageTitle="Regularization Approvals" actions={<AttendanceRuleButton kind="correction" />} />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <MissingPunches onRaised={() => setRaised((n) => n + 1)} />
      <ApprovalDesk key={raised} kind="regularization" />
    </div>
  </>
  );
};

export default AttendanceRegularizationApprovalPage;
