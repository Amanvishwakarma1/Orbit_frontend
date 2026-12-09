import { MessageSquare, Paperclip, Play } from 'lucide-react';
import { TASK_PRIORITY_META } from '../../constants/tasks.js';
import {
  formatDueDateIso,
  getDepartmentPillClass,
} from '../../utils/fileHelpers.js';
import { PRIORITY_PILL_STYLE } from '../../utils/taskHelpers.js';

const REQ_STATUS_STYLE = {
  pending: {
    label: 'Pending',
    dotClass: 'bg-amber-600/80',
    pillClass: 'bg-amber-50/80 text-amber-800',
  },
  accepted: {
    label: 'Accepted',
    dotClass: 'bg-sky-600/80',
    pillClass: 'bg-sky-50/80 text-sky-800',
  },
  clarification_requested: {
    label: 'Clarification',
    dotClass: 'bg-amber-600/80',
    pillClass: 'bg-amber-50/80 text-amber-800',
  },
  rejected: {
    label: 'Declined',
    dotClass: 'bg-rose-600/80',
    pillClass: 'bg-rose-50/80 text-rose-800',
  },
  fulfilled: {
    label: 'Fulfilled',
    dotClass: 'bg-emerald-600/80',
    pillClass: 'bg-emerald-50/80 text-emerald-800',
  },
  cancelled: {
    label: 'Cancelled',
    dotClass: 'bg-slate-400',
    pillClass: 'bg-slate-100 text-slate-500',
  },
};

/**
 * Compact table representation for Requests & Dependencies matching TaskListTable.
 */
export function RequirementListTable({
  requirements = [],
  mode = 'incoming',
  onSelectRequirement,
  className = '',
}) {
  return (
    <div className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3.5">Request &amp; Files</th>
              <th className="px-4 py-3.5">Department</th>
              <th className="px-4 py-3.5">{mode === 'raised' ? 'Requested To' : 'From'}</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Replies</th>
              <th className="px-4 py-3.5">Date</th>
              <th className="px-5 py-3.5 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {requirements.map((reqItem) => {
              const statusInfo = REQ_STATUS_STYLE[reqItem.status] || {
                label: reqItem.status,
                dotClass: 'bg-slate-400',
                pillClass: 'bg-slate-100 text-slate-700',
              };
              const prioKey = reqItem.priority || 'medium';
              const prioLabel = TASK_PRIORITY_META[prioKey]?.label || prioKey;
              const prioClass = PRIORITY_PILL_STYLE[prioKey] || PRIORITY_PILL_STYLE.medium;
              const fileCount = (reqItem.attachments || []).length;
              const replyCount = (reqItem.responses || []).length;
              const lastReply = replyCount > 0 ? reqItem.responses[replyCount - 1] : null;
              const deptName = reqItem.targetDepartment?.name || null;
              const requesterName = reqItem.requester?.name || 'Teammate';
              const recipientNames = (reqItem.recipients || [])
                .map((r) => r.employee?.name)
                .filter(Boolean)
                .join(', ');
              const isTerminal = ['fulfilled', 'rejected', 'cancelled'].includes(reqItem.status);
              const dateValue = reqItem.responseDueAt || reqItem.createdAt;
              const overdue =
                Boolean(reqItem.responseDueAt) &&
                !isTerminal &&
                new Date(reqItem.responseDueAt).getTime() < Date.now();

              return (
                <tr
                  key={reqItem.id}
                  onClick={() => onSelectRequirement?.(reqItem)}
                  className="cursor-pointer transition-colors hover:bg-slate-50/80"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700">
                        {reqItem.task?.taskNumber || 'REQ'}
                      </span>
                      <span className={`rounded-md px-2 py-0.5 font-semibold ${prioClass}`}>
                        {prioLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        <Paperclip className="h-3 w-3 text-slate-400" />
                        {fileCount === 1 ? '1 file' : `${fileCount} files`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequirement?.(reqItem);
                      }}
                      className="mt-1.5 block text-left font-semibold text-slate-900 hover:text-slate-700 hover:underline"
                    >
                      {reqItem.title}
                    </button>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5">
                    {deptName ? (
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${getDepartmentPillClass(
                          deptName
                        )}`}
                      >
                        {deptName}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-slate-800">
                    {mode === 'raised' ? (
                      <div>
                        <span>{recipientNames || '—'}</span>
                        <span className="block text-[11px] font-normal text-slate-500">
                          by {requesterName}
                        </span>
                      </div>
                    ) : (
                      <div>
                        <span>{requesterName}</span>
                        {recipientNames && (
                          <span className="block text-[11px] font-normal text-slate-500">
                            to {recipientNames}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${statusInfo.pillClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dotClass}`} />
                      {statusInfo.label}
                    </span>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5">
                    {replyCount > 0 ? (
                      <span
                        title={
                          lastReply?.message
                            ? `${lastReply.responder?.name || 'Teammate'}: ${lastReply.message}`
                            : undefined
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-slate-500" />
                        <span>
                          {replyCount === 1 ? '1 reply' : `${replyCount} replies`}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>

                  <td
                    className={`whitespace-nowrap px-4 py-3.5 font-mono text-xs font-medium ${
                      overdue ? 'text-rose-700' : 'text-slate-600'
                    }`}
                  >
                    {formatDueDateIso(dateValue)}
                  </td>

                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequirement?.(reqItem);
                      }}
                      title="Open request details"
                      aria-label={`Open details for ${reqItem.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
