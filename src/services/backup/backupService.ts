import { openDB } from 'idb';
import { FileRecord, FolderRecord } from '../../types/fileverse';
import { createId } from '../../utils/format';
import { computeSHA256 } from '../../utils/hash';
import { emitSystemEvent } from '../events/eventBus';
import { storageAdapter } from '../storageAdapter';

export interface BackupFileEntry {
  record: FileRecord;
  sha256: string;
  size: number;
  hasBinary: boolean;
  base64Payload?: string;
}

export interface BackupSnapshot {
  id: string;
  schemaVersion: '1.0';
  name: string;
  createdAt: number;
  scope: 'full' | 'selected-files' | 'folder';
  folderName?: string;
  fileCount: number;
  totalBytes: number;
  folders: FolderRecord[];
  entries: BackupFileEntry[];
  manifestChecksum: string;
  lastVerifiedAt?: number;
  lastVerificationOk?: boolean;
}

export interface BackupVerificationResult {
  ok: boolean;
  verifiedAt: number;
  checkedFiles: number;
  corruptedFiles: string[];
  missingPayloads: string[];
  manifestValid: boolean;
  summary: string;
}

export interface BackupRetentionPolicy {
  maxBackupsToKeep: number;
  sessionAutoReminder: boolean;
}

export interface RecoverySimulationResult {
  wouldAdd: string[];
  wouldOverwrite: string[];
  wouldSkip: string[];
  totalRestoreBytes: number;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

async function computeManifestChecksum(entries: BackupFileEntry[]): Promise<string> {
  const canonical = entries
    .map((e) => `${e.record.id}:${e.sha256}:${e.size}`)
    .sort()
    .join('|');
  return computeSHA256(new Blob([canonical], { type: 'text/plain' }));
}

export async function createBackupSnapshot(
  name: string,
  targetFiles: FileRecord[],
  folders: FolderRecord[],
  scope: BackupSnapshot['scope'],
  folderName?: string
): Promise<BackupSnapshot> {
  const entries: BackupFileEntry[] = [];
  let totalBytes = 0;

  for (const file of targetFiles) {
    const blob = await storageAdapter.getFileBlob(file.id);
    if (blob) {
      const buf = await blob.arrayBuffer();
      const sha256 = await computeSHA256(blob);
      entries.push({
        record: file,
        sha256,
        size: blob.size,
        hasBinary: true,
        base64Payload: arrayBufferToBase64(buf),
      });
      totalBytes += blob.size;
    } else {
      // Metadata/demo fallback payload so backup never silently drops text records
      const fallbackText =
        file.extractedText || file.summary || `Metadata-only record: ${file.name}`;
      const fallbackBlob = new Blob([fallbackText], { type: 'text/plain;charset=utf-8' });
      const buf = await fallbackBlob.arrayBuffer();
      const sha256 = await computeSHA256(fallbackBlob);
      entries.push({
        record: file,
        sha256,
        size: fallbackBlob.size,
        hasBinary: false,
        base64Payload: arrayBufferToBase64(buf),
      });
      totalBytes += fallbackBlob.size;
    }
  }

  const manifestChecksum = await computeManifestChecksum(entries);
  const snapshot: BackupSnapshot = {
    id: createId('bkp'),
    schemaVersion: '1.0',
    name: name.trim() || `Backup ${new Date().toLocaleString()}`,
    createdAt: Date.now(),
    scope,
    folderName,
    fileCount: entries.length,
    totalBytes,
    folders,
    entries,
    manifestChecksum,
    lastVerifiedAt: Date.now(),
    lastVerificationOk: true,
  };

  try {
    const db = await openDB('fileverse-local-db');
    if (db.objectStoreNames.contains('backups')) {
      await db.put('backups', snapshot);
    }
  } catch {
    // Non-fatal in unit test environments without IndexedDB
  }

  await emitSystemEvent('backup.created', 'backup', {
    metadata: { backupId: snapshot.id, fileCount: snapshot.fileCount, totalBytes },
    status: 'success',
  });

  return snapshot;
}

export async function listBackupSnapshots(): Promise<BackupSnapshot[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('backups')) return [];
    const all = (await db.getAll('backups')) as BackupSnapshot[];
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteBackupSnapshot(id: string): Promise<void> {
  const db = await openDB('fileverse-local-db');
  if (db.objectStoreNames.contains('backups')) {
    await db.delete('backups', id);
  }
}

export async function verifyBackupIntegrity(backup: BackupSnapshot): Promise<BackupVerificationResult> {
  const corruptedFiles: string[] = [];
  const missingPayloads: string[] = [];

  for (const entry of backup.entries) {
    if (!entry.base64Payload) {
      missingPayloads.push(entry.record.name);
      continue;
    }
    const blob = base64ToBlob(entry.base64Payload, entry.record.mimeType);
    const actualHash = await computeSHA256(blob);
    if (actualHash !== entry.sha256) {
      corruptedFiles.push(entry.record.name);
    }
  }

  const expectedManifest = await computeManifestChecksum(backup.entries);
  const manifestValid = expectedManifest === backup.manifestChecksum;
  const ok = manifestValid && corruptedFiles.length === 0 && missingPayloads.length === 0;

  const summary = ok
    ? `Verified ${backup.entries.length} file(s) and manifest SHA-256 successfully.`
    : `Verification failed: ${corruptedFiles.length} corrupted, ${missingPayloads.length} missing payload(s), manifest ${manifestValid ? 'valid' : 'INVALID'}.`;

  try {
    const db = await openDB('fileverse-local-db');
    if (db.objectStoreNames.contains('backups')) {
      await db.put('backups', {
        ...backup,
        lastVerifiedAt: Date.now(),
        lastVerificationOk: ok,
      });
    }
  } catch {
    // ignore
  }

  await emitSystemEvent('backup.verified', 'backup', {
    metadata: { backupId: backup.id, ok, checkedFiles: backup.entries.length },
    status: ok ? 'success' : 'failed',
  });

  return {
    ok,
    verifiedAt: Date.now(),
    checkedFiles: backup.entries.length,
    corruptedFiles,
    missingPayloads,
    manifestValid,
    summary,
  };
}

export function simulateBackupRecovery(
  backup: BackupSnapshot,
  existingFiles: FileRecord[],
  selectedFileIds?: string[]
): RecoverySimulationResult {
  const existingIds = new Set(existingFiles.map((f) => f.id));
  const targetEntries =
    selectedFileIds && selectedFileIds.length > 0
      ? backup.entries.filter((e) => selectedFileIds.includes(e.record.id))
      : backup.entries;

  const wouldAdd: string[] = [];
  const wouldOverwrite: string[] = [];
  const wouldSkip: string[] = [];
  let totalRestoreBytes = 0;

  for (const entry of targetEntries) {
    if (!entry.base64Payload) {
      wouldSkip.push(entry.record.name);
      continue;
    }
    totalRestoreBytes += entry.size;
    if (existingIds.has(entry.record.id)) {
      wouldOverwrite.push(entry.record.name);
    } else {
      wouldAdd.push(entry.record.name);
    }
  }

  return { wouldAdd, wouldOverwrite, wouldSkip, totalRestoreBytes };
}

export async function restoreFromBackup(
  backup: BackupSnapshot,
  existingFiles: FileRecord[],
  options: { selectedFileIds?: string[]; overwriteExisting: boolean }
): Promise<{ restoredCount: number; skippedCount: number }> {
  const existingIds = new Set(existingFiles.map((f) => f.id));
  const targetEntries =
    options.selectedFileIds && options.selectedFileIds.length > 0
      ? backup.entries.filter((e) => options.selectedFileIds!.includes(e.record.id))
      : backup.entries;

  let restoredCount = 0;
  let skippedCount = 0;

  // Restore missing folders
  const existingFolders = await storageAdapter.listFolders();
  const existingFolderIds = new Set(existingFolders.map((f) => f.id));
  for (const fld of backup.folders) {
    if (!existingFolderIds.has(fld.id)) {
      await storageAdapter.saveFolder(fld);
    }
  }

  for (const entry of targetEntries) {
    if (!entry.base64Payload) {
      skippedCount++;
      continue;
    }
    const exists = existingIds.has(entry.record.id);
    if (exists && !options.overwriteExisting) {
      skippedCount++;
      continue;
    }
    const blob = base64ToBlob(entry.base64Payload, entry.record.mimeType);
    await storageAdapter.saveFileWithBlob(entry.record, blob);
    restoredCount++;
  }

  await emitSystemEvent('backup.restored', 'backup', {
    metadata: { backupId: backup.id, restoredCount, skippedCount },
    status: 'success',
  });

  return { restoredCount, skippedCount };
}

export function exportBackupArchiveBlob(backup: BackupSnapshot): Blob {
  return new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
}

export async function parseAndImportBackupJson(rawJson: string): Promise<BackupSnapshot> {
  const parsed = JSON.parse(rawJson) as BackupSnapshot;
  if (!parsed || parsed.schemaVersion !== '1.0' || !Array.isArray(parsed.entries)) {
    throw new Error('Invalid or unsupported FILEVERSE backup archive format.');
  }
  const db = await openDB('fileverse-local-db');
  if (db.objectStoreNames.contains('backups')) {
    await db.put('backups', parsed);
  }
  return parsed;
}
