import { FileRecord } from '../../types/fileverse';
import { StorageSnapshot } from './analyticsService';

export interface StorageSavingsSimulation {
  currentTotalBytes: number;
  recoverableDuplicateBytes: number;
  agingFilesBytes: number;
  largeFilesBytes: number;
  projectedBytesAfterSelected: number;
  estimatedSavingsBytes: number;
  estimatedSavingsPct: number;
}

export function simulateStorageSavings(
  files: FileRecord[],
  options: {
    removeDuplicates: boolean;
    archiveAging90d: boolean;
    archiveLarge5Mb: boolean;
  },
  nowMs = Date.now()
): StorageSavingsSimulation {
  const currentTotalBytes = files.reduce((s, f) => s + f.size, 0);
  const removedIds = new Set<string>();

  // Duplicates
  let recoverableDuplicateBytes = 0;
  const byHash = new Map<string, FileRecord[]>();
  for (const f of files) {
    if (!f.hash) continue;
    if (!byHash.has(f.hash)) byHash.set(f.hash, []);
    byHash.get(f.hash)!.push(f);
  }
  for (const group of byHash.values()) {
    if (group.length > 1) {
      for (const extra of group.slice(1)) {
        recoverableDuplicateBytes += extra.size;
        if (options.removeDuplicates) removedIds.add(extra.id);
      }
    }
  }

  // Aging > 90 days
  let agingFilesBytes = 0;
  for (const f of files) {
    if (nowMs - f.lastAccessedAt > 90 * 86_400_000) {
      agingFilesBytes += f.size;
      if (options.archiveAging90d) removedIds.add(f.id);
    }
  }

  // Large > 5 MB
  let largeFilesBytes = 0;
  for (const f of files) {
    if (f.size >= 5 * 1024 * 1024) {
      largeFilesBytes += f.size;
      if (options.archiveLarge5Mb) removedIds.add(f.id);
    }
  }

  const estimatedSavingsBytes = files
    .filter((f) => removedIds.has(f.id))
    .reduce((s, f) => s + f.size, 0);

  const projectedBytesAfterSelected = Math.max(0, currentTotalBytes - estimatedSavingsBytes);
  const estimatedSavingsPct =
    currentTotalBytes > 0 ? Math.round((estimatedSavingsBytes / currentTotalBytes) * 100) : 0;

  return {
    currentTotalBytes,
    recoverableDuplicateBytes,
    agingFilesBytes,
    largeFilesBytes,
    projectedBytesAfterSelected,
    estimatedSavingsBytes,
    estimatedSavingsPct,
  };
}

export interface GrowthProjection {
  available: boolean;
  reason?: string;
  dailyGrowthBytes?: number;
  projected30dBytes?: number;
  projected90dBytes?: number;
  assumptions: string;
}

export function projectStorageGrowth(snapshots: StorageSnapshot[]): GrowthProjection {
  if (snapshots.length < 2) {
    return {
      available: false,
      reason:
        'At least 2 recorded storage snapshots are required to calculate a growth estimate. FILEVERSE is now collecting snapshots automatically.',
      assumptions: 'Linear extrapolation from recorded IndexedDB snapshots; never fabricates past data.',
    };
  }

  const first = snapshots[0];
  const last = snapshots[snapshots.length - 1];
  const elapsedDays = Math.max(1 / 24, (last.timestamp - first.timestamp) / 86_400_000);
  const dailyGrowthBytes = (last.totalBytes - first.totalBytes) / elapsedDays;

  return {
    available: true,
    dailyGrowthBytes,
    projected30dBytes: Math.max(0, Math.round(last.totalBytes + dailyGrowthBytes * 30)),
    projected90dBytes: Math.max(0, Math.round(last.totalBytes + dailyGrowthBytes * 90)),
    assumptions: `Estimate based on linear trend across ${snapshots.length} recorded snapshot(s) over ${elapsedDays.toFixed(1)} day(s). Actual usage depends on future uploads/deletions.`,
  };
}
