import { FileCategory, FileRecord } from '../types/fileverse';

export interface SearchFilters {
  query: string;
  extension?: string;
  category?: FileCategory | 'All';
  minSizeKB?: number;
  maxSizeKB?: number;
  dateRange?: 'all' | '7d' | '30d' | '90d' | '1y';
}

export interface SearchResultItem {
  file: FileRecord;
  score: number;
  matchedFields: string[];
}

export interface SearchProvider {
  name: string;
  search(files: FileRecord[], filters: SearchFilters): SearchResultItem[];
}

interface ParsedNLIntent {
  keywords: string[];
  extension?: string;
  category?: FileCategory;
  sortBySizeDesc?: boolean;
  dateDays?: number;
}

/**
 * Parses natural-language queries such as:
 * - "Find my largest PDF files"
 * - "Show my academic certificates"
 * - "Find screenshots containing the word error"
 * - "Show documents modified last month"
 */
export function parseNaturalLanguageQuery(rawQuery: string): ParsedNLIntent {
  const q = rawQuery.toLowerCase().trim();
  const intent: ParsedNLIntent = { keywords: [] };

  if (!q) return intent;

  if (q.includes('largest') || q.includes('biggest') || q.includes('large')) {
    intent.sortBySizeDesc = true;
  }

  if (q.includes('last month') || q.includes('past month') || q.includes('30 days')) {
    intent.dateDays = 35;
  } else if (q.includes('last week') || q.includes('this week') || q.includes('7 days')) {
    intent.dateDays = 7;
  }

  const knownExts = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'md', 'txt', 'csv', 'zip', 'json'];
  for (const ext of knownExts) {
    if (new RegExp(`\\b${ext}s?\\b`, 'i').test(q)) {
      intent.extension = ext;
      break;
    }
  }

  if (q.includes('screenshot') || q.includes('image') || q.includes('photo') || q.includes('picture')) {
    intent.category = 'Image';
  } else if (q.includes('document') || q.includes('certificate') || q.includes('resume') || q.includes('invoice')) {
    intent.category = 'Document';
  } else if (q.includes('spreadsheet') || q.includes('csv')) {
    intent.category = 'Spreadsheet';
  }

  const stopWords = new Set([
    'find', 'show', 'my', 'me', 'the', 'all', 'files', 'file', 'with', 'containing',
    'word', 'named', 'modified', 'last', 'month', 'week', 'largest', 'biggest', 'large',
    'documents', 'document', 'screenshots', 'screenshot', 'images', 'image', 'pdf', 'pdfs',
    'from', 'that', 'have', 'in', 'on', 'for', 'to', 'a', 'an', 'of',
  ]);

  const tokens = q
    .replace(/[^a-z0-9\s._-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !stopWords.has(t));

  intent.keywords = tokens;
  return intent;
}

/**
 * Rule-based + Natural Language SearchProvider.
 * Designed behind SearchProvider interface so vector/embedding semantic search can be added later.
 */
export class RuleBasedSearchProvider implements SearchProvider {
  name = 'Findly Hybrid Rule & NL Engine';

  search(files: FileRecord[], filters: SearchFilters): SearchResultItem[] {
    const nl = parseNaturalLanguageQuery(filters.query);
    const now = Date.now();
    const dayMs = 86400000;

    const effectiveExt = filters.extension?.trim().toLowerCase() || nl.extension;
    const effectiveCategory =
      filters.category && filters.category !== 'All' ? filters.category : nl.category;

    let minDateMs = 0;
    if (filters.dateRange === '7d') minDateMs = now - 7 * dayMs;
    else if (filters.dateRange === '30d') minDateMs = now - 30 * dayMs;
    else if (filters.dateRange === '90d') minDateMs = now - 90 * dayMs;
    else if (filters.dateRange === '1y') minDateMs = now - 365 * dayMs;
    else if (nl.dateDays) minDateMs = now - nl.dateDays * dayMs;

    const results: SearchResultItem[] = [];

    for (const file of files) {
      if (effectiveExt && file.extension.toLowerCase() !== effectiveExt) continue;
      if (effectiveCategory && file.category !== effectiveCategory) continue;
      if (filters.minSizeKB && file.size < filters.minSizeKB * 1024) continue;
      if (filters.maxSizeKB && file.size > filters.maxSizeKB * 1024) continue;
      if (minDateMs && file.lastModified < minDateMs) continue;

      const matchedFields: string[] = [];
      let score = 0;

      if (nl.keywords.length === 0) {
        score = 1;
        if (effectiveExt) matchedFields.push('extension');
        if (effectiveCategory) matchedFields.push('category');
        if (minDateMs) matchedFields.push('date');
      } else {
        const nameLower = file.name.toLowerCase();
        const tagsLower = file.tags.join(' ').toLowerCase();
        const catLower = `${file.category} ${file.aiCategory || ''} ${file.vault?.category || ''}`.toLowerCase();
        const textLower = (file.extractedText || '').toLowerCase();
        const ocrLower = (file.ocrText || '').toLowerCase();
        const summaryLower = (file.summary || '').toLowerCase();

        for (const kw of nl.keywords) {
          if (nameLower.includes(kw)) {
            score += 5;
            if (!matchedFields.includes('filename')) matchedFields.push('filename');
          }
          if (tagsLower.includes(kw)) {
            score += 4;
            if (!matchedFields.includes('tags')) matchedFields.push('tags');
          }
          if (catLower.includes(kw)) {
            score += 3;
            if (!matchedFields.includes('category')) matchedFields.push('category');
          }
          if (ocrLower.includes(kw)) {
            score += 4;
            if (!matchedFields.includes('OCR text')) matchedFields.push('OCR text');
          }
          if (textLower.includes(kw) || summaryLower.includes(kw)) {
            score += 3;
            if (!matchedFields.includes('document text')) matchedFields.push('document text');
          }
        }
      }

      if (score > 0) {
        results.push({ file, score, matchedFields });
      }
    }

    if (nl.sortBySizeDesc) {
      results.sort((a, b) => b.file.size - a.file.size);
    } else {
      results.sort((a, b) => b.score - a.score || b.file.lastModified - a.file.lastModified);
    }

    return results;
  }
}

export const findlySearch = new RuleBasedSearchProvider();
