import { AppSettings, FileRecord } from '../types/fileverse';
import { createId, getExtension, inferCategory } from '../utils/format';
import { computeSHA256 } from '../utils/hash';
import { analyzeDocument } from './aiService';
import { getImageDimensions } from './imageService';
import { extractPdfText } from './pdfService';
import { storageAdapter } from './storageAdapter';

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'ts', 'tsx', 'js', 'jsx', 'py', 'html', 'css', 'yaml', 'yml', 'sql', 'xml', 'log', 'rtf',
]);

export async function ingestBrowserFile(
  file: File,
  folderId: string | null,
  settings?: AppSettings
): Promise<FileRecord> {
  const id = createId('file');
  const ext = getExtension(file.name);
  const category = inferCategory(file.name, file.type);
  const hash = await computeSHA256(file);

  let extractedText: string | undefined;
  let pageCount: number | undefined;
  let pageTexts: FileRecord['pageTexts'];
  let width: number | undefined;
  let height: number | undefined;

  if (ext === 'pdf' || file.type === 'application/pdf') {
    try {
      const pdfRes = await extractPdfText(file);
      extractedText = pdfRes.text;
      pageCount = pdfRes.pageCount;
      pageTexts = pdfRes.pages;
    } catch {
      extractedText = '';
      pageCount = 0;
      pageTexts = [];
    }
  } else if (TEXT_EXTENSIONS.has(ext) || file.type.startsWith('text/')) {
    try {
      const raw = await file.text();
      extractedText = raw.slice(0, 500000);
    } catch {
      extractedText = '';
    }
  } else if (category === 'Image') {
    try {
      const dims = await getImageDimensions(file);
      width = dims.width;
      height = dims.height;
    } catch {
      // non-fatal
    }
  }

  let aiCategory: string | undefined;
  let suggestedFolder: string | undefined;
  let summary: string | undefined;
  let structuredSummary: FileRecord['structuredSummary'];
  let keyEntities: string[] | undefined;
  const tags: string[] = [ext || category.toLowerCase()];

  if (category === 'Document' || category === 'Spreadsheet') {
    const analysis = await analyzeDocument(file.name, extractedText || '', settings, {
      pages: pageTexts,
      length: 'medium',
    });
    aiCategory = analysis.aiCategory;
    suggestedFolder = analysis.suggestedFolder;
    summary = analysis.summary;
    structuredSummary = analysis.structuredSummary;
    keyEntities = analysis.keyEntities;
    for (const t of analysis.suggestedTags) {
      if (!tags.includes(t)) tags.push(t);
    }
  }

  const now = Date.now();
  const record: FileRecord = {
    id,
    name: file.name,
    extension: ext,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    lastModified: file.lastModified || now,
    createdAt: now,
    lastAccessedAt: now,
    folderId,
    category,
    tags,
    storageLocation: 'indexeddb',
    hash,
    syncStatus: storageAdapter.getCloudStatus().mode === 'supabase-configured' ? 'pending' : 'local-only',
    isDemo: false,
    extractedText,
    pageCount,
    pageTexts,
    summary,
    structuredSummary,
    aiCategory,
    suggestedFolder,
    keyEntities,
    width,
    height,
    versions: [
      {
        version: 1,
        timestamp: now,
        size: file.size,
        author: 'You (Local)',
        note: 'Initial upload',
      },
    ],
  };

  // Detach from any temporary File handle into a self-contained Blob so it survives browser restarts
  const detachedBlob = new Blob([await file.arrayBuffer()], {
    type: file.type || 'application/octet-stream',
  });
  await storageAdapter.saveFileWithBlob(record, detachedBlob);

  return record;
}

export async function downloadFileRecord(file: FileRecord): Promise<void> {
  const blob = await storageAdapter.getFileBlob(file.id);
  if (!blob && !file.isDemo) {
    throw new Error(`Binary data for "${file.name}" was not found in local IndexedDB storage.`);
  }

  let targetBlob = blob;
  if (!targetBlob) {
    // Demo files generate a transparent downloadable text/markdown summary
    const fallbackContent =
      file.extractedText ||
      `FILEVERSE Demo File Record\nName: ${file.name}\nCategory: ${file.category}\nSize: ${file.size} bytes\nSHA-256: ${file.hash || 'N/A'}\nSummary: ${file.summary || 'Sample demo metadata record.'}`;
    targetBlob = new Blob([fallbackContent], { type: 'text/plain;charset=utf-8' });
  }

  const url = URL.createObjectURL(targetBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = blob ? file.name : `${file.name}.info.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
