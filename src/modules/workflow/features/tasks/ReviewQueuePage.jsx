import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileSpreadsheet,
  GitCompareArrows,
  PanelRightOpen,
  RotateCcw,
} from 'lucide-react';
import { TASK_PRIORITY_META, TASK_STATUS_META } from '../../constants/tasks.js';
import { useOrganization } from '../../hooks/useOrganization.js';
import { extractApiError } from '../../services/apiClient.js';
import { fileApi } from '../../services/fileApi.js';
import { taskApi } from '../../services/taskApi.js';
import { Alert } from '../../components/common/Alert.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { FilePreviewModal } from '../../components/common/FilePreviewModal.jsx';
import { KpiCard, PageHeader } from '../../components/common/HydroUI.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import {
  formatBytes,
  formatDateTime,
  formatPersonName,
  formatShortDate,
  getDepartmentPillClass,
  isTaskOverdue,
  normalizeSummaryFileForPreview,
} from '../../utils/fileHelpers.js';
import {
  REVISION_FEEDBACK_PRESETS,
  runManagerReviewDecision,
} from '../../utils/taskHelpers.js';
import { TaskDrawerPanel } from './TaskDrawerPanel.jsx';

/**
 * Manager-only Approval & Deliverable Review Queue (/workflow/reviews).
 * Surfaces submitted deliverables with inline file preview, version comparison deltas,
 * 1-click revision feedback presets, and direct Approve / Request Revision actions.
 */
