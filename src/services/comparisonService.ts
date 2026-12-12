import { PageText } from '../types/fileverse';
import { getExtension } from '../utils/format';
import { normalizePages } from './aiService';
import { extractPdfText } from './pdfService';

export const SUPPORTED_COMPARE_EXTENSIONS = new Set(['pdf', 'txt', 'md', 'csv']);

export interface DiffLineItem {
  text: string;
  page?: number;
}

export interface WordDiffToken {
  type: 'equal' | 'added' | 'removed';
  value: string;
}

export interface ModifiedParagraph {
  before: string;
  after: string;
  pageA?: number;
  pageB?: number;
  similarity: number;
  wordDiff: WordDiffToken[];
}

export interface ChangedValueItem {
  value: string;
  kind: 'date' | 'currency' | 'percentage' | 'number';
  side: 'removed-from-a' | 'added-in-b';
  page?: number;
}

export interface ComparisonDocumentInput {
  name: string;
  extension: string;
  text: string;
  pages?: PageText[];
  isLikelyScanned?: boolean;
}

export interface DocumentComparisonResult {
  docAName: string;
  docBName: string;
  similarityPercentage: number;
  addedBlocks: DiffLineItem[];
  removedBlocks: DiffLineItem[];
  modifiedParagraphs: ModifiedParagraph[];
  unchangedBlocks: DiffLineItem[];
  changedDatesAndNumbers: ChangedValueItem[];
  summaryOfDifferences: string[];
  sideBySideRows: Array<{
    type: 'equal' | 'added' | 'removed' | 'modified';
    left?: DiffLineItem;
    right?: DiffLineItem;
    wordDiff?: WordDiffToken[];
  }>;
  warnings: string[];
  comparedAt: number;
}

