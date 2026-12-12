import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { PageText } from '../types/fileverse';

// Configure pdfjs worker using Vite's static asset URL resolution in browser environments
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
}

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  pages: PageText[];
  isLikelyScanned: boolean;
}

function runPdfWorker(
  payload:
    | { op: 'merge'; buffers: ArrayBuffer[] }
    | { op: 'split'; buffer: ArrayBuffer; pageIndices: number[] }
    | { op: 'optimize'; buffer: ArrayBuffer },
  transfer: Transferable[]
): Promise<{ buffer: ArrayBuffer; pageCount?: number }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/pdfWorker.ts', import.meta.url), { type: 'module' });
    const id = Math.random().toString(36).slice(2);
    worker.onmessage = (e: MessageEvent<{ id: string; ok: boolean; buffer?: ArrayBuffer; pageCount?: number; error?: string }>) => {
      if (e.data.id !== id) return;
      worker.terminate();
      if (e.data.ok && e.data.buffer) {
        resolve({ buffer: e.data.buffer, pageCount: e.data.pageCount });
      } else {
        reject(new Error(e.data.error || 'PDF processing failed in worker.'));
      }
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'PDF Worker error'));
    };
    worker.postMessage({ id, ...payload }, transfer);
  });
}

function reconstructPageText(items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>): string {
  // Sort items in reading order (top-to-bottom y descending within 4pt line bands, left-to-right x ascending)
  const positioned = items
    .map((item, idx) => ({
      str: typeof item.str === 'string' ? item.str : '',
      hasEOL: Boolean(item.hasEOL),
      x: Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform[4] : 0,
      y: Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform[5] : null,
      idx,
    }))
    .filter((i) => i.str.length > 0 || i.hasEOL);

  if (positioned.every((i) => i.y !== null)) {
    positioned.sort((a, b) => {
      const dy = (b.y as number) - (a.y as number);
      if (Math.abs(dy) > 4) return dy;
      return a.x - b.x || a.idx - b.idx;
    });
  }

  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const item of positioned) {
    const str = item.str;
    const y = item.y;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      if (Math.abs(y - lastY) > 16 && lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('');
      }
      currentLine = str;
    } else {
      if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
        currentLine += ' ';
      }
      currentLine += str;
    }

    if (item.hasEOL) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      currentLine = '';
    }

    if (y !== null) {
      lastY = y;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripRepeatingHeadersFooters(pages: PageText[]): PageText[] {
  if (pages.length < 3) return pages;

  const lineFreq = new Map<string, number>();
  for (const p of pages) {
    const lines = p.text.split('\n').map((l) => l.trim()).filter(Boolean);
    const candidates = new Set<string>();
    lines.slice(0, 2).forEach((l) => candidates.add(l));
    lines.slice(-2).forEach((l) => candidates.add(l));
    for (const c of candidates) {
      if (c.length <= 90) {
        lineFreq.set(c, (lineFreq.get(c) || 0) + 1);
      }
    }
  }

  const threshold = Math.max(3, Math.floor(pages.length * 0.4));
  const boilerplate = new Set(
    Array.from(lineFreq.entries())
      .filter(([, count]) => count >= threshold)
      .map(([line]) => line)
  );

  return pages.map((p) => {
    const filtered = p.text
      .split('\n')
      .filter((line) => {
        const t = line.trim();
        if (!t) return true;
        if (boilerplate.has(t)) return false;
        if (/^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(t)) return false;
        return true;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { pageNumber: p.pageNumber, text: filtered };
  });
}

/**
 * Extracts readable text and page count from ALL pages of a PDF Blob using pdfjs-dist.
 * Preserves page numbers, line breaks, and paragraph/section boundaries.
 */
export async function extractPdfText(
  blob: Blob,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<PdfExtractionResult> {
  if (blob.size === 0) {
    return { text: '', pageCount: 0, pages: [], isLikelyScanned: false };
  }

  const arrayBuffer = await blob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const pages: PageText[] = [];
  let totalChars = 0;

  try {
    for (let i = 1; i <= pageCount; i++) {
      try {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = reconstructPageText(
          content.items as Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>
        );
        pages.push({ pageNumber: i, text: pageText });
        if (pageText) {
          totalChars += pageText.replace(/\s+/g, '').length;
        }
      } catch {
        pages.push({ pageNumber: i, text: '' });
      }

      if (onProgress) {
        onProgress(i, pageCount);
      }

      // Yield to event loop periodically on very large PDFs so UI stays responsive
      if (i % 20 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  } finally {
    await pdf.destroy().catch(() => {});
  }

  const cleanedPages = stripRepeatingHeadersFooters(pages);
  const cleanedParts = cleanedPages
    .filter((p) => p.text.length > 0)
    .map((p) => `[Page ${p.pageNumber}]\n${p.text}`);
  const isLikelyScanned = pageCount > 0 && totalChars < Math.max(40, pageCount * 15);

  return {
    text: cleanedParts.join('\n\n'),
    pageCount,
    pages: cleanedPages,
    isLikelyScanned,
  };
}

/**
 * Merges multiple PDF blobs in a background Web Worker.
 */
export async function mergePdfs(blobs: Blob[]): Promise<Uint8Array> {
  if (blobs.length < 2) {
    throw new Error('Select at least 2 PDF files to merge.');
  }
  const buffers = await Promise.all(blobs.map((b) => b.arrayBuffer()));
  if (typeof Worker !== 'undefined') {
    const res = await runPdfWorker({ op: 'merge', buffers }, buffers);
    return new Uint8Array(res.buffer);
  }
  const mergedPdf = await PDFDocument.create();
  for (const bytes of buffers) {
    const srcDoc = await PDFDocument.load(bytes);
    const copiedPages = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
    copiedPages.forEach((page) => mergedPdf.addPage(page));
  }
  return mergedPdf.save({ useObjectStreams: true });
}

/**
 * Parses page range syntax like "1-3, 5" into 0-based page indices.
 */
export function parsePageRanges(rangeStr: string, totalPages: number): number[] {
  const indices = new Set<number>();
  const segments = rangeStr
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (seg.includes('-')) {
      const [startStr, endStr] = seg.split('-');
      const start = Math.max(1, parseInt(startStr, 10));
      const end = Math.min(totalPages, parseInt(endStr, 10));
      if (isNaN(start) || isNaN(end) || start > end) {
        throw new Error(`Invalid page range "${seg}". Total pages: ${totalPages}.`);
      }
      for (let p = start; p <= end; p++) indices.add(p - 1);
    } else {
      const pageNum = parseInt(seg, 10);
      if (isNaN(pageNum) || pageNum < 1 || pageNum > totalPages) {
        throw new Error(`Page "${seg}" is out of range (1-${totalPages}).`);
      }
      indices.add(pageNum - 1);
    }
  }

  if (indices.size === 0) {
    throw new Error('Enter at least one valid page or range (e.g. 1-2, 4).');
  }
  return Array.from(indices).sort((a, b) => a - b);
}

/**
 * Splits a PDF by extracting the specified 1-based page range string in a Web Worker.
 */
export async function splitPdf(blob: Blob, rangeStr: string): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const srcBytes = await blob.arrayBuffer();
  const srcDoc = await PDFDocument.load(srcBytes);
  const totalPages = srcDoc.getPageCount();
  const targetIndices = parsePageRanges(rangeStr, totalPages);

  if (typeof Worker !== 'undefined') {
    const res = await runPdfWorker({ op: 'split', buffer: srcBytes, pageIndices: targetIndices }, [srcBytes]);
    return { bytes: new Uint8Array(res.buffer), pageCount: targetIndices.length };
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, targetIndices);
  copied.forEach((p) => outDoc.addPage(p));
  const bytes = await outDoc.save({ useObjectStreams: true });
  return { bytes, pageCount: targetIndices.length };
}

/**
 * Optimizes a PDF in a Web Worker by stripping non-essential metadata and enabling object streams.
 */
export async function optimizePdf(blob: Blob): Promise<{ bytes: Uint8Array; originalSize: number; newSize: number }> {
  const srcBytes = await blob.arrayBuffer();
  if (typeof Worker !== 'undefined') {
    const res = await runPdfWorker({ op: 'optimize', buffer: srcBytes }, [srcBytes]);
    const bytes = new Uint8Array(res.buffer);
    return { bytes, originalSize: blob.size, newSize: bytes.byteLength };
  }

  const doc = await PDFDocument.load(srcBytes);
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setProducer('FILEVERSE FileForge');
  doc.setCreator('FILEVERSE');

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    originalSize: blob.size,
    newSize: bytes.byteLength,
  };
}
