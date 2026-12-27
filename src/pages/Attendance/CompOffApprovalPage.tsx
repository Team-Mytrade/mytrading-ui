import { t } from "../../i18n/i18n";
import React from 'react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalTabs from './ApprovalTabs';
import { CompOffRuleButton } from './CompOffRule';

/**
 * Comp-off requests for weekly offs and holidays worked, waiting for the reporting manager or an admin;
 * ?tab=cancellations: requests to cancel an approved, unused comp-off (when the leave policy allows them).
 */
const CompOffApprovalPage: React.FC = () => (
  <>
    <PageMeta title={t("Comp-Off Approvals")} description="Approve or reject compensatory off for weekly offs and holidays worked" />
    <PageBreadcrumb pageTitle="Comp-Off Approvals" actions={<CompOffRuleButton />} />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <ApprovalTabs kind="compoff" cancelKind="compoffcancel" requestsLabel="Comp-off requests" />
    </div>
  </>
);

export default CompOffApprovalPage;
