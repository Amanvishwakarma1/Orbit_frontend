import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  GitPullRequest,
  Plus,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RaiseRequirementForm } from '../requirements/RaiseRequirementForm.jsx';
import { RequirementListTable } from '../requirements/RequirementListTable.jsx';
import { TaskListTable } from '../tasks/TaskListTable.jsx';
import { Alert } from '../../components/common/Alert.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { KpiCard, SegmentedTabs } from '../../components/common/HydroUI.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { FormField } from '../../components/forms/FormField.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useOrganization } from '../../hooks/useOrganization.js';
import { extractApiError } from '../../services/apiClient.js';
import { employeeApi } from '../../services/employeeApi.js';
import { fileApi } from '../../services/fileApi.js';
import { requirementApi } from '../../services/requirementApi.js';
import { taskApi } from '../../services/taskApi.js';
import { isTaskOverdue } from '../../utils/fileHelpers.js';

function filterTaskCard(task, filterKey) {
  if (filterKey === 'overdue') {
    return isTaskOverdue(task);
  }
  if (filterKey === 'pending_review') {
    return ['submitted', 'under_review'].includes(task.status);
  }
  if (filterKey === 'needs_attention') {
    return ['revision_requested', 'blocked'].includes(task.status);
  }
  if (filterKey === 'active') {
    return ['assigned', 'accepted', 'in_progress'].includes(task.status);
  }
  if (filterKey === 'review') {
    return ['submitted', 'under_review', 'revision_requested'].includes(task.status);
  }
  if (filterKey === 'completed') {
    return task.status === 'completed';
  }
  return true;
}

