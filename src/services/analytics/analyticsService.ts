import { openDB } from 'idb';
import {
  ActivityEvent,
  FileRecord,
  FolderRecord,
  WorkspaceRecord,
} from '../../types/fileverse';
import { AIUsageRecord } from '../ai/types';
import { classifyExpiryUrgency } from '../expiryDetectionService';

export type DateRangePreset = '7d' | '30d' | '90d' | 'all' | 'custom';

export interface StorageSnapshot {
  timestamp: number;
  totalFiles: number;
  totalBytes: number;
  byCategory: Record<string, number>;
}

const SNAPSHOTS_KEY = 'analytics_snapshots_v1';

export async function recordStorageSnapshot(files: FileRecord[]): Promise<StorageSnapshot[]> {
  const totalBytes = files.reduce((s, f) => s + f.size, 0);
  const byCategory: Record<string, number> = {};
  for (const f of files) {
    byCategory[f.category] = (byCategory[f.category] || 0) + f.size;
  }

  const snap: StorageSnapshot = {
    timestamp: Date.now(),
    totalFiles: files.length,
    totalBytes,
    byCategory,
  };

  try {
    const db = await openDB('fileverse-local-db');
    const existing = ((await db.get('settings', SNAPSHOTS_KEY)) as StorageSnapshot[] | undefined) || [];
    const last = existing[existing.length - 1];
    // Avoid duplicate snapshots within 30 minutes if counts & bytes are unchanged
    if (
      last &&
      snap.timestamp - last.timestamp < 30 * 60_000 &&
      last.totalFiles === snap.totalFiles &&
      last.totalBytes === snap.totalBytes
    ) {
      return existing;
    }
    const next = [...existing, snap].slice(-90);
    await db.put('settings', next, SNAPSHOTS_KEY);
    return next;
  } catch {
    return [snap];
  }
}

export async function listStorageSnapshots(): Promise<StorageSnapshot[]> {
  try {
    const db = await openDB('fileverse-local-db');
    return ((await db.get('settings', SNAPSHOTS_KEY)) as StorageSnapshot[] | undefined) || [];
  } catch {
    return [];
  }
}

export function filterFilesByDateRange(
  files: FileRecord[],
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  nowMs = Date.now()
): FileRecord[] {
  if (preset === 'all') return files;
  if (preset === 'custom') {
    const startMs = customStart ? new Date(`${customStart}T00:00:00`).getTime() : 0;
    const endMs = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : Infinity;
    return files.filter((f) => f.createdAt >= startMs && f.createdAt <= endMs);
  }
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
  const cutoff = nowMs - days * 86_400_000;
  return files.filter((f) => f.createdAt >= cutoff);
}

export function computeDuplicateStats(files: FileRecord[]): {
  duplicateGroups: number;
  duplicateFilesCount: number;
  recoverableBytes: number;
} {
  const byHash = new Map<string, FileRecord[]>();
  for (const f of files) {
    if (!f.hash) continue;
    if (!byHash.has(f.hash)) byHash.set(f.hash, []);
    byHash.get(f.hash)!.push(f);
  }

  let duplicateGroups = 0;
  let duplicateFilesCount = 0;
  let recoverableBytes = 0;

  for (const group of byHash.values()) {
    if (group.length > 1) {
      duplicateGroups++;
      duplicateFilesCount += group.length - 1;
      recoverableBytes += group.slice(1).reduce((s, f) => s + f.size, 0);
    }
  }

  return { duplicateGroups, duplicateFilesCount, recoverableBytes };
}

