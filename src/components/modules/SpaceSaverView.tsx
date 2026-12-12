import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  CopyCheck,
  HardDrive,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { FileRecord } from '../../types/fileverse';
import { formatBytes, formatDate } from '../../utils/format';
import { StorageDistributionChart } from '../charts/StorageCharts';

export const SpaceSaverView: React.FC = () => {
  const { files, deleteMultipleFilesSafely, setPreviewFile } = useFileverse();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const analysis = useMemo(() => {
    const hashMap = new Map<string, FileRecord[]>();
    for (const f of files) {
      if (!f.hash) continue;
      const list = hashMap.get(f.hash) || [];
      list.push(f);
      hashMap.set(f.hash, list);
    }

    const duplicateGroups: Array<{ hash: string; files: FileRecord[]; wastedBytes: number }> = [];
    let totalWastedBytes = 0;

    hashMap.forEach((group, hash) => {
      if (group.length > 1) {
        const sorted = [...group].sort((a, b) => a.createdAt - b.createdAt);
        const wasted = sorted.slice(1).reduce((s, f) => s + f.size, 0);
        totalWastedBytes += wasted;
        duplicateGroups.push({ hash, files: sorted, wastedBytes: wasted });
      }
    });

    const largeFiles = [...files]
      .filter((f) => f.size >= 500 * 1024)
      .sort((a, b) => b.size - a.size);

    const ninetyDaysAgo = Date.now() - 90 * 86400000;
    const oldFiles = [...files]
      .filter((f) => f.lastModified < ninetyDaysAgo)
      .sort((a, b) => a.lastModified - b.lastModified);

    const totalSize = files.reduce((s, f) => s + f.size, 0);

    return {
      duplicateGroups,
      totalWastedBytes,
      largeFiles,
      oldFiles,
      totalSize,
    };
  }, [files]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllRedundantCopies = () => {
    const redundant = new Set<string>();
    for (const grp of analysis.duplicateGroups) {
      grp.files.slice(1).forEach((f) => redundant.add(f.id));
    }
    setSelectedIds(redundant);
  };

  const selectedFiles = files.filter((f) => selectedIds.has(f.id));
  const selectedBytes = selectedFiles.reduce((s, f) => s + f.size, 0);

  return (
    <div className="page-transition space-y-6">
      {/* Summary Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <HardDrive className="h-3.5 w-3.5" />
            SpaceSaver • SHA-256 Storage Optimizer
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Storage Analytics & Safe Cleanup</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Detects exact duplicate files via SHA-256, large files, and aging assets. Files are never deleted automatically.
          </p>
        </div>

        {selectedFiles.length > 0 && (
          <button
            onClick={() => {
              deleteMultipleFilesSafely(selectedFiles);
              setSelectedIds(new Set());
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF5263] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(255,82,99,0.4)] hover:bg-[#FF5263]/90"
          >
            <Trash2 className="h-4 w-4" />
            Review & Delete {selectedFiles.length} ({formatBytes(selectedBytes)})
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-[#8E9BB8]">Total Library Footprint</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{formatBytes(analysis.totalSize)}</div>
          <div className="mt-1 text-[11px] text-[#8E9BB8]">Across {files.length} indexed files</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-[#8E9BB8]">Potential Duplicate Savings</div>
          <div className="mt-1 text-2xl font-extrabold text-[#00E5FF]">
            {formatBytes(analysis.totalWastedBytes)}
          </div>
          <div className="mt-1 text-[11px] text-[#8E9BB8]">
            {analysis.duplicateGroups.length} duplicate group(s) found
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-[#8E9BB8]">Aging Files (&gt;90 Days)</div>
          <div className="mt-1 text-2xl font-extrabold text-[#D6B66A]">{analysis.oldFiles.length}</div>
          <div className="mt-1 text-[11px] text-[#8E9BB8]">Candidates for archiving</div>
        </div>
      </div>

      {/* Duplicate Files Table + Storage Distribution */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CopyCheck className="h-4 w-4 text-[#00E5FF]" />
              <h3 className="text-sm font-bold text-white">Exact SHA-256 Duplicates</h3>
            </div>
            {analysis.duplicateGroups.length > 0 && (
              <button
                onClick={selectAllRedundantCopies}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                Select Redundant Copies
              </button>
            )}
          </div>

          {analysis.duplicateGroups.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-6 text-center text-xs text-[#8E9BB8]">
              No exact duplicate files detected. Upload two identical files to see SHA-256 deduplication in action!
            </div>
          ) : (
            <div className="space-y-4">
              {analysis.duplicateGroups.map((grp) => (
                <div
                  key={grp.hash}
                  className="rounded-xl border border-[#D6B66A]/30 bg-[#070B18]/80 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between text-[11px]">
                    <span className="font-mono text-[#8E9BB8]">
                      SHA-256: {grp.hash.slice(0, 16)}…
                    </span>
                    <span className="font-semibold text-[#D6B66A]">
                      Reclaimable: {formatBytes(grp.wastedBytes)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {grp.files.map((f, idx) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between rounded-lg bg-[#0D1528]/80 px-3 py-2 text-xs"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(f.id)}
                            onChange={() => toggleSelect(f.id)}
                            className="h-4 w-4 rounded accent-[#3478FF]"
                          />
                          <span className="truncate font-medium text-white">{f.name}</span>
                          {idx === 0 && (
                            <span className="rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#10B981]">
                              ORIGINAL
                            </span>
                          )}
                        </label>
                        <button
                          onClick={() => setPreviewFile(f)}
                          className="ml-2 text-[11px] text-[#00E5FF] hover:underline"
                        >
                          Inspect
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-5">
          <h3 className="mb-4 text-sm font-bold text-white">Storage Breakdown</h3>
          <StorageDistributionChart files={files} />

          <div className="mt-5 rounded-xl border border-[#3478FF]/20 bg-[#3478FF]/10 p-3.5 text-xs">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-[#00E5FF]">
              <Sparkles className="h-3.5 w-3.5" />
              Cleanup Recommendations
            </div>
            <ul className="list-disc space-y-1 pl-4 text-[#E2E8F0]">
              {analysis.duplicateGroups.length > 0 && (
                <li>
                  Remove redundant SHA-256 copies to save {formatBytes(analysis.totalWastedBytes)}.
                </li>
              )}
              {analysis.largeFiles.length > 0 && (
                <li>
                  Review {analysis.largeFiles.length} large file(s) (&ge;500 KB), starting with{' '}
                  <strong>{analysis.largeFiles[0].name}</strong>.
                </li>
              )}
              {analysis.oldFiles.length > 0 && (
                <li>Archive {analysis.oldFiles.length} file(s) untouched for over 90 days.</li>
              )}
              {analysis.duplicateGroups.length === 0 && analysis.largeFiles.length === 0 && (
                <li>Your library is lean and well-optimized!</li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Large Files & Old Files */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-bold text-white">Large Files (&ge; 500 KB)</h3>
          <div className="space-y-2">
            {analysis.largeFiles.length === 0 ? (
              <p className="text-xs text-[#8E9BB8]">No files over 500 KB.</p>
            ) : (
              analysis.largeFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-[#070B18]/75 px-3 py-2.5 text-xs"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(f.id)}
                      onChange={() => toggleSelect(f.id)}
                      className="h-4 w-4 rounded accent-[#3478FF]"
                    />
                    <span className="truncate font-medium text-white">{f.name}</span>
                  </label>
                  <span className="ml-3 shrink-0 font-mono font-bold text-[#00E5FF]">
                    {formatBytes(f.size)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#D6B66A]" />
            <h3 className="text-sm font-bold text-white">Old Files (&gt; 90 Days)</h3>
          </div>
          <div className="space-y-2">
            {analysis.oldFiles.length === 0 ? (
              <p className="text-xs text-[#8E9BB8]">No files older than 90 days.</p>
            ) : (
              analysis.oldFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-[#070B18]/75 px-3 py-2.5 text-xs"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(f.id)}
                      onChange={() => toggleSelect(f.id)}
                      className="h-4 w-4 rounded accent-[#3478FF]"
                    />
                    <span className="truncate font-medium text-white">{f.name}</span>
                  </label>
                  <span className="ml-3 shrink-0 text-[#8E9BB8]">{formatDate(f.lastModified)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
