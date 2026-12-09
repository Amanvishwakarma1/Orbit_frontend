import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCheck,
  FileUp,
  GitPullRequest,
  Languages,
  Paperclip,
  Pin,
  Reply,
  Trash2,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { io as createSocketClient } from 'socket.io-client';
import { Alert } from '../../components/common/Alert.jsx';
import { ChatMediaAttachment } from '../../components/common/ChatMediaAttachment.jsx';
import { ComposerAttachmentPreview } from '../../components/common/ComposerAttachmentPreview.jsx';
import { FilePreviewModal } from '../../components/common/FilePreviewModal.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { MentionComposer, MentionText } from '../../components/common/MentionComposer.jsx';
import { MessageDeletePanel } from '../../components/common/MessageDeletePanel.jsx';
import { MessageTranslatePanel } from '../../components/common/MessageTranslatePanel.jsx';
import { REQUIREMENT_STATUS_BADGES } from '../../constants/tasks.js';
import { useOrganization } from '../../hooks/useOrganization.js';
import { useMessageTranslation } from '../../hooks/useMessageTranslation.js';
import { shouldHandleMessageBubbleClick } from '../../utils/translationLanguages.js';
import { extractApiError, getAuthToken } from '../../services/apiClient.js';
import { collaborationApi } from '../../services/collaborationApi.js';
import { employeeApi } from '../../services/employeeApi.js';
import { fileApi } from '../../services/fileApi.js';
import { requirementApi } from '../../services/requirementApi.js';
import {
  isOwnTaskComment,
  resolveDeletableCommentId,
} from '../../utils/commentDeleteHelpers.js';
import {
  formatDateTime,
  formatPersonName,
  triggerFileDownload,
} from '../../utils/fileHelpers.js';
import { mergeTaskComments } from '../../utils/taskHelpers.js';
import { RaiseRequirementForm } from '../requirements/RaiseRequirementForm.jsx';

const DEDUPED_ACTIVITY_TYPES = new Set([
  'comment.created',
  'file.version_uploaded',
  'task.reject',
  'requirement.created',
  'requirement.pending',
  'requirement.accepted',
  'requirement.rejected',
  'requirement.fulfilled',
  'requirement.cancelled',
  'requirement.clarification_needed',
  'requirement.fulfill',
  'requirement.accept',
  'requirement.reject',
  'requirement.comment',
  'requirement.clarification_request',
  'requirement.clarification_reply',
  'requirement.clarification_requested',
]);

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700 ring-blue-200/80',
  'bg-indigo-100 text-indigo-700 ring-indigo-200/80',
  'bg-emerald-100 text-emerald-700 ring-emerald-200/80',
  'bg-amber-100 text-amber-800 ring-amber-200/80',
  'bg-violet-100 text-violet-700 ring-violet-200/80',
  'bg-teal-100 text-teal-700 ring-teal-200/80',
];

function getInitials(name = 'TM') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function ChatAvatar({ name }) {
  const seed = String(name || 'Team Member');
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_TONES.length;
  }
  const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  return (
    <span
      className={`mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold ring-1 ${tone}`}
      title={seed}
    >
      {getInitials(seed)}
    </span>
  );
}

function formatDayDivider(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (target === today) return 'Today';
  if (target === today - 86400_000) return 'Yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatWhatsAppTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
}

/** Extracts an optional `> Author: snippet` prefix from stored chat text or captions. */
function parseQuotedPrefix(rawValue) {
  const raw = String(rawValue || '');
  const nl = raw.indexOf('\n');
  const firstLine = nl >= 0 ? raw.slice(0, nl) : raw;
  if (!firstLine.startsWith('> ')) {
    return { hasQuote: false, quoteAuthor: '', quoteText: '', cleanText: raw };
  }
  const quoteRaw = firstLine.slice(2).trim();
  const sepIdx = quoteRaw.indexOf(': ');
  const quoteAuthor = sepIdx > 0 ? quoteRaw.slice(0, sepIdx) : '';
  const quoteText = (sepIdx > 0 ? quoteRaw.slice(sepIdx + 2) : quoteRaw).replace(/@{2,}/g, '@');
  const cleanText = nl >= 0 ? raw.slice(nl + 1).trim() : '';
  return { hasQuote: Boolean(quoteText), quoteAuthor, quoteText, cleanText };
}

