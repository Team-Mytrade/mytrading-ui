import { t } from "../../i18n/i18n";
import React from 'react';
import { useSearchParams } from 'react-router-dom';
import ApprovalDesk from './ApprovalDesk';
import { ApprovalKind } from './approvalDeskConfig';

/**
 * An approvals page with its requests and, beside them, the employees' requests to cancel something already approved
 * (?tab=cancellations, as the approval emails link it).
 */
const ApprovalTabs: React.FC<{ kind: ApprovalKind; cancelKind: ApprovalKind; requestsLabel: string }> = ({ kind, cancelKind, requestsLabel }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const cancellations = searchParams.get('tab') === 'cancellations';

  const show = (next: 'requests' | 'cancellations') => {
    const params = new URLSearchParams(searchParams);
    params.delete('requestId');
    if (next === 'cancellations') params.set('tab', 'cancellations');
    else params.delete('tab');
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border border-gray-200/80 dark:border-[#2a2a2a] overflow-hidden text-xs font-bold">
        {([['requests', t(requestsLabel)], ['cancellations', t("Cancellation requests")]] as const).map(([key, label]) => {
          const active = (key === 'cancellations') === cancellations;
          return (
            <button key={key} type="button" onClick={() => show(key)} aria-pressed={active}
              className={`px-4 py-2 cursor-pointer transition-colors ${active
                ? 'bg-slate-800 text-white dark:bg-[#2a2a2a]'
                : 'bg-white dark:bg-[#191919] text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#222222]'}`}>
              {label}
            </button>
          );
        })}
      </div>
      {/* key: a fresh desk (its own tabs and list) for each */}
      <ApprovalDesk key={cancellations ? cancelKind : kind} kind={cancellations ? cancelKind : kind} />
    </div>
  );
};

export default ApprovalTabs;
