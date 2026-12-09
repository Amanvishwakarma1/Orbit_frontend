import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRightLeft,
  AtSign,
  Check,
  Download,
  FileUp,
  Send,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert } from '../../components/common/Alert.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { MentionComposer, MentionText } from '../../components/common/MentionComposer.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { REQUIREMENT_STATUS_BADGES } from '../../constants/tasks.js';
import { useOrganization } from '../../hooks/useOrganization.js';
import { extractApiError } from '../../services/apiClient.js';
import { employeeApi } from '../../services/employeeApi.js';
import { requirementApi } from '../../services/requirementApi.js';
import {
  formatBytes,
  formatRequirementAge,
  isRequirementEscalated,
} from '../../utils/fileHelpers.js';

export function RequirementDetailPage() {
  const { requirementId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeOrganization, currentEmployeeId, hasPermission } = useOrganization();
  const orgId = activeOrganization?.organizationId;

  const [commentText, setCommentText] = useState('');
  const [mentionIds, setMentionIds] = useState([]);
  const [actionMode, setActionMode] = useState('fulfill');
  const [transferToId, setTransferToId] = useState('');
  const [transferComment, setTransferComment] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [renderedAtMs] = useState(() => Date.now());

  const reqQuery = useQuery({
    queryKey: ['requirement', orgId, requirementId],
    queryFn: () => requirementApi.getRequirement(requirementId),
    enabled: Boolean(orgId && requirementId),
  });

  const employeesQuery = useQuery({
    queryKey: ['employees', orgId, 'chat-mention-directory'],
    queryFn: () => employeeApi.listEmployees({ employmentStatus: 'active', limit: 100 }),
    enabled: Boolean(orgId),
    staleTime: 60_000,
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['requirement', orgId, requirementId] }),
      queryClient.invalidateQueries({ queryKey: ['requirements', orgId] }),
    ]);
  };

  const fulfilMutation = useMutation({
    mutationFn: (message) => requirementApi.fulfil(requirementId, message, mentionIds),
    onSuccess: async () => {
      setCommentText('');
      setMentionIds([]);
      setErrMsg('');
      setSuccessMsg('Requirement marked as fulfilled.');
      await refreshAll();
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const respondMutation = useMutation({
    mutationFn: ({ type, message, mentionEmployeeIds, transferToEmployeeId }) =>
      requirementApi.respond(requirementId, {
        responseType: type,
        message,
        mentionEmployeeIds,
        ...(transferToEmployeeId ? { transferToEmployeeId } : {}),
      }),
    onSuccess: async (_data, vars) => {
      setCommentText('');
      setMentionIds([]);
      setTransferToId('');
      setTransferComment('');
      setErrMsg('');
      setSuccessMsg(
        vars?.transferToEmployeeId ? 'Request transferred successfully.' : 'Response sent.'
      );
      await refreshAll();
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: (reason) => requirementApi.cancel(requirementId, reason),
    onSuccess: async () => {
      setErrMsg('');
      setSuccessMsg('Requirement cancelled.');
      await refreshAll();
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrMsg('');
    try {
      await requirementApi.uploadAttachment(requirementId, file);
      await queryClient.invalidateQueries({ queryKey: ['org-files', orgId] });
      await refreshAll();
      setSuccessMsg(`Uploaded "${file.name}".`);
    } catch (err) {
      setErrMsg(extractApiError(err, 'Attachment upload failed'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDownload = async (attachmentId) => {
    try {
      const { downloadUrl } = await requirementApi.getAttachmentDownloadUrl(
        requirementId,
        attachmentId
      );
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrMsg(extractApiError(err));
    }
  };

  if (reqQuery.isLoading) {
    return <LoadingSpinner label="Loading request report..." />;
  }

  if (reqQuery.isError) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/workflow/requirements')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Requests
        </Button>
        <Alert variant="error">{extractApiError(reqQuery.error)}</Alert>
      </div>
    );
  }

  const reqItem = reqQuery.data;
  if (!reqItem) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/workflow/requirements')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Requests
        </Button>
        <Alert variant="error">Request not found.</Alert>
      </div>
    );
  }

  const colleagues = (employeesQuery.data?.data || []).filter((e) => e.id !== currentEmployeeId);
  const colleagueNames = (employeesQuery.data?.data || [])
    .map((e) => e.user?.name)
    .filter(Boolean);

  const isRecipient = (reqItem.recipients || []).some(
    (r) => r.recipientEmployeeId === currentEmployeeId
  );
  const isRequester = reqItem.requestedById === currentEmployeeId;
  const canManage = hasPermission('task:manage');
  const isTerminal = ['fulfilled', 'rejected', 'cancelled'].includes(reqItem.status);
  const escalated = isRequirementEscalated(reqItem, renderedAtMs, 24);
  const ageLabel = escalated ? formatRequirementAge(reqItem.createdAt, renderedAtMs) : '';

  const statusBadge = REQUIREMENT_STATUS_BADGES[reqItem.status] || {
    label: reqItem.status,
    variant: 'neutral',
  };
  const taggedNames = (reqItem.recipients || []).map((r) => r.employee?.name).filter(Boolean);
  const attachments = reqItem.attachments || [];
  const responses = reqItem.responses || [];
  const refCode = `REQ-${String(reqItem.id || '').slice(0, 8).toUpperCase()}`;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" size="sm" onClick={() => navigate('/workflow/requirements')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Requests
        </Button>

        <div className="flex items-center gap-2">
          {!isTerminal && (isRequester || canManage) && !isRecipient && (
            <Button
              size="sm"
              variant="ghost"
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate('Cancelled')}
            >
              <X className="h-3.5 w-3.5" />
              Cancel Request
            </Button>
          )}
        </div>
      </div>

      {errMsg && <Alert variant="error">{errMsg}</Alert>}
      {successMsg && <Alert variant="success">{successMsg}</Alert>}

      {/* Unified Document-Style Report */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {/* Report Banner */}
        <div className="border-b border-slate-200 bg-slate-50/90 px-6 py-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                <span>Dependency &amp; Data Request Report</span>
                <span>•</span>
                <span className="font-mono text-slate-600">{refCode}</span>
              </div>
              <h1 className="mt-1 text-xl font-bold text-slate-900">{reqItem.title}</h1>
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge label={statusBadge.label} variant={statusBadge.variant} />
                {reqItem.priority === 'urgent' && <StatusBadge label="Urgent" variant="danger" />}
                {escalated && <StatusBadge label={`>24h (${ageLabel})`} variant="danger" />}
              </div>
              <span className="text-[11px] text-slate-500">
                Report Date: {new Date(renderedAtMs).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {/* 1. Summary Metadata Table */}
          <div className="px-6 py-4">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Request Summary
            </h2>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <th className="w-36 bg-slate-50 px-3 py-2 font-semibold text-slate-600">
                      Requested By
                    </th>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {reqItem.requester?.name || 'Teammate'}
                    </td>
                    <th className="w-36 bg-slate-50 px-3 py-2 font-semibold text-slate-600">
                      Asked From
                    </th>
                    <td className="px-3 py-2 font-medium text-indigo-700">
                      {taggedNames.length > 0 ? (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {taggedNames.map((name) => (
                            <span key={name} className="inline-flex items-center gap-0.5">
                              <AtSign className="h-3 w-3" />
                              {name}
                            </span>
                          ))}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-600">
                      Requested On
                    </th>
                    <td className="px-3 py-2 text-slate-700">
                      {reqItem.createdAt ? new Date(reqItem.createdAt).toLocaleString() : '—'}
                    </td>
                    <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-600">
                      Fulfilled / Updated
                    </th>
                    <td className="px-3 py-2 text-slate-700">
                      {reqItem.fulfilledAt
                        ? new Date(reqItem.fulfilledAt).toLocaleString()
                        : reqItem.updatedAt
                          ? new Date(reqItem.updatedAt).toLocaleString()
                          : '—'}
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-600">
                      Priority
                    </th>
                    <td className="px-3 py-2 capitalize text-slate-700">
                      {reqItem.priority || 'normal'}
                    </td>
                    <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-600">
                      Linked Task
                    </th>
                    <td className="px-3 py-2">
                      {reqItem.task?.id ? (
                        <Link
                          to={`/workflow/tasks/${reqItem.task.id}`}
                          className="font-mono text-indigo-600 hover:underline"
                        >
                          {reqItem.task.taskNumber || reqItem.task.title}
                        </Link>
                      ) : (
                        <span className="text-slate-500">Standalone Request</span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Description */}
          <div className="px-6 py-4">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Requirement Description
            </h2>
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm leading-relaxed text-slate-800">
              {reqItem.description || 'No additional description provided.'}
            </div>
          </div>

          {/* 3. Deliverables / Attachments Table */}
          <div className="px-6 py-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                3. Submitted Files &amp; Deliverables ({attachments.length})
              </h2>
              {!isTerminal && isRecipient && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 print:hidden">
                  <FileUp className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading...' : 'Attach File'}
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileChange}
                  />
                </label>
              )}
            </div>

            {attachments.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">
                No files attached.
              </p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="w-12 px-3 py-2">#</th>
                      <th className="px-3 py-2">File Name</th>
                      <th className="w-28 px-3 py-2">Size</th>
                      <th className="w-28 px-3 py-2 text-right print:hidden">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {attachments.map((att, idx) => (
                      <tr key={att.id} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{att.filename}</td>
                        <td className="px-3 py-2 text-slate-600">{formatBytes(att.fileSize)}</td>
                        <td className="px-3 py-2 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => handleDownload(att.id)}
                            className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4. Activity & Comments Table */}
          <div className="px-6 py-4">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              4. Response &amp; Activity Log ({responses.length})
            </h2>
            {responses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">
                No comments or responses recorded yet.
              </p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="w-40 px-3 py-2">Date &amp; Time</th>
                      <th className="w-40 px-3 py-2">User</th>
                      <th className="px-3 py-2">Comment / Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {responses.map((resp) => (
                      <tr key={resp.id} className="hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                          {resp.createdAt ? new Date(resp.createdAt).toLocaleString() : '—'}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {resp.responder?.name || 'Teammate'}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          <MentionText text={resp.message} knownNames={colleagueNames} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Panel (only visible to the tagged recipient when open) */}
      {!isTerminal && isRecipient && (
        <div className="print:hidden">
          <Card
            title="Fulfill or Transfer Request"
            subtitle="Fulfill this request with an optional comment (attach any file in Section 3 above), or transfer it to another colleague who has the information."
            actions={
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActionMode('fulfill')}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    actionMode === 'fulfill'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Fulfill
                </button>
                <button
                  type="button"
                  onClick={() => setActionMode('transfer')}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    actionMode === 'transfer'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Transfer to Someone Else
                </button>
              </div>
            }
          >
            {actionMode === 'fulfill' ? (
              <div className="space-y-3">
                <MentionComposer
                  colleagues={colleagues}
                  value={commentText}
                  onChange={setCommentText}
                  mentionIds={mentionIds}
                  onMentionIdsChange={setMentionIds}
                  busy={respondMutation.isPending || fulfilMutation.isPending}
                  placeholder="Write an additional comment... type @ to tag someone"
                  submitLabel={
                    <span className="inline-flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5" />
                      Send Comment
                    </span>
                  }
                  extraActions={
                    <Button
                      size="sm"
                      loading={fulfilMutation.isPending}
                      onClick={() => fulfilMutation.mutate(commentText.trim() || 'Fulfilled')}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Fulfill Requirement
                    </Button>
                  }
                  onSubmit={({ text, mentionEmployeeIds }) =>
                    respondMutation.mutate({
                      type: 'comment',
                      message: text,
                      mentionEmployeeIds,
                    })
                  }
                />
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!transferToId || !transferComment.trim()) return;
                  const targetName =
                    colleagues.find((c) => c.id === transferToId)?.user?.name || 'colleague';
                  respondMutation.mutate({
                    type: 'comment',
                    message: `Transferred to ${targetName}: ${transferComment.trim()}`,
                    mentionEmployeeIds: [transferToId],
                    transferToEmployeeId: transferToId,
                  });
                }}
                className="space-y-3"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Transfer To
                    </label>
                    <select
                      required
                      value={transferToId}
                      onChange={(e) => setTransferToId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Select person who has the info/file...</option>
                      {colleagues.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.user?.name || emp.employeeCode || emp.id}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Transfer Comment
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={transferComment}
                    onChange={(e) => setTransferComment(e.target.value)}
                    placeholder="Explain why you are transferring this request or what they should provide..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    loading={respondMutation.isPending}
                    disabled={!transferToId || !transferComment.trim()}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Transfer Request
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