function ChatBubbleRow({ isOwn = false, authorName = 'Team Member', children }) {
  return (
    <div className={`group relative flex min-w-0 items-end gap-2 pt-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {!isOwn && <ChatAvatar name={authorName} />}
      {children}
    </div>
  );
}

function TranslatableChatBubble({
  text,
  isOwn = false,
  className = '',
  style,
  children,
  footerAction = null,
  canDelete = false,
  isDeleted = false,
  deleting = false,
  onDeleteScope = null,
  onBubbleClick = null,
}) {
  const translateState = useMessageTranslation(text);
  const [deleteMenuOpen, setDeleteMenuOpen] = useState(false);

  const hoverIconBtnClass =
    'inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600';

  return (
    <div
      onClick={(e) => {
        if (!shouldHandleMessageBubbleClick(e)) return;
        if (onBubbleClick) {
          setDeleteMenuOpen(false);
          onBubbleClick(e);
          return;
        }
        if (translateState.canTranslate) {
          setDeleteMenuOpen(false);
          translateState.togglePicker();
        }
      }}
      title={
        onBubbleClick
          ? 'Click to jump to original message'
          : translateState.canTranslate
            ? 'Click message to translate'
            : undefined
      }
      className={`relative ${className} ${onBubbleClick || translateState.canTranslate ? 'cursor-pointer' : ''}`}
      style={style}
    >
      {(footerAction || translateState.canTranslate || canDelete) && (
        <div
          className={`absolute -top-3.5 ${isOwn ? 'left-2' : 'right-2'} z-10 inline-flex items-center gap-0.5 rounded-full border border-slate-200/95 bg-white/95 px-1.5 py-0.5 text-slate-600 shadow-sm backdrop-blur-xs transition-all duration-150 ${
            deleteMenuOpen
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-auto opacity-100 sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100'
          }`}
        >
          {translateState.canTranslate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeleteMenuOpen(false);
                translateState.togglePicker();
              }}
              className={hoverIconBtnClass}
              title="Translate"
              aria-label="Translate"
            >
              <Languages className="h-3.5 w-3.5" />
            </button>
          )}
          {footerAction}
          {canDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                translateState.setPickerOpen(false);
                setDeleteMenuOpen((prev) => !prev);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
              title="Delete options"
              aria-label="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
      {children}
      <MessageTranslatePanel state={translateState} isOwnBubble={false} />
      {canDelete && (
        <MessageDeletePanel
          isOpen={deleteMenuOpen}
          isOwn={isOwn}
          isDeleted={isDeleted}
          busy={deleting}
          onCancel={() => setDeleteMenuOpen(false)}
          onSelectScope={(scope) => {
            setDeleteMenuOpen(false);
            onDeleteScope?.(scope);
          }}
          isOwnBubble={isOwn}
        />
      )}
    </div>
  );
}

function DependencyChatBubble({
  reqItem,
  colleagues,
  colleagueNames,
  currentEmployeeId,
  canManage,
  onRefresh,
  highlighted,
  onOpenAttachment,
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyMentions, setReplyMentions] = useState([]);
  const [responseType, setResponseType] = useState('comment');
  const [uploading, setUploading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const isRecipient = (reqItem.recipients || []).some(
    (r) => r.recipientEmployeeId === currentEmployeeId
  );
  const isTerminal = ['fulfilled', 'rejected', 'cancelled'].includes(reqItem.status);
  const isOwn = reqItem.requestedById === currentEmployeeId;
  const statusMeta = REQUIREMENT_STATUS_BADGES[reqItem.status] || {
    label: reqItem.status,
    variant: 'neutral',
  };
  const translateState = useMessageTranslation(
    [reqItem.title, reqItem.description].filter(Boolean).join('\n')
  );

  const respondMutation = useMutation({
    mutationFn: ({ type, message, mentionEmployeeIds }) =>
      requirementApi.respond(reqItem.id, {
        responseType: type,
        message,
        mentionEmployeeIds,
      }),
    onSuccess: async () => {
      setReplyText('');
      setReplyMentions([]);
      setReplyOpen(false);
      setErrMsg('');
      await onRefresh();
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const fulfilMutation = useMutation({
    mutationFn: ({ message, mentionEmployeeIds }) =>
      requirementApi.fulfil(reqItem.id, message, mentionEmployeeIds),
    onSuccess: async () => {
      setReplyText('');
      setReplyMentions([]);
      setReplyOpen(false);
      setErrMsg('');
      await onRefresh();
    },
    onError: (err) => setErrMsg(extractApiError(err)),
  });

  const handleAttachFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrMsg('');
    try {
      await requirementApi.uploadAttachment(reqItem.id, file);
      await onRefresh();
    } catch (err) {
      setErrMsg(extractApiError(err, 'Attachment upload failed'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (attachmentId, filename = '') => {
    try {
      const { downloadUrl } = await requirementApi.getAttachmentDownloadUrl(
        reqItem.id,
        attachmentId
      );
      if (downloadUrl) triggerFileDownload(downloadUrl, filename);
    } catch (err) {
      setErrMsg(extractApiError(err));
    }
  };

  const reqStatusBadgeClass =
    reqItem.status === 'fulfilled'
      ? 'bg-emerald-100/90 text-emerald-800 ring-emerald-200'
      : reqItem.status === 'rejected' || reqItem.status === 'cancelled'
        ? 'bg-rose-100/90 text-rose-800 ring-rose-200'
        : 'bg-amber-100/90 text-amber-800 ring-amber-200';

  const reqAccentBorder =
    reqItem.status === 'fulfilled'
      ? 'border-l-[3px] border-l-emerald-500'
      : isOwn
        ? 'border-l-[3px] border-l-blue-500'
        : 'border-l-[3px] border-l-amber-500';

  const taggedRecipients = (reqItem.recipients || [])
    .map((r) => ({
      id: r.recipientEmployeeId,
      name: formatPersonName(r.employee) || '',
    }))
    .filter((r) => r.name);

  const recs = reqItem.recipients || [];
  const seenRecs = recs.filter((r) => r.seenAt || r.respondedAt);
  const waitingRecs = recs.filter((r) => !r.seenAt && !r.respondedAt);
  const allSeen = recs.length > 0 && seenRecs.length === recs.length;
  const anySeen = seenRecs.length > 0;
  const seenNames = seenRecs.map((r) => formatPersonName(r.employee) || 'Teammate').join(', ');
  const waitingNames = waitingRecs.map((r) => formatPersonName(r.employee) || 'Teammate').join(', ');
  const reqSeenTooltip =
    recs.length === 0
      ? formatDateTime(reqItem.createdAt)
      : allSeen
        ? `Seen by ${seenNames}`
        : anySeen
          ? `Seen by ${seenNames} • Waiting for ${waitingNames}`
          : `Waiting for ${waitingNames} to see`;

  return (
    <ChatBubbleRow isOwn={isOwn} authorName={reqItem.requester?.name || 'Teammate'}>
      <div
        id={`task-req-${reqItem.id}`}
        onClick={(e) => {
          if (translateState.canTranslate && shouldHandleMessageBubbleClick(e)) {
            translateState.togglePicker();
          }
        }}
        title={translateState.canTranslate ? 'Click message to translate' : undefined}
        className={`wf-chat-bubble w-fit max-w-[88%] cursor-pointer rounded-2xl border px-3.5 py-2 text-sm shadow-xs sm:max-w-[74%] ${
          isOwn
            ? 'rounded-tr-xs wf-chat-req-own text-slate-900'
            : 'rounded-tl-xs wf-chat-req-other text-slate-800'
        } ${reqAccentBorder} ${highlighted ? 'ring-2 ring-blue-500/40 border-blue-400' : ''}`}
      >
        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
          {!isOwn && (
            <span className="font-semibold text-blue-700">
              {reqItem.requester?.name || 'Teammate'}
            </span>
          )}
          <span className="text-slate-500">
            {taggedRecipients.length > 0
              ? `${isOwn ? 'Dependency for' : 'asked dependency from'} ${taggedRecipients
                  .map((r) => `@${r.name}`)
                  .join(', ')}`
              : 'asked dependency'}
          </span>
          <span
            className={`rounded-full px-2 py-0 text-[10px] font-semibold ring-1 ring-inset ${reqStatusBadgeClass}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <p className="text-[13.5px] font-semibold text-slate-900">{reqItem.title}</p>
        {reqItem.description && (
          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">
            <MentionText text={reqItem.description} knownNames={colleagueNames} />
          </p>
        )}

        {(reqItem.attachments || []).length > 0 && (
          <div className="mt-2 space-y-1.5">
            {reqItem.attachments.map((att) => (
              <ChatMediaAttachment
                key={att.id}
                compact
                filename={att.filename}
                fileSize={att.fileSize}
                mimeType={att.mimeType}
                isOwn={isOwn}
                mediaKey={`req-att-${att.id}`}
                resolveUrl={() => requirementApi.getAttachmentDownloadUrl(reqItem.id, att.id)}
                onOpen={() => onOpenAttachment?.(reqItem, att)}
                onDownload={() => handleDownloadAttachment(att.id, att.filename)}
              />
            ))}
          </div>
        )}

        {errMsg && (
          <div className="mt-2">
            <Alert variant="error">{errMsg}</Alert>
          </div>
        )}

        {translateState.canTranslate && (
          <MessageTranslatePanel state={translateState} isOwnBubble={false} />
        )}

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {(!isTerminal || translateState.canTranslate) ? (
            <div className="flex flex-wrap items-center gap-1">
              {translateState.canTranslate && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    translateState.togglePicker();
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-slate-600 transition hover:bg-white/80 hover:text-blue-700"
                >
                  <Languages className="h-3 w-3" />
                  Translate
                </button>
              )}
              {!isTerminal && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReplyOpen((p) => !p);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-blue-700 transition hover:bg-white/80"
                >
                  <Reply className="h-3 w-3" />
                  Revert / @Tag
                </button>
              )}

              {!isTerminal && (isRecipient || canManage) && (
                <label
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-slate-700 transition hover:bg-white/80 hover:text-blue-700"
                >
                  <FileUp className="h-3 w-3" />
                  {uploading ? 'Uploading...' : 'Attach File'}
                  <input type="file" className="hidden" disabled={uploading} onChange={handleAttachFile} />
                </label>
              )}

              {!isTerminal && (isRecipient || canManage) && (
                <button
                  type="button"
                  disabled={fulfilMutation.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    fulfilMutation.mutate({
                      message: replyText.trim() || 'Fulfilled',
                      mentionEmployeeIds: replyMentions,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-emerald-700 transition hover:bg-white/80 disabled:opacity-50"
                >
                  <Check className="h-3 w-3" />
                  Fulfill
                </button>
              )}
            </div>
          ) : (
            <span />
          )}

          <div
            className="ml-auto flex items-center gap-1.5 text-[10.5px] tabular-nums text-slate-500"
            title={isOwn ? reqSeenTooltip : formatDateTime(reqItem.createdAt)}
          >
            <span>{formatWhatsAppTime(reqItem.createdAt)}</span>
            {isOwn && recs.length > 0 && (
              anySeen ? (
                <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600">
                  <CheckCheck className="h-3.5 w-3.5 text-blue-600" />
                  <span>
                    {recs.length > 1 && !allSeen
                      ? `(${seenRecs.length}/${recs.length})`
                      : 'Seen'}
                  </span>
                </span>
              ) : (
                <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
              )
            )}
          </div>
        </div>

        {!isTerminal && replyOpen && (
          <div className="relative z-10 mt-2 space-y-2 rounded-lg border border-slate-200 bg-white/90 p-2.5">
            {(isRecipient || canManage) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-500">Revert type:</span>
                <select
                  value={responseType}
                  onChange={(e) => setResponseType(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="comment">Reply &amp; Tag</option>
                  <option value="clarification_request">Ask Clarification</option>
                  <option value="reject">Decline</option>
                </select>
              </div>
            )}
            <MentionComposer
              compact
              autoFocus
              dropdownPlacement="down"
              colleagues={colleagues}
              value={replyText}
              onChange={setReplyText}
              mentionIds={replyMentions}
              onMentionIdsChange={setReplyMentions}
              busy={respondMutation.isPending}
              placeholder="Write your revert... type @ to tag another person"
              submitLabel="Send Revert"
              onSubmit={({ text, mentionEmployeeIds }) =>
                respondMutation.mutate({ type: responseType, message: text, mentionEmployeeIds })
              }
            />
          </div>
        )}
      </div>
    </ChatBubbleRow>
  );
}

/**
 * Simple chronological chatting environment for a task.
 * Shows every task event with Name and Date & Time, lets users ask dependencies
 * from chat, receive tagged reverts inline, and share files with @tags.
 */
export function TaskChatTimeline({
  task,
  isManager = false,
  taskFiles = [],
  comparisons = [],
  onPreviewVersion,
  onDownloadVersion,
  highlightedReqId = null,
  variant = 'page',
  pendingDocReply = null,
  onClearPendingDocReply,
}) {
  const { activeOrganization, currentEmployeeId, hasPermission } = useOrganization();
  const orgId = activeOrganization?.organizationId;
  const queryClient = useQueryClient();
  const canCreateReq = hasPermission('requirement:create');
  const canUploadFile = hasPermission('file:upload');
  const canManage = hasPermission('task:manage');

  const [composerText, setComposerText] = useState('');
  const [composerMentions, setComposerMentions] = useState([]);
  const [replyTarget, setReplyTarget] = useState(null);
  const [highlightedCommentId, setHighlightedCommentId] = useState(null);
  const [highlightedBrief, setHighlightedBrief] = useState(false);
  const [localHighlightedReqId, setLocalHighlightedReqId] = useState(null);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [showAskDependency, setShowAskDependency] = useState(false);
  const [localPreview, setLocalPreview] = useState(null);
  const [errorBanner, setErrorBanner] = useState('');

  const composerInputRef = useRef(null);
  const filePickerRef = useRef(null);
  const scrollContainerRef = useRef(null);

  const employeesQuery = useQuery({
    queryKey: ['employees', orgId, 'chat-mention-directory'],
    queryFn: () => employeeApi.listEmployees({ employmentStatus: 'active', limit: 100 }),
    enabled: Boolean(orgId),
    staleTime: 60_000,
  });

  const commentsQuery = useQuery({
    queryKey: ['task-comments', orgId, task.id],
    queryFn: () => collaborationApi.listComments(task.id, { limit: 100 }),
    enabled: Boolean(orgId && task?.id),
  });

  const reqsQuery = useQuery({
    queryKey: ['requirements', orgId, 'task', task.id],
    queryFn: () => requirementApi.listRequirements({ taskId: task.id, limit: 100 }),
    enabled: Boolean(orgId && task?.id),
  });

  const activitiesQuery = useQuery({
    queryKey: ['task-activities', orgId, task.id],
    queryFn: () => collaborationApi.listActivities(task.id, { limit: 100 }),
    enabled: Boolean(orgId && task?.id),
  });

  // Live Socket.IO updates on /workflow-socket.io
  useEffect(() => {
    const token = getAuthToken();
    if (!orgId || !task?.id || !token) return undefined;

    const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
    const socket = createSocketClient(socketUrl, {
      path: '/workflow-socket.io',
      auth: { token, organizationId: orgId },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('task:join', { taskId: task.id });
    });

    const invalidateStream = () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', orgId, task.id] });
      queryClient.invalidateQueries({ queryKey: ['task-activities', orgId, task.id] });
      queryClient.invalidateQueries({ queryKey: ['requirements', orgId] });
      queryClient.invalidateQueries({ queryKey: ['task-files', orgId, task.id] });
      queryClient.invalidateQueries({ queryKey: ['task', orgId, task.id] });
    };

    socket.on('comment:created', invalidateStream);
    socket.on('comment:updated', invalidateStream);
    socket.on('comment:deleted', invalidateStream);
    socket.on('comment:seen', invalidateStream);
    socket.on('activity:created', invalidateStream);
    socket.on('requirement:updated', invalidateStream);
    socket.on('requirement:seen', invalidateStream);
    socket.on('file:version_uploaded', invalidateStream);

    return () => {
      socket.emit('task:leave', { taskId: task.id });
      socket.disconnect();
    };
  }, [orgId, task?.id, queryClient]);

  const colleagues = useMemo(() => {
    const rows = employeesQuery.data?.data || [];
    return rows.filter((emp) => emp.id !== currentEmployeeId);
  }, [employeesQuery.data, currentEmployeeId]);

  const colleagueNames = useMemo(
    () =>
      (employeesQuery.data?.data || [])
        .map((e) => e.user?.name)
        .filter(Boolean),
    [employeesQuery.data]
  );

  const employeeNameById = useMemo(
    () =>
      new Map(
        (employeesQuery.data?.data || []).map((e) => [e.id, e.user?.name || e.employeeCode])
      ),
    [employeesQuery.data]
  );

  const commentById = useMemo(
    () => new Map((commentsQuery.data?.data || []).map((c) => [c.id, c])),
    [commentsQuery.data]
  );

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['task-comments', orgId, task.id] }),
      queryClient.invalidateQueries({ queryKey: ['task-activities', orgId, task.id] }),
      queryClient.invalidateQueries({ queryKey: ['task-files', orgId, task.id] }),
      queryClient.invalidateQueries({ queryKey: ['org-files', orgId] }),
      queryClient.invalidateQueries({ queryKey: ['requirements', orgId] }),
      queryClient.invalidateQueries({ queryKey: ['tasks', orgId] }),
      queryClient.invalidateQueries({ queryKey: ['task', orgId, task.id] }),
      queryClient.invalidateQueries({ queryKey: ['notifications', orgId] }),
    ]);
  };

  const sendMutation = useMutation({
    mutationFn: async ({ text, mentionEmployeeIds }) => {
      if (attachedFiles.length > 0) {
        const lowerText = String(text || '').toLowerCase();
        const textMatchedIds = colleagues
          .filter((emp) => {
            const empName = emp.user?.name || emp.name;
            return empName && lowerText.includes(`@${empName.toLowerCase()}`);
          })
          .map((emp) => emp.id);
        const finalMentions = [...new Set([...(mentionEmployeeIds || []), ...textMatchedIds])];
        const quotePrefix = replyTarget?.authorName
          ? `> ${replyTarget.authorName}: ${String(replyTarget.body || '').replace(/\s+/g, ' ').slice(0, 120)}`
          : '';
        const combinedDesc = [quotePrefix, text].filter(Boolean).join('\n');
        await fileApi.uploadWorkingBatch(task.id, {
          files: attachedFiles,
          existingTaskFiles: taskFiles,
          fallbackTitle: attachedFiles[0]?.name || `${task.title} File`,
          changeDescription: combinedDesc || undefined,
          mentionEmployeeIds: finalMentions,
          matchByNameOnly: true,
        });
        return;
      }
      if (text) {
        const lowerText = text.toLowerCase();
        const textMatchedIds = colleagues
          .filter((emp) => {
            const empName = emp.user?.name || emp.name;
            return empName && lowerText.includes(`@${empName.toLowerCase()}`);
          })
          .map((emp) => emp.id);
        const finalMentions = [...new Set([...(mentionEmployeeIds || []), ...textMatchedIds])];
        const docQuotePrefix =
          !replyTarget?.id && replyTarget?.docLabel
            ? `> ${replyTarget.authorName ? `${replyTarget.authorName}: ` : ''}📄 ${replyTarget.docLabel}`
            : '';
        const finalBody =
          docQuotePrefix && !text.includes(replyTarget.docLabel)
            ? `${docQuotePrefix}\n${text}`
            : text;
        await collaborationApi.createComment(task.id, {
          body: finalBody,
          parentCommentId: replyTarget?.id || null,
          mentionEmployeeIds: finalMentions,
        });
      }
    },
    onSuccess: async () => {
      setComposerText('');
      setComposerMentions([]);
      setReplyTarget(null);
      setAttachedFiles([]);
      if (filePickerRef.current) filePickerRef.current.value = '';
      setErrorBanner('');
      await refreshAll();
    },
    onError: (err) => setErrorBanner(extractApiError(err)),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: ({ commentId, scope }) =>
      collaborationApi.deleteComment(task.id, commentId, scope),
    onSuccess: async () => {
      setErrorBanner('');
      await refreshAll();
    },
    onError: (err) => setErrorBanner(extractApiError(err)),
  });

  const activities = useMemo(() => activitiesQuery.data?.data || [], [activitiesQuery.data]);
  const reqs = useMemo(() => reqsQuery.data?.data || [], [reqsQuery.data]);

  const reqById = useMemo(() => new Map(reqs.map((r) => [r.id, r])), [reqs]);

  // Index file upload metadata from activities to surface @tagged recipients cleanly inside file bubbles
  const fileActivityByVersionId = useMemo(() => {
    const map = new Map();
    for (const act of activities) {
      if (act.activityType === 'file.version_uploaded' && act.entityId) {
        map.set(act.entityId, act);
      }
    }
    return map;
  }, [activities]);

  // Chronological stream unifying messages, dependencies & reverts, files shared, dependency files, and lifecycle events
  const timelineEvents = useMemo(() => {
    const events = [];

    // 0. Task Description / Brief at the start of chat
    const taskBriefText = String(task?.description || '').trim();
    if (taskBriefText) {
      events.push({
        id: 'task-brief-pinned',
        timestamp: task?.createdAt || null,
        kind: 'task_brief',
        payload: {
          text: taskBriefText,
          creator: task?.creator || null,
          createdAt: task?.createdAt || null,
        },
      });
    }

    // 1. Comments & Review Notes
    const mergedComments = mergeTaskComments(commentsQuery.data?.data || [], task?.approvals || []);
    for (const c of mergedComments) {
      events.push({
        id: c.id,
        timestamp: c.createdAt,
        kind: c.kind === 'revision' ? 'revision' : 'comment',
        payload: c,
      });
    }

    // 2. Dependencies Raised & Every Revert/Reply Chronologically
    for (const reqItem of reqs) {
      events.push({
        id: `req-card-${reqItem.id}`,
        timestamp: reqItem.createdAt,
        kind: 'requirement',
        payload: reqItem,
      });

      for (const resp of reqItem.responses || []) {
        events.push({
          id: `req-resp-${resp.id}`,
          timestamp: resp.createdAt,
          kind: 'requirement_response',
          payload: { resp, reqItem },
        });
      }
    }

    // 3. Task File Shares / Uploads (including @tagged users & captions)
    for (const tf of taskFiles) {
      for (const ver of tf.versions || []) {
        const verCmp = isManager
          ? comparisons.find((c) => c.targetVersionId === ver.id && c.status === 'completed')
          : null;
        const act = fileActivityByVersionId.get(ver.id);
        events.push({
          id: `file-ver-${ver.id}`,
          timestamp: ver.uploadedAt,
          kind: 'file_version',
          payload: {
            taskFile: tf,
            version: ver,
            comparison: verCmp,
            taggedNames: act?.metadata?.taggedEmployeeNames || [],
            mentionEmployeeIds: act?.metadata?.mentionEmployeeIds || [],
          },
        });
      }
    }

    // 4. Requirement Attachment Uploads & Lifecycle System Activities
    for (const act of activities) {
      if (DEDUPED_ACTIVITY_TYPES.has(act.activityType)) continue;
      if (act.activityType === 'requirement.attachment_uploaded') {
        const parentReq = reqById.get(act.metadata?.requirementId || act.entityId);
        events.push({
          id: `act-req-att-${act.id}`,
          timestamp: act.createdAt,
          kind: 'requirement_attachment',
          payload: { act, parentReq },
        });
        continue;
      }
      events.push({
        id: `act-${act.id}`,
        timestamp: act.createdAt,
        kind: 'activity',
        payload: act,
      });
    }

    return events.sort((a, b) => {
      const diff = new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime();
      if (diff !== 0) return diff;
      const rank = (ev) => (ev.kind === 'activity' ? 0 : ev.kind === 'task_brief' ? 1 : 2);
      return rank(a) - rank(b);
    });
  }, [
    commentsQuery.data,
    reqs,
    activities,
    task?.approvals,
    task?.description,
    task?.createdAt,
    task?.creator,
    taskFiles,
    comparisons,
    isManager,
    fileActivityByVersionId,
    reqById,
  ]);

  const hasTaskBrief = Boolean(String(task?.description || '').trim());
  const updatesCount = useMemo(
    () => timelineEvents.filter((ev) => ev.kind !== 'task_brief').length,
    [timelineEvents]
  );

  const scrollToDescription = () => {
    const container = scrollContainerRef.current;
    const el = document.getElementById('task-pinned-description');
    if (container && el) {
      const targetTop = Math.max(0, el.offsetTop - 12);
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else if (container) {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setHighlightedBrief(true);
    setTimeout(() => setHighlightedBrief(false), 2400);
  };

  // Keep chat scrolled inside its own container when new events appear
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [timelineEvents.length]);

  useEffect(() => {
    if (!orgId || !task?.id || !currentEmployeeId) return undefined;
    const rows = commentsQuery.data?.data || [];
    const hasUnseenComments = rows.some(
      (c) =>
        c.authorEmployeeId &&
        c.authorEmployeeId !== currentEmployeeId &&
        !(c.seenByEmployeeIds || []).includes(currentEmployeeId)
    );
    const hasUnseenFiles = (taskFiles || []).some((tf) =>
      (tf.versions || []).some(
        (ver) =>
          ver.uploadedById &&
          ver.uploadedById !== currentEmployeeId &&
          !(ver.seenByEmployeeIds || []).includes(currentEmployeeId)
      )
    );
    if (!hasUnseenComments && !hasUnseenFiles) return undefined;

    const triggerMarkSeen = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      collaborationApi
        .markCommentsSeen(task.id)
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['task-comments', orgId, task.id] });
          queryClient.invalidateQueries({ queryKey: ['task-files', orgId, task.id] });
        })
        .catch(() => {});
    };

    triggerMarkSeen();
    window.addEventListener('focus', triggerMarkSeen);
    document.addEventListener('visibilitychange', triggerMarkSeen);
    return () => {
      window.removeEventListener('focus', triggerMarkSeen);
      document.removeEventListener('visibilitychange', triggerMarkSeen);
    };
  }, [orgId, task?.id, currentEmployeeId, commentsQuery.data, taskFiles, queryClient]);

  useEffect(() => {
    if (!orgId || !task?.id || !currentEmployeeId) return undefined;
    const reqRows = reqsQuery.data?.data || [];
    const hasUnseenReq = reqRows.some(
      (r) =>
        r.requestedById !== currentEmployeeId &&
        (r.recipients || []).some(
          (rec) => rec.recipientEmployeeId === currentEmployeeId && !rec.seenAt && !rec.respondedAt
        )
    );
    if (!hasUnseenReq) return undefined;

    const triggerMarkReqSeen = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      requirementApi
        .markSeen(task.id)
        .then(() => queryClient.invalidateQueries({ queryKey: ['requirements', orgId] }))
        .catch(() => {});
    };

    triggerMarkReqSeen();
    window.addEventListener('focus', triggerMarkReqSeen);
    document.addEventListener('visibilitychange', triggerMarkReqSeen);
    return () => {
      window.removeEventListener('focus', triggerMarkReqSeen);
      document.removeEventListener('visibilitychange', triggerMarkReqSeen);
    };
  }, [orgId, task?.id, currentEmployeeId, reqsQuery.data, queryClient]);

  const scrollToComment = (commentId) => {
    if (!commentId) return;
    const targetEl = document.getElementById(`task-msg-${commentId}`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedCommentId(commentId);
      setTimeout(() => {
        setHighlightedCommentId((prev) => (prev === commentId ? null : prev));
      }, 2500);
    }
  };

  const scrollToRequirement = (reqId) => {
    if (!reqId) return;
    const targetEl = document.getElementById(`task-req-${reqId}`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setLocalHighlightedReqId(reqId);
      setTimeout(() => {
        setLocalHighlightedReqId((prev) => (prev === reqId ? null : prev));
      }, 2500);
    }
  };

  const replyToAuthor = (emp, commentObj = null) => {
    const resolvedName = formatPersonName(emp);
    if (!resolvedName || resolvedName === 'Unknown') return;
    if (commentObj) {
      setReplyTarget({
        id: commentObj.id || null,
        authorName: resolvedName,
        body: commentObj.body || '',
        docLabel: commentObj.docLabel || '',
      });
    }
    const mentionTag = `@${resolvedName} `;
    setComposerText((prev) => (prev.includes(`@${resolvedName}`) ? prev : `${prev}${mentionTag}`));
    if (emp.id && emp.id !== currentEmployeeId && !composerMentions.includes(emp.id)) {
      setComposerMentions((prev) => [...prev, emp.id]);
    }
    requestAnimationFrame(() => composerInputRef.current?.focus());
  };

  useEffect(() => {
    if (!pendingDocReply?.docLabel) return;
    const author = pendingDocReply.author || { name: 'Team Member' };
    replyToAuthor(author, {
      id: null,
      body: `📄 ${pendingDocReply.docLabel}`,
      docLabel: pendingDocReply.docLabel,
    });
    if (onClearPendingDocReply) onClearPendingDocReply();
  }, [pendingDocReply]);

  const handleDownloadReqAtt = async (requirementId, attachmentId, filename = '') => {
    try {
      const { downloadUrl } = await requirementApi.getAttachmentDownloadUrl(
        requirementId,
        attachmentId
      );
      if (downloadUrl) triggerFileDownload(downloadUrl, filename);
    } catch (err) {
      setErrorBanner(extractApiError(err));
    }
  };

  const openReqAttachmentPreview = ({
    requirementId,
    title,
    attachmentId,
    filename,
    mimeType,
    fileSize,
    uploadedAt,
    uploader,
  }) => {
    setLocalPreview({
      fileItem: { id: requirementId, title: title || filename },
      version: {
        id: attachmentId,
        originalFilename: filename,
        mimeType,
        fileSize,
        uploadedAt,
        uploader,
        scanStatus: 'clean',
      },
      resolveDownloadUrl: () => requirementApi.getAttachmentDownloadUrl(requirementId, attachmentId),
    });
  };

  const isLoading = commentsQuery.isLoading && reqsQuery.isLoading && activitiesQuery.isLoading;

  const containerHeightClass =
    variant === 'drawer'
      ? 'h-[480px] max-h-[68vh] rounded-xl border border-slate-200/90 bg-white overflow-hidden'
      : 'h-[65vh] min-h-[420px] md:h-auto md:min-h-0 md:flex-1';

  return (
    <div className={`flex min-w-0 flex-col ${containerHeightClass}`}>
      {/* Single-Row Chat Stream Meta & Ask Dependency Action (no duplicate tab strip) */}
      {(canCreateReq || hasTaskBrief || timelineEvents.length > 0) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/75 bg-white/85 px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <p className="text-xs font-medium text-slate-600">
              Task Conversation ·{' '}
              <span className="font-semibold text-slate-800">{updatesCount}</span>{' '}
              {updatesCount === 1 ? 'update' : 'updates'}
            </p>
            {hasTaskBrief && (
              <div className="group/pin relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    scrollToDescription();
                  }}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200/90 bg-slate-50/90 text-slate-500 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  aria-label="Pinned task brief"
                >
                  <Pin className="h-3 w-3" />
                </button>
                <div className="pointer-events-none invisible absolute top-full left-0 z-30 mt-1.5 w-80 max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200/95 bg-white/95 p-3 text-left opacity-0 shadow-xl backdrop-blur-xs transition-all duration-150 group-hover/pin:pointer-events-auto group-hover/pin:visible group-hover/pin:opacity-100 sm:w-96">
                  <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                      <Pin className="h-3 w-3" />
                      Task Brief
                    </span>
                    <span className="text-[10.5px] text-slate-400">Click pin to jump ↑</span>
                  </div>
                  <p className="custom-scrollbar max-h-56 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700">
                    {task.description}
                  </p>
                </div>
              </div>
            )}
          </div>

          {canCreateReq && (
            <button
              type="button"
              onClick={() => setShowAskDependency(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              <GitPullRequest className="h-3.5 w-3.5" />
              Ask Dependency
            </button>
          )}
        </div>
      )}

      {errorBanner && (
        <div className="shrink-0 border-b border-rose-200 bg-rose-50/90 px-4 py-2.5 sm:px-5">
          <Alert variant="error">{errorBanner}</Alert>
        </div>
      )}

      {/* Chronological Chat Stream */}
      <div
        ref={scrollContainerRef}
        className="wf-chat-stream-bg custom-scrollbar relative min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5"
      >
        {isLoading ? (
          <LoadingSpinner label="Loading task chat..." />
        ) : timelineEvents.length === 0 ? (
          <div className="flex h-full min-h-[240px] items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-white/70 px-6 py-10 text-center text-sm text-slate-500">
            No messages or events yet. Start chatting, attach a file, or raise a dependency below.
          </div>
        ) : (
          timelineEvents.map((ev, idx) => {
            const prevEv = idx > 0 ? timelineEvents[idx - 1] : null;
            const currentDay = formatDayDivider(ev.timestamp);
            const prevDay = prevEv ? formatDayDivider(prevEv.timestamp) : null;
            const showDayDivider = Boolean(currentDay && currentDay !== prevDay);

            const renderDayDivider = showDayDivider ? (
              <div className="flex justify-center py-1">
                <span className="rounded-full border border-slate-200/90 bg-white/95 px-3 py-0.5 text-[11px] font-medium text-slate-500 shadow-2xs">
                  {currentDay}
                </span>
              </div>
            ) : null;

            let eventNode = null;

            if (ev.kind === 'task_brief') {
              const { text: briefText, creator: briefCreator, createdAt: briefCreatedAt } =
                ev.payload;
              const briefAuthorName = briefCreator ? formatPersonName(briefCreator) : 'Task Brief';
              const isBriefOwn = Boolean(
                currentEmployeeId &&
                  (briefCreator?.id === currentEmployeeId ||
                    task?.createdById === currentEmployeeId)
              );
              eventNode = (
                <div id="task-pinned-description">
                  <ChatBubbleRow isOwn={isBriefOwn} authorName={briefAuthorName}>
                    <TranslatableChatBubble
                      text={briefText}
                      isOwn={isBriefOwn}
                      className={`wf-chat-bubble w-fit max-w-[90%] rounded-2xl px-3.5 py-2 text-sm shadow-xs transition sm:max-w-[78%] ${
                        isBriefOwn
                          ? 'wf-chat-bubble-own rounded-tr-xs text-slate-900'
                          : 'rounded-tl-xs border border-blue-200/85 border-l-[3px] border-l-blue-500 bg-white text-slate-800'
                      } ${highlightedBrief ? 'ring-2 ring-blue-500/60' : ''}`}
                      footerAction={
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            replyToAuthor(
                              briefCreator || { name: briefAuthorName },
                              { id: null, body: briefText }
                            );
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                          title="Reply"
                          aria-label="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      }
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        {!isBriefOwn && (
                          <span className="font-semibold text-blue-700">{briefAuthorName}</span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[10px] font-semibold ring-1 ring-inset ${
                            isBriefOwn
                              ? 'bg-white/75 text-blue-800 ring-blue-300/70'
                              : 'bg-blue-50 text-blue-700 ring-blue-200/80'
                          }`}
                        >
                          <Pin className="h-2.5 w-2.5" />
                          Task Brief
                        </span>
                      </div>
                      <p
                        className={`whitespace-pre-wrap text-[13.5px] leading-relaxed ${
                          isBriefOwn ? 'text-slate-900' : 'text-slate-700'
                        }`}
                      >
                        <MentionText
                          text={briefText}
                          knownNames={colleagueNames}
                          isOwnBubble={isBriefOwn}
                        />
                      </p>
                      {briefCreatedAt && (
                        <div
                          className={`mt-1 flex items-center justify-end text-[10.5px] tabular-nums ${
                            isBriefOwn ? 'text-slate-500' : 'text-slate-400'
                          }`}
                          title={formatDateTime(briefCreatedAt)}
                        >
                          <span>{formatWhatsAppTime(briefCreatedAt)}</span>
                        </div>
                      )}
                    </TranslatableChatBubble>
                  </ChatBubbleRow>
                </div>
              );
            } else if (ev.kind === 'activity') {
              const act = ev.payload;
              eventNode = (
                <div className="flex justify-center">
                  <div className="wf-chat-system-pill wf-chat-bubble inline-flex max-w-[92%] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border px-3.5 py-1 text-center text-[11px] shadow-2xs">
                    <span className="font-semibold text-slate-700">{act.actor?.name || 'System'}</span>
                    <span>{act.summary}</span>
                    <span className="text-[10.5px] tabular-nums opacity-75">
                      · {formatDateTime(act.createdAt)}
                    </span>
                  </div>
                </div>
              );
            } else if (ev.kind === 'requirement_attachment') {
              const { act, parentReq } = ev.payload;
              const isOwn = act.actorEmployeeId === currentEmployeeId;
              const authorName = act.actor?.name || 'Teammate';
              const reqId = act.metadata?.requirementId || act.entityId;
              const attachmentId = act.metadata?.attachmentId;
              const filename = act.metadata?.filename || 'Attachment';

              eventNode = (
                <ChatBubbleRow isOwn={isOwn} authorName={authorName}>
                  <TranslatableChatBubble
                    text=""
                    isOwn={isOwn}
                    className={`wf-chat-bubble w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-xs sm:max-w-[70%] ${
                      isOwn
                        ? 'wf-chat-bubble-own rounded-tr-xs text-slate-900'
                        : 'rounded-tl-xs border border-slate-200/90 bg-white text-slate-800'
                    }`}
                    footerAction={
                      act.actor?.name ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            replyToAuthor(act.actor, {
                              id: null,
                              body: `📄 ${filename}`,
                              docLabel: filename,
                            });
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                          title="Reply"
                          aria-label="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      ) : null
                    }
                  >
                    {!isOwn && (
                      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="font-semibold text-blue-700">{authorName}</span>
                        <span className="text-[11px] text-slate-400">
                          {parentReq ? `attached to "${parentReq.title}"` : 'attached file'}
                        </span>
                      </div>
                    )}
                    {reqId && attachmentId ? (
                      <ChatMediaAttachment
                        filename={filename}
                        fileSize={act.metadata?.fileSize}
                        mimeType={act.metadata?.mimeType}
                        isOwn={isOwn}
                        mediaKey={`req-att-${attachmentId}`}
                        resolveUrl={() => requirementApi.getAttachmentDownloadUrl(reqId, attachmentId)}
                        onOpen={() =>
                          openReqAttachmentPreview({
                            requirementId: reqId,
                            title: parentReq?.title || filename,
                            attachmentId,
                            filename,
                            mimeType: act.metadata?.mimeType,
                            fileSize: act.metadata?.fileSize,
                            uploadedAt: act.createdAt,
                            uploader: act.actor,
                          })
                        }
                        onDownload={() => handleDownloadReqAtt(reqId, attachmentId, filename)}
                      />
                    ) : (
                      <p className="text-xs">{act.summary}</p>
                    )}
                    <div
                      className="mt-1 flex items-center justify-end text-[10.5px] tabular-nums text-slate-500"
                      title={formatDateTime(act.createdAt)}
                    >
                      <span>{formatWhatsAppTime(act.createdAt)}</span>
                    </div>
                  </TranslatableChatBubble>
                </ChatBubbleRow>
              );
            } else if (ev.kind === 'file_version') {
              const { taskFile, version, comparison, taggedNames, mentionEmployeeIds } = ev.payload;
              const isOwn = version.uploader?.id === currentEmployeeId;
              const authorName = version.uploader?.name || 'Teammate';
              const {
                hasQuote: hasQuotedPrefix,
                quoteAuthor,
                quoteText,
                cleanText: captionText,
              } = parseQuotedPrefix(version.changeDescription);

              const fileSeenBy = (version.seenByEmployeeIds || []).filter(
                (id) => id !== currentEmployeeId
              );
              const captionLower = captionText.toLowerCase();
              const captionMentionIds = colleagues
                .filter((emp) => {
                  const empName = emp.user?.name || emp.name;
                  return empName && captionLower.includes(`@${empName.toLowerCase()}`);
                })
                .map((emp) => emp.id);
              const metaTaggedNameSet = new Set(
                (taggedNames || []).map((n) => String(n || '').trim().toLowerCase())
              );
              if (quoteAuthor) metaTaggedNameSet.add(quoteAuthor.trim().toLowerCase());
              const nameMatchedIds = colleagues
                .filter((emp) => {
                  const empName = (emp.user?.name || emp.name || '').trim().toLowerCase();
                  return empName && metaTaggedNameSet.has(empName);
                })
                .map((emp) => emp.id);
              const fileTaggedIds = [
                ...new Set([
                  ...(mentionEmployeeIds || []),
                  ...captionMentionIds,
                  ...nameMatchedIds,
                ]),
              ].filter((id) => id && id !== currentEmployeeId);
              const fileSeenTargets = fileTaggedIds.filter((id) => fileSeenBy.includes(id));
              const fileWaitingIds = fileTaggedIds.filter((id) => !fileSeenBy.includes(id));
              const isAllFileTargetsSeen =
                fileTaggedIds.length > 0
                  ? fileSeenTargets.length === fileTaggedIds.length
                  : fileSeenBy.length > 0;
              const isAnyFileTargetSeen =
                fileTaggedIds.length > 0 ? fileSeenTargets.length > 0 : fileSeenBy.length > 0;
              const fileWaitingNames = fileWaitingIds.map(
                (id) => employeeNameById.get(id) || 'tagged user'
              );
              const fileSeenTargetNames = fileSeenTargets.map(
                (id) => employeeNameById.get(id) || 'Teammate'
              );
              const fileSeenNames = fileSeenBy.map(
                (id) => employeeNameById.get(id) || 'Teammate'
              );
              const fileSeenTooltip = isAllFileTargetsSeen
                ? `Seen by ${(fileTaggedIds.length > 0 ? fileSeenTargetNames : fileSeenNames).join(', ')}`
                : isAnyFileTargetSeen
                  ? `Seen by ${fileSeenTargetNames.join(', ')} • Waiting for ${fileWaitingNames.join(', ')}`
                  : fileTaggedIds.length > 0
                    ? `Waiting for ${fileWaitingNames.join(', ')} to see${fileSeenNames.length > 0 ? ` (Viewed by ${fileSeenNames.join(', ')})` : ''}`
                    : 'Sent';

              eventNode = (
                <ChatBubbleRow isOwn={isOwn} authorName={authorName}>
                  <TranslatableChatBubble
                    text={captionText}
                    isOwn={isOwn}
                    className={`wf-chat-bubble w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-xs sm:max-w-[70%] ${
                      isOwn
                        ? 'wf-chat-bubble-own rounded-tr-xs text-slate-900'
                        : 'rounded-tl-xs border border-slate-200/90 bg-white text-slate-800'
                    }`}
                    footerAction={
                      version.uploader?.name ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const docLabel = `${version.originalFilename} (v${version.versionNumber})`;
                            replyToAuthor(version.uploader, {
                              id: null,
                              body: `📄 ${docLabel}`,
                              docLabel,
                            });
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                          title="Reply"
                          aria-label="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      ) : null
                    }
                  >
                    {!isOwn && (
                      <div className="mb-1 flex items-center gap-1.5 text-[11.5px]">
                        <span className="font-semibold text-blue-700">{authorName}</span>
                        <span className="text-[11px] text-slate-400">
                          v{version.versionNumber}
                        </span>
                      </div>
                    )}

                    {hasQuotedPrefix && quoteText && (
                      <div
                        className={`mb-1.5 rounded-lg border-l-[3px] px-2.5 py-1.5 text-xs ${
                          isOwn
                            ? 'border-blue-500 bg-white/75 text-slate-700'
                            : 'border-blue-500 bg-slate-100/90 text-slate-700'
                        }`}
                      >
                        {quoteAuthor && <p className="font-semibold text-blue-800">{quoteAuthor}</p>}
                        <p className="truncate opacity-85">{quoteText}</p>
                      </div>
                    )}

                    {taggedNames?.length > 0 &&
                      !captionText.includes(`@${taggedNames[0]}`) && (
                        <p className="mb-1 text-xs font-medium text-blue-700">
                          {taggedNames.map((n) => `@${n}`).join(', ')}
                        </p>
                      )}

                    <ChatMediaAttachment
                      filename={version.originalFilename}
                      mimeType={version.mimeType}
                      fileSize={version.fileSize}
                      subtitle={`v${version.versionNumber}`}
                      isOwn={isOwn}
                      mediaKey={`file-ver-${version.id}`}
                      resolveUrl={() =>
                        fileApi.getVersionDownloadUrl(task.id, taskFile.id, version.id)
                      }
                      onOpen={() => {
                        const fileItemPayload = {
                          id: taskFile.id,
                          title: taskFile.title || version.originalFilename,
                          category: taskFile.category,
                        };
                        if (onPreviewVersion) {
                          onPreviewVersion({
                            fileItem: fileItemPayload,
                            version,
                            comparisonId: comparison?.id || null,
                          });
                        } else {
                          setLocalPreview({
                            fileItem: fileItemPayload,
                            version,
                            comparisonId: comparison?.id || null,
                            resolveDownloadUrl: () =>
                              fileApi.getVersionDownloadUrl(task.id, taskFile.id, version.id),
                          });
                        }
                      }}
                      onDownload={async () => {
                        if (onDownloadVersion) {
                          onDownloadVersion(taskFile.id, version.id);
                          return;
                        }
                        const res = await fileApi.getVersionDownloadUrl(
                          task.id,
                          taskFile.id,
                          version.id
                        );
                        if (res?.downloadUrl) {
                          triggerFileDownload(res.downloadUrl, version.originalFilename);
                        }
                      }}
                    />

                    {captionText && (
                      <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-snug">
                        <MentionText
                          text={captionText}
                          knownNames={[...colleagueNames, ...(taggedNames || [])]}
                          isOwnBubble={isOwn}
                        />
                      </p>
                    )}

                    <div
                      className="mt-1 flex items-center justify-end gap-1.5 text-[10.5px] tabular-nums text-slate-500"
                      title={isOwn ? fileSeenTooltip : formatDateTime(version.uploadedAt)}
                    >
                      <span>{formatWhatsAppTime(version.uploadedAt)}</span>
                      {isOwn && (
                        isAnyFileTargetSeen ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600">
                            <CheckCheck className="h-3.5 w-3.5 text-blue-600" />
                            <span>
                              {fileTaggedIds.length > 1 && !isAllFileTargetsSeen
                                ? `(${fileSeenTargets.length}/${fileTaggedIds.length})`
                                : 'Seen'}
                            </span>
                          </span>
                        ) : (
                          <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
                        )
                      )}
                    </div>
                  </TranslatableChatBubble>
                </ChatBubbleRow>
              );
            } else if (ev.kind === 'requirement') {
              eventNode = (
                <DependencyChatBubble
                  reqItem={ev.payload}
                  colleagues={colleagues}
                  colleagueNames={colleagueNames}
                  currentEmployeeId={currentEmployeeId}
                  canManage={canManage}
                  onRefresh={refreshAll}
                  onOpenAttachment={(reqItem, att) =>
                    openReqAttachmentPreview({
                      requirementId: reqItem.id,
                      title: reqItem.title || att.filename,
                      attachmentId: att.id,
                      filename: att.filename,
                      mimeType: att.mimeType,
                      fileSize: att.fileSize,
                      uploadedAt: att.createdAt || reqItem.createdAt,
                      uploader: reqItem.requester,
                    })
                  }
                  highlighted={
                    highlightedReqId === ev.payload.id || localHighlightedReqId === ev.payload.id
                  }
                />
              );
            } else if (ev.kind === 'requirement_response') {
              const { resp, reqItem } = ev.payload;
              const responder = resp.responder;
              const authorName = responder?.name || 'Teammate';
              const isOwn = responder?.id === currentEmployeeId;
              const isSimpleFulfillAck =
                resp.responseType === 'fulfill' &&
                (!resp.message || resp.message.trim().toLowerCase() === 'fulfilled');
              const verb =
                resp.responseType === 'fulfill'
                  ? `fulfilled "${reqItem.title}"`
                  : resp.responseType === 'reject'
                    ? `declined "${reqItem.title}"`
                    : resp.responseType === 'clarification_request'
                      ? `asked clarification on "${reqItem.title}"`
                      : `reverted on "${reqItem.title}"`;

              eventNode = (
                <ChatBubbleRow isOwn={isOwn} authorName={authorName}>
                  <TranslatableChatBubble
                    text={isSimpleFulfillAck ? '' : resp.message}
                    isOwn={isOwn}
                    onBubbleClick={() => scrollToRequirement(reqItem.id)}
                    className={`wf-chat-bubble w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-xs sm:max-w-[70%] ${
                      isOwn
                        ? 'wf-chat-bubble-own rounded-tr-xs text-slate-900'
                        : 'rounded-tl-xs border border-slate-200/90 bg-white text-slate-800'
                    }`}
                    footerAction={
                      !isOwn && responder?.name ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            replyToAuthor(responder);
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                          title="Reply"
                          aria-label="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      ) : null
                    }
                  >
                    {!isOwn && (
                      <div className="mb-0.5 flex items-center gap-1.5 text-[11.5px]">
                        <span className="font-semibold text-blue-700">{authorName}</span>
                        <span className="text-[11px] text-slate-400">{verb}</span>
                      </div>
                    )}
                    {isSimpleFulfillAck ? (
                      <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
                        <Check className="h-3.5 w-3.5" />
                        Marked dependency as fulfilled
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap text-[13.5px] leading-snug">
                        <MentionText
                          text={resp.message}
                          knownNames={colleagueNames}
                          isOwnBubble={isOwn}
                        />
                      </p>
                    )}
                    <div
                      className="mt-1 flex items-center justify-end text-[10.5px] tabular-nums text-slate-500"
                      title={formatDateTime(resp.createdAt)}
                    >
                      <span>{formatWhatsAppTime(resp.createdAt)}</span>
                    </div>
                  </TranslatableChatBubble>
                </ChatBubbleRow>
              );
            } else {
              // Standard Comment / Message / Revision Note
              const c = ev.payload;
              const isRevision = c.kind === 'revision';
              const authorName = c.author ? formatPersonName(c.author) : 'Team Member';
              const rawCommentId = resolveDeletableCommentId(c);
              const isDeletableComment = Boolean(rawCommentId);
              const isOwn = isOwnTaskComment(c, currentEmployeeId);
              const isCommentDeleted = Boolean(c.isDeleted);
              const explicitMentions = (c.mentions || [])
                .map((id) => employeeNameById.get(id))
                .filter(Boolean);
              const combinedNames = [...new Set([...colleagueNames, ...explicitMentions])];
              const parentComment = c.parentCommentId ? commentById.get(c.parentCommentId) : null;
              const isHighlighted = Boolean(rawCommentId && highlightedCommentId === rawCommentId);
              const seenBy = (c.seenByEmployeeIds || []).filter((id) => id !== currentEmployeeId);
              const bodyLower = String(c.body || '').toLowerCase();
              const bodyMentionIds = colleagues
                .filter((emp) => {
                  const empName = emp.user?.name || emp.name;
                  return empName && bodyLower.includes(`@${empName.toLowerCase()}`);
                })
                .map((emp) => emp.id);
              const replyTargetEmpId =
                parentComment?.authorEmployeeId && parentComment.authorEmployeeId !== currentEmployeeId
                  ? [parentComment.authorEmployeeId]
                  : [];
              const taggedIds = [
                ...new Set([...(c.mentions || []), ...bodyMentionIds, ...replyTargetEmpId]),
              ].filter((id) => id && id !== currentEmployeeId);
              const seenTargets = taggedIds.filter((id) => seenBy.includes(id));
              const waitingIds = taggedIds.filter((id) => !seenBy.includes(id));
              const isAllTargetsSeen =
                taggedIds.length > 0 ? seenTargets.length === taggedIds.length : seenBy.length > 0;
              const isAnyTargetSeen =
                taggedIds.length > 0 ? seenTargets.length > 0 : seenBy.length > 0;
              const waitingNames = waitingIds.map(
                (id) => employeeNameById.get(id) || 'tagged user'
              );
              const seenTargetNames = seenTargets.map(
                (id) => employeeNameById.get(id) || 'Teammate'
              );
              const seenNames = seenBy.map((id) => employeeNameById.get(id) || 'Teammate');
              const seenTooltip = isAllTargetsSeen
                ? `Seen by ${(taggedIds.length > 0 ? seenTargetNames : seenNames).join(', ')}`
                : isAnyTargetSeen
                  ? `Seen by ${seenTargetNames.join(', ')} • Waiting for ${waitingNames.join(', ')}`
                  : taggedIds.length > 0
                    ? `Waiting for ${waitingNames.join(', ')} to see${seenNames.length > 0 ? ` (Viewed by ${seenNames.join(', ')})` : ''}`
                    : 'Sent';

              const parsedComment = !c.parentCommentId
                ? parseQuotedPrefix(c.body)
                : { hasQuote: false, quoteAuthor: '', quoteText: '', cleanText: String(c.body || '') };

              eventNode = (
                <div
                  id={rawCommentId ? `task-msg-${rawCommentId}` : undefined}
                  className={isHighlighted ? 'rounded-2xl ring-2 ring-blue-500/60 transition' : ''}
                >
                  <ChatBubbleRow isOwn={isOwn} authorName={authorName}>
                    <TranslatableChatBubble
                      text={isCommentDeleted ? '' : parsedComment.cleanText}
                      isOwn={isOwn}
                      canDelete={isDeletableComment}
                      isDeleted={isCommentDeleted}
                      deleting={deleteCommentMutation.isPending}
                      onBubbleClick={
                        c.parentCommentId && !isCommentDeleted
                          ? () => scrollToComment(c.parentCommentId)
                          : null
                      }
                      onDeleteScope={(scope) =>
                        rawCommentId &&
                        deleteCommentMutation.mutate({ commentId: rawCommentId, scope })
                      }
                      className={`wf-chat-bubble w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-xs sm:max-w-[70%] ${
                        isRevision
                          ? 'rounded-tl-xs border border-amber-300 bg-amber-50/90 text-amber-950'
                          : isOwn
                            ? 'wf-chat-bubble-own rounded-tr-xs text-slate-900'
                            : 'rounded-tl-xs border border-slate-200/90 bg-white text-slate-800'
                      }`}
                      footerAction={
                        !isCommentDeleted && c.author?.name ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              replyToAuthor(c.author, { id: rawCommentId || c.id, body: c.body });
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                            title="Reply"
                            aria-label="Reply"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                        ) : null
                      }
                    >
                      {(!isOwn || isRevision) && (
                        <div className="mb-0.5 flex items-center gap-1.5 text-[11.5px]">
                          <span className="font-semibold text-blue-700">{authorName}</span>
                          {isRevision && (
                            <span className="rounded bg-amber-200/70 px-1.5 py-0 text-[10px] font-semibold text-amber-900">
                              Revision Requested
                            </span>
                          )}
                        </div>
                      )}
                      {(() => {
                        if (isCommentDeleted) return null;
                        if (c.parentCommentId) {
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToComment(c.parentCommentId);
                              }}
                              className={`mb-1.5 block w-full rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs transition ${
                                isOwn
                                  ? 'border-blue-500 bg-white/75 text-slate-700 hover:bg-white'
                                  : 'border-blue-500 bg-slate-100/90 text-slate-700 hover:bg-slate-200/70'
                              }`}
                              title="Jump to original message"
                            >
                              <p className="font-semibold text-blue-800">
                                {parentComment?.author
                                  ? formatPersonName(parentComment.author)
                                  : 'Original message'}
                              </p>
                              <p className="truncate opacity-85">
                                {parentComment?.isDeleted
                                  ? 'This message was deleted'
                                  : parseQuotedPrefix(parentComment?.body).cleanText ||
                                    'View original message'}
                              </p>
                            </button>
                          );
                        }
                        if (parsedComment.hasQuote) {
                          return (
                            <div
                              className={`mb-1.5 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs ${
                                isOwn
                                  ? 'border-blue-500 bg-white/75 text-slate-700'
                                  : 'border-blue-500 bg-slate-100/90 text-slate-700'
                              }`}
                            >
                              {parsedComment.quoteAuthor && (
                                <p className="font-semibold text-blue-800">
                                  {parsedComment.quoteAuthor}
                                </p>
                              )}
                              <p className="truncate opacity-85">{parsedComment.quoteText}</p>
                            </div>
                          );
                        }
                        return null;
                      })()}
                      {isCommentDeleted ? (
                        <p className="italic opacity-75">This message was deleted</p>
                      ) : (
                        <p className="whitespace-pre-wrap text-[13.5px] leading-snug">
                          <MentionText
                            text={parsedComment.cleanText}
                            knownNames={combinedNames}
                            isOwnBubble={isOwn}
                          />
                        </p>
                      )}
                      {!isCommentDeleted && (
                        <div
                          className="mt-1 flex items-center justify-end gap-1.5 text-[10.5px] tabular-nums text-slate-500"
                          title={isOwn && rawCommentId ? seenTooltip : formatDateTime(c.createdAt)}
                        >
                          <span>{formatWhatsAppTime(c.createdAt)}</span>
                          {isOwn && rawCommentId && (
                            isAnyTargetSeen ? (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600">
                                <CheckCheck className="h-3.5 w-3.5 text-blue-600" />
                                <span>
                                  {taggedIds.length > 1 && !isAllTargetsSeen
                                    ? `(${seenTargets.length}/${taggedIds.length})`
                                    : 'Seen'}
                                </span>
                              </span>
                            ) : (
                              <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
                            )
                          )}
                        </div>
                      )}
                    </TranslatableChatBubble>
                  </ChatBubbleRow>
                </div>
              );
            }

            return (
              <Fragment key={ev.id}>
                {renderDayDivider}
                {eventNode}
              </Fragment>
            );
          })
        )}
      </div>

      {/* Bottom Simple Chat Composer with File Attachment + @Mention Tagging */}
      <div className="min-w-0 shrink-0 space-y-2 border-t border-slate-200/80 bg-white/95 px-4 py-3 sm:px-5">
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 rounded-lg border-l-4 border-l-blue-600 bg-blue-50/70 px-3 py-1.5 text-xs">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-blue-800">Replying to {replyTarget.authorName}</p>
              <p className="truncate text-slate-600">{replyTarget.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="rounded p-1 text-slate-400 hover:text-slate-700"
              aria-label="Cancel reply"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <ComposerAttachmentPreview
          files={attachedFiles}
          onRemove={(idx) =>
            setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))
          }
          hint={
            <>
              Tag <code>@Name</code> to share &amp; add this task to their task bar.
            </>
          }
        />

        <MentionComposer
          inputRef={composerInputRef}
          colleagues={colleagues}
          value={composerText}
          onChange={setComposerText}
          mentionIds={composerMentions}
          onMentionIdsChange={setComposerMentions}
          allowEmptySubmit={attachedFiles.length > 0}
          busy={sendMutation.isPending}
          placeholder={
            attachedFiles.length > 0
              ? 'Add note or @tag someone to send this file...'
              : canUploadFile
                ? 'Write a message... @ to tag or Ctrl+V screenshot'
                : 'Write a message... type @ to tag someone'
          }
          submitLabel={attachedFiles.length > 0 ? 'Send File' : 'Send'}
          onPasteFiles={
            canUploadFile
              ? (pasted) => setAttachedFiles((prev) => [...prev, ...pasted])
              : null
          }
          leadingSlot={
            canUploadFile ? (
              <>
                <input
                  ref={filePickerRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const list = Array.from(e.target.files || []);
                    if (list.length > 0) setAttachedFiles((prev) => [...prev, ...list]);
                  }}
                />
                <button
                  type="button"
                  onClick={() => filePickerRef.current?.click()}
                  title="Attach file or paste screenshot (Ctrl+V)"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-blue-600"
                  aria-label="Attach file"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
              </>
            ) : null
          }
          onSubmit={({ text, mentionEmployeeIds }) =>
            sendMutation.mutate({ text, mentionEmployeeIds })
          }
        />
      </div>

      {/* Modal Overlay for Raising a Dependency without Squashing Chat Stream */}
      {showAskDependency && canCreateReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowAskDependency(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Raise Dependency Request"
            className="custom-scrollbar w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            style={{
              background: 'var(--glass-bg-elevated, rgba(255, 255, 255, 0.96))',
              backdropFilter: 'var(--glass-blur, blur(16px))',
              WebkitBackdropFilter: 'var(--glass-blur, blur(16px))',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <GitPullRequest className="h-4 w-4 text-amber-600" />
                Raise Dependency Request
              </h3>
              <button
                type="button"
                onClick={() => setShowAskDependency(false)}
                className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <RaiseRequirementForm
              fixedTaskId={task.id}
              onSuccess={async () => {
                setShowAskDependency(false);
                await refreshAll();
              }}
              onCancel={() => setShowAskDependency(false)}
            />
          </div>
        </div>
      )}

      <FilePreviewModal
        isOpen={Boolean(localPreview)}
        onClose={() => setLocalPreview(null)}
        taskId={task?.id}
        fileItem={localPreview?.fileItem}
        version={localPreview?.version}
        isManager={isManager}
        comparisonId={localPreview?.comparisonId || null}
        resolveDownloadUrl={localPreview?.resolveDownloadUrl || null}
      />
    </div>
  );
}
