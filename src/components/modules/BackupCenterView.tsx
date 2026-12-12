import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Archive,
  CheckCircle2,
  Download,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  BackupSnapshot,
  BackupVerificationResult,
  createBackupSnapshot,
  deleteBackupSnapshot,
  exportBackupArchiveBlob,
  listBackupSnapshots,
  parseAndImportBackupJson,
  RecoverySimulationResult,
  restoreFromBackup,
  simulateBackupRecovery,
  verifyBackupIntegrity,
} from '../../services/backup/backupService';
import { formatBytes } from '../../utils/format';

export const BackupCenterView: React.FC = () => {
  const { files, folders, refreshAll, requestConfirm, logActivity, pushToast } = useFileverse();

  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [backupName, setBackupName] = useState('');
  const [scope, setScope] = useState<BackupSnapshot['scope']>('full');
  const [selectedFolderId, setSelectedFolderId] = useState<string>(folders[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [retentionMax, setRetentionMax] = useState(5);
  const [verifyMap, setVerifyMap] = useState<Record<string, BackupVerificationResult>>({});
  const [simMap, setSimMap] = useState<Record<string, RecoverySimulationResult>>({});
  const importRef = useRef<HTMLInputElement>(null);

  const loadBackups = useCallback(async () => {
    setBackups(await listBackupSnapshots());
  }, []);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const chartData = useMemo(
    () =>
      backups
        .slice(0, 8)
        .reverse()
        .map((b) => ({
          name: b.name.slice(0, 14),
          kb: Math.round(b.totalBytes / 1024),
          files: b.fileCount,
        })),
    [backups]
  );

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      let targetFiles = files;
      let folderName: string | undefined;
      if (scope === 'folder' && selectedFolderId) {
        targetFiles = files.filter((f) => f.folderId === selectedFolderId);
        folderName = folders.find((fld) => fld.id === selectedFolderId)?.name;
      }
      const snap = await createBackupSnapshot(backupName, targetFiles, folders, scope, folderName);
      setBackupName('');
      await loadBackups();
      await logActivity('Created backup snapshot', `${snap.name} (${snap.fileCount} files)`, 'backup');
      pushToast({
        type: 'success',
        title: 'Backup snapshot created',
        description: `${snap.fileCount} file(s) • ${formatBytes(snap.totalBytes)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (b: BackupSnapshot) => {
    const res = await verifyBackupIntegrity(b);
    setVerifyMap((prev) => ({ ...prev, [b.id]: res }));
    await loadBackups();
    pushToast({
      type: res.ok ? 'success' : 'error',
      title: res.ok ? 'Backup integrity verified' : 'Backup corruption detected',
      description: res.summary,
    });
  };

  const handleSimulateRecovery = (b: BackupSnapshot) => {
    const sim = simulateBackupRecovery(b, files);
    setSimMap((prev) => ({ ...prev, [b.id]: sim }));
  };

  const handleRestore = (b: BackupSnapshot) => {
    const sim = simulateBackupRecovery(b, files);
    requestConfirm({
      title: `Restore "${b.name}"?`,
      message: `Simulation: ${sim.wouldAdd.length} new file(s) will be added and ${sim.wouldOverwrite.length} existing file(s) would be overwritten. Proceed with overwrite or skip existing?`,
      confirmLabel: 'Restore & Overwrite Existing',
      danger: sim.wouldOverwrite.length > 0,
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await restoreFromBackup(b, files, { overwriteExisting: true });
          await refreshAll();
          await logActivity('Restored backup', `${b.name} (${res.restoredCount} files)`, 'backup');
          pushToast({
            type: 'success',
            title: 'Backup restored',
            description: `Restored ${res.restoredCount} file(s), skipped ${res.skippedCount}.`,
          });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleDownloadArchive = (b: BackupSnapshot) => {
    const blob = exportBackupArchiveBlob(b);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${b.name.replace(/[^a-z0-9_-]/gi, '_')}.fileverse-backup.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportArchive = async (file: File) => {
    try {
      const text = await file.text();
      const imported = await parseAndImportBackupJson(text);
      await loadBackups();
      pushToast({ type: 'success', title: `Imported "${imported.name}"` });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Invalid backup file.',
      });
    }
  };

  const handleApplyRetention = async () => {
    if (backups.length <= retentionMax) {
      pushToast({ type: 'info', title: 'Retention policy already satisfied' });
      return;
    }
    const toDelete = backups.slice(retentionMax);
    for (const b of toDelete) {
      await deleteBackupSnapshot(b.id);
    }
    await loadBackups();
    pushToast({ type: 'success', title: `Pruned ${toDelete.length} older backup(s)` });
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Archive className="h-3.5 w-3.5" />
            Backup &amp; Disaster Recovery Center
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Full-Content Backups &amp; SHA-256 Verification</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Creates versioned manifests with actual file binary payloads, SHA-256 integrity verification, recovery simulation, and safe restoration.
          </p>
        </div>

        <div>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) handleImportArchive(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478FF]/40 bg-[#3478FF]/15 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25"
          >
            <Upload className="h-4 w-4" /> Import Backup Archive
          </button>
        </div>
      </div>

      {/* Create Backup + Retention Policy */}
      <div className="grid gap-5 lg:grid-cols-12">
        <form onSubmit={handleCreateBackup} className="glass-card rounded-2xl p-5 lg:col-span-7 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Create Manual Backup Snapshot
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={backupName}
              onChange={(e) => setBackupName(e.target.value)}
              placeholder="Backup label (e.g. Pre-Cleanup Snapshot)"
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            />
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as BackupSnapshot['scope'])}
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              <option value="full">Complete FILEVERSE Library ({files.length} files)</option>
              <option value="folder">Specific Folder / Container</option>
            </select>
          </div>
          {scope === 'folder' && (
            <select
              value={selectedFolderId}
              onChange={(e) => setSelectedFolderId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              {folders.map((fld) => (
                <option key={fld.id} value={fld.id}>
                  {fld.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            disabled={busy}
            className="neon-btn-primary rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Creating Backup...' : 'Create Backup Snapshot'}
          </button>
        </form>

        <div className="glass-card rounded-2xl p-5 lg:col-span-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Retention &amp; Browser Scheduling Note
          </h3>
          <p className="text-[11px] text-[#8E9BB8]">
            Browsers cannot run background cron jobs when tabs are closed. Use manual snapshots or session-based backups, and configure retention below:
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#CBD5E1]">Keep latest</span>
            <input
              type="number"
              min={1}
              max={50}
              value={retentionMax}
              onChange={(e) => setRetentionMax(Number(e.target.value))}
              className="w-16 rounded-lg border border-white/15 bg-[#070B18] px-2 py-1 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleApplyRetention}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
            >
              Apply Policy
            </button>
          </div>
        </div>
      </div>

      {/* Backup Size Chart */}
      {chartData.length > 0 && (
        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Backup Archive Sizes (KB)
          </h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="kb" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Backup History */}
      <div className="space-y-3">
        {backups.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-[#8E9BB8]">
            No backups created yet. Create a manual snapshot above to protect your library.
          </div>
        ) : (
          backups.map((b) => {
            const vRes = verifyMap[b.id];
            const simRes = simMap[b.id];
            return (
              <div key={b.id} className="glass-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{b.name}</span>
                      <span className="rounded bg-[#3478FF]/20 px-2 py-0.5 text-[10px] font-semibold text-[#00E5FF]">
                        {b.fileCount} files • {formatBytes(b.totalBytes)}
                      </span>
                      {b.lastVerificationOk && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                          <CheckCircle2 className="h-3 w-3" /> SHA-256 OK
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#8E9BB8]">
                      Created: {new Date(b.createdAt).toLocaleString()} • Manifest: {b.manifestChecksum.slice(0, 12)}…
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerify(b)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/10"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" /> Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSimulateRecovery(b)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/10"
                    >
                      <Play className="h-3.5 w-3.5 text-[#00E5FF]" /> Simulate Recovery
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadArchive(b)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/10"
                    >
                      <Download className="h-3.5 w-3.5" /> Export
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestore(b)}
                      className="neon-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteBackupSnapshot(b.id);
                        await loadBackups();
                      }}
                      className="rounded-xl bg-white/5 p-1.5 text-red-300 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {vRes && (
                  <div
                    className={`rounded-xl p-2.5 text-xs ${
                      vRes.ok ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    {vRes.summary}
                  </div>
                )}

                {simRes && (
                  <div className="rounded-xl border border-[#00E5FF]/30 bg-[#070B18]/80 p-3 text-xs text-[#CBD5E1]">
                    <span className="font-bold text-[#00E5FF]">Recovery Simulation:</span> Would add{' '}
                    <strong>{simRes.wouldAdd.length}</strong> new file(s), overwrite{' '}
                    <strong>{simRes.wouldOverwrite.length}</strong> existing file(s), skip{' '}
                    <strong>{simRes.wouldSkip.length}</strong> ({formatBytes(simRes.totalRestoreBytes)}).
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
