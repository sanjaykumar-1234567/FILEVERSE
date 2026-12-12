import { openDB } from 'idb';
import { FileRecord } from '../../types/fileverse';
import { computeSHA256 } from '../../utils/hash';
import { emitSystemEvent } from '../events/eventBus';
import { storageAdapter } from '../storageAdapter';

export interface SharedBlobRecord {
  hash: string;
  size: number;
  mimeType: string;
  blob: Blob;
  refCount: number;
  createdAt: number;
}

export interface FileBlobRef {
  fileId: string;
  fileName: string;
  hash: string;
  size: number;
  verifiedAt: number;
}

export interface DeduplicationGroup {
  hash: string;
  files: FileRecord[];
  singleSize: number;
  wastedBytes: number;
}

export interface DeduplicationStats {
  logicalBytes: number;
  physicalUniqueBytes: number;
  savedBytes: number;
  dedupRatioPct: number;
  uniqueBlobsCount: number;
  sharedBlobsCount: number;
  duplicateGroups: DeduplicationGroup[];
}

export async function listSharedBlobs(): Promise<SharedBlobRecord[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('shared_blobs')) return [];
    return (await db.getAll('shared_blobs')) as SharedBlobRecord[];
  } catch {
    return [];
  }
}

export async function listFileBlobRefs(): Promise<FileBlobRef[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('file_blob_refs')) return [];
    return (await db.getAll('file_blob_refs')) as FileBlobRef[];
  } catch {
    return [];
  }
}

/**
 * Safely migrates file binaries into the content-addressable `shared_blobs` store
 * using SHA-256 verification and atomic IndexedDB transactions.
 */
export async function runContentAddressableDeduplication(
  files: FileRecord[]
): Promise<{ processed: number; sharedCount: number; verifiedHashes: number }> {
  const db = await openDB('fileverse-local-db');
  if (!db.objectStoreNames.contains('shared_blobs') || !db.objectStoreNames.contains('file_blob_refs')) {
    throw new Error('Deduplication stores are not initialized.');
  }

  let processed = 0;
  let verifiedHashes = 0;

  for (const file of files) {
    const blob = await storageAdapter.getFileBlob(file.id);
    if (!blob) continue;

    // Verify SHA-256 before sharing
    const actualHash = await computeSHA256(blob);
    verifiedHashes++;

    const tx = db.transaction(['shared_blobs', 'file_blob_refs'], 'readwrite');
    const existingRef = (await tx.objectStore('file_blob_refs').get(file.id)) as FileBlobRef | undefined;

    if (!existingRef || existingRef.hash !== actualHash) {
      await tx.objectStore('file_blob_refs').put({
        fileId: file.id,
        fileName: file.name,
        hash: actualHash,
        size: blob.size,
        verifiedAt: Date.now(),
      } satisfies FileBlobRef);

      const existingBlob = (await tx.objectStore('shared_blobs').get(actualHash)) as
        | SharedBlobRecord
        | undefined;

      if (existingBlob) {
        await tx.objectStore('shared_blobs').put({
          ...existingBlob,
          refCount: existingBlob.refCount + 1,
        });
      } else {
        await tx.objectStore('shared_blobs').put({
          hash: actualHash,
          size: blob.size,
          mimeType: blob.type || file.mimeType,
          blob,
          refCount: 1,
          createdAt: Date.now(),
        } satisfies SharedBlobRecord);
      }
    }
    await tx.done;
    processed++;
  }

  const allBlobs = await listSharedBlobs();
  const sharedCount = allBlobs.filter((b) => b.refCount > 1).length;

  await emitSystemEvent('dedup.completed', 'deduplication', {
    metadata: { processed, sharedCount, verifiedHashes },
    status: 'success',
  });

  return { processed, sharedCount, verifiedHashes };
}

export async function verifySharedBlobHash(hash: string): Promise<boolean> {
  const db = await openDB('fileverse-local-db');
  const rec = (await db.get('shared_blobs', hash)) as SharedBlobRecord | undefined;
  if (!rec) return false;
  const computed = await computeSHA256(rec.blob);
  return computed === hash;
}

export function analyzeDeduplication(
  files: FileRecord[],
  sharedBlobs: SharedBlobRecord[]
): DeduplicationStats {
  const byHash = new Map<string, FileRecord[]>();
  let logicalBytes = 0;

  for (const f of files) {
    logicalBytes += f.size;
    if (!f.hash) continue;
    if (!byHash.has(f.hash)) byHash.set(f.hash, []);
    byHash.get(f.hash)!.push(f);
  }

  const duplicateGroups: DeduplicationGroup[] = [];
  let wastedBytes = 0;
  for (const [hash, group] of byHash.entries()) {
    if (group.length > 1) {
      const singleSize = group[0].size;
      const wasted = group.slice(1).reduce((s, f) => s + f.size, 0);
      wastedBytes += wasted;
      duplicateGroups.push({ hash, files: group, singleSize, wastedBytes: wasted });
    }
  }

  const physicalUniqueBytes =
    sharedBlobs.length > 0
      ? sharedBlobs.reduce((s, b) => s + b.size, 0)
      : Math.max(0, logicalBytes - wastedBytes);
  const savedBytes = Math.max(0, logicalBytes - physicalUniqueBytes);
  const dedupRatioPct = logicalBytes > 0 ? Math.round((savedBytes / logicalBytes) * 100) : 0;

  return {
    logicalBytes,
    physicalUniqueBytes,
    savedBytes,
    dedupRatioPct,
    uniqueBlobsCount: sharedBlobs.length || byHash.size,
    sharedBlobsCount: sharedBlobs.filter((b) => b.refCount > 1).length || duplicateGroups.length,
    duplicateGroups: duplicateGroups.sort((a, b) => b.wastedBytes - a.wastedBytes),
  };
}
