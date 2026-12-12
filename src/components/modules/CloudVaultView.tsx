import React, { useMemo, useRef, useState } from 'react';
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
  Cloud,
  Database,
  Download,
  Edit3,
  FolderPlus,
  HardDrive,
  MoveRight,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { downloadFileRecord } from '../../services/fileEngine';
import {
  computeContainerSummaries,
  getCloudVaultProviders,
} from '../../services/storage/cloudVaultService';
import { formatBytes } from '../../utils/format';

export const CloudVaultView: React.FC = () => {
  const {
    files,
    folders,
    activities,
    uploadFiles,
    createFolder,
    updateFile,
    renameFile,
    setPreviewFile,
    pushToast,
  } = useFileverse();

  const [selectedContainerId, setSelectedContainerId] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newContainerName, setNewContainerName] = useState('');
  const [moveTargetId, setMoveTargetId] = useState<string>('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const uploadRef = useRef<HTMLInputElement>(null);

  const providers = useMemo(() => getCloudVaultProviders(), []);
  const containers = useMemo(() => computeContainerSummaries(files, folders), [files, folders]);

  const visibleFiles = useMemo(() => {
    return files.filter((f) => {
      if (selectedContainerId !== 'all') {
        if (selectedContainerId === 'root' && f.folderId !== null) return false;
        if (selectedContainerId !== 'root' && f.folderId !== selectedContainerId) return false;
      }
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      return true;
    });
  }, [files, selectedContainerId, categoryFilter]);

  const containerChartData = useMemo(
    () => containers.map((c) => ({ name: c.name, kb: Math.round(c.totalBytes / 1024), files: c.fileCount })),
    [containers]
  );

  const handleCreateContainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContainerName.trim()) return;
    await createFolder(newContainerName.trim(), null, '#3478FF');
    setNewContainerName('');
    pushToast({ type: 'success', title: 'Virtual container created' });
  };

  const handleBulkMove = async () => {
    if (selectedIds.size === 0) return;
    const targetFolderId = moveTargetId === 'root' ? null : moveTargetId || null;
    for (const f of files) {
      if (selectedIds.has(f.id)) {
        await updateFile({ ...f, folderId: targetFolderId });
      }
    }
    pushToast({ type: 'success', title: `Moved ${selectedIds.size} file(s)` });
    setSelectedIds(new Set());
  };

  const handleRenameSubmit = async (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    if (!target || !renameDraft.trim()) return;
    await renameFile(target, renameDraft.trim());
    setRenamingId(null);
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Database className="h-3.5 w-3.5" />
            CloudVault • Universal Storage Manager
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Storage Containers &amp; Provider Abstraction</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Operates on LocalIndexedDBProvider today behind a clean StorageProvider interface ready for future S3, Azure Blob, or GCS adapters.
          </p>
        </div>

        <div>
          <input
            ref={uploadRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                uploadFiles(e.target.files, selectedContainerId === 'all' || selectedContainerId === 'root' ? null : selectedContainerId);
              }
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Upload className="h-4 w-4" /> Upload to Container
          </button>
        </div>
      </div>

      {/* Provider Availability */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {providers.map((p) => (
          <div key={p.id} className="glass-card rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                {p.status === 'active-local' ? (
                  <HardDrive className="h-3.5 w-3.5 text-[#10B981]" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-[#8E9BB8]" />
                )}
                {p.name}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                  p.status === 'active-local'
                    ? 'bg-[#10B981]/20 text-[#10B981]'
                    : 'bg-white/10 text-[#8E9BB8]'
                }`}
              >
                {p.status === 'active-local' ? 'Active' : 'Future'}
              </span>
            </div>
            <p className="text-[11px] text-[#8E9BB8]">{p.description}</p>
          </div>
        ))}
      </div>

      {/* Container Chart + Create Container */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-7">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Storage Usage Across Containers (KB)
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={containerChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="kb" fill="#3478FF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Virtual Containers ({containers.length})
          </h3>
          <form onSubmit={handleCreateContainer} className="flex gap-2">
            <input
              type="text"
              value={newContainerName}
              onChange={(e) => setNewContainerName(e.target.value)}
              placeholder="New container name..."
              className="flex-1 rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="neon-btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
            >
              <FolderPlus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => setSelectedContainerId('all')}
              className={`flex w-full justify-between rounded-xl px-3 py-2 text-xs ${
                selectedContainerId === 'all' ? 'bg-[#3478FF]/20 text-white font-bold' : 'bg-[#070B18]/70 text-[#CBD5E1]'
              }`}
            >
              <span>All Containers</span>
              <span>{files.length} files</span>
            </button>
            {containers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedContainerId(c.id)}
                className={`flex w-full justify-between rounded-xl px-3 py-2 text-xs ${
                  selectedContainerId === c.id ? 'bg-[#3478FF]/20 text-white font-bold' : 'bg-[#070B18]/70 text-[#CBD5E1]'
                }`}
              >
                <span>{c.name}</span>
                <span>{c.fileCount} • {formatBytes(c.totalBytes)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bulk Toolbar + File Table */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All Categories</option>
              <option value="Document">Document</option>
              <option value="Image">Image</option>
              <option value="Spreadsheet">Spreadsheet</option>
              <option value="Code">Code</option>
              <option value="Other">Other</option>
            </select>
            <span className="text-xs text-[#8E9BB8]">{visibleFiles.length} object(s)</span>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={moveTargetId}
                onChange={(e) => setMoveTargetId(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="root">Root Container</option>
                {folders.map((fld) => (
                  <option key={fld.id} value={fld.id}>
                    {fld.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkMove}
                className="neon-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
              >
                <MoveRight className="h-3.5 w-3.5" /> Move {selectedIds.size} Selected
              </button>
            </div>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
          {visibleFiles.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={selectedIds.has(f.id)}
                  onChange={() =>
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(f.id)) next.delete(f.id);
                      else next.add(f.id);
                      return next;
                    })
                  }
                />
                {renamingId === f.id ? (
                  <div className="flex gap-1.5">
                    <input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="rounded border border-[#00E5FF] bg-[#070B18] px-2 py-0.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(f.id)}
                      className="text-[#10B981] font-semibold"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPreviewFile(f)}
                    className="truncate font-semibold text-white hover:text-[#00E5FF] text-left"
                  >
                    {f.name}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#8E9BB8]">
                <span>{formatBytes(f.size)}</span>
                {f.hash && <span className="hidden sm:inline font-mono">{f.hash.slice(0, 10)}…</span>}
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(f.id);
                    setRenameDraft(f.name);
                  }}
                  className="hover:text-white"
                  title="Rename"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadFileRecord(f)}
                  className="text-[#00E5FF] hover:underline"
                  title="Download"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Storage Activity */}
      <div className="glass-card rounded-2xl p-4 text-xs">
        <div className="mb-2 font-bold uppercase tracking-wider text-[#8E9BB8]">
          Recent Storage Activity
        </div>
        <div className="space-y-1 text-[11px] text-[#CBD5E1]">
          {activities.slice(0, 5).map((a) => (
            <div key={a.id} className="flex justify-between">
              <span>{a.action} — {a.target}</span>
              <span className="text-[#8E9BB8]">{new Date(a.timestamp).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