export function OrgDashboardPage() {
  const navigate = useNavigate();
  const { activeOrganization } = useAuth();
  const { hasPermission, currentEmployeeId } = useOrganization();
  const orgId = activeOrganization?.organizationId;
  const queryClient = useQueryClient();

  const isManager = hasPermission('task:create');
  const canCreateRequest = hasPermission('requirement:create');

  const [showAssignForm, setShowAssignForm] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestTab, setRequestTab] = useState('incoming');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignedTo, setTaskAssignedTo] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [referenceFile, setReferenceFile] = useState(null);
  const [assignFeedback, setAssignFeedback] = useState({ type: '', text: '' });
  const [taskScope, setTaskScope] = useState('assigned_to_me');
  const [cardFilter, setCardFilter] = useState('all');

  const incomingRequirementsQuery = useQuery({
    queryKey: ['requirements', orgId, 'dashboard-incoming'],
    queryFn: () => requirementApi.listRequirements({ scope: 'assigned_to_me', limit: 30 }),
    enabled: Boolean(orgId),
  });

  const raisedRequirementsQuery = useQuery({
    queryKey: ['requirements', orgId, 'dashboard-raised'],
    queryFn: () => requirementApi.listRequirements({ scope: 'raised_by_me', limit: 30 }),
    enabled: Boolean(orgId),
  });

  const assignableQuery = useQuery({
    queryKey: ['employees', orgId, 'assignable'],
    queryFn: () => employeeApi.listAssignableEmployees(),
    enabled: Boolean(orgId && isManager && showAssignForm),
  });

  const dashboardTasksQuery = useQuery({
    queryKey: ['tasks', orgId, isManager ? `manager-cards-${taskScope}` : 'employee-cards'],
    queryFn: () =>
      taskApi.listTasks({
        limit: 50,
        includeSummary: 'true',
        ...(isManager
          ? taskScope === 'involved'
            ? { involved: 'true' }
            : taskScope === 'assigned_to_me'
              ? { mine: 'true' }
              : taskScope === 'created_by_me'
                ? { createdByMe: 'true' }
                : {}
          : { involved: 'true' }),
      }),
    enabled: Boolean(orgId),
    refetchInterval: (query) => {
      if (!isManager) return false;
      const items = query.state.data?.data || [];
      const hasPendingDiff = items.some((t) => {
        const st = t.summary?.latestComparison?.status;
        return st === 'queued' || st === 'processing';
      });
      return hasPendingDiff ? 4000 : false;
    },
  });

  const assignWorkMutation = useMutation({
    mutationFn: async () => {
      const selectedEmp = (assignableQuery.data || []).find((e) => e.id === taskAssignedTo);
      const created = await taskApi.createTask({
        title: taskTitle.trim(),
        description: taskDescription.trim() || undefined,
        assignedTo: taskAssignedTo,
        departmentId: selectedEmp?.departmentId || undefined,
        priority: taskPriority,
        visibility: 'organization',
        dueDate: taskDueDate || undefined,
      });

      if (referenceFile) {
        await fileApi.uploadTaskFileVersion(created.id, {
          file: referenceFile,
          title: referenceFile.name,
          category: 'manager_reference',
          changeDescription: 'Initial manager reference file',
          designateAsReference: true,
        });
      }
      return created;
    },
    onSuccess: async (created) => {
      setAssignFeedback({
        type: 'success',
        text: `Assigned ${created.taskNumber} (${created.title}) to ${created.assignee?.name || 'employee'}.`,
      });
      setShowAssignForm(false);
      setTaskTitle('');
      setTaskAssignedTo('');
      setTaskPriority('medium');
      setTaskDueDate('');
      setTaskDescription('');
      setReferenceFile(null);
      await queryClient.invalidateQueries({ queryKey: ['tasks', orgId] });
    },
    onError: (err) => {
      setAssignFeedback({ type: 'error', text: extractApiError(err, 'Failed to assign task') });
    },
  });

  const involvedTasksQuery = useQuery({
    queryKey: ['tasks', orgId, 'manager-cards-involved'],
    queryFn: () =>
      taskApi.listTasks({
        limit: 50,
        includeSummary: 'true',
        involved: 'true',
      }),
    enabled: Boolean(orgId && isManager && taskScope !== 'involved'),
  });

  const assignableEmployees = assignableQuery.data || [];
  const allCards = useMemo(() => dashboardTasksQuery.data?.data || [], [dashboardTasksQuery.data]);
  const involvedCards = useMemo(() => {
    if (!isManager || taskScope === 'involved') return allCards;
    return involvedTasksQuery.data?.data || allCards;
  }, [isManager, taskScope, allCards, involvedTasksQuery.data]);
  const visibleCards = useMemo(
    () => allCards.filter((t) => filterTaskCard(t, cardFilter)),
    [allCards, cardFilter]
  );

  const assignedByMeCount = useMemo(
    () =>
      involvedCards.filter((t) => t.createdById === currentEmployeeId && Boolean(t.assignedToId))
        .length,
    [involvedCards, currentEmployeeId]
  );
  const assignedToMeTasks = useMemo(
    () => involvedCards.filter((t) => t.assignedToId === currentEmployeeId),
    [involvedCards, currentEmployeeId]
  );
  const assignedToMeCount = assignedToMeTasks.length;
  const assignedToMeOpenCount = useMemo(
    () => assignedToMeTasks.filter((t) => !['completed', 'cancelled'].includes(t.status)).length,
    [assignedToMeTasks]
  );
  const assignedToMeDoneCount = useMemo(
    () => assignedToMeTasks.filter((t) => t.status === 'completed').length,
    [assignedToMeTasks]
  );
  const overdueCount = useMemo(() => allCards.filter((t) => isTaskOverdue(t)).length, [allCards]);
  const pendingReviewCount = useMemo(
    () =>
      allCards.filter((t) =>
        isManager
          ? filterTaskCard(t, 'pending_review') && t.createdById === currentEmployeeId
          : filterTaskCard(t, 'pending_review')
      ).length,
    [allCards, isManager, currentEmployeeId]
  );
  const needsAttentionCount = useMemo(
    () => allCards.filter((t) => filterTaskCard(t, 'needs_attention')).length,
    [allCards]
  );
  const activeCount = useMemo(
    () => allCards.filter((t) => filterTaskCard(t, 'active')).length,
    [allCards]
  );
  const completedCount = useMemo(
    () => allCards.filter((t) => filterTaskCard(t, 'completed')).length,
    [allCards]
  );
  const hasOpenForm = (canCreateRequest && showRequestForm) || (isManager && showAssignForm);

  return (
    <div className={`${hasOpenForm ? '' : 'wf-task-page-shell'} flex min-w-0 flex-col gap-3`}>
      {/* Hydro KPI Summary Bar */}
      <div
        className="shrink-0"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '14px',
        }}
      >
        {[
          ...(isManager
            ? [
                {
                  id: 'assigned_by_me',
                  title: 'Assigned by Me',
                  value: assignedByMeCount,
                  sub: 'Tasks you assigned out',
                  icon: ClipboardList,
                  tone: 'slate',
                  isActive: taskScope === 'created_by_me' && cardFilter === 'all',
                  handleClick: () => {
                    setTaskScope((prev) => (prev === 'created_by_me' ? 'all' : 'created_by_me'));
                    setCardFilter('all');
                  },
                },
              ]
            : []),
          {
            id: 'assigned_to_me',
            title: 'Tasks to Do',
            value: assignedToMeCount,
            sub: `${assignedToMeOpenCount} open · ${assignedToMeDoneCount} done`,
            icon: ClipboardCheck,
            tone: 'blue',
            isActive: isManager ? taskScope === 'assigned_to_me' && cardFilter === 'all' : cardFilter === 'all',
            handleClick: () => {
              if (isManager) {
                setTaskScope((prev) => (prev === 'assigned_to_me' ? 'all' : 'assigned_to_me'));
              }
              setCardFilter('all');
            },
          },
          {
            id: 'overdue',
            title: 'Overdue Tasks',
            value: overdueCount,
            sub: 'Past due & still open',
            icon: AlertTriangle,
            tone: 'rose',
          },
          {
            id: 'pending_review',
            title: isManager ? 'Pending Your Review' : 'Submitted for Review',
            value: pendingReviewCount,
            sub: isManager ? 'Awaiting manager sign-off' : 'With manager for review',
            icon: Clock,
            tone: 'blue',
          },
          {
            id: 'needs_attention',
            title: 'Revision / Blocked',
            value: needsAttentionCount,
            sub: 'Requires update or unblock',
            icon: Users,
            tone: 'amber',
          },
          {
            id: 'completed',
            title: 'Approved & Completed',
            value: completedCount,
            sub: `Out of ${allCards.length} tracked tasks`,
            icon: CheckCircle2,
            tone: 'emerald',
          },
        ].map((kpi) => (
          <KpiCard
            key={kpi.id}
            label={kpi.title}
            value={kpi.value}
            subtext={kpi.sub}
            icon={kpi.icon}
            tone={kpi.tone}
            active={kpi.isActive !== undefined ? kpi.isActive : cardFilter === kpi.id}
            onClick={
              kpi.handleClick ||
              (() => setCardFilter((prev) => (prev === kpi.id ? 'all' : kpi.id)))
            }
          />
        ))}
      </div>

      {assignFeedback.text && (
        <div className="shrink-0">
          <Alert variant={assignFeedback.type === 'error' ? 'error' : 'success'}>
            {assignFeedback.text}
          </Alert>
        </div>
      )}

      {/* Raise Dependency / Data Request Form */}
      {canCreateRequest && showRequestForm && (
        <Card className="shrink-0" title="Request Data or File">
          <RaiseRequirementForm
            onSuccess={async (created) => {
              setShowRequestForm(false);
              setRequestTab('raised');
              setAssignFeedback({
                type: 'success',
                text: `Request "${created.title}" sent.`,
              });
              await queryClient.invalidateQueries({ queryKey: ['requirements', orgId] });
            }}
            onCancel={() => setShowRequestForm(false)}
          />
        </Card>
      )}

      {/* Manager Task Assignment Form */}
      {isManager && showAssignForm && (
        <Card
          className="shrink-0"
          title="Assign Task to Employee"
          subtitle="Assign work to any active employee in your organization."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              assignWorkMutation.mutate();
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <FormField label="Task Title" name="dash-task-title" required>
              <input
                id="dash-task-title"
                type="text"
                required
                placeholder="e.g., Daily Revenue & Error Summary"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>

            <FormField label="Assign To Employee" name="dash-task-assignee" required>
              <select
                id="dash-task-assignee"
                required
                value={taskAssignedTo}
                onChange={(e) => setTaskAssignedTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select employee...</option>
                {assignableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.user?.name} ({emp.employeeCode})
                    {emp.department?.name ? ` • ${emp.department.name}` : ''}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Priority" name="dash-task-priority">
              <select
                id="dash-task-priority"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </FormField>

            <FormField label="Due Date (Optional)" name="dash-task-due">
              <input
                id="dash-task-due"
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField label="Work Instructions" name="dash-task-desc">
                <textarea
                  id="dash-task-desc"
                  rows={2}
                  placeholder="Describe the expected work and deliverables..."
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </FormField>
            </div>

            <div className="sm:col-span-2">
              <FormField label="Optional Reference File" name="dash-task-ref">
                <input
                  id="dash-task-ref"
                  type="file"
                  onChange={(e) => setReferenceFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
                />
              </FormField>
            </div>

            <div className="flex gap-2 sm:col-span-2">
              <Button
                type="submit"
                loading={assignWorkMutation.isPending}
                disabled={assignableQuery.isLoading || assignableEmployees.length === 0}
              >
                Assign Task
              </Button>
              <Button variant="ghost" onClick={() => setShowAssignForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Split Remaining Space Equally Between Tasks & Requests */}
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {/* Tasks Section (Top 50%) */}
        <section className="flex min-h-0 flex-1 flex-col gap-2.5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              value={cardFilter}
              onChange={setCardFilter}
              options={[
                { value: 'all', label: 'All', count: allCards.length },
                { value: 'overdue', label: 'Overdue', count: overdueCount },
                {
                  value: 'pending_review',
                  label: isManager ? 'Pending Review' : 'Submitted',
                  count: pendingReviewCount,
                },
                { value: 'needs_attention', label: 'Revision / Blocked', count: needsAttentionCount },
                { value: 'active', label: 'In Progress', count: activeCount },
                { value: 'completed', label: 'Completed', count: completedCount },
              ].filter((pill) => pill.value === 'all' || pill.count > 0 || cardFilter === pill.value)}
            />

            {isManager && (
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedTabs
                  value={taskScope}
                  onChange={setTaskScope}
                  options={[
                    { value: 'assigned_to_me', label: 'My Tasks' },
                    { value: 'created_by_me', label: 'Assigned by Me' },
                    { value: 'all', label: 'All Team' },
                  ]}
                />
                <Button
                  size="sm"
                  onClick={() => {
                    setShowRequestForm(false);
                    setShowAssignForm((v) => !v);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Assign Task
                </Button>
              </div>
            )}
          </div>

          {dashboardTasksQuery.isLoading ? (
            <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <LoadingSpinner label="Loading tasks..." />
            </div>
          ) : dashboardTasksQuery.isError ? (
            <Alert variant="error">{extractApiError(dashboardTasksQuery.error)}</Alert>
          ) : visibleCards.length === 0 ? (
            <Card className="flex min-h-0 flex-1 items-center justify-center">
              <EmptyState
                icon={ClipboardCheck}
                title={isManager ? 'No assigned tasks found' : 'No tasks assigned to you'}
                description={
                  isManager
                    ? 'Click "Assign Task" above to assign work to any employee.'
                    : 'Tasks assigned by your manager will appear here.'
                }
              />
            </Card>
          ) : (
            <TaskListTable
              className="min-h-0 flex-1"
              tasks={visibleCards}
              isManager={isManager}
              onSelectTask={(task) => navigate(`/workflow/tasks/${task.id}`)}
            />
          )}
        </section>

        {/* Requests & Dependencies Section (Bottom 50%) */}
        <section className="flex min-h-0 flex-1 flex-col gap-2.5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Requests &amp; Dependencies</h2>

            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const incomingList = incomingRequirementsQuery.data?.data || [];
                const openIncomingCount = incomingList.filter(
                  (r) => !['fulfilled', 'rejected', 'cancelled'].includes(r.status)
                ).length;
                const raisedList = raisedRequirementsQuery.data?.data || [];
                return (
                  <SegmentedTabs
                    value={requestTab}
                    onChange={setRequestTab}
                    options={[
                      { value: 'incoming', label: 'For Me', count: openIncomingCount },
                      { value: 'raised', label: 'Sent by Me', count: raisedList.length },
                    ]}
                  />
                );
              })()}
              <Link to="/workflow/requirements">
                <Button size="sm" variant="secondary">
                  View All
                </Button>
              </Link>
            </div>
          </div>

          {(() => {
            const activeQuery =
              requestTab === 'incoming' ? incomingRequirementsQuery : raisedRequirementsQuery;
            const items = activeQuery.data?.data || [];

            if (activeQuery.isLoading) {
              return (
                <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <LoadingSpinner label="Loading requests..." />
                </div>
              );
            }
            if (activeQuery.isError) {
              return <Alert variant="error">{extractApiError(activeQuery.error)}</Alert>;
            }
            if (items.length === 0) {
              return (
                <Card className="flex min-h-0 flex-1 items-center justify-center">
                  <EmptyState
                    icon={GitPullRequest}
                    title={
                      requestTab === 'incoming'
                        ? 'No requests for you'
                        : 'No requests sent yet'
                    }
                    description={
                      requestTab === 'incoming'
                        ? 'Requests where someone tags you for files or data will appear here.'
                        : 'Requests you raise from the Requests page will appear here.'
                    }
                  />
                </Card>
              );
            }

            return (
              <RequirementListTable
                className="min-h-0 flex-1"
                requirements={items}
                mode={requestTab}
                onSelectRequirement={(reqItem) => navigate(`/workflow/requirements/${reqItem.id}`)}
              />
            );
          })()}
        </section>
      </div>
    </div>
  );
}
