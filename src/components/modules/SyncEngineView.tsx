import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { storageAdapter } from '../../services/storageAdapter';
import {
  buildWorkspaceManifest,
  compareSyncManifests,
  listSyncJobs,
  recordSyncJob,
  SyncDiffItem,
  SyncJobRecord,
} from '../../services/synchronization/syncEngineService';
import { createId } from '../../utils/format';

export const SyncEngineView: React.FC = () => {
  const { files, folders, updateFile, refreshAll, logActivity, pushToast } = useFileverse();

  const [sourceFolderId, setSourceFolderId] = useState<string>('root');
  const [targetFolderId, setTargetFolderId] = useState<string>(() => folders[0]?.id || 'root');
  const [paused, setPaused] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [resolutions, setResolutions] = useState<Record<string, SyncDiffItem['resolution']>>({});
  const [jobs, setJobs] = useState<SyncJobRecord[]>([]);

  const loadJobs = useCallback(async () => {
    setJobs(await listSyncJobs());
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const sourceManifest = useMemo(
    () => buildWorkspaceManifest(files, sourceFolderId === 'root' ? null : sourceFolderId),
    [files, sourceFolderId]
  );
  const targetManifest = useMemo(
    () => buildWorkspaceManifest(files, targetFolderId === 'root' ? null : targetFolderId),
    [files, targetFolderId]
  );

  const diffs = useMemo(
    () =>
      sourceFolderId === targetFolderId
        ? []
        : compareSyncManifests(sourceManifest, targetManifest),
    [sourceManifest, targetManifest, sourceFolderId, targetFolderId]
  );

  const diffChartData = useMemo(() => {
    const counts = { new: 0, modified: 0, renamed: 0, conflict: 0, deleted: 0 };
    for (const d of diffs) {
      if (d.kind === 'new-in-source') counts.new++;
      else if (d.kind === 'modified') counts.modified++;
      else if (d.kind === 'renamed') counts.renamed++;
      else if (d.kind === 'conflict') counts.conflict++;
      else counts.deleted++;
    }
    return [
      { kind: 'New', count: counts.new },
      { kind: 'Modified', count: counts.modified },
      { kind: 'Renamed', count: counts.renamed },
      { kind: 'Conflict', count: counts.conflict },
      { kind: 'Target Only', count: counts.deleted },
    ];
  }, [diffs]);

  const handleRunSync = async () => {
    if (paused) {
      pushToast({ type: 'warning', title: 'SyncEngine is paused', description: 'Resume to execute sync.' });
      return;
    }
    if (sourceFolderId === targetFolderId) {
      pushToast({ type: 'warning', title: 'Select two different workspaces/folders' });
      return;
    }

    setSyncing(true);
    try {
      const targetFld = targetFolderId === 'root' ? null : targetFolderId;
      let syncedCount = 0;
      let conflictCount = 0;

      for (const d of diffs) {
        const res = resolutions[d.id] || 'keep-local';
        if (d.kind === 'conflict') conflictCount++;

        if ((d.kind === 'new-in-source' || d.kind === 'modified' || (d.kind === 'conflict' && res === 'keep-both')) && d.sourceEntry) {
          const srcFile = files.find((f) => f.id === d.sourceEntry!.fileId);
          if (!srcFile) continue;
          const blob = await storageAdapter.getFileBlob(srcFile.id);
          const cloned = {
            ...srcFile,
            id: createId('file'),
            name: d.kind === 'conflict' && res === 'keep-both' ? `sync-copy-${srcFile.name}` : srcFile.name,
            folderId: targetFld,
            createdAt: Date.now(),
            lastModified: Date.now(),
          };
          if (blob) {
            await storageAdapter.saveFileWithBlob(cloned, blob);
          } else {
            await storageAdapter.saveFileMetadata(cloned);
          }
          syncedCount++;
        } else if (d.kind === 'renamed' && d.targetEntry && d.sourceEntry) {
          const tgtFile = files.find((f) => f.id === d.targetEntry!.fileId);
          if (tgtFile) {
            await updateFile({ ...tgtFile, name: d.sourceEntry.name });
            syncedCount++;
          }
        }
      }

      const srcLabel = sourceFolderId === 'root' ? 'Root' : folders.find((f) => f.id === sourceFolderId)?.name || 'Source';
      const tgtLabel = targetFolderId === 'root' ? 'Root' : folders.find((f) => f.id === targetFolderId)?.name || 'Target';

      await recordSyncJob({
        sourceName: srcLabel,
        targetName: tgtLabel,
        status: 'completed',
        syncedCount,
        conflictCount,
        details: `Synced ${syncedCount} item(s) between ${srcLabel} and ${tgtLabel}.`,
      });
      await refreshAll();
      await loadJobs();
      await logActivity('Local workspace sync', `${srcLabel} → ${tgtLabel} (${syncedCount} items)`, 'syncengine');
      pushToast({
        type: 'success',
        title: 'Local synchronization complete',
        description: `Synchronized ${syncedCount} item(s).`,
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            SyncEngine • Local Workspace Synchronization
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Manifest Diffs &amp; Conflict Resolution</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Compares SHA-256 manifests between two local FILEVERSE folders/workspaces. Runs locally (not internet multi-device sync) behind a SyncProvider interface.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white"
          >
            {paused ? <Play className="h-3.5 w-3.5 text-[#10B981]" /> : <Pause className="h-3.5 w-3.5 text-amber-300" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={handleRunSync}
            disabled={syncing || diffs.length === 0}
            className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sync Now ({diffs.length})
          </button>
        </div>
      </div>

      {/* Workspace Selectors + Diff Chart */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Select Local Workspaces
          </h3>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Source Workspace / Folder</label>
            <select
              value={sourceFolderId}
              onChange={(e) => setSourceFolderId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              <option value="root">Root Workspace</option>
              {folders.map((fld) => (
                <option key={fld.id} value={fld.id}>
                  {fld.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Target Workspace / Folder</label>
            <select
              value={targetFolderId}
              onChange={(e) => setTargetFolderId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              <option value="root">Root Workspace</option>
              {folders.map((fld) => (
                <option key={fld.id} value={fld.id}>
                  {fld.name}
                </option>
              ))}
            </select>
          </div>
          <div className="text-[11px] text-[#8E9BB8]">
            Source manifest: {sourceManifest.length} file(s) • Target manifest: {targetManifest.length} file(s)
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-7">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Pending Manifest Differences
          </h3>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={diffChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="kind" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="count" fill="#3478FF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Pending Diffs & Conflict Resolution */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
          Sync Queue &amp; Conflicts ({diffs.length})
        </h3>
        {diffs.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-[#10B981]">
            <Check className="h-4 w-4" />
            {sourceFolderId === targetFolderId
              ? 'Select two different folders above to compare manifests.'
              : 'Workspaces are in sync.'}
          </div>
        ) : (
          <div className="space-y-2">
            {diffs.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  {d.kind === 'conflict' && <AlertTriangle className="h-4 w-4 text-amber-400" />}
                  <span className="font-bold text-white">
                    {d.sourceEntry?.name || d.targetEntry?.name}
                  </span>
                  <span className="rounded bg-[#3478FF]/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#00E5FF]">
                    {d.kind}
                  </span>
                </div>

                {d.kind === 'conflict' && (
                  <select
                    value={resolutions[d.id] || 'keep-local'}
                    onChange={(e) =>
                      setResolutions((prev) => ({
                        ...prev,
                        [d.id]: e.target.value as SyncDiffItem['resolution'],
                      }))
                    }
                    className="rounded-lg border border-amber-400/40 bg-[#0D1528] px-2.5 py-1 text-[11px] text-amber-200"
                  >
                    <option value="keep-local">Keep Local (Source)</option>
                    <option value="keep-target">Keep Target</option>
                    <option value="keep-both">Keep Both (Copy)</option>
                  </select>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sync History */}
      {jobs.length > 0 && (
        <div className="glass-card rounded-2xl p-4 space-y-2 text-xs">
          <div className="font-bold uppercase tracking-wider text-[#8E9BB8]">Sync History</div>
          {jobs.slice(0, 5).map((j) => (
            <div key={j.id} className="flex justify-between rounded-lg bg-[#070B18] px-3 py-2 text-[11px]">
              <span className="text-white">{j.details}</span>
              <span className="text-[#8E9BB8]">{new Date(j.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
