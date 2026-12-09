import { Paperclip, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes } from '../../utils/fileHelpers.js';

/**
 * Renders attached files and pasted screenshots above a chat composer,
 * showing live image thumbnails with safe ObjectURL lifecycle cleanup.
 */
export function ComposerAttachmentPreview({ files = [], onRemove, hint = null }) {
  const [thumbUrls, setThumbUrls] = useState([]);

  useEffect(() => {
    const urls = files.map((file) =>
      file?.type?.startsWith('image/') ? URL.createObjectURL(file) : null
    );
    setThumbUrls(urls);
    return () => {
      urls.forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [files]);

  if (!files || files.length === 0) return null;

  return (
    <div className="mb-2 flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-900">
      {files.map((file, idx) => {
        const previewUrl = thumbUrls[idx];
        const isImage = Boolean(previewUrl);
        return isImage ? (
          <div
            key={`${file.name}-${file.size}-${idx}`}
            className="group/thumb relative inline-flex max-w-full items-center gap-2 rounded-lg border border-blue-200/90 bg-white p-1 pr-2 shadow-2xs"
          >
            <img
              src={previewUrl}
              alt={file.name}
              className="h-11 w-11 shrink-0 rounded-md object-cover border border-slate-200"
            />
            <div className="min-w-0 max-w-[160px]">
              <p className="truncate text-[11.5px] font-semibold text-slate-800">{file.name}</p>
              <p className="text-[10px] tabular-nums text-slate-400">{formatBytes(file.size)}</p>
            </div>
            <button
              type="button"
              onClick={() => onRemove?.(idx)}
              className="ml-0.5 shrink-0 rounded-full p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              aria-label={`Remove ${file.name}`}
              title="Remove"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <span
            key={`${file.name}-${file.size}-${idx}`}
            className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-medium text-slate-800 ring-1 ring-blue-200/80"
          >
            <Paperclip className="h-3 w-3 shrink-0 text-blue-600" />
            <span className="min-w-0 max-w-[180px] truncate">{file.name}</span>
            <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
              ({formatBytes(file.size)})
            </span>
            <button
              type="button"
              onClick={() => onRemove?.(idx)}
              className="ml-0.5 shrink-0 text-slate-400 hover:text-rose-600"
              aria-label={`Remove ${file.name}`}
              title="Remove"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
      {hint && <span className="text-[11px] text-blue-700">{hint}</span>}
    </div>
  );
}
