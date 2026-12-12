import React, { useMemo, useRef, useState } from 'react';
import {
  BrainCircuit,
  Clock,
  Cloud,
  CopyCheck,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { formatBytes, formatRelativeTime } from '../../utils/format';
import { AnalyticsDashboard } from '../analytics/AnalyticsDashboard';
import { FileTypeDistributionChart, StorageDistributionChart } from '../charts/StorageCharts';

export const OverviewDashboard: React.FC = () => {
  const {
    files,
    folders,
    activities,
    cloudStatus,
    setActiveModule,
    setGlobalSearchQuery,
    uploadFiles,
    createFolder,
    setPreviewFile,
  } = useFileverse();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [quickSearch, setQuickSearch] = useState('');
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const stats = useMemo(() => {
    const totalBytes = files.reduce((s, f) => s + f.size, 0);
    const hashCounts = new Map<string, number>();
    for (const f of files) {
      if (f.hash) hashCounts.set(f.hash, (hashCounts.get(f.hash) || 0) + 1);
    }
    let duplicateCount = 0;
    hashCounts.forEach((cnt) => {
      if (cnt > 1) duplicateCount += cnt - 1;
    });

    const docsProcessed = files.filter((f) => Boolean(f.extractedText || f.summary || f.ocrText)).length;
    const realFilesCount = files.filter((f) => !f.isDemo).length;
    const demoFilesCount = files.filter((f) => f.isDemo).length;

    return {
      totalFiles: files.length,
      totalFolders: folders.length,
      totalBytes,
      duplicateCount,
      docsProcessed,
      realFilesCount,
      demoFilesCount,
    };
  }, [files, folders]);

  const recentlyAccessed = useMemo(
    () => [...files].sort((a, b) => b.lastAccessedAt - a.lastAccessedAt).slice(0, 4),
    [files]
  );

  const recentlyUploaded = useMemo(
    () => [...files].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4),
    [files]
  );

  const handleQuickCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName.trim());
    setNewFolderName('');
    setFolderModalOpen(false);
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalSearchQuery(quickSearch);
    setActiveModule('findly');
  };

  return (
    <div className="page-transition space-y-6">
      {/* Hero / Action Strip */}
      <div className="glass-card relative overflow-hidden rounded-2xl p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#3478FF]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-[#00E5FF]/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
              <Sparkles className="h-3.5 w-3.5" />
              Unified File Intelligence • {stats.realFilesCount} User Files / {stats.demoFilesCount} Demo Samples
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Command Center
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#8E9BB8]">
              Organize, analyze, deduplicate, and process your files locally in IndexedDB with zero cloud lock-in.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) uploadFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Upload className="h-4 w-4" />
              Quick Upload
            </button>
            <button
              onClick={() => setFolderModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#3478FF]/35 bg-[#0D1528] px-4 py-2.5 text-sm font-semibold text-white transition hover:border-[#00E5FF]/60"
            >
              <FolderPlus className="h-4 w-4 text-[#00E5FF]" />
              Create Folder
            </button>
            <button
              onClick={() => setActiveModule('documind')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-4 py-2.5 text-sm font-semibold text-[#DDD6FE] transition hover:bg-[#8B5CF6]/25"
            >
              <BrainCircuit className="h-4 w-4 text-[#8B5CF6]" />
              Open AI Assistant
            </button>
          </div>
        </div>

        {/* Inline Search Bar */}
        <form onSubmit={handleQuickSearch} className="relative mt-5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9BB8]" />
          <input
            type="text"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder='Ask Findly anything: "Find my largest PDF files" or "Show screenshots containing error"...'
            className="w-full rounded-xl border border-[#3478FF]/25 bg-[#070B18]/85 py-3 pl-11 pr-28 text-sm text-white placeholder-[#8E9BB8]/75 focus:border-[#00E5FF] focus:outline-none"
          />
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-[#3478FF]/25 px-3.5 py-1.5 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#3478FF]/40"
          >
            Search Files
          </button>
        </form>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        {[
          {
            label: 'Total Files',
            value: stats.totalFiles.toString(),
            sub: `${stats.realFilesCount} uploaded`,
            icon: FileText,
            color: '#3478FF',
            target: 'my-files' as const,
          },
          {
            label: 'Total Folders',
            value: stats.totalFolders.toString(),
            sub: 'Organized spaces',
            icon: Folder,
            color: '#8B5CF6',
            target: 'my-files' as const,
          },
          {
            label: 'Storage Consumed',
            value: formatBytes(stats.totalBytes),
            sub: 'Indexed library',
            icon: HardDrive,
            color: '#00E5FF',
            target: 'spacesaver' as const,
          },
          {
            label: 'Duplicates Found',
            value: stats.duplicateCount.toString(),
            sub: 'SHA-256 verified',
            icon: CopyCheck,
            color: '#D6B66A',
            target: 'spacesaver' as const,
          },
          {
            label: 'Docs Processed',
            value: stats.docsProcessed.toString(),
            sub: 'Text & OCR indexed',
            icon: BrainCircuit,
            color: '#10B981',
            target: 'documind' as const,
          },
          {
            label: 'Cloud Sync Status',
            value: cloudStatus.mode === 'supabase-configured' ? 'Ready' : 'Local-Only',
            sub: cloudStatus.mode === 'supabase-configured' ? 'Supabase env set' : 'No cloud keys',
            icon: Cloud,
            color: cloudStatus.mode === 'supabase-configured' ? '#10B981' : '#00E5FF',
            target: 'settings' as const,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => setActiveModule(kpi.target)}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#8E9BB8]">{kpi.label}</span>
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `${kpi.color}1A`, color: kpi.color }}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-xl font-extrabold text-white">{kpi.value}</div>
              <div className="mt-0.5 text-[11px] text-[#8E9BB8]">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Storage Distribution</h3>
              <p className="text-xs text-[#8E9BB8]">Bytes consumed across file categories</p>
            </div>
            <button
              onClick={() => setActiveModule('spacesaver')}
              className="text-xs font-semibold text-[#00E5FF] hover:underline"
            >
              Optimize →
            </button>
          </div>
          <StorageDistributionChart files={files} />
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">File Type Distribution</h3>
              <p className="text-xs text-[#8E9BB8]">Top extensions in your library</p>
            </div>
            <button
              onClick={() => setActiveModule('my-files')}
              className="text-xs font-semibold text-[#00E5FF] hover:underline"
            >
              Browse All →
            </button>
          </div>
          <FileTypeDistributionChart files={files} />
        </div>
      </div>

      {/* Recent Files + Activity Timeline */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recently Accessed */}
        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-bold text-white">Recently Accessed</h3>
          <div className="space-y-2.5">
            {recentlyAccessed.map((f) => (
              <button
                key={f.id}
                onClick={() => setPreviewFile(f)}
                className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-[#070B18]/70 p-3 text-left transition hover:border-[#00E5FF]/40"
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold text-white">{f.name}</span>
                    {f.isDemo && (
                      <span className="rounded bg-[#D6B66A]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#D6B66A]">
                        DEMO
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8E9BB8]">
                    {formatBytes(f.size)} • {f.category}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-[#8E9BB8]">
                  {formatRelativeTime(f.lastAccessedAt)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Recently Uploaded */}
        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-bold text-white">Recently Uploaded</h3>
          <div className="space-y-2.5">
            {recentlyUploaded.map((f) => (
              <button
                key={f.id}
                onClick={() => setPreviewFile(f)}
                className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-[#070B18]/70 p-3 text-left transition hover:border-[#3478FF]/45"
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold text-white">{f.name}</span>
                    {!f.isDemo && (
                      <span className="rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#10B981]">
                        LOCAL
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8E9BB8]">
                    {formatBytes(f.size)} • {f.aiCategory || f.category}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-[#8E9BB8]">
                  {formatRelativeTime(f.createdAt)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Activity Timeline */}
        <div className="glass-card rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#00E5FF]" />
            <h3 className="text-sm font-bold text-white">Recent Activity Timeline</h3>
          </div>
          <div className="space-y-3">
            {activities.slice(0, 5).map((act) => (
              <div key={act.id} className="relative flex gap-3 pl-3">
                <div className="absolute left-0 top-1.5 h-2 w-2 rounded-full bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white">{act.action}</div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#8E9BB8]">
                    <span className="truncate pr-2">{act.target}</span>
                    <span className="shrink-0">{formatRelativeTime(act.timestamp)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Create Folder Modal */}
      {/* Advanced Analytics, Insight Engine & Simulations */}
      <AnalyticsDashboard />

      {folderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleQuickCreateFolder}
            className="glass-card w-full max-w-sm rounded-2xl p-5 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Create New Folder</h3>
            <p className="mt-1 text-xs text-[#8E9BB8]">
              Organize your local FILEVERSE library into folders.
            </p>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g., Interview Prep 2026"
              className="mt-4 w-full rounded-xl border border-[#3478FF]/30 bg-[#070B18] px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-[#8E9BB8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="neon-btn-primary rounded-xl px-4 py-2 text-xs font-semibold text-white"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
