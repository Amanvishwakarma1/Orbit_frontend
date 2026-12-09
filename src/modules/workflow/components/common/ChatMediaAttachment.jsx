import { useQuery } from '@tanstack/react-query';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { useState } from 'react';
import {
  detectPreviewKind,
  formatBytes,
  getFileExtension,
  toInlinePreviewUrl,
  triggerFileDownload,
} from '../../utils/fileHelpers.js';

function getDocBadgeStyle(ext, kind) {
  if (kind === 'pdf' || ext === 'pdf') {
    return {
      Icon: FileText,
      tone: 'bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200/80',
    };
  }
  if (kind === 'csv' || ['xlsx', 'xls', 'xlsm', 'csv'].includes(ext)) {
    return {
      Icon: FileSpreadsheet,
      tone: 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80',
    };
  }
  if (['doc', 'docx'].includes(ext)) {
    return {
      Icon: FileText,
      tone: 'bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200/80',
    };
  }
  if (kind === 'image') {
    return {
      Icon: ImageIcon,
      tone: 'bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-200/80',
    };
  }
  return {
    Icon: FileText,
    tone: 'bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-200/80',
  };
}

/**
 * WhatsApp-style chat attachment card.
 * Images render as inline clickable photo thumbnails with a corner download button;
 * documents render as compact clickable file cards that open preview on click with
 * a dedicated circular download icon on the right.
 */
export function ChatMediaAttachment({
  filename = 'Attachment',
  mimeType = '',
  fileSize = null,
  subtitle = null,
  isOwn = false,
  mediaKey = null,
  resolveUrl = null,
  onOpen = null,
  onDownload = null,
  compact = false,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const previewMeta = detectPreviewKind(filename, mimeType);
  const ext = getFileExtension(filename);
  const wantsImageThumb = previewMeta.kind === 'image' && !imgFailed && Boolean(resolveUrl && mediaKey);

  const thumbQuery = useQuery({
    queryKey: ['chat-media-thumb', mediaKey],
    queryFn: async () => {
      const result = await resolveUrl();
      return typeof result === 'string' ? result : result?.downloadUrl || null;
    },
    enabled: wantsImageThumb,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const inlineImgUrl = toInlinePreviewUrl(thumbQuery.data);
  const showImageCard =
    wantsImageThumb && !thumbQuery.isError && (thumbQuery.isLoading || Boolean(inlineImgUrl));

  const handleDownload = async (e) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      if (onDownload) {
        await onDownload();
        return;
      }
      if (resolveUrl) {
        const result = await resolveUrl();
        const url = typeof result === 'string' ? result : result?.downloadUrl;
        if (url) triggerFileDownload(url, filename);
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleOpen = (e) => {
    e.stopPropagation();
    if (onOpen) {
      onOpen();
    } else {
      handleDownload(e);
    }
  };

  if (showImageCard) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpen(e);
          }
        }}
        title="Click to view image"
        className={`group/media relative mt-0.5 w-full min-w-[180px] max-w-[290px] cursor-pointer overflow-hidden rounded-xl border transition ${
          isOwn
            ? 'border-blue-200/90 bg-white/75'
            : 'border-slate-200/90 bg-slate-100'
        }`}
      >
        {thumbQuery.isLoading ? (
          <div className="flex h-40 w-[240px] max-w-full animate-pulse flex-col items-center justify-center gap-1.5 bg-slate-200/70 px-4 text-slate-500">
            <ImageIcon className="h-6 w-6 opacity-60" />
            <span className="max-w-full truncate text-[11px] font-medium">{filename}</span>
          </div>
        ) : inlineImgUrl ? (
          <>
            <img
              src={inlineImgUrl}
              alt={filename}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="block max-h-64 w-full object-cover transition duration-200 group-hover/media:brightness-95"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/60 via-slate-950/20 to-transparent px-2.5 pt-5 pb-1.5 opacity-0 transition-opacity duration-150 group-hover/media:opacity-100">
              <p className="truncate text-[11px] font-medium text-white">
                {filename}
                {fileSize ? ` · ${formatBytes(fileSize)}` : ''}
              </p>
            </div>
          </>
        ) : null}

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          title="Download image"
          aria-label={`Download ${filename}`}
          className="absolute top-2 right-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/55 text-white shadow-sm backdrop-blur-xs transition hover:bg-slate-900/80 disabled:opacity-60"
        >
          {downloading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    );
  }

  const { Icon, tone } = getDocBadgeStyle(ext, previewMeta.kind);
  const metaText = [
    fileSize ? formatBytes(fileSize) : null,
    ext ? ext.toUpperCase() : previewMeta.label,
    subtitle,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen(e);
        }
      }}
      title={onOpen ? `Click to open ${filename}` : `Click to download ${filename}`}
      className={`mt-0.5 flex min-w-0 cursor-pointer items-center justify-between gap-2.5 rounded-xl border transition ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      } ${
        isOwn
          ? 'border-blue-200/90 bg-white/85 text-slate-800 hover:bg-white'
          : 'border-slate-200/90 bg-slate-50/90 text-slate-800 hover:border-blue-300 hover:bg-slate-100/80'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div
          className={`flex shrink-0 items-center justify-center rounded-lg ${
            compact ? 'h-8 w-8' : 'h-9 w-9'
          } ${tone}`}
        >
          <Icon className={compact ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-semibold leading-tight text-slate-900">
            {filename}
          </p>
          {metaText && (
            <p className="mt-0.5 truncate text-[10.5px] tabular-nums text-slate-500">
              {metaText}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleDownload}
        disabled={downloading}
        title="Download"
        aria-label={`Download ${filename}`}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-60"
      >
        {downloading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