export function computeLibraryAnalytics(
  files: FileRecord[],
  folders: FolderRecord[],
  activities: ActivityEvent[],
  workspaces: WorkspaceRecord[],
  aiUsage: AIUsageRecord[]
) {
  const totalBytes = files.reduce((s, f) => s + f.size, 0);
  const duplicates = computeDuplicateStats(files);

  // By extension
  const extMap = new Map<string, { name: string; count: number; bytes: number }>();
  const catMap = new Map<string, { name: string; count: number; bytes: number }>();
  for (const f of files) {
    const ext = (f.extension || 'other').toUpperCase();
    const e = extMap.get(ext) || { name: ext, count: 0, bytes: 0 };
    e.count++;
    e.bytes += f.size;
    extMap.set(ext, e);

    const c = catMap.get(f.category) || { name: f.category, count: 0, bytes: 0 };
    c.count++;
    c.bytes += f.size;
    catMap.set(f.category, c);
  }

  // Storage by folder
  const folderNameMap = new Map(folders.map((fld) => [fld.id, fld.name]));
  const folderStatsMap = new Map<string, { name: string; count: number; bytes: number }>();
  for (const f of files) {
    const label = f.folderId ? folderNameMap.get(f.folderId) || 'Folder' : 'Root (Unfiled)';
    const entry = folderStatsMap.get(label) || { name: label, count: 0, bytes: 0 };
    entry.count++;
    entry.bytes += f.size;
    folderStatsMap.set(label, entry);
  }

  // Largest files
  const largestFiles = [...files]
    .sort((a, b) => b.size - a.size)
    .slice(0, 8)
    .map((f) => ({ id: f.id, name: f.name, bytes: f.size, kb: Math.round(f.size / 1024) }));

  // File age distribution
  const now = Date.now();
  const ageBuckets = [
    { name: '< 7 days', count: 0 },
    { name: '7–30 days', count: 0 },
    { name: '30–90 days', count: 0 },
    { name: '> 90 days', count: 0 },
  ];
  for (const f of files) {
    const days = (now - f.lastModified) / 86_400_000;
    if (days < 7) ageBuckets[0].count++;
    else if (days < 30) ageBuckets[1].count++;
    else if (days < 90) ageBuckets[2].count++;
    else ageBuckets[3].count++;
  }

  // File size histogram
  const sizeHistogram = [
    { name: '< 100 KB', count: 0 },
    { name: '100 KB–1 MB', count: 0 },
    { name: '1–5 MB', count: 0 },
    { name: '> 5 MB', count: 0 },
  ];
  for (const f of files) {
    if (f.size < 100_000) sizeHistogram[0].count++;
    else if (f.size < 1_000_000) sizeHistogram[1].count++;
    else if (f.size < 5_000_000) sizeHistogram[2].count++;
    else sizeHistogram[3].count++;
  }

  // Files added by month (from actual createdAt)
  const monthMap = new Map<string, { month: string; count: number; bytes: number }>();
  for (const f of files) {
    const d = new Date(f.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const entry = monthMap.get(key) || { month: key, count: 0, bytes: 0 };
    entry.count++;
    entry.bytes += f.size;
    monthMap.set(key, entry);
  }
  const timelineByMonth = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  // DocuMind stats
  const analyzedDocs = files.filter((f) => Boolean(f.summary || f.structuredSummary));
  const aiClassMap = new Map<string, number>();
  const entityMap = new Map<string, number>();
  const keywordMap = new Map<string, number>();
  let totalDocChars = 0;

  for (const f of analyzedDocs) {
    const cls = f.aiCategory || 'General Document';
    aiClassMap.set(cls, (aiClassMap.get(cls) || 0) + 1);
    totalDocChars += (f.extractedText || '').length;
    for (const ent of f.keyEntities || []) {
      entityMap.set(ent, (entityMap.get(ent) || 0) + 1);
    }
    for (const kw of f.structuredSummary?.importantKeywords || []) {
      keywordMap.set(kw, (keywordMap.get(kw) || 0) + 1);
    }
  }

  // VaultX stats
  const vaultFiles = files.filter((f) => f.vault?.enabled);
  const vaultCatMap = new Map<string, number>();
  let expiredCount = 0;
  let expiring90Count = 0;
  let withoutExpiryCount = 0;
  for (const f of vaultFiles) {
    const cat = f.vault!.category;
    vaultCatMap.set(cat, (vaultCatMap.get(cat) || 0) + 1);
    if (!f.vault?.expiryDate) {
      withoutExpiryCount++;
    } else {
      const urg = classifyExpiryUrgency(f.vault.expiryDate, now);
      if (urg.urgency === 'expired') expiredCount++;
      else if (urg.urgency !== 'safe') expiring90Count++;
    }
  }

  // SnapSort stats
  const imageFiles = files.filter((f) => f.category === 'Image');
  const ocrProcessed = imageFiles.filter((f) => Boolean(f.ocrText?.trim()));

  // FileForge stats (from actual activities)
  const forgeActivities = activities.filter((a) => a.module === 'fileforge');
  const findlyActivities = activities.filter((a) => a.module === 'findly');

  // SyncSpace stats
  const roleMap = new Map<string, number>();
  for (const ws of workspaces) {
    for (const m of ws.members) {
      roleMap.set(m.role, (roleMap.get(m.role) || 0) + 1);
    }
  }

  // AI Control Center stats
  const aiByProvider = new Map<string, { name: string; requests: number; tokens: number; cost: number }>();
  let aiSuccess = 0;
  let aiFailed = 0;
  let totalLatency = 0;
  let latencyCount = 0;
  for (const u of aiUsage) {
    if (u.success) aiSuccess++;
    else aiFailed++;
    if (u.responseTimeMs > 0) {
      totalLatency += u.responseTimeMs;
      latencyCount++;
    }
    const p = aiByProvider.get(u.provider) || { name: u.provider.toUpperCase(), requests: 0, tokens: 0, cost: 0 };
    p.requests++;
    p.tokens += u.totalTokens || 0;
    p.cost += u.estimatedCostUsd || 0;
    aiByProvider.set(u.provider, p);
  }

  return {
    totalFiles: files.length,
    totalBytes,
    duplicates,
    byExtension: Array.from(extMap.values()).sort((a, b) => b.count - a.count),
    byCategory: Array.from(catMap.values()).sort((a, b) => b.bytes - a.bytes),
    byFolder: Array.from(folderStatsMap.values()).sort((a, b) => b.bytes - a.bytes),
    largestFiles,
    ageBuckets,
    sizeHistogram,
    timelineByMonth,
    uncategorizedCount: files.filter((f) => f.tags.length === 0 || !f.aiCategory).length,
    documind: {
      analyzedCount: analyzedDocs.length,
      avgChars: analyzedDocs.length > 0 ? Math.round(totalDocChars / analyzedDocs.length) : 0,
      byClassification: Array.from(aiClassMap.entries()).map(([name, count]) => ({ name, count })),
      topEntities: Array.from(entityMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, count]) => ({ name, count })),
      topKeywords: Array.from(keywordMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([name, count]) => ({ name, count })),
    },
    vaultx: {
      totalVault: vaultFiles.length,
      importantCount: vaultFiles.filter((f) => f.vault?.important).length,
      expiredCount,
      expiring90Count,
      withoutExpiryCount,
      byCategory: Array.from(vaultCatMap.entries()).map(([name, count]) => ({ name, count })),
    },
    snapsort: {
      totalImages: imageFiles.length,
      ocrProcessedCount: ocrProcessed.length,
      duplicateImages: computeDuplicateStats(imageFiles).duplicateGroups,
    },
    fileforge: {
      operationsCount: forgeActivities.length,
      recentOps: forgeActivities.slice(0, 10),
    },
    syncspace: {
      workspaceCount: workspaces.length,
      isDemoOnly: workspaces.every((w) => w.isDemo),
      roles: Array.from(roleMap.entries()).map(([name, count]) => ({ name, count })),
    },
    findly: {
      searchCount: findlyActivities.length,
      recentSearches: findlyActivities.slice(0, 10),
    },
    ai: {
      totalRequests: aiUsage.length,
      successCount: aiSuccess,
      failedCount: aiFailed,
      avgLatencyMs: latencyCount > 0 ? Math.round(totalLatency / latencyCount) : 0,
      byProvider: Array.from(aiByProvider.values()),
    },
  };
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
