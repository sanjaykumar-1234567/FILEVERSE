import { FileRecord, FolderRecord } from '../../types/fileverse';
import { formatBytes } from '../../utils/format';
import { computeDuplicateStats } from './analyticsService';

export interface StorageEfficiencyBreakdown {
  score: number; // 0-100
  duplicatePenalty: number;
  agingPenalty: number;
  unorganizedPenalty: number;
  criteriaNote: string;
}

export interface CompressionSimulation {
  compressibleBytes: number;
  estimatedSavedBytes: number;
  assumptions: string;
}

export function computeStorageEfficiency(
  files: FileRecord[],
  nowMs = Date.now()
): StorageEfficiencyBreakdown {
  if (files.length === 0) {
    return {
      score: 100,
      duplicatePenalty: 0,
      agingPenalty: 0,
      unorganizedPenalty: 0,
      criteriaNote: 'No files in library yet.',
    };
  }

  const totalBytes = Math.max(1, files.reduce((s, f) => s + f.size, 0));
  const dup = computeDuplicateStats(files);
  const dupRatio = dup.recoverableBytes / totalBytes;
  const duplicatePenalty = Math.min(40, Math.round(dupRatio * 100));

  const agingBytes = files
    .filter((f) => nowMs - f.lastAccessedAt > 90 * 86_400_000)
    .reduce((s, f) => s + f.size, 0);
  const agingPenalty = Math.min(30, Math.round((agingBytes / totalBytes) * 50));

  const unfiledRatio = files.filter((f) => f.folderId === null).length / files.length;
  const unorganizedPenalty = Math.min(20, Math.round(unfiledRatio * 25));

  const score = Math.max(0, 100 - duplicatePenalty - agingPenalty - unorganizedPenalty);

  return {
    score,
    duplicatePenalty,
    agingPenalty,
    unorganizedPenalty,
    criteriaNote:
      'Starts at 100; deducts up to 40 pts for exact duplicate bytes, 30 pts for untouched >90d bytes, and 20 pts for unfiled Root files.',
  };
}

export function simulateCompressionSavings(
  files: FileRecord[],
  textRatioPct = 55,
  imageRatioPct = 25
): CompressionSimulation {
  let compressibleBytes = 0;
  let estimatedSavedBytes = 0;

  for (const f of files) {
    const ext = f.extension.toLowerCase();
    if (['txt', 'md', 'csv', 'json', 'ts', 'tsx', 'js', 'html', 'css', 'sql', 'xml'].includes(ext)) {
      compressibleBytes += f.size;
      estimatedSavedBytes += Math.round(f.size * (textRatioPct / 100));
    } else if (['png', 'bmp', 'tiff'].includes(ext)) {
      compressibleBytes += f.size;
      estimatedSavedBytes += Math.round(f.size * (imageRatioPct / 100));
    }
  }

  return {
    compressibleBytes,
    estimatedSavedBytes,
    assumptions: `Simulation assumes ${textRatioPct}% gzip/text reduction on raw text/code files and ${imageRatioPct}% WebP/lossless reduction on uncompressed PNG/BMP/TIFF images. PDFs and already-compressed JPEGs/ZIPs are excluded.`,
  };
}

export function generateAllocationRecommendations(
  files: FileRecord[],
  folders: FolderRecord[]
): string[] {
  const recs: string[] = [];
  const dup = computeDuplicateStats(files);
  if (dup.duplicateGroups > 0) {
    recs.push(
      `Deduplicate ${dup.duplicateGroups} exact SHA-256 duplicate group(s) to recover ${formatBytes(dup.recoverableBytes)}.`
    );
  }
  const large = files.filter((f) => f.size >= 5 * 1024 * 1024);
  if (large.length > 0) {
    recs.push(
      `Review ${large.length} large file(s) (>= 5 MB) totaling ${formatBytes(large.reduce((s, f) => s + f.size, 0))}.`
    );
  }
  const unfiled = files.filter((f) => f.folderId === null).length;
  if (unfiled > 0 && folders.length > 0) {
    recs.push(`Organize ${unfiled} unfiled Root file(s) using AutoPilot Folders.`);
  }
  if (recs.length === 0) {
    recs.push('Your local storage allocation is clean with zero detected duplicate waste.');
  }
  return recs;
}