export async function extractCompareInputFromFile(file: File): Promise<ComparisonDocumentInput> {
  const ext = getExtension(file.name);
  if (!SUPPORTED_COMPARE_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file format ".${ext}". DocuCompare supports PDF, TXT, MD, and CSV.`);
  }

  if (ext === 'pdf' || file.type === 'application/pdf') {
    const pdfRes = await extractPdfText(file);
    return {
      name: file.name,
      extension: ext,
      text: pdfRes.text,
      pages: pdfRes.pages,
      isLikelyScanned: pdfRes.isLikelyScanned,
    };
  }

  const text = await file.text();
  return {
    name: file.name,
    extension: ext,
    text,
    pages: normalizePages(text),
    isLikelyScanned: false,
  };
}

function normalizeForEquality(s: string): string {
  return s
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toComparisonLines(input: ComparisonDocumentInput): DiffLineItem[] {
  const pages = input.pages && input.pages.length > 0 ? input.pages : normalizePages(input.text);
  const items: DiffLineItem[] = [];
  const isCsv = input.extension.toLowerCase() === 'csv';

  for (const p of pages) {
    const cleanedPage = p.text
      .replace(/\r\n/g, '\n')
      .replace(/([a-zA-Z])-\n([a-zA-Z])/g, '$1$2');

    if (isCsv) {
      const rows = cleanedPage
        .split(/\n+/)
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter((l) => l.length > 0 && !/^\[Page\s+\d+\]$/i.test(l));
      for (const row of rows) items.push({ text: row, page: p.pageNumber });
      continue;
    }

    // Split into paragraphs by blank lines, keeping bullet/numbered items separate
    const paragraphs = cleanedPage.split(/\n{2,}/);
    for (const para of paragraphs) {
      const lines = para
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !/^\[Page\s+\d+\]$/i.test(l));
      if (lines.length === 0) continue;

      let proseBuf: string[] = [];
      const flushProse = () => {
        if (proseBuf.length === 0) return;
        const joined = proseBuf.join(' ').replace(/\s+/g, ' ').trim();
        const sentences = joined.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).filter(Boolean);
        for (const s of sentences) {
          items.push({ text: s.trim(), page: p.pageNumber });
        }
        proseBuf = [];
      };

      for (const line of lines) {
        if (/^[-•*]\s+/.test(line) || /^\d+[.)]\s+/.test(line) || /^#{1,4}\s+/.test(line)) {
          flushProse();
          items.push({ text: line, page: p.pageNumber });
        } else {
          proseBuf.push(line);
        }
      }
      flushProse();
    }
  }

  return items;
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s.%$-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

function computeWordDiff(before: string, after: string): WordDiffToken[] {
  const wordsA = before.split(/\s+/).filter(Boolean);
  const wordsB = after.split(/\s+/).filter(Boolean);
  const m = wordsA.length;
  const n = wordsB.length;

  // Guard against huge single-line word arrays
  if (m * n > 25000) {
    return [
      { type: 'removed', value: before },
      { type: 'added', value: after },
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (wordsA[i] === wordsB[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: WordDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (wordsA[i] === wordsB[j]) {
      tokens.push({ type: 'equal', value: wordsA[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ type: 'removed', value: wordsA[i] });
      i++;
    } else {
      tokens.push({ type: 'added', value: wordsB[j] });
      j++;
    }
  }
  while (i < m) tokens.push({ type: 'removed', value: wordsA[i++] });
  while (j < n) tokens.push({ type: 'added', value: wordsB[j++] });
  return tokens;
}

function extractTypedValues(
  lines: DiffLineItem[]
): Array<{ value: string; kind: ChangedValueItem['kind']; page?: number }> {
  const found: Array<{ value: string; kind: ChangedValueItem['kind']; page?: number }> = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const dates =
      line.text.match(
        /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
      ) || [];
    for (const d of dates) {
      const key = `date:${d}`;
      if (!seen.has(key)) {
        seen.add(key);
        found.push({ value: d, kind: 'date', page: line.page });
      }
    }

    const currencies = line.text.match(/[$€£₹]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:million|billion|thousand))?/gi) || [];
    for (const c of currencies) {
      const key = `cur:${c}`;
      if (!seen.has(key)) {
        seen.add(key);
        found.push({ value: c, kind: 'currency', page: line.page });
      }
    }

    const pcts = line.text.match(/\b\d+(?:\.\d+)?%/g) || [];
    for (const p of pcts) {
      const key = `pct:${p}`;
      if (!seen.has(key)) {
        seen.add(key);
        found.push({ value: p, kind: 'percentage', page: line.page });
      }
    }

    const quantities =
      line.text.match(/\b\d[\d,]*(?:\.\d+)?\s*(?:days?|months?|years?|hours?|minutes?|users?|pages?|ms|GB|MB|TB|KB)\b/gi) || [];
    for (const q of quantities) {
      const key = `num:${q.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        found.push({ value: q, kind: 'number', page: line.page });
      }
    }
  }
  return found;
}

