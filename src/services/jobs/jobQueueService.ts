import { openDB } from 'idb';
import { FileRecord } from '../../types/fileverse';
import { createId } from '../../utils/format';
import { computeSHA256 } from '../../utils/hash';
import { analyzeDocument } from '../aiService';
import { runImageOCR } from '../imageService';
import { extractPdfText } from '../pdfService';
import { storageAdapter } from '../storageAdapter';
import { emitSystemEvent } from '../events/eventBus';

export type JobPriority = 'high' | 'normal' | 'low';
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface PipelineJob {
  id: string;
  fileId: string;
  fileName: string;
  priority: JobPriority;
  status: JobStatus;
  progress: number;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  durationMs?: number;
  logs: string[];
  error?: string;
}

const PRIORITY_WEIGHT: Record<JobPriority, number> = { high: 3, normal: 2, low: 1 };

export function sortJobQueue(jobs: PipelineJob[]): PipelineJob[] {
  return [...jobs].sort(
    (a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] || a.createdAt - b.createdAt
  );
}

export async function savePipelineJob(job: PipelineJob): Promise<void> {
  try {
    const db = await openDB('fileverse-local-db');
    if (db.objectStoreNames.contains('job_queue')) {
      await db.put('job_queue', job);
    }
  } catch {
    // ignore in non-browser tests
  }
}

export async function listPipelineJobs(): Promise<PipelineJob[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('job_queue')) return [];
    const all = (await db.getAll('job_queue')) as PipelineJob[];
    return all.sort((a, b) => b.createdAt - a.createdAt).slice(0, 80);
  } catch {
    return [];
  }
}

export async function runPipelineForFile(
  job: PipelineJob,
  file: FileRecord,
  isCancelled: () => boolean,
  onProgress: (updated: PipelineJob) => void
): Promise<{ job: PipelineJob; updatedFile?: FileRecord }> {
  const current: PipelineJob = {
    ...job,
    status: 'running',
    startedAt: Date.now(),
    progress: 10,
    logs: [...job.logs, `Started pipeline for ${file.name}`],
  };
  onProgress(current);

  try {
    if (isCancelled()) throw new Error('Cancelled by user');

    const blob = await storageAdapter.getFileBlob(file.id);
    let nextFile = { ...file };

    // Step 1: SHA-256 Hash
    if (blob) {
      nextFile.hash = await computeSHA256(blob);
      current.logs.push(`SHA-256 verified (${nextFile.hash.slice(0, 12)}…)`);
    } else {
      current.logs.push('Metadata-only record (skipped binary hash)');
    }
    current.progress = 35;
    onProgress({ ...current });

    if (isCancelled()) throw new Error('Cancelled by user');

    // Step 2: Text Extraction / OCR
    if (file.extension.toLowerCase() === 'pdf' && blob) {
      const pdfRes = await extractPdfText(blob);
      nextFile.extractedText = pdfRes.text;
      nextFile.pageCount = pdfRes.pageCount;
      nextFile.pageTexts = pdfRes.pages;
      current.logs.push(`Extracted ${pdfRes.pageCount} PDF page(s)`);
    } else if (file.category === 'Image' && blob && typeof document !== 'undefined') {
      const ocr = await runImageOCR(blob);
      nextFile.ocrText = ocr;
      current.logs.push(`OCR extracted ${ocr.length} char(s)`);
    }
    current.progress = 70;
    onProgress({ ...current });

    if (isCancelled()) throw new Error('Cancelled by user');

    // Step 3: DocuMind Classification & Summary
    if (nextFile.extractedText) {
      const analysis = await analyzeDocument(nextFile.name, nextFile.extractedText, undefined, {
        pages: nextFile.pageTexts,
        length: 'medium',
      });
      nextFile.aiCategory = analysis.aiCategory;
      nextFile.suggestedFolder = analysis.suggestedFolder;
      nextFile.summary = analysis.summary;
      nextFile.structuredSummary = analysis.structuredSummary;
      nextFile.keyEntities = analysis.keyEntities;
      current.logs.push(`Classified as "${analysis.aiCategory}"`);
    }

    current.status = 'completed';
    current.progress = 100;
    current.completedAt = Date.now();
    current.durationMs = current.completedAt - (current.startedAt || current.createdAt);
    current.logs.push(`Completed in ${current.durationMs}ms`);

    await savePipelineJob(current);
    await emitSystemEvent('pipeline.job.completed', 'pipeline', {
      fileId: file.id,
      metadata: { jobId: current.id, durationMs: current.durationMs },
      status: 'success',
    });

    onProgress({ ...current });
    return { job: current, updatedFile: nextFile };
  } catch (err) {
    const cancelled = isCancelled();
    current.status = cancelled ? 'cancelled' : 'failed';
    current.completedAt = Date.now();
    current.durationMs = current.completedAt - (current.startedAt || current.createdAt);
    current.error = err instanceof Error ? err.message : 'Pipeline error';
    current.logs.push(`${cancelled ? 'Cancelled' : 'Failed'}: ${current.error}`);

    await savePipelineJob(current);
    await emitSystemEvent('pipeline.job.failed', 'pipeline', {
      fileId: file.id,
      metadata: { jobId: current.id, error: current.error },
      status: 'failed',
    });

    onProgress({ ...current });
    return { job: current };
  }
}

export function createPipelineJob(file: FileRecord, priority: JobPriority = 'normal'): PipelineJob {
  return {
    id: createId('job'),
    fileId: file.id,
    fileName: file.name,
    priority,
    status: 'queued',
    progress: 0,
    createdAt: Date.now(),
    logs: [`Queued (${priority} priority)`],
  };
}
