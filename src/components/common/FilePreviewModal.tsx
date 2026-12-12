import React, { useEffect, useState } from 'react';
import { Download, FileText, Hash, Tag, Trash2, X, Plus } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { downloadFileRecord } from '../../services/fileEngine';
import { storageAdapter } from '../../services/storageAdapter';
import { getDemoImageDataUrl } from '../../utils/demoData';
import { formatBytes, formatDate } from '../../utils/format';

export const FilePreviewModal: React.FC = () => {
  const { previewFile, setPreviewFile, updateFile, deleteFileSafely, pushToast } = useFileverse();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [newTag, setNewTag] = useState('');

  useEffect(() => {
    let activeUrl: string | null = null;
    setBlobUrl(null);
    if (!previewFile) return;

    if (previewFile.isDemo && previewFile.category === 'Image') {
      setBlobUrl(getDemoImageDataUrl(previewFile));
      return;
    }

    storageAdapter.getFileBlob(previewFile.id).then((blob) => {
      if (blob) {
        activeUrl = URL.createObjectURL(blob);
        setBlobUrl(activeUrl);
      }
    });

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [previewFile]);

  if (!previewFile) return null;

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim().toLowerCase();
    if (!cleaned || previewFile.tags.includes(cleaned)) return;
    const updated = { ...previewFile, tags: [...previewFile.tags, cleaned] };
    await updateFile(updated);
    setPreviewFile(updated);
    setNewTag('');
    pushToast({ type: 'success', title: `Tag "${cleaned}" added` });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="glass-card flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[#3478FF]/20 px-5 py-4">
          <div className="min-w-0 flex-1 pr-4">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-bold text-white">{previewFile.name}</h3>
              {previewFile.isDemo && (
                <span className="rounded-md bg-[#D6B66A]/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#D6B66A]">
                  Demo
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#8E9BB8]">
              {previewFile.category} • {formatBytes(previewFile.size)} • Modified {formatDate(previewFile.lastModified)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                downloadFileRecord(previewFile).catch((err) =>
                  pushToast({
                    type: 'error',
                    title: 'Download failed',
                    description: err instanceof Error ? err.message : 'Could not download file.',
                  })
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478FF]/30 bg-[#3478FF]/15 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#3478FF]/25"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            <button
              onClick={() => deleteFileSafely(previewFile)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF5263]/30 bg-[#FF5263]/15 px-3 py-1.5 text-xs font-semibold text-[#FF5263] transition hover:bg-[#FF5263]/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              onClick={() => setPreviewFile(null)}
              className="rounded-xl p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-3">
          <div className="flex flex-col rounded-xl border border-white/10 bg-[#070B18]/80 p-4 md:col-span-2">
            {previewFile.category === 'Image' && blobUrl ? (
              <img
                src={blobUrl}
                alt={previewFile.name}
                className="mx-auto max-h-[420px] rounded-lg object-contain"
              />
            ) : previewFile.extension === 'pdf' && blobUrl ? (
              <iframe
                src={blobUrl}
                title={previewFile.name}
                className="h-[420px] w-full rounded-lg border border-white/10 bg-white"
              />
            ) : previewFile.extractedText ? (
              <div className="max-h-[420px] overflow-y-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-[#E2E8F0]">
                {previewFile.extractedText}
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center text-center text-[#8E9BB8]">
                <FileText className="mb-2 h-10 w-10 text-[#3478FF]" />
                <p className="text-sm font-medium text-white">Binary / Metadata Preview</p>
                <p className="mt-1 max-w-sm text-xs">
                  {previewFile.summary || 'No inline preview available for this file format. Use Download to inspect locally.'}
                </p>
              </div>
            )}
          </div>

          {/* Metadata panel */}
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-[#0D1528]/70 p-3.5 text-xs">
              <div className="mb-2 font-semibold uppercase tracking-wider text-[#00E5FF]">
                File Telemetry
              </div>
              <div className="space-y-2 text-[#8E9BB8]">
                <div className="flex justify-between">
                  <span>Storage</span>
                  <span className="font-medium text-white">{previewFile.storageLocation}</span>
                </div>
                <div className="flex justify-between">
                  <span>Sync Status</span>
                  <span className="font-medium text-white">{previewFile.syncStatus}</span>
                </div>
                {previewFile.aiCategory && (
                  <div className="flex justify-between">
                    <span>AI Category</span>
                    <span className="font-medium text-[#00E5FF]">{previewFile.aiCategory}</span>
                  </div>
                )}
                {previewFile.hash && (
                  <div>
                    <div className="flex items-center gap-1 text-[#8E9BB8]">
                      <Hash className="h-3 w-3" /> SHA-256
                    </div>
                    <div className="mt-0.5 break-all font-mono text-[10px] text-white/80">
                      {previewFile.hash}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {previewFile.summary && (
              <div className="rounded-xl border border-[#3478FF]/20 bg-[#3478FF]/10 p-3.5 text-xs">
                <div className="mb-1 font-semibold text-[#00E5FF]">Summary</div>
                <p className="leading-relaxed text-[#E2E8F0]">{previewFile.summary}</p>
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-[#0D1528]/70 p-3.5 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
                <Tag className="h-3.5 w-3.5 text-[#8B5CF6]" /> Tags
              </div>
              <div className="flex flex-wrap gap-1.5">
                {previewFile.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-[#3478FF]/30 bg-[#3478FF]/15 px-2 py-0.5 text-[11px] text-[#E2E8F0]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddTag} className="mt-3 flex gap-1.5">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Add tag..."
                  className="w-full rounded-lg border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#3478FF]/25 px-2.5 py-1.5 text-white hover:bg-[#3478FF]/40"
                  aria-label="Add tag"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