export function compareDocuments(
  docA: ComparisonDocumentInput,
  docB: ComparisonDocumentInput
): DocumentComparisonResult {
  const warnings: string[] = [];

  if (!SUPPORTED_COMPARE_EXTENSIONS.has(docA.extension.toLowerCase())) {
    warnings.push(`"${docA.name}" has unsupported format .${docA.extension}.`);
  }
  if (!SUPPORTED_COMPARE_EXTENSIONS.has(docB.extension.toLowerCase())) {
    warnings.push(`"${docB.name}" has unsupported format .${docB.extension}.`);
  }
  if (docA.isLikelyScanned || !docA.text.trim()) {
    warnings.push(`"${docA.name}" appears empty or scanned (no selectable text extracted).`);
  }
  if (docB.isLikelyScanned || !docB.text.trim()) {
    warnings.push(`"${docB.name}" appears empty or scanned (no selectable text extracted).`);
  }

  const linesA = toComparisonLines(docA);
  const linesB = toComparisonLines(docB);

  // Cap LCS matrix for ultra-large files by falling back to hash-bucketed comparison if > 1200 lines
  const m = linesA.length;
  const n = linesB.length;

  type RawOp = { type: 'equal' | 'removed' | 'added'; left?: DiffLineItem; right?: DiffLineItem };
  const rawOps: RawOp[] = [];

  if (m * n <= 1_440_000) {
    const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (normalizeForEquality(linesA[i].text) === normalizeForEquality(linesB[j].text)) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (normalizeForEquality(linesA[i].text) === normalizeForEquality(linesB[j].text)) {
        rawOps.push({ type: 'equal', left: linesA[i], right: linesB[j] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        rawOps.push({ type: 'removed', left: linesA[i] });
        i++;
      } else {
        rawOps.push({ type: 'added', right: linesB[j] });
        j++;
      }
    }
    while (i < m) rawOps.push({ type: 'removed', left: linesA[i++] });
    while (j < n) rawOps.push({ type: 'added', right: linesB[j++] });
  } else {
    // Fast set-based diff for huge documents (>1200 lines each)
    const setB = new Set(linesB.map((l) => l.text));
    const setA = new Set(linesA.map((l) => l.text));
    for (const l of linesA) {
      if (setB.has(l.text)) rawOps.push({ type: 'equal', left: l, right: l });
      else rawOps.push({ type: 'removed', left: l });
    }
    for (const r of linesB) {
      if (!setA.has(r.text)) rawOps.push({ type: 'added', right: r });
    }
  }

  // Pair adjacent removed + added blocks into modified paragraphs when textually similar
  const addedBlocks: DiffLineItem[] = [];
  const removedBlocks: DiffLineItem[] = [];
  const modifiedParagraphs: ModifiedParagraph[] = [];
  const unchangedBlocks: DiffLineItem[] = [];
  const sideBySideRows: DocumentComparisonResult['sideBySideRows'] = [];

  let idx = 0;
  while (idx < rawOps.length) {
    const op = rawOps[idx];
    if (op.type === 'equal' && op.left) {
      unchangedBlocks.push(op.left);
      sideBySideRows.push({ type: 'equal', left: op.left, right: op.right });
      idx++;
      continue;
    }

    // Collect contiguous removed & added run
    const remRun: DiffLineItem[] = [];
    const addRun: DiffLineItem[] = [];
    while (idx < rawOps.length && rawOps[idx].type !== 'equal') {
      if (rawOps[idx].type === 'removed' && rawOps[idx].left) remRun.push(rawOps[idx].left!);
      if (rawOps[idx].type === 'added' && rawOps[idx].right) addRun.push(rawOps[idx].right!);
      idx++;
    }

    const pairCount = Math.min(remRun.length, addRun.length);
    for (let k = 0; k < pairCount; k++) {
      const leftItem = remRun[k];
      const rightItem = addRun[k];
      const sim = jaccard(tokenSet(leftItem.text), tokenSet(rightItem.text));
      if (sim >= 0.3) {
        const wordDiff = computeWordDiff(leftItem.text, rightItem.text);
        modifiedParagraphs.push({
          before: leftItem.text,
          after: rightItem.text,
          pageA: leftItem.page,
          pageB: rightItem.page,
          similarity: Math.round(sim * 100),
          wordDiff,
        });
        sideBySideRows.push({ type: 'modified', left: leftItem, right: rightItem, wordDiff });
      } else {
        removedBlocks.push(leftItem);
        addedBlocks.push(rightItem);
        sideBySideRows.push({ type: 'removed', left: leftItem });
        sideBySideRows.push({ type: 'added', right: rightItem });
      }
    }
    for (let k = pairCount; k < remRun.length; k++) {
      removedBlocks.push(remRun[k]);
      sideBySideRows.push({ type: 'removed', left: remRun[k] });
    }
    for (let k = pairCount; k < addRun.length; k++) {
      addedBlocks.push(addRun[k]);
      sideBySideRows.push({ type: 'added', right: addRun[k] });
    }
  }

  // Changed dates & numbers
  const valsA = extractTypedValues(linesA);
  const valsB = extractTypedValues(linesB);
  const setValsA = new Set(valsA.map((v) => `${v.kind}:${v.value}`));
  const setValsB = new Set(valsB.map((v) => `${v.kind}:${v.value}`));

  const changedDatesAndNumbers: ChangedValueItem[] = [
    ...valsA
      .filter((v) => !setValsB.has(`${v.kind}:${v.value}`))
      .map((v) => ({ value: v.value, kind: v.kind, side: 'removed-from-a' as const, page: v.page })),
    ...valsB
      .filter((v) => !setValsA.has(`${v.kind}:${v.value}`))
      .map((v) => ({ value: v.value, kind: v.kind, side: 'added-in-b' as const, page: v.page })),
  ];

  // Honest textual similarity percentage
  const docTokensA = tokenSet(linesA.map((l) => l.text).join(' '));
  const docTokensB = tokenSet(linesB.map((l) => l.text).join(' '));
  const tokenSim = jaccard(docTokensA, docTokensB);
  const totalLines = Math.max(1, linesA.length + linesB.length);
  const lineSim = (2 * unchangedBlocks.length) / totalLines;
  const similarityPercentage =
    linesA.length === 0 && linesB.length === 0
      ? 0
      : Math.round((tokenSim * 0.55 + lineSim * 0.45) * 100);

  const summaryOfDifferences: string[] = [
    `Textual similarity: ${similarityPercentage}% (${unchangedBlocks.length} unchanged block(s), ${modifiedParagraphs.length} modified paragraph(s), ${addedBlocks.length} addition(s), ${removedBlocks.length} deletion(s)).`,
  ];
  if (changedDatesAndNumbers.length > 0) {
    summaryOfDifferences.push(
      `${changedDatesAndNumbers.length} date, currency, or percentage value(s) differ between "${docA.name}" and "${docB.name}".`
    );
  }
  if (addedBlocks.length > 0) {
    summaryOfDifferences.push(`Top addition in "${docB.name}": "${addedBlocks[0].text.slice(0, 120)}${addedBlocks[0].text.length > 120 ? '…' : ''}"`);
  }
  if (removedBlocks.length > 0) {
    summaryOfDifferences.push(`Top removal from "${docA.name}": "${removedBlocks[0].text.slice(0, 120)}${removedBlocks[0].text.length > 120 ? '…' : ''}"`);
  }

  return {
    docAName: docA.name,
    docBName: docB.name,
    similarityPercentage,
    addedBlocks,
    removedBlocks,
    modifiedParagraphs,
    unchangedBlocks,
    changedDatesAndNumbers,
    summaryOfDifferences,
    sideBySideRows,
    warnings,
    comparedAt: Date.now(),
  };
}

export function formatComparisonReportTxt(res: DocumentComparisonResult): string {
  const lines: string[] = [
    'FILEVERSE DocuCompare — Textual Comparison Report',
    `Document A (Baseline): ${res.docAName}`,
    `Document B (Compared): ${res.docBName}`,
    `Textual Similarity: ${res.similarityPercentage}%`,
    `Generated: ${new Date(res.comparedAt).toLocaleString()}`,
    '',
    '=== SUMMARY OF DIFFERENCES ===',
    ...res.summaryOfDifferences.map((s) => `- ${s}`),
  ];

  if (res.changedDatesAndNumbers.length > 0) {
    lines.push('', '=== CHANGED DATES & NUMBERS ===');
    res.changedDatesAndNumbers.forEach((c) => {
      const ref = c.page ? ` (p. ${c.page})` : '';
      const tag = c.side === 'removed-from-a' ? 'Only in A' : 'Only in B';
      lines.push(`- [${tag}] (${c.kind}) ${c.value}${ref}`);
    });
  }

  if (res.modifiedParagraphs.length > 0) {
    lines.push('', '=== MODIFIED PARAGRAPHS ===');
    res.modifiedParagraphs.forEach((m, idx) => {
      lines.push(
        `[${idx + 1}] (${m.similarity}% match)`,
        `  A${m.pageA ? ` (p. ${m.pageA})` : ''}: ${m.before}`,
        `  B${m.pageB ? ` (p. ${m.pageB})` : ''}: ${m.after}`
      );
    });
  }

  if (res.addedBlocks.length > 0) {
    lines.push('', '=== ADDED TEXT (IN B) ===');
    res.addedBlocks.forEach((a) => lines.push(`+ ${a.text}${a.page ? ` (p. ${a.page})` : ''}`));
  }

  if (res.removedBlocks.length > 0) {
    lines.push('', '=== REMOVED TEXT (FROM A) ===');
    res.removedBlocks.forEach((r) => lines.push(`- ${r.text}${r.page ? ` (p. ${r.page})` : ''}`));
  }

  return lines.join('\n');
}
