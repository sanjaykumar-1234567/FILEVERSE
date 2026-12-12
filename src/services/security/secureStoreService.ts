import { FileRecord } from '../../types/fileverse';
import { computeSHA256 } from '../../utils/hash';
import { emitSystemEvent } from '../events/eventBus';
import { storageAdapter } from '../storageAdapter';

export interface IntegrityCheckItem {
  fileId: string;
  fileName: string;
  status: 'verified' | 'hash-mismatch' | 'no-binary' | 'no-baseline-hash';
  expectedHash?: string;
  actualHash?: string;
  checkedAt: number;
}

export interface FileRiskIndicator {
  fileId: string;
  fileName: string;
  riskLevel: 'high' | 'medium' | 'low';
  reasons: string[];
}

export async function verifyLibraryIntegrity(files: FileRecord[]): Promise<IntegrityCheckItem[]> {
  const results: IntegrityCheckItem[] = [];

  for (const f of files) {
    const blob = await storageAdapter.getFileBlob(f.id);
    if (!blob) {
      results.push({
        fileId: f.id,
        fileName: f.name,
        status: 'no-binary',
        expectedHash: f.hash,
        checkedAt: Date.now(),
      });
      continue;
    }

    const actualHash = await computeSHA256(blob);
    if (!f.hash) {
      results.push({
        fileId: f.id,
        fileName: f.name,
        status: 'no-baseline-hash',
        actualHash,
        checkedAt: Date.now(),
      });
      continue;
    }

    results.push({
      fileId: f.id,
      fileName: f.name,
      status: actualHash === f.hash ? 'verified' : 'hash-mismatch',
      expectedHash: f.hash,
      actualHash,
      checkedAt: Date.now(),
    });
  }

  const mismatchCount = results.filter((r) => r.status === 'hash-mismatch').length;
  await emitSystemEvent('security.integrity_scan', 'securestore', {
    metadata: { totalChecked: results.length, mismatchCount },
    status: mismatchCount > 0 ? 'failed' : 'success',
  });

  return results;
}

export function evaluateFileRisks(files: FileRecord[]): FileRiskIndicator[] {
  const indicators: FileRiskIndicator[] = [];
  const SECRET_REGEX = /\b(?:sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[a-zA-Z0-9]{20,})\b/;
  const PII_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

  for (const f of files) {
    const reasons: string[] = [];
    const text = [f.extractedText, f.ocrText].filter(Boolean).join('\n');

    if (SECRET_REGEX.test(text)) {
      reasons.push('Contains pattern matching API key or secret token');
    }
    if (PII_REGEX.test(text) && !f.vault?.enabled) {
      reasons.push('Contains email/contact PII outside VaultX');
    }
    if (!f.hash && !f.isDemo) {
      reasons.push('Missing baseline SHA-256 hash');
    }

    if (reasons.length > 0) {
      indicators.push({
        fileId: f.id,
        fileName: f.name,
        riskLevel: SECRET_REGEX.test(text) ? 'high' : reasons.length > 1 ? 'medium' : 'low',
        reasons,
      });
    }
  }

  return indicators;
}
