import { openDB } from 'idb';
import { FileRecord } from '../../types/fileverse';
import { createId } from '../../utils/format';
import { emitSystemEvent } from '../events/eventBus';

export interface SyncManifestEntry {
  fileId: string;
  name: string;
  hash: string;
  size: number;
  lastModified: number;
}

export interface SyncDiffItem {
  id: string;
  kind: 'new-in-source' | 'modified' | 'renamed' | 'deleted-from-source' | 'conflict';
  sourceEntry?: SyncManifestEntry;
  targetEntry?: SyncManifestEntry;
  resolution?: 'keep-local' | 'keep-target' | 'keep-both' | 'pending';
}

export interface SyncJobRecord {
  id: string;
  sourceName: string;
  targetName: string;
  timestamp: number;
  status: 'completed' | 'paused' | 'failed';
  syncedCount: number;
  conflictCount: number;
  details: string;
}

export function buildWorkspaceManifest(files: FileRecord[], folderId: string | null): SyncManifestEntry[] {
  return files
    .filter((f) => (folderId === 'all' ? true : f.folderId === folderId))
    .map((f) => ({
      fileId: f.id,
      name: f.name,
      hash: f.hash || `nohash-${f.size}-${f.lastModified}`,
      size: f.size,
      lastModified: f.lastModified,
    }));
}

export function compareSyncManifests(
  source: SyncManifestEntry[],
  target: SyncManifestEntry[]
): SyncDiffItem[] {
  const diffs: SyncDiffItem[] = [];
  const targetByName = new Map(target.map((t) => [t.name.toLowerCase(), t]));
  const targetByHash = new Map(target.map((t) => [t.hash, t]));
  const matchedTargetIds = new Set<string>();

  for (const s of source) {
    const byName = targetByName.get(s.name.toLowerCase());
    if (byName) {
      matchedTargetIds.add(byName.fileId);
      if (byName.hash !== s.hash) {
        // Both exist with same name but different content -> conflict if target is newer or modified
        diffs.push({
          id: createId('sdiff'),
          kind: byName.lastModified > s.lastModified ? 'conflict' : 'modified',
          sourceEntry: s,
          targetEntry: byName,
          resolution: 'pending',
        });
      }
      continue;
    }

    const byHash = targetByHash.get(s.hash);
    if (byHash && !matchedTargetIds.has(byHash.fileId)) {
      matchedTargetIds.add(byHash.fileId);
      diffs.push({
        id: createId('sdiff'),
        kind: 'renamed',
        sourceEntry: s,
        targetEntry: byHash,
        resolution: 'pending',
      });
      continue;
    }

    diffs.push({
      id: createId('sdiff'),
      kind: 'new-in-source',
      sourceEntry: s,
      resolution: 'pending',
    });
  }

  for (const t of target) {
    if (!matchedTargetIds.has(t.fileId)) {
      diffs.push({
        id: createId('sdiff'),
        kind: 'deleted-from-source',
        targetEntry: t,
        resolution: 'pending',
      });
    }
  }

  return diffs;
}

export async function recordSyncJob(job: Omit<SyncJobRecord, 'id' | 'timestamp'>): Promise<SyncJobRecord> {
  const full: SyncJobRecord = {
    ...job,
    id: createId('sync'),
    timestamp: Date.now(),
  };
  try {
    const db = await openDB('fileverse-local-db');
    if (db.objectStoreNames.contains('sync_jobs')) {
      await db.put('sync_jobs', full);
    }
  } catch {
    // ignore in unit tests
  }
  await emitSystemEvent('sync.job', 'syncengine', {
    metadata: { status: full.status, syncedCount: full.syncedCount, conflicts: full.conflictCount },
    status: full.status === 'failed' ? 'failed' : 'success',
  });
  return full;
}

export async function listSyncJobs(): Promise<SyncJobRecord[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('sync_jobs')) return [];
    const all = (await db.getAll('sync_jobs')) as SyncJobRecord[];
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);
  } catch {
    return [];
  }
}
