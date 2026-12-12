import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Download, Filter } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { listAIUsage } from '../../services/ai/aiUsageService';
import { AIUsageRecord } from '../../services/ai/types';
import {
  computeLibraryAnalytics,
  DateRangePreset,
  exportRowsToCsv,
  filterFilesByDateRange,
  listStorageSnapshots,
  recordStorageSnapshot,
  StorageSnapshot,
} from '../../services/analytics/analyticsService';
import { generateInsights } from '../../services/analytics/insightEngine';
import { formatBytes } from '../../utils/format';
import { FileHealthRadar } from './FileHealthRadar';
import { InsightCards } from './InsightCards';
import { SimulationPanel } from './SimulationPanel';

const COLORS = ['#3478FF', '#00E5FF', '#8B5CF6', '#10B981', '#D6B66A', '#F59E0B', '#EF4444'];

type AnalyticsSection =
  | 'overview'
  | 'my-files'
  | 'documind'
  | 'spacesaver'
  | 'vaultx'
  | 'snapsort'
  | 'fileforge'
  | 'syncspace'
  | 'findly'
  | 'ai';

export const AnalyticsDashboard: React.FC = () => {
  const { files, folders, activities, workspaces, setPreviewFile } = useFileverse();

  const [section, setSection] = useState<AnalyticsSection>('overview');
  const [dateRange, setDateRange] = useState<DateRangePreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [snapshots, setSnapshots] = useState<StorageSnapshot[]>([]);
  const [aiUsage, setAiUsage] = useState<AIUsageRecord[]>([]);
  const [drillFilter, setDrillFilter] = useState<{ kind: 'category' | 'extension'; value: string } | null>(null);

  useEffect(() => {
    recordStorageSnapshot(files).then(setSnapshots).catch(() => listStorageSnapshots().then(setSnapshots));
    listAIUsage().then(setAiUsage);
  }, [files]);

  const filteredFiles = useMemo(
    () => filterFilesByDateRange(files, dateRange, customStart, customEnd),
    [files, dateRange, customStart, customEnd]
  );

  const stats = useMemo(
    () => computeLibraryAnalytics(filteredFiles, folders, activities, workspaces, aiUsage),
    [filteredFiles, folders, activities, workspaces, aiUsage]
  );

  const insights = useMemo(
    () => generateInsights(filteredFiles, snapshots),
    [filteredFiles, snapshots]
  );

  const drilledFiles = useMemo(() => {
    if (!drillFilter) return [];
    return filteredFiles.filter((f) =>
      drillFilter.kind === 'category'
        ? f.category === drillFilter.value
        : f.extension.toUpperCase() === drillFilter.value
    );
  }, [drillFilter, filteredFiles]);

  const snapshotChartData = useMemo(
    () =>
      snapshots.map((s) => ({
        date: new Date(s.timestamp).toLocaleDateString(),
        files: s.totalFiles,
        kb: Math.round(s.totalBytes / 1024),
      })),
    [snapshots]
  );

  const handleExportCsv = () => {
    exportRowsToCsv(
      `fileverse-analytics-${section}.csv`,
      ['Category', 'File Count', 'Storage Bytes'],
      stats.byCategory.map((c) => [c.name, c.count, c.bytes])
    );
  };

  return (
    <div className="space-y-5">
      {/* Filter & Export Bar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#00E5FF]" />
          <span className="text-xs font-bold text-white">Analytics &amp; Insight Engine</span>
          <div className="flex items-center gap-1.5 pl-2">
            <Filter className="h-3.5 w-3.5 text-[#8E9BB8]" />
            {(['7d', '30d', '90d', 'all', 'custom'] as DateRangePreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDateRange(p)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${dateRange === p
                  ? 'bg-[#3478FF] text-white'
                  : 'border border-white/10 bg-[#070B18] text-[#8E9BB8] hover:text-white'
                  }`}
              >
                {p === 'all' ? 'All Time' : p === 'custom' ? 'Custom' : `Last ${p}`}
              </button>
            ))}
          </div>

          {dateRange === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#070B18] px-2 py-1 text-[11px] text-white"
              />
              <span className="text-xs text-[#8E9BB8]">–</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#070B18] px-2 py-1 text-[11px] text-white"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-white/10"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
      </div>

      {/* Insight Engine */}
      <InsightCards insights={insights} />

      {/* Module Analytics Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['overview', 'Overview'],
            ['my-files', 'My Files'],
            ['documind', 'DocuMind'],
            ['spacesaver', 'SpaceSaver'],
            ['vaultx', 'VaultX'],
            ['snapsort', 'SnapSort'],
            ['fileforge', 'FileForge'],
            ['syncspace', 'SyncSpace'],
            ['findly', 'Findly'],
            ['ai', 'AI Control'],
          ] as Array<[AnalyticsSection, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${section === id
              ? 'neon-btn-primary text-white'
              : 'border border-white/10 bg-[#0D1528] text-[#8E9BB8] hover:text-white'
              }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW & MY FILES CHARTS */}
      {(section === 'overview' || section === 'my-files') && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Storage by Category (Clickable Drill-down) */}
            <div className="glass-card rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  Files &amp; Storage by Category (Click to Drill Down)
                </h3>
                {drillFilter && (
                  <button
                    type="button"
                    onClick={() => setDrillFilter(null)}
                    className="text-[11px] text-[#8E9BB8] hover:text-white"
                  >
                    Clear filter
                  </button>
                )}
              </div>
              {stats.byCategory.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#8E9BB8]">No files in selected range.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.byCategory}
                        dataKey="count"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={88}
                        onClick={(entry) => {
                          if (entry?.name) setDrillFilter({ kind: 'category', value: entry.name });
                        }}
                      >
                        {stats.byCategory.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} className="cursor-pointer" />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Largest Files Ranked Bar Chart */}
            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Largest Files (KB)
              </h3>
              {stats.largestFiles.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#8E9BB8]">No files available.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.largestFiles} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis type="number" stroke="#8E9BB8" fontSize={11} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={110}
                        stroke="#CBD5E1"
                        fontSize={10}
                        tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 14)}…` : v)}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }}
                      />
                      <Bar dataKey="kb" fill="#3478FF" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* File Extensions Distribution */}
            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Files by Extension
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byExtension.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                    <YAxis stroke="#8E9BB8" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }}
                    />
                    <Bar
                      dataKey="count"
                      fill="#00E5FF"
                      radius={[6, 6, 0, 0]}
                      onClick={(entry) =>
                        entry?.name && setDrillFilter({ kind: 'extension', value: String(entry.name) })
                      }
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Recorded Storage Snapshots Over Time */}
            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Recorded Storage Snapshots (KB)
              </h3>
              {snapshotChartData.length < 2 ? (
                <div className="flex h-56 items-center justify-center text-center text-xs text-[#8E9BB8]">
                  <div>
                    <p className="font-semibold text-white">Snapshot Collection Active ({snapshotChartData.length} recorded)</p>
                    <p className="mt-1 max-w-xs">
                      Historical trend charts appear automatically as additional real snapshots are recorded over time.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={snapshotChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="date" stroke="#8E9BB8" fontSize={11} />
                      <YAxis stroke="#8E9BB8" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }}
                      />
                      <Area type="monotone" dataKey="kb" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.25} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Drill-down file list */}
          {drillFilter && (
            <div className="glass-card rounded-2xl p-4 space-y-2">
              <div className="text-xs font-bold text-[#00E5FF]">
                Drill-down: {drillFilter.kind} = {drillFilter.value} ({drilledFiles.length} files)
              </div>
              <div className="flex flex-wrap gap-2">
                {drilledFiles.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPreviewFile(f)}
                    className="rounded-lg border border-white/10 bg-[#070B18] px-3 py-1.5 text-xs text-white hover:border-[#00E5FF]"
                  >
                    {f.name} ({formatBytes(f.size)})
                  </button>
                ))}
              </div>
            </div>
          )}

          <FileHealthRadar files={filteredFiles} />

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                File Age Distribution
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.ageBuckets}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                    <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                    <Bar dataKey="count" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                File Size Histogram
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.sizeHistogram}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                    <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                    <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <SimulationPanel files={filteredFiles} snapshots={snapshots} />
        </div>
      )}

      {/* DOCUMIND ANALYTICS */}
      {section === 'documind' && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Documents Analyzed</div>
              <div className="mt-1 text-2xl font-extrabold text-white">{stats.documind.analyzedCount}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Avg Extracted Length</div>
              <div className="mt-1 text-2xl font-extrabold text-[#00E5FF]">
                {stats.documind.avgChars.toLocaleString()} chars
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4 md:col-span-2">
              <div className="mb-2 text-xs font-bold text-white">Top Extracted Keywords</div>
              <div className="flex flex-wrap gap-1.5">
                {stats.documind.topKeywords.length === 0 ? (
                  <span className="text-xs text-[#8E9BB8]">No keywords extracted yet.</span>
                ) : (
                  stats.documind.topKeywords.map((k) => (
                    <span key={k.name} className="rounded bg-[#3478FF]/15 px-2 py-0.5 text-[11px] text-[#93C5FD]">
                      {k.name} ({k.count})
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Documents by Classification
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.documind.byClassification}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" stroke="#8E9BB8" fontSize={10} />
                    <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                    <Bar dataKey="count" fill="#3478FF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Top Extracted Entities
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.documind.topEntities} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis type="number" stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={100} stroke="#CBD5E1" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                    <Bar dataKey="count" fill="#00E5FF" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SPACESAVER ANALYTICS */}
      {section === 'spacesaver' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Total Storage</div>
              <div className="mt-1 text-xl font-extrabold text-white">{formatBytes(stats.totalBytes)}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Duplicate Groups</div>
              <div className="mt-1 text-xl font-extrabold text-amber-300">{stats.duplicates.duplicateGroups}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Recoverable Duplicate Space</div>
              <div className="mt-1 text-xl font-extrabold text-[#10B981]">
                {formatBytes(stats.duplicates.recoverableBytes)}
              </div>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
              Storage Consumed by Category (KB)
            </h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byCategory.map((c) => ({ name: c.name, kb: Math.round(c.bytes / 1024) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                  <YAxis stroke="#8E9BB8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                  <Bar dataKey="kb" fill="#00E5FF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <SimulationPanel files={filteredFiles} snapshots={snapshots} />
        </div>
      )}

      {/* VAULTX ANALYTICS */}
      {section === 'vaultx' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">VaultX Protected Files</div>
              <div className="mt-1 text-2xl font-extrabold text-white">{stats.vaultx.totalVault}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Important Flagged</div>
              <div className="mt-1 text-2xl font-extrabold text-[#D6B66A]">{stats.vaultx.importantCount}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Expiring (&le;90d)</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-300">{stats.vaultx.expiring90Count}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Expired / No Date</div>
              <div className="mt-1 text-lg font-extrabold text-white">
                {stats.vaultx.expiredCount} expired • {stats.vaultx.withoutExpiryCount} undated
              </div>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#D6B66A]">
              VaultX Documents by Category
            </h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.vaultx.byCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                  <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                  <Bar dataKey="count" fill="#D6B66A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* SNAPSORT, FILEFORGE, SYNCSPACE, FINDLY */}
      {section === 'snapsort' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Total Images</div>
              <div className="mt-1 text-2xl font-extrabold text-white">{stats.snapsort.totalImages}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">OCR Processed</div>
              <div className="mt-1 text-2xl font-extrabold text-[#00E5FF]">{stats.snapsort.ocrProcessedCount}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Duplicate Image Groups</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-300">{stats.snapsort.duplicateImages}</div>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#8B5CF6]">
              OCR Processing Coverage
            </h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { name: 'OCR Extracted', count: stats.snapsort.ocrProcessedCount },
                    {
                      name: 'Pending OCR',
                      count: Math.max(0, stats.snapsort.totalImages - stats.snapsort.ocrProcessedCount),
                    },
                  ]}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                  <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                  <Bar dataKey="count" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {section === 'fileforge' && (
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="text-sm font-bold text-white">
            Recorded FileForge Operations: {stats.fileforge.operationsCount}
          </div>
          {stats.fileforge.recentOps.length === 0 ? (
            <p className="text-xs text-[#8E9BB8]">No PDF or image processing operations recorded yet.</p>
          ) : (
            <div className="space-y-1.5 text-xs text-[#CBD5E1]">
              {stats.fileforge.recentOps.map((op) => (
                <div key={op.id} className="flex justify-between rounded-lg bg-[#070B18] px-3 py-2">
                  <span>{op.action}: {op.target}</span>
                  <span className="text-[#8E9BB8]">{new Date(op.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'syncspace' && (
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">SyncSpace Analytics ({stats.syncspace.workspaceCount} Workspaces)</span>
            {stats.syncspace.isDemoOnly && (
              <span className="rounded bg-[#D6B66A]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#D6B66A]">
                LOCAL DEMONSTRATION MODE
              </span>
            )}
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.syncspace.roles}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="count" fill="#3478FF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {section === 'findly' && (
        <div className="glass-card rounded-2xl p-5 space-y-2">
          <div className="text-sm font-bold text-white">Findly Search Activity: {stats.findly.searchCount}</div>
          <p className="text-xs text-[#8E9BB8]">
            Counts search events recorded locally without storing sensitive query contents unnecessarily.
          </p>
        </div>
      )}

      {section === 'ai' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Total AI Requests</div>
              <div className="mt-1 text-2xl font-extrabold text-white">{stats.ai.totalRequests}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Success / Failed</div>
              <div className="mt-1 text-lg font-extrabold text-[#10B981]">
                {stats.ai.successCount} ok / {stats.ai.failedCount} err
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Avg Response Latency</div>
              <div className="mt-1 text-2xl font-extrabold text-[#00E5FF]">{stats.ai.avgLatencyMs}ms</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-[#8E9BB8]">Providers Used</div>
              <div className="mt-1 text-xs font-semibold text-[#CBD5E1]">
                {stats.ai.byProvider.map((p) => `${p.name} (${p.requests})`).join(', ') || 'None yet'}
              </div>
            </div>
          </div>

          {stats.ai.byProvider.length > 0 && (
            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                AI Requests by Provider
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.ai.byProvider}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                    <YAxis stroke="#8E9BB8" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                    <Bar dataKey="requests" fill="#00E5FF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