export function ReviewQueuePage() {
  const queryClient = useQueryClient();
  const { activeOrganization, hasPermission } = useOrganization();
  const orgId = activeOrganization?.organizationId;
  const isManager = hasPermission('task:create');

  const [feedbackByTaskId, setFeedbackByTaskId] = useState({});
  const [banner, setBanner] = useState(null);
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const [drawerTaskId, setDrawerTaskId] = useState(null);
  const [previewState, setPreviewState] = useState(null);

  const tasksQuery = useQuery({
    queryKey: ['tasks', orgId, 'manager-review-queue'],
    queryFn: () =>
      taskApi.listTasks({
        limit: 100,
        createdByMe: 'true',
        includeSummary: 'true',
      }),
    enabled: Boolean(orgId && isManager),
  });

  const { awaitingReview, revisionCount, completedCount, historyItems } = useMemo(() => {
    const list = tasksQuery.data?.data || [];
    const awaiting = list.filter(
      (t) => t.status === 'submitted' || t.status === 'under_review'
    );
    const revisions = list.filter((t) => t.status === 'revision_requested');
    const completed = list.filter((t) => t.status === 'completed');
    const history = [...revisions, ...completed].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
    );
    return {
      awaitingReview: awaiting,
      revisionCount: revisions.length,
      completedCount: completed.length,
      historyItems: history.slice(0, 12),
    };
  }, [tasksQuery.data]);

  const decisionMutation = useMutation({
    mutationFn: async ({ task, decision, comments }) => {
      if (decision === 'reject' && !String(comments || '').trim()) {
        throw new Error('Please enter revision instructions before sending back to the assignee.');
      }
      setActiveTaskId(task.id);
      return runManagerReviewDecision(task.id, task.status, decision, comments);
    },
    onSuccess: (_data, variables) => {
      setFeedbackByTaskId((prev) => ({ ...prev, [variables.task.id]: '' }));
      setBanner({
        variant: 'success',
        message:
          variables.decision === 'approve'
            ? `${variables.task.taskNumber} approved and completed.`
            : `Revision requested on ${variables.task.taskNumber} — feedback delivered to ${formatPersonName(
                variables.task.assignee
              )}.`,
      });
      queryClient.invalidateQueries({ queryKey: ['tasks', orgId] });
      queryClient.invalidateQueries({ queryKey: ['task', orgId, variables.task.id] });
    },
    onError: (err) => {
      setBanner({ variant: 'error', message: extractApiError(err) });
    },
    onSettled: () => {
      setActiveTaskId(null);
    },
  });

  const handleDownloadLatest = async (taskId, latestFile) => {
    try {
      const { downloadUrl } = await fileApi.getVersionDownloadUrl(
        taskId,
        latestFile.taskFileId,
        latestFile.versionId
      );
      if (downloadUrl) {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setBanner({ variant: 'error', message: extractApiError(err) });
    }
  };

  if (!isManager) {
    return (
      <Alert variant="warning" title="Manager access required">
        Only managers can open the Deliverable Review Queue.
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Review & Sign-Off Queue"
        subtitle="Inspect submitted deliverables, preview attachments or sheet diffs, and approve or request revisions in one place."
        actions={
          <Link to="/workflow/tasks">
            <Button variant="secondary" size="sm">
              Back to Tasks Hub
            </Button>
          </Link>
        }
      />

      {/* Hydro KPI Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard
          label="Awaiting Manager Review"
          value={awaitingReview.length}
          subtext="Submitted deliverables pending decision"
          icon={ClipboardCheck}
          tone="blue"
        />
        <KpiCard
          label="In Revision"
          value={revisionCount}
          subtext="Sent back for assignee updates"
          icon={RotateCcw}
          tone="amber"
        />
        <KpiCard
          label="Approved & Completed"
          value={completedCount}
          subtext="Signed off across your assigned work"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {banner && <Alert variant={banner.variant}>{banner.message}</Alert>}

      {tasksQuery.isLoading && <LoadingSpinner label="Loading deliverables awaiting review..." />}

      {tasksQuery.isError && (
        <Alert variant="error" title="Unable to load review queue">
          {extractApiError(tasksQuery.error)}
        </Alert>
      )}

      {/* Pending Review Cards */}
      {!tasksQuery.isLoading && awaitingReview.length === 0 && (
        <EmptyState
          icon={ClipboardCheck}
          title="All submitted deliverables are reviewed"
          description="When assignees submit updated work or files for review, they appear here automatically."
          action={
            <Link to="/workflow/tasks">
              <Button variant="secondary" size="sm">
                View All Tasks
              </Button>
            </Link>
          }
        />
      )}

      {awaitingReview.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="hidden grid-cols-12 gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:grid">
            <div className="col-span-3">Task</div>
            <div className="col-span-2">Submitted By</div>
            <div className="col-span-3">Deliverable</div>
            <div className="col-span-2">Due / Status</div>
            <div className="col-span-2 text-right">Action</div>
          </div>

          <div className="divide-y divide-slate-100">
            {awaitingReview.map((task) => {
              const statusMeta = TASK_STATUS_META[task.status] || {
                label: task.status,
                variant: 'neutral',
              };
              const priorityMeta = TASK_PRIORITY_META[task.priority] || {
                label: task.priority,
                variant: 'neutral',
              };
              const latestFile = task.summary?.latestFile || null;
              const latestCmp = task.summary?.latestComparison || null;
              const draftFeedback = feedbackByTaskId[task.id] || '';
              const isBusy = decisionMutation.isPending && activeTaskId === task.id;
              const overdue = isTaskOverdue(task);
              const isExpanded = expandedTaskId === task.id;

              const handleOpenPreview = () => {
                const normalized = normalizeSummaryFileForPreview(latestFile);
                if (!normalized) return;
                const cmpId =
                  latestCmp &&
                  latestCmp.status === 'completed' &&
                  latestCmp.taskFileId === latestFile.taskFileId
                    ? latestCmp.id
                    : null;
                setPreviewState({
                  taskId: task.id,
                  fileItem: normalized.fileItem,
                  version: normalized.version,
                  comparisonId: cmpId,
                });
              };

              return (
                <div key={task.id}>
                  {/* Compact Row */}
                  <div
                    onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                    className="grid cursor-pointer grid-cols-1 items-center gap-2 px-4 py-2.5 text-sm transition hover:bg-slate-50/70 md:grid-cols-12 md:gap-3"
                  >
                    <div className="min-w-0 md:col-span-3">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {task.taskNumber}
                        </span>
                        <span className="truncate font-semibold text-slate-900">{task.title}</span>
                      </div>
                    </div>

                    <div className="min-w-0 truncate text-xs font-medium text-slate-700 md:col-span-2">
                      {formatPersonName(task.assignee)}
                    </div>

                    <div
                      className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600 md:col-span-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {latestFile ? (
                        <>
                          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span className="truncate font-medium text-slate-800">
                            {latestFile.originalFilename}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                            v{latestFile.versionNumber}
                          </span>
                          <button
                            type="button"
                            onClick={handleOpenPreview}
                            className="ml-auto shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                            title="Preview file"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadLatest(task.id, latestFile)}
                            className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                            title={`Download ${latestFile.originalFilename}`}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-slate-400">No file</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 md:col-span-2">
                      <StatusBadge label={statusMeta.label} variant={statusMeta.variant} />
                      <span
                        className={`text-[11px] ${
                          overdue ? 'font-semibold text-rose-600' : 'text-slate-500'
                        }`}
                      >
                        {formatShortDate(task.dueDate)}
                        {overdue ? ' (Overdue)' : ''}
                      </span>
                    </div>

                    <div
                      className="flex items-center justify-end gap-1.5 md:col-span-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant={isExpanded ? 'secondary' : 'primary'}
                        onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                      >
                        {isExpanded ? 'Close' : 'Review'}
                      </Button>
                    </div>
                  </div>

                  {/* Expanded Review Panel */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/50 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge label={priorityMeta.label} variant={priorityMeta.variant} />
                          {task.department?.name && (
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${getDepartmentPillClass(
                                task.department.name
                              )}`}
                            >
                              {task.department.name}
                            </span>
                          )}
                          {latestFile && (
                            <span className="text-xs text-slate-500">
                              {formatBytes(latestFile.fileSize)} • {formatDateTime(latestFile.uploadedAt)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {latestCmp && (
                            <Link to={`/workflow/tasks/${task.id}/analysis/${latestCmp.id}`}>
                              <Button size="sm" variant="secondary">
                                <GitCompareArrows className="h-3.5 w-3.5" />
                                Visual Analysis (+{latestCmp.addedCount ?? 0} / ~{latestCmp.modifiedCount ?? 0})
                              </Button>
                            </Link>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDrawerTaskId(task.id)}
                          >
                            <PanelRightOpen className="h-3.5 w-3.5" />
                            Quick Drawer
                          </Button>
                          <Link to={`/workflow/tasks/${task.id}`}>
                            <Button variant="secondary" size="sm">
                              Full Details
                            </Button>
                          </Link>
                        </div>
                      </div>

                      <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-medium text-slate-700">
                            Review Feedback / Revision Instructions
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {REVISION_FEEDBACK_PRESETS.slice(0, 3).map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  setFeedbackByTaskId((prev) => ({
                                    ...prev,
                                    [task.id]: prev[task.id]?.trim()
                                      ? `${prev[task.id].trim()}\n${preset}`
                                      : preset,
                                  }))
                                }
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 transition hover:bg-slate-100"
                              >
                                + {preset.slice(0, 42)}...
                              </button>
                            ))}
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={draftFeedback}
                          onChange={(e) =>
                            setFeedbackByTaskId((prev) => ({ ...prev, [task.id]: e.target.value }))
                          }
                          placeholder="Add revision notes (required if requesting changes) or optional approval sign-off note..."
                          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
                        />

                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={isBusy}
                            onClick={() =>
                              decisionMutation.mutate({
                                task,
                                decision: 'reject',
                                comments: draftFeedback,
                              })
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Request Revision
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            loading={isBusy}
                            onClick={() =>
                              decisionMutation.mutate({
                                task,
                                decision: 'approve',
                                comments: draftFeedback,
                              })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve Work
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recently Reviewed History */}
      {historyItems.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Review Decisions
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/50 text-xs font-medium text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Assignee</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Latest Feedback</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyItems.map((task) => {
                  const statusMeta = TASK_STATUS_META[task.status] || {
                    label: task.status,
                    variant: 'neutral',
                  };
                  return (
                    <tr key={task.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-slate-500">{task.taskNumber}</span>
                        <button
                          type="button"
                          onClick={() => setDrawerTaskId(task.id)}
                          className="block font-medium text-slate-900 hover:underline"
                        >
                          {task.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatPersonName(task.assignee)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge label={statusMeta.label} variant={statusMeta.variant} />
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600">
                        {task.summary?.latestReview?.comments || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {task.summary?.latestComparison && (
                            <Link
                              to={`/workflow/tasks/${task.id}/analysis/${task.summary.latestComparison.id}`}
                              className="text-xs font-medium text-slate-700 underline hover:text-slate-950"
                            >
                              Analysis
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => setDrawerTaskId(task.id)}
                            className="text-xs font-medium text-slate-700 hover:text-slate-950"
                          >
                            Drawer
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <TaskDrawerPanel taskId={drawerTaskId} onClose={() => setDrawerTaskId(null)} />

      <FilePreviewModal
        isOpen={Boolean(previewState)}
        onClose={() => setPreviewState(null)}
        taskId={previewState?.taskId}
        fileItem={previewState?.fileItem}
        version={previewState?.version}
        isManager={isManager}
        comparisonId={previewState?.comparisonId}
      />
    </div>
  );
}
