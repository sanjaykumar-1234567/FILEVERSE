import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  Download,
  Eye,
  FileDiff,
  HardDrive,
  History,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { storageAdapter } from '../../services/storageAdapter';
import {
  calculateVersionStorageUsage,
  compareStoredVersions,
  restoreFileVersion,
  saveVersionSnapshot,
  VersionComparisonOutput,
} from '../../services/versionService';
import { StoredFileVersion } from '../../types/fileverse';
import { formatBytes } from '../../utils/format';

export const VersionHistoryPanel: React.FC = () => {
  const { files, updateFile, requestConfirm, logActivity, pushToast } = useFileverse();

  const [selectedFileId, setSelectedFileId] = useState<string>(() => files[0]?.id || '');
  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedFileId) || files[0] || null,
    [files, selectedFileId]
  );

  const [allVersions, setAllVersions] = useState<StoredFileVersion[]>([]);
  const [snapshotNote, setSnapshotNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Preview & Compare states
  const [previewData, setPreviewData] = useState<{
    version: StoredFileVersion;
    text?: string;
    imageUrl?: string;
  } | null>(null);
  const [compareAId, setCompareAId] = useState<string>('');
  const [compareBId, setCompareBId] = useState<string>('');
  const [compareResult, setCompareResult] = useState<VersionComparisonOutput | null>(null);

  const revisionInputRef = useRef<HTMLInputElement>(null);

  const loadVersions = useCallback(async () => {
    const all = await storageAdapter.listFileVersions();
    setAllVersions(all);
  }, []);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const fileVersions = useMemo(
    () =>
      selectedFile
        ? allVersions.filter((v) => v.fileId === selectedFile.id)
        : [],
    [allVersions, selectedFile]
  );

  const storageUsage = useMemo(() => calculateVersionStorageUsage(allVersions), [allVersions]);

  const handleSaveSnapshot = async (customBlob?: Blob, customNote?: string) => {
    if (!selectedFile) return;
    setBusy(true);
    try {
      const { version, updatedFile } = await saveVersionSnapshot(
        selectedFile,
        customNote ?? snapshotNote,
        customBlob
      );
      await updateFile(updatedFile);
      await loadVersions();
      setSnapshotNote('');
      await logActivity('Saved version snapshot', `${selectedFile.name} (v${version.versionNumber})`, 'timemachine');
      pushToast({
        type: 'success',
        title: `Saved snapshot v${version.versionNumber}`,
        description: selectedFile.name,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Snapshot failed',
        description: err instanceof Error ? err.message : 'Could not save snapshot.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadNewRevision = async (file: File) => {
    const blob = new Blob([await file.arrayBuffer()], { type: file.type || 'application/octet-stream' });
    await handleSaveSnapshot(blob, `Uploaded revision: ${file.name}`);
  };

  const handleDownloadVersion = async (v: StoredFileVersion) => {
    const blob = await storageAdapter.getVersionBlob(v.id);
    if (!blob) {
      pushToast({ type: 'error', title: 'Version binary not found in IndexedDB' });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `v${v.versionNumber}-${v.fileName}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePreviewVersion = async (v: StoredFileVersion) => {
    const blob = await storageAdapter.getVersionBlob(v.id);
    if (!blob) {
      pushToast({ type: 'error', title: 'Version binary not found' });
      return;
    }
    if (v.mimeType.startsWith('image/')) {
      const imageUrl = URL.createObjectURL(blob);
      setPreviewData({ version: v, imageUrl });
    } else if (
      v.mimeType.startsWith('text/') ||
      /\.(txt|md|csv|json|ts|tsx|js|py|html|css)$/i.test(v.fileName)
    ) {
      const text = await blob.text();
      setPreviewData({ version: v, text: text.slice(0, 15000) });
    } else {
      setPreviewData({
        version: v,
        text: `Binary snapshot (${v.mimeType}, ${formatBytes(v.size)}). Use Download to inspect the full file.`,
      });
    }
  };

  const handleRestore = (v: StoredFileVersion) => {
    if (!selectedFile) return;
    requestConfirm({
      title: `Restore ${selectedFile.name} to v${v.versionNumber}?`,
      message:
        'Your current active file will be preserved first as an automatic snapshot, and a new restored version will be created.',
      confirmLabel: 'Preserve Current & Restore',
      onConfirm: async () => {
        setBusy(true);
        try {
          const { restoredVersion, updatedFile } = await restoreFileVersion(selectedFile, v);
          await updateFile(updatedFile);
          await loadVersions();
          await logActivity(
            'Restored version',
            `${selectedFile.name} → v${restoredVersion.versionNumber} (from v${v.versionNumber})`,
            'timemachine'
          );
          pushToast({
            type: 'success',
            title: `Restored to v${v.versionNumber}`,
            description: `Saved as v${restoredVersion.versionNumber} (previous state preserved).`,
          });
        } catch (err) {
          pushToast({
            type: 'error',
            title: 'Restore failed',
            description: err instanceof Error ? err.message : 'Could not restore version.',
          });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleDeleteVersion = async (v: StoredFileVersion) => {
    await storageAdapter.deleteFileVersion(v.id);
    await loadVersions();
    pushToast({ type: 'info', title: `Deleted snapshot v${v.versionNumber}` });
  };

  const handleCompareVersions = async () => {
    const vA = fileVersions.find((v) => v.id === compareAId) || fileVersions[1];
    const vB = fileVersions.find((v) => v.id === compareBId) || fileVersions[0];
    if (!vA || !vB) {
      pushToast({ type: 'warning', title: 'Select two versions to compare' });
      return;
    }
    setBusy(true);
    try {
      const res = await compareStoredVersions(vA, vB);
      setCompareResult(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <History className="h-3.5 w-3.5" />
            FileTime Machine • Local Version Vault
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">File Snapshots &amp; Version Timeline</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Save explicit binary snapshots in IndexedDB, compare revisions, and restore safely without overwriting current history.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#070B18] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[#00E5FF]">
            <HardDrive className="h-3.5 w-3.5" />
            Version Storage Usage
          </div>
          <div className="mt-0.5 text-[#CBD5E1]">
            {storageUsage.totalVersions} snapshot(s) • {formatBytes(storageUsage.totalBytes)}
          </div>
        </div>
      </div>

      {/* File Selector + Snapshot Actions */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs text-[#8E9BB8]">Select File</label>
            <select
              value={selectedFile?.id || ''}
              onChange={(e) => {
                setSelectedFileId(e.target.value);
                setCompareResult(null);
                setPreviewData(null);
              }}
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({formatBytes(f.size)})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="mb-1 block text-xs text-[#8E9BB8]">Snapshot Note (optional)</label>
            <input
              type="text"
              value={snapshotNote}
              onChange={(e) => setSnapshotNote(e.target.value)}
              placeholder="e.g. Before final review"
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex flex-wrap gap-2 md:col-span-3 md:justify-end">
            <button
              type="button"
              disabled={!selectedFile || busy}
              onClick={() => handleSaveSnapshot()}
              className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" />
              Save Snapshot
            </button>

            <input
              ref={revisionInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleUploadNewRevision(e.target.files[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={!selectedFile || busy}
              onClick={() => revisionInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-white/10 disabled:opacity-50"
              title="Upload a new revision as a snapshot"
            >
              <Upload className="h-3.5 w-3.5" />
              New Revision
            </button>
          </div>
        </div>
      </div>

      {/* Timeline & Compare */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Timeline */}
        <div className="glass-card rounded-2xl p-5 lg:col-span-7 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Version Timeline ({fileVersions.length})
          </h3>

          {fileVersions.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-8 text-center text-xs text-[#8E9BB8]">
              No binary snapshots saved yet for this file. Click <strong>Save Snapshot</strong> to capture the current version.
            </div>
          ) : (
            <div className="space-y-3">
              {fileVersions.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#3478FF]/20 px-2 py-0.5 text-xs font-bold text-[#00E5FF]">
                        v{v.versionNumber}
                      </span>
                      <span className="text-xs font-semibold text-white">{v.note}</span>
                      {v.restoredFromVersion && (
                        <span className="rounded bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                          Restored from v{v.restoredFromVersion}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#8E9BB8]">{formatBytes(v.size)}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E9BB8]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(v.timestamp).toLocaleString()}
                    </span>
                    {v.hash && <span className="font-mono">SHA-256: {v.hash.slice(0, 12)}…</span>}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePreviewVersion(v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-white/10"
                    >
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadVersion(v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-white/10"
                    >
                      <Download className="h-3 w-3" /> Download
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRestore(v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/35 bg-[#10B981]/15 px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/25"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVersion(v)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Compare & Preview */}
        <div className="space-y-5 lg:col-span-5">
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
              <FileDiff className="h-3.5 w-3.5" />
              Compare Two Versions
            </h3>

            {fileVersions.length < 2 ? (
              <p className="text-xs text-[#8E9BB8]">Save at least 2 snapshots to compare versions.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={compareAId || fileVersions[1]?.id || ''}
                    onChange={(e) => setCompareAId(e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
                  >
                    {fileVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.versionNumber} ({formatBytes(v.size)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={compareBId || fileVersions[0]?.id || ''}
                    onChange={(e) => setCompareBId(e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
                  >
                    {fileVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.versionNumber} ({formatBytes(v.size)})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleCompareVersions}
                  disabled={busy}
                  className="neon-btn-primary w-full rounded-xl py-2 text-xs font-semibold text-white"
                >
                  Compare Selected Versions
                </button>
              </>
            )}

            {compareResult && (
              <div className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3.5 text-xs space-y-2">
                <div className="font-bold text-white">
                  v{compareResult.versionA.versionNumber} → v{compareResult.versionB.versionNumber}
                </div>
                <div className="text-[#CBD5E1]">
                  Binary match: {compareResult.identicalBinary ? 'Identical SHA-256' : 'Modified'} • Size delta:{' '}
                  {compareResult.sizeDeltaBytes >= 0 ? '+' : ''}
                  {compareResult.sizeDeltaBytes} bytes
                </div>
                {compareResult.textDiff && (
                  <div className="space-y-1 border-t border-white/10 pt-2">
                    <div className="font-semibold text-[#00E5FF]">
                      Textual similarity: {compareResult.textDiff.similarityPercentage}%
                    </div>
                    {compareResult.textDiff.summaryOfDifferences.map((line, i) => (
                      <div key={i} className="text-[11px] text-[#CBD5E1]">
                        • {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {previewData && (
            <div className="glass-card rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#00E5FF]">
                  Snapshot Preview: v{previewData.version.versionNumber}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (previewData.imageUrl) URL.revokeObjectURL(previewData.imageUrl);
                    setPreviewData(null);
                  }}
                  className="text-xs text-[#8E9BB8] hover:text-white"
                >
                  Close
                </button>
              </div>
              {previewData.imageUrl && (
                <img
                  src={previewData.imageUrl}
                  alt={previewData.version.fileName}
                  className="max-h-56 w-full rounded-xl object-contain bg-black/40"
                />
              )}
              {previewData.text && (
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#070B18] p-3 font-mono text-[11px] text-[#CBD5E1]">
                  {previewData.text}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
