import { t } from "../../i18n/i18n";
import React from 'react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ApprovalDesk from './ApprovalDesk';

/** Comp-off requests for weekly offs and holidays worked, waiting for the reporting manager or an admin. */
const CompOffApprovalPage: React.FC = () => (
  <>
    <PageMeta title={t("Comp-Off Approvals")} description="Approve or reject compensatory off for weekly offs and holidays worked" />
    <PageBreadcrumb pageTitle="Comp-Off Approvals" />
    <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200">
      <ApprovalDesk kind="compoff" />
    </div>
  </>
);

export default CompOffApprovalPage;
