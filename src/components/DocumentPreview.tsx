import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, Maximize2, X } from 'lucide-react';
import { resolveDocumentUrl } from '../services/storageService';

interface DocumentPreviewProps {
  urlOrRef: string;
  label: string;
}

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({ urlOrRef, label }) => {
  const [loading, setLoading] = useState(true);
  const [resolved, setResolved] = useState<{
    dataUrl: string;
    mimeType: string;
    fileName: string;
  } | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    resolveDocumentUrl(urlOrRef)
      .then((res) => {
        if (active) {
          setResolved(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setResolved(null);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [urlOrRef]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#6C5CE7]" />
        <span>Loading {label}...</span>
      </div>
    );
  }

  if (!resolved) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 text-xs text-slate-500">
        Document unavailable.
      </div>
    );
  }

  const isPdf = resolved.mimeType === 'application/pdf';

  return (
    <>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 overflow-hidden">
        {isPdf ? (
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[#6C5CE7]/12 text-[#6C5CE7] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {resolved.fileName || label}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">PDF Document</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View
              </button>
              <a
                href={resolved.dataUrl}
                download={resolved.fileName || `${label}.pdf`}
                className="min-h-[40px] px-3 rounded-lg bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Save
              </a>
            </div>
          </div>
        ) : (
          <div>
            <div className="relative bg-slate-100 dark:bg-slate-950 max-h-64 overflow-hidden flex items-center justify-center">
              <img
                src={resolved.dataUrl}
                alt={label}
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-contain"
              />
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label={`Expand ${label}`}
                className="absolute bottom-2.5 right-2.5 min-h-[36px] min-w-[36px] px-2.5 rounded-lg bg-slate-900/75 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-900"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Zoom
              </button>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                {resolved.fileName || label}
              </span>
              <a
                href={resolved.dataUrl}
                download={resolved.fileName || `${label}.jpg`}
                className="text-xs font-medium text-[#6C5CE7] dark:text-[#9F95FF] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            </div>
          </div>
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between text-white pb-3">
            <span className="text-sm font-semibold truncate">{resolved.fileName || label}</span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
              aria-label="Close document viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto rounded-2xl bg-slate-950">
            {isPdf ? (
              <iframe
                src={resolved.dataUrl}
                title={label}
                className="w-full h-full min-h-[75vh] rounded-2xl bg-white"
              />
            ) : (
              <img
                src={resolved.dataUrl}
                alt={label}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
        </div>
      )}
    </>
  );
};
