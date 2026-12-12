import { FileRecord, FileVersion, StoredFileVersion } from '../types/fileverse';
import { createId, getExtension } from '../utils/format';
import { computeSHA256 } from '../utils/hash';
import {
  compareDocuments,
  DocumentComparisonResult,
  SUPPORTED_COMPARE_EXTENSIONS,
} from './comparisonService';
import { extractPdfText } from './pdfService';
import { storageAdapter } from './storageAdapter';

export interface VersionStorageSummary {
  totalVersions: number;
  totalBytes: number;
}

export interface VersionComparisonOutput {
  versionA: StoredFileVersion;
  versionB: StoredFileVersion;
  sizeDeltaBytes: number;
  identicalBinary: boolean;
  textDiff?: DocumentComparisonResult;
}

async function resolveFileBlob(file: FileRecord): Promise<Blob> {
  const existing = await storageAdapter.getFileBlob(file.id);
  if (existing) return existing;

  // Fallback for metadata-only / demo records
  const textContent =
    file.extractedText ||
    file.summary ||
    `FILEVERSE Snapshot Record\nName: ${file.name}\nCategory: ${file.category}\nSize: ${file.size}`;
  return new Blob([textContent], { type: file.mimeType || 'text/plain;charset=utf-8' });
}

export async function saveVersionSnapshot(
  file: FileRecord,
  note: string,
  customBlob?: Blob
): Promise<{ version: StoredFileVersion; updatedFile: FileRecord }> {
  const existing = await storageAdapter.listFileVersions(file.id);
  const maxStored = existing.reduce((max, v) => Math.max(max, v.versionNumber), 0);
  const maxMeta = (file.versions || []).reduce((max, v) => Math.max(max, v.version), 0);
  const nextVersionNumber = Math.max(maxStored, maxMeta) + 1;

  const blob = customBlob || (await resolveFileBlob(file));
  const hash = await computeSHA256(blob);
  const now = Date.now();

  const storedVersion: StoredFileVersion = {
    id: createId('ver'),
    fileId: file.id,
    fileName: file.name,
    versionNumber: nextVersionNumber,
    timestamp: now,
    size: blob.size,
    mimeType: blob.type || file.mimeType || 'application/octet-stream',
    hash,
    note: note.trim() || `Manual snapshot v${nextVersionNumber}`,
  };

  await storageAdapter.saveFileVersionWithBlob(storedVersion, blob);

  const metaEntry: FileVersion = {
    version: nextVersionNumber,
    timestamp: now,
    size: blob.size,
    author: 'You (Local)',
    note: storedVersion.note,
  };

  const updatedFile: FileRecord = {
    ...file,
    versions: [...(file.versions || []), metaEntry],
  };

  return { version: storedVersion, updatedFile };
}

export async function restoreFileVersion(
  file: FileRecord,
  targetVersion: StoredFileVersion
): Promise<{ restoredVersion: StoredFileVersion; updatedFile: FileRecord }> {
  const targetBlob = await storageAdapter.getVersionBlob(targetVersion.id);
  if (!targetBlob) {
    throw new Error(`Binary snapshot for v${targetVersion.versionNumber} was not found in IndexedDB.`);
  }

  // 1. Preserve current state as a snapshot BEFORE restoring
  const { updatedFile: afterPreSnapshot } = await saveVersionSnapshot(
    file,
    `Auto-snapshot before restoring v${targetVersion.versionNumber}`
  );

  // 2. Create a new restored version from targetBlob
  const versionsAfterPre = await storageAdapter.listFileVersions(file.id);
  const nextVerNum =
    versionsAfterPre.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
  const restoredHash = await computeSHA256(targetBlob);
  const now = Date.now();

  const restoredVersion: StoredFileVersion = {
    id: createId('ver'),
    fileId: file.id,
    fileName: file.name,
    versionNumber: nextVerNum,
    timestamp: now,
    size: targetBlob.size,
    mimeType: targetVersion.mimeType || file.mimeType,
    hash: restoredHash,
    note: `Restored from v${targetVersion.versionNumber}`,
    restoredFromVersion: targetVersion.versionNumber,
  };

  await storageAdapter.saveFileVersionWithBlob(restoredVersion, targetBlob);
  await storageAdapter.saveFileBlob(file.id, targetBlob);

  const restoredMeta: FileVersion = {
    version: nextVerNum,
    timestamp: now,
    size: targetBlob.size,
    author: 'You (Restored)',
    note: restoredVersion.note,
  };

  const updatedFile: FileRecord = {
    ...afterPreSnapshot,
    size: targetBlob.size,
    hash: restoredHash,
    lastModified: now,
    versions: [...(afterPreSnapshot.versions || []), restoredMeta],
  };

  return { restoredVersion, updatedFile };
}

export async function compareStoredVersions(
  vA: StoredFileVersion,
  vB: StoredFileVersion
): Promise<VersionComparisonOutput> {
  const blobA = await storageAdapter.getVersionBlob(vA.id);
  const blobB = await storageAdapter.getVersionBlob(vB.id);

  const identicalBinary = Boolean(vA.hash && vB.hash && vA.hash === vB.hash);
  const sizeDeltaBytes = vB.size - vA.size;

  const ext = getExtension(vA.fileName);
  let textDiff: DocumentComparisonResult | undefined;

  if (blobA && blobB && SUPPORTED_COMPARE_EXTENSIONS.has(ext)) {
    try {
      if (ext === 'pdf') {
        const [resA, resB] = await Promise.all([extractPdfText(blobA), extractPdfText(blobB)]);
        textDiff = compareDocuments(
          { name: `${vA.fileName} (v${vA.versionNumber})`, extension: 'pdf', text: resA.text, pages: resA.pages },
          { name: `${vB.fileName} (v${vB.versionNumber})`, extension: 'pdf', text: resB.text, pages: resB.pages }
        );
      } else {
        const [txtA, txtB] = await Promise.all([blobA.text(), blobB.text()]);
        textDiff = compareDocuments(
          { name: `${vA.fileName} (v${vA.versionNumber})`, extension: ext, text: txtA },
          { name: `${vB.fileName} (v${vB.versionNumber})`, extension: ext, text: txtB }
        );
      }
    } catch {
      // Non-fatal: binary comparison still returned
    }
  }

  return {
    versionA: vA,
    versionB: vB,
    sizeDeltaBytes,
    identicalBinary,
    textDiff,
  };
}

export function calculateVersionStorageUsage(versions: StoredFileVersion[]): VersionStorageSummary {
  return {
    totalVersions: versions.length,
    totalBytes: versions.reduce((sum, v) => sum + v.size, 0),
  };
}
