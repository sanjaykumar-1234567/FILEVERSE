import { FileRecord, NavModule } from '../../types/fileverse';
import { formatBytes } from '../../utils/format';
import { classifyExpiryUrgency } from '../expiryDetectionService';
import { computeDuplicateStats, StorageSnapshot } from './analyticsService';

export interface SmartInsight {
  id: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'success';
  module?: NavModule;
}

export function generateInsights(
  files: FileRecord[],
  snapshots: StorageSnapshot[],
  nowMs = Date.now()
): SmartInsight[] {
  const insights: SmartInsight[] = [];
  if (files.length === 0) return insights;

  const totalBytes = files.reduce((s, f) => s + f.size, 0);

  // 1. Dominant file type share
  const pdfBytes = files
    .filter((f) => f.extension.toLowerCase() === 'pdf')
    .reduce((s, f) => s + f.size, 0);
  if (totalBytes > 0 && pdfBytes > 0) {
    const pct = Math.round((pdfBytes / totalBytes) * 100);
    if (pct >= 20) {
      insights.push({
        id: 'ins-pdf-share',
        title: `PDF collection occupies ${pct}% of total storage`,
        description: `${formatBytes(pdfBytes)} across ${files.filter((f) => f.extension.toLowerCase() === 'pdf').length} PDF file(s).`,
        severity: 'info',
        module: 'my-files',
      });
    }
  }

  // 2. Exact duplicate groups
  const dup = computeDuplicateStats(files);
  if (dup.duplicateGroups > 0) {
    insights.push({
      id: 'ins-duplicates',
      title: `You have ${dup.duplicateGroups} exact duplicate group(s)`,
      description: `Reviewing ${dup.duplicateFilesCount} duplicate copy/copies in SpaceSaver could recover ${formatBytes(dup.recoverableBytes)}.`,
      severity: 'warning',
      module: 'spacesaver',
    });
  }

  // 3. Expiring VaultX documents (<= 30 days)
  const expiring30 = files.filter((f) => {
    if (!f.vault?.enabled || !f.vault.expiryDate) return false;
    const urg = classifyExpiryUrgency(f.vault.expiryDate, nowMs);
    return urg.daysRemaining <= 30;
  });
  if (expiring30.length > 0) {
    insights.push({
      id: 'ins-vault-expiry',
      title: `${expiring30.length} VaultX document(s) require attention within 30 days`,
      description: `Includes ${expiring30.slice(0, 2).map((f) => f.name).join(', ')}.`,
      severity: 'warning',
      module: 'vaultx',
    });
  }

  // 4. Snapshot growth comparison (only when >= 2 real snapshots exist)
  if (snapshots.length >= 2) {
    const prev = snapshots[snapshots.length - 2];
    const curr = snapshots[snapshots.length - 1];
    if (prev.totalBytes > 0 && curr.totalBytes !== prev.totalBytes) {
      const deltaPct = Math.round(((curr.totalBytes - prev.totalBytes) / prev.totalBytes) * 100);
      insights.push({
        id: 'ins-snapshot-growth',
        title: `Storage ${deltaPct >= 0 ? 'increased' : 'decreased'} by ${Math.abs(deltaPct)}% since previous snapshot`,
        description: `From ${formatBytes(prev.totalBytes)} to ${formatBytes(curr.totalBytes)}.`,
        severity: deltaPct > 15 ? 'warning' : 'info',
        module: 'overview',
      });
    }
  }

  // 5. Unorganized root files
  const rootFiles = files.filter((f) => f.folderId === null);
  if (rootFiles.length >= 3) {
    insights.push({
      id: 'ins-unfiled',
      title: `${rootFiles.length} file(s) are currently unfiled in Root`,
      description: 'Use AutoPilot Folders to review smart folder placement suggestions.',
      severity: 'info',
      module: 'autopilot',
    });
  }

  return insights;
}
