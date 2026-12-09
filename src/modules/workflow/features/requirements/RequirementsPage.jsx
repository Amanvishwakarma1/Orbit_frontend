import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, GitPullRequest, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '../../components/common/Alert.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { PageHeader, SegmentedTabs } from '../../components/common/HydroUI.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { REQUIREMENT_STATUS_BADGES } from '../../constants/tasks.js';
import { useOrganization } from '../../hooks/useOrganization.js';
import { extractApiError } from '../../services/apiClient.js';
import { requirementApi } from '../../services/requirementApi.js';
import { RaiseRequirementForm } from './RaiseRequirementForm.jsx';

function formatCompactDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RequirementsPage() {
  const navigate = useNavigate();
  const { activeOrganization, hasPermission } = useOrganization();
  const orgId = activeOrganization?.organizationId;
  const canReadAll = hasPermission('task:read_all');
  const canCreate = hasPermission('requirement:create');
  const queryClient = useQueryClient();

  const [scope, setScope] = useState('assigned_to_me');
  const [statusFilter, setStatusFilter] = useState('');
  const [showRaiseForm, setShowRaiseForm] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [remindingId, setRemindingId] = useState(null);

  const remindMutation = useMutation({
    mutationFn: ({ reqItem, recipientIds }) =>
      requirementApi.respond(reqItem.id, {
        responseType: 'comment',
        message: `Reminder: Following up on "${reqItem.title}"`,
        mentionEmployeeIds: recipientIds,
        sendToChat: true,
      }),
    onMutate: ({ reqItem }) => {
      setRemindingId(reqItem.id);
      setErrMsg('');
    },
    onSuccess: async (_data, { reqItem, recipientNames }) => {
      setFeedback(`Reminder sent to ${recipientNames || 'teammate'} for "${reqItem.title}".`);
      await refresh();
    },
    onError: (err) => setErrMsg(extractApiError(err, 'Failed to send reminder')),
    onSettled: () => setRemindingId(null),
  });

  const reqsQuery = useQuery({
    queryKey: ['requirements', orgId, 'monitor', scope, statusFilter],
    queryFn: () =>
      requirementApi.listRequirements({
        scope,
        limit: 50,
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['requirements', orgId] });
  const items = reqsQuery.data?.data || [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dependency & Data Requests"
        subtitle="Tag anyone to request files or data you need, and fulfill requests tagged to you."
        actions={
          <>
            <SegmentedTabs
              value={scope}
              onChange={setScope}
              options={[
                { value: 'assigned_to_me', label: 'Tagged to Me' },
                { value: 'raised_by_me', label: 'Raised by Me' },
                ...(canReadAll ? [{ value: 'all', label: 'All Organization' }] : []),
              ]}
            />
            {canCreate && (
              <Button size="sm" onClick={() => setShowRaiseForm((v) => !v)}>
                <Plus className="h-4 w-4" />
                Request Data / Tag Person
              </Button>
            )}
          </>
        }
      />

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {errMsg && <Alert variant="error">{errMsg}</Alert>}

      {showRaiseForm && canCreate && (
        <Card
          title="Raise Dependency / Data Request"
          subtitle="Tag any colleague or manager; the request will appear on their dashboard immediately."
        >
          <RaiseRequirementForm
            onSuccess={async (created) => {
              setShowRaiseForm(false);
              setScope('raised_by_me');
              setFeedback(`Dependency request "${created.title}" sent.`);
              await refresh();
            }}
            onCancel={() => setShowRaiseForm(false)}
          />
        </Card>
      )}

      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="">All Statuses</option>
          {Object.entries(REQUIREMENT_STATUS_BADGES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {reqsQuery.isLoading ? (
        <LoadingSpinner label="Loading requirements..." />
      ) : reqsQuery.isError ? (
        <Alert variant="error">{extractApiError(reqsQuery.error)}</Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={GitPullRequest}
          title="No requirements match this view"
          description="Switch tabs above or raise a requirement inside any task."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="hidden grid-cols-12 gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:grid">
            <div className={scope === 'all' ? 'col-span-4' : 'col-span-2'}>
              {scope === 'raised_by_me'
                ? 'Asked From'
                : scope === 'all'
                  ? 'By Whom / Asked For'
                  : 'By Whom'}
            </div>
            <div className={`col-span-2 ${scope === 'all' ? 'pl-3' : ''}`}>
              {scope === 'raised_by_me' ? 'What I Asked' : 'Requested'}
            </div>
            <div className="col-span-3">Description</div>
            <div className="col-span-2">Date &amp; Time</div>
            <div className={scope === 'all' ? 'col-span-1 text-right' : 'col-span-1'}>Status</div>
            {scope !== 'all' && <div className="col-span-2 text-right">Action</div>}
          </div>

          <div className="divide-y divide-slate-100">
            {items.map((reqItem) => {
              const statusBadge = REQUIREMENT_STATUS_BADGES[reqItem.status] || {
                label: reqItem.status,
                variant: 'neutral',
              };
              const isTerminal = ['fulfilled', 'rejected', 'cancelled'].includes(reqItem.status);
              const requesterName = reqItem.requester?.name || 'Teammate';
              const recipientNames = (reqItem.recipients || [])
                .map((r) => r.employee?.name)
                .filter(Boolean)
                .join(', ');
              const personCell =
                scope === 'raised_by_me'
                  ? recipientNames || '—'
                  : scope === 'all'
                    ? `${requesterName} → ${recipientNames || '—'}`
                    : requesterName;
              const dateTimeLabel = formatCompactDateTime(reqItem.createdAt);

              return (
                <div
                  key={reqItem.id}
                  onClick={() => navigate(`/workflow/requirements/${reqItem.id}`)}
                  className="grid cursor-pointer grid-cols-1 items-center gap-2 px-4 py-2.5 text-sm transition hover:bg-slate-50/70 md:grid-cols-12 md:gap-3"
                >
                  <div
                    className={`min-w-0 truncate font-medium text-slate-800 ${
                      scope === 'all' ? 'md:col-span-4' : 'md:col-span-2'
                    }`}
                    title={personCell}
                  >
                    {scope === 'all' ? (
                      <>
                        <span className="font-semibold text-slate-900">{requesterName}</span>
                        <span className="mx-1 text-slate-400">→</span>
                        <span className="text-slate-600">{recipientNames || '—'}</span>
                      </>
                    ) : (
                      personCell
                    )}
                  </div>

                  <div
                    className={`min-w-0 truncate font-semibold text-slate-900 md:col-span-2 ${
                      scope === 'all' ? 'md:pl-3' : ''
                    }`}
                  >
                    {reqItem.title}
                  </div>

                  <div className="min-w-0 truncate text-xs text-slate-600 md:col-span-3">
                    {reqItem.description || '—'}
                  </div>

                  <div
                    className="min-w-0 truncate whitespace-nowrap text-xs text-slate-500 md:col-span-2"
                    title={reqItem.createdAt ? new Date(reqItem.createdAt).toLocaleString() : undefined}
                  >
                    {dateTimeLabel}
                  </div>

                  <div className={scope === 'all' ? 'md:col-span-1 md:flex md:justify-end' : 'md:col-span-1'}>
                    <StatusBadge label={statusBadge.label} variant={statusBadge.variant} />
                  </div>

                  {scope !== 'all' && (
                    <div
                      className="flex justify-end md:col-span-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {scope === 'raised_by_me' && !isTerminal ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={remindingId === reqItem.id && remindMutation.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            const recipientIds = (reqItem.recipients || [])
                              .map((r) => r.recipientEmployeeId)
                              .filter(Boolean);
                            remindMutation.mutate({ reqItem, recipientIds, recipientNames });
                          }}
                        >
                          <Bell className="h-3.5 w-3.5" />
                          Remind
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant={isTerminal ? 'secondary' : 'primary'}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/workflow/requirements/${reqItem.id}`);
                          }}
                        >
                          {isTerminal ? 'View' : 'Respond'}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
