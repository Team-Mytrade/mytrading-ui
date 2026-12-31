import { type ReactNode } from "react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { t } from "../../i18n/i18n";

/** A Command Center dashboard as its own page: the first page of its module's menu. */
export default function ModuleDashboardPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <>
      <PageMeta title={t(title)} description={description} />
      <PageBreadcrumb pageTitle={title} />
      {children}
    </>
  );
}
