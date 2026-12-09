import { Check, CheckCheck, Languages, Reply, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ChatMediaAttachment } from '../../components/common/ChatMediaAttachment.jsx';
import { MessageDeletePanel } from '../../components/common/MessageDeletePanel.jsx';
import { MessageTranslatePanel } from '../../components/common/MessageTranslatePanel.jsx';
import { useMessageTranslation } from '../../hooks/useMessageTranslation.js';
import { shouldHandleMessageBubbleClick } from '../../utils/translationLanguages.js';

function formatBubbleTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
}

export function MessageBubble({
  message,
  isMine,
  isGroup,
  showSenderHeader,
  isHighlighted = false,
  onReply,
  onJumpToMessage,
  onDelete,
  onDownloadAttachment,
  onPreviewAttachment,
  resolveAttachmentUrl,
}) {
  const senderName = message.sender?.name || 'Team Member';
  const translateState = useMessageTranslation(message.isDeleted ? '' : message.body);
  const [deleteMenuOpen, setDeleteMenuOpen] = useState(false);

  const hoverBtnClass =
    'inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-blue-600';

  return (
    <div
      id={message.id ? `chat-msg-${message.id}` : undefined}
      className={`group flex pt-2 ${isMine ? 'justify-end' : 'justify-start'}`}
    >
      <div
        onClick={(e) => {
          if (translateState.canTranslate && shouldHandleMessageBubbleClick(e)) {
            setDeleteMenuOpen(false);
            translateState.togglePicker();
          }
        }}
        title={translateState.canTranslate ? 'Click message to translate' : undefined}
        className={`wf-chat-bubble relative w-fit max-w-[82%] rounded-2xl px-3.5 py-2 text-sm shadow-xs sm:max-w-[70%] ${
          translateState.canTranslate ? 'cursor-pointer' : ''
        } ${
          isHighlighted ? 'ring-2 ring-blue-500/60 transition' : ''
        } ${
          isMine
            ? 'wf-chat-bubble-own rounded-tr-xs text-slate-900'
            : 'rounded-tl-xs border border-slate-200/90 bg-white text-slate-800'
        }`}
      >
        {/* Floating WhatsApp Hover Quick Actions */}
        <div
          className={`absolute -top-3.5 ${isMine ? 'left-2' : 'right-2'} z-10 inline-flex items-center gap-0.5 rounded-full border border-slate-200/95 bg-white/95 px-1.5 py-0.5 text-slate-600 shadow-sm backdrop-blur-xs transition-all duration-150 ${
            deleteMenuOpen
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-auto opacity-100 sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100'
          }`}
        >
          {!message.isDeleted && translateState.canTranslate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeleteMenuOpen(false);
                translateState.togglePicker();
              }}
              className={hoverBtnClass}
              title="Translate message"
              aria-label="Translate"
            >
              <Languages className="h-3.5 w-3.5" />
            </button>
          )}
          {!message.isDeleted && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReply(message);
              }}
              className={hoverBtnClass}
              title="Reply"
              aria-label="Reply"
            >
              <Reply className="h-3.5 w-3.5" />
            </button>
          )}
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
        </div>

        {/* Sender Name inside group channels (incoming only) */}
        {isGroup && !isMine && showSenderHeader && (
          <div className="mb-0.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-blue-700">
            <span>{senderName}</span>
            {message.sender?.isManager && (
              <span className="rounded bg-blue-100/80 px-1 py-0 text-[9.5px] font-semibold text-blue-700">
                Manager
              </span>
            )}
          </div>
        )}

        {/* Quoted Reply Context */}
        {message.replyTo && !message.isDeleted && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJumpToMessage?.(message.replyTo.id || message.replyToMessageId);
            }}
            title="Jump to original message"
            className={`mb-1.5 block w-full rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs transition ${
              isMine
                ? 'border-blue-500 bg-white/75 text-slate-700 hover:bg-white'
                : 'border-blue-500 bg-slate-100/90 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <p className="font-semibold text-blue-800">{message.replyTo.senderName}</p>
            <p className="truncate opacity-85">
              {message.replyTo.body || message.replyTo.attachmentName || 'Attachment'}
            </p>
          </button>
        )}

        {/* File / Image Attachment */}
        {message.attachment && !message.isDeleted && (
          <div className={message.body ? 'mb-1.5' : 'mt-0.5'}>
            <ChatMediaAttachment
              filename={message.attachment.name}
              mimeType={message.attachment.mimeType}
              fileSize={message.attachment.fileSize}
              isOwn={isMine}
              mediaKey={message.id ? `msg-att-${message.id}` : null}
              resolveUrl={
                resolveAttachmentUrl && message.id
                  ? () => resolveAttachmentUrl(message.id)
                  : null
              }
              onOpen={
                onPreviewAttachment
                  ? () => onPreviewAttachment(message)
                  : () => onDownloadAttachment?.(message.id, message.attachment?.name)
              }
              onDownload={() => onDownloadAttachment?.(message.id, message.attachment?.name)}
            />
          </div>
        )}

        {/* Body */}
        {message.body && (
          <p
            className={`whitespace-pre-wrap break-words text-[13.5px] leading-snug ${
              message.isDeleted ? 'italic opacity-70' : ''
            }`}
          >
            {message.body}
          </p>
        )}

        <MessageTranslatePanel state={translateState} isOwnBubble={isMine} />

        <MessageDeletePanel
          isOpen={deleteMenuOpen}
          isOwn={isMine}
          isDeleted={Boolean(message.isDeleted)}
          onCancel={() => setDeleteMenuOpen(false)}
          onSelectScope={(scope) => {
            setDeleteMenuOpen(false);
            onDelete(message.id, scope);
          }}
          isOwnBubble={isMine}
        />

        {/* Compact Bottom-Right Timestamp + Seen Status */}
        <div className="mt-1 flex items-center justify-end gap-1.5 text-[10.5px] tabular-nums text-slate-500">
          <span>{formatBubbleTime(message.createdAt)}</span>
          {isMine && !message.isDeleted && message.channelType === 'direct' && (
            message.isRead ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600" title="Seen">
                <CheckCheck className="h-3.5 w-3.5 text-blue-600" />
                <span>Seen</span>
              </span>
            ) : (
              <Check className="h-3.5 w-3.5 text-slate-400" title="Delivered" />
            )
          )}
        </div>
      </div>
    </div>
  );
}
