import {
  AppSettings,
  PageText,
  ReferencedItem,
  SectionSummary,
  StructuredSummary,
  SummaryLength,
} from '../types/fileverse';
import {
  isActiveAIConfiguredAndConsented,
  loadAIState,
  runAIRequest,
} from './ai/aiProviderService';

export interface DocumentAnalysis {
  aiCategory: string;
  suggestedFolder: string;
  suggestedTags: string[];
  summary: string;
  keyEntities: string[];
  usedExternalAI: boolean;
  structuredSummary: StructuredSummary;
  externalAiError?: string;
}

export interface AnalyzeOptions {
  pages?: PageText[];
  length?: SummaryLength;
}

const CATEGORY_RULES: Array<{
  category: string;
  folder: string;
  keywords: string[];
  tags: string[];
}> = [
  {
    category: 'Resume / CV',
    folder: 'Career Documents',
    keywords: [
      'resume',
      'curriculum vitae',
      'experience',
      'education',
      'skills',
      'linkedin',
      'github',
      'b.tech',
      'bachelor',
      'software engineer',
    ],
    tags: ['resume', 'career', 'cv'],
  },
  {
    category: 'Academic Certificate',
    folder: 'Academic & Certificates',
    keywords: [
      'certificate',
      'certified',
      'university',
      'degree',
      'transcript',
      'gpa',
      'awarded to',
      'diploma',
      'coursework',
    ],
    tags: ['certificate', 'academic'],
  },
  {
    category: 'Financial / Invoice',
    folder: 'Financial Records',
    keywords: [
      'invoice',
      'receipt',
      'total due',
      'subtotal',
      'tax',
      'billing',
      'payment',
      'balance',
      'bank',
      'statement',
      'revenue',
      'quarter',
    ],
    tags: ['invoice', 'financial'],
  },
  {
    category: 'Identity Document',
    folder: 'VaultX / Identity',
    keywords: ['passport', 'driver license', 'national id', 'date of birth', 'citizenship', 'identification'],
    tags: ['identity', 'vault'],
  },
  {
    category: 'Technical Specification',
    folder: 'Engineering Specs',
    keywords: [
      'architecture',
      'api',
      'endpoint',
      'database',
      'schema',
      'typescript',
      'react',
      'system',
      'rfc',
      'deployment',
    ],
    tags: ['engineering', 'spec'],
  },
  {
    category: 'Legal / Contract',
    folder: 'Legal & Agreements',
    keywords: ['agreement', 'contract', 'terms', 'confidential', 'nda', 'party', 'liability', 'jurisdiction'],
    tags: ['legal', 'contract'],
  },
  {
    category: 'Research / Report',
    folder: 'Reports & Research',
    keywords: [
      'abstract',
      'methodology',
      'findings',
      'conclusion',
      'analysis',
      'hypothesis',
      'dataset',
      'results',
      'recommendations',
    ],
    tags: ['report', 'research'],
  },
];

const STOPWORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'also', 'am', 'an', 'and', 'any', 'are', 'as', 'at',
  'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during',
  'each', 'even', 'few', 'for', 'from', 'further',
  'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him', 'himself', 'his', 'how',
  'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself',
  'just', 'may', 'me', 'might', 'more', 'most', 'must', 'my', 'myself',
  'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out', 'over', 'own',
  'page', 'same', 'shall', 'she', 'should', 'so', 'some', 'such',
  'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too',
  'under', 'until', 'up', 'use', 'used', 'using',
  'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would',
  'you', 'your', 'yours', 'yourself', 'yourselves',
  'one', 'two', 'three', 'first', 'second', 'new', 'well', 'within', 'without', 'however', 'therefore', 'thus',
]);

interface IndexedSentence {
  text: string;
  page: number;
  section: string;
  globalIndex: number;
  tokens: string[];
  tokenSet: Set<string>;
  score: number;
}

interface DocumentChunk {
  index: number;
  sectionTitle: string;
  pages: number[];
  text: string;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function isHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 3 || trimmed.length > 90) return false;
  if (/^#{1,4}\s+\S/.test(trimmed)) return true;
  if (/^(?:section|chapter|part|appendix)\s+[a-z0-9]+[:.\s-]/i.test(trimmed)) return true;
  if (/^\d+(?:\.\d+){0,2}[.)]\s+[A-Z]/.test(trimmed) && !trimmed.endsWith('.')) return true;
  if (/^[A-Z][A-Z0-9\s,&:/-]{3,60}$/.test(trimmed) && /[A-Z]{2,}/.test(trimmed)) return true;
  if (
    /^[A-Z][a-zA-Z0-9\s,&:/-]{2,60}:?$/.test(trimmed) &&
    trimmed.split(/\s+/).length <= 8 &&
    !/[.!?]$/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function cleanHeading(line: string): string {
  return line.replace(/^#{1,4}\s+/, '').replace(/:$/, '').trim();
}

/**
 * Reconstructs PageText[] from raw text if [Page N] markers are present,
 * or creates logical page-sized segments for non-PDF documents.
 */
export function normalizePages(text: string, providedPages?: PageText[]): PageText[] {
  if (providedPages && providedPages.length > 0) {
    return providedPages;
  }
  const clean = text.trim();
  if (!clean) return [];

  // Check for [Page N] markers
  const markerRegex = /\[Page\s+(\d+)\]\s*\n?/gi;
  const matches = Array.from(clean.matchAll(markerRegex));
  if (matches.length > 0) {
    const pages: PageText[] = [];
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const pageNumber = parseInt(m[1], 10);
      const start = (m.index ?? 0) + m[0].length;
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? clean.length) : clean.length;
      const pageBody = clean.slice(start, end).trim();
      pages.push({ pageNumber, text: pageBody });
    }
    return pages;
  }

  // For plain text / markdown without physical pages, treat as 1 logical page (or split every ~3500 chars on paragraph boundary)
  if (clean.length <= 4500) {
    return [{ pageNumber: 1, text: clean }];
  }

  const paragraphs = clean.split(/\n{2,}/);
  const pages: PageText[] = [];
  let buffer = '';
  let pageNum = 1;
  for (const para of paragraphs) {
    if (buffer.length + para.length > 3500 && buffer.length > 0) {
      pages.push({ pageNumber: pageNum++, text: buffer.trim() });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) {
    pages.push({ pageNumber: pageNum, text: buffer.trim() });
  }
  return pages;
}

function splitIntoSentences(blockText: string): string[] {
  // De-hyphenate line-break splits (e.g. "optimiza-\ntion" -> "optimization")
  const normalized = blockText
    .replace(/\r\n/g, '\n')
    .replace(/([a-zA-Z])-\n([a-zA-Z])/g, '$1$2')
    .trim();
  if (!normalized) return [];

  const results: string[] = [];
  const paragraphs = normalized.split(/\n{2,}/);

  // Protect common abbreviations from false sentence splits
  const ABBREV_REGEX = /\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|Fig|No|Eq|Vol|vs|etc|Inc|Ltd|Corp|e\.g|i\.e)\./gi;

  for (const para of paragraphs) {
    const lines = para
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let proseBuffer: string[] = [];

    const flushProse = () => {
      if (proseBuffer.length === 0) return;
      const joined = proseBuffer.join(' ').replace(/\s+/g, ' ').trim();
      const masked = joined.replace(ABBREV_REGEX, '$1<DOT>');
      const split = masked
        .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
        .map((s) => s.replace(/<DOT>/g, '.').trim())
        .filter((s) => s.length >= 16 && /[a-zA-Z]{2,}/.test(s));
      results.push(...split);
      proseBuffer = [];
    };

    for (const line of lines) {
      if (isHeadingLine(line)) {
        flushProse();
        continue;
      }
      // Bullet point items are treated as standalone candidate sentences
      if (/^[-•*]\s+/.test(line) || /^\d+[.)]\s+/.test(line)) {
        flushProse();
        const cleanedBullet = line.replace(/^[-•*]\s+/, '').trim();
        if (cleanedBullet.length >= 20 && /[a-zA-Z]{2,}/.test(cleanedBullet)) {
          results.push(/[.!?]$/.test(cleanedBullet) ? cleanedBullet : `${cleanedBullet}.`);
        }
      } else {
        proseBuffer.push(line);
      }
    }
    flushProse();
  }

  return results;
}

/**
 * Extracts structured sentences and section/chunk boundaries across all pages.
 */
function buildSentenceAndChunkIndex(pages: PageText[]): {
  sentences: IndexedSentence[];
  chunks: DocumentChunk[];
} {
  const sentences: IndexedSentence[] = [];
  const chunks: DocumentChunk[] = [];
  let currentSection = 'Overview';
  let globalIndex = 0;

  // Build section-aware chunks (~1500-2500 chars each, never crossing major headings unnecessarily)
  let currentChunkText = '';
  let currentChunkPages = new Set<number>();
  let currentChunkSection = currentSection;

  const flushChunk = () => {
    const trimmed = currentChunkText.trim();
    if (trimmed.length > 0) {
      chunks.push({
        index: chunks.length,
        sectionTitle: currentChunkSection,
        pages: Array.from(currentChunkPages).sort((a, b) => a - b),
        text: trimmed,
      });
    }
    currentChunkText = '';
    currentChunkPages = new Set<number>();
  };

  for (const page of pages) {
    if (!page.text.trim()) continue;
    const lines = page.text.split('\n');
    let pageSectionBuffer = '';

    const pushBufferToChunk = (buf: string, secTitle: string) => {
      const trimmed = buf.trim();
      if (!trimmed) return;
      if (currentChunkText.length + trimmed.length > 2600 && currentChunkText.length > 400) {
        flushChunk();
        currentChunkSection = secTitle;
      }
      if (!currentChunkText) {
        currentChunkSection = secTitle;
      }
      currentChunkText += (currentChunkText ? '\n\n' : '') + `[Page ${page.pageNumber}] ${trimmed}`;
      currentChunkPages.add(page.pageNumber);
    };

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (isHeadingLine(trimmedLine)) {
        if (pageSectionBuffer.trim()) {
          pushBufferToChunk(pageSectionBuffer, currentSection);
          const blockSentences = splitIntoSentences(pageSectionBuffer);
          for (const s of blockSentences) {
            const tokens = tokenize(s);
            if (tokens.length >= 3) {
              sentences.push({
                text: s,
                page: page.pageNumber,
                section: currentSection,
                globalIndex: globalIndex++,
                tokens,
                tokenSet: new Set(tokens),
                score: 0,
              });
            }
          }
          pageSectionBuffer = '';
        }
        currentSection = cleanHeading(trimmedLine);
        if (currentChunkText.length > 500) {
          flushChunk();
          currentChunkSection = currentSection;
        }
      } else {
        pageSectionBuffer += (pageSectionBuffer ? '\n' : '') + line;
      }
    }

    if (pageSectionBuffer.trim()) {
      pushBufferToChunk(pageSectionBuffer, currentSection);
      const blockSentences = splitIntoSentences(pageSectionBuffer);
      for (const s of blockSentences) {
        const tokens = tokenize(s);
        if (tokens.length >= 3) {
          sentences.push({
            text: s,
            page: page.pageNumber,
            section: currentSection,
            globalIndex: globalIndex++,
            tokens,
            tokenSet: new Set(tokens),
            score: 0,
          });
        }
      }
    }
  }

  flushChunk();
  return { sentences, chunks };
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function extractImportantKeywords(sentences: IndexedSentence[], limit: number): string[] {
  const unigramCounts = new Map<string, number>();
  const unigramDocFreq = new Map<string, Set<number>>();
  const bigramCounts = new Map<string, number>();

  for (const s of sentences) {
    const seenInSentence = new Set<string>();
    for (let i = 0; i < s.tokens.length; i++) {
      const w = s.tokens[i];
      unigramCounts.set(w, (unigramCounts.get(w) || 0) + 1);
      if (!seenInSentence.has(w)) {
        seenInSentence.add(w);
        if (!unigramDocFreq.has(w)) unigramDocFreq.set(w, new Set());
        unigramDocFreq.get(w)!.add(s.page);
      }
      if (i + 1 < s.tokens.length) {
        const bg = `${w} ${s.tokens[i + 1]}`;
        bigramCounts.set(bg, (bigramCounts.get(bg) || 0) + 1);
      }
    }
  }

  const scoredWords = Array.from(unigramCounts.entries())
    .map(([word, count]) => {
      const pageSpread = unigramDocFreq.get(word)?.size || 1;
      // Reward words that appear multiple times and across pages
      const score = count * (1 + Math.log2(pageSpread));
      return { word, score };
    })
    .sort((a, b) => b.score - a.score);

  const topBigrams = Array.from(bigramCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(2, Math.floor(limit / 3)))
    .map(([bg]) => bg);

  const keywords: string[] = [];
  for (const bg of topBigrams) {
    keywords.push(bg);
  }
  for (const { word } of scoredWords) {
    if (keywords.length >= limit) break;
    // Avoid adding single word if already central in a selected bigram unless very frequent
    if (!keywords.some((k) => k === word)) {
      keywords.push(word);
    }
  }

  return keywords.slice(0, limit);
}

const FINDING_CUE_REGEX =
  /\b(found|finding|findings|result|results|demonstrate|demonstrates|showed|shows|indicate|indicates|reveal|revealed|significant|increase|increased|decrease|decreased|growth|decline|achieve|achieved|improved|reduction|total|report|reported|observed|analysis|recommend|recommended)\b/i;

const CONCLUSION_CUE_REGEX =
  /\b(conclude|conclusion|conclusions|summary|overall|in summary|ultimately|therefore|thus|takeaway|going forward|next steps|recommendation|recommendations|final)\b/i;

const FACT_DATE_NUMBER_REGEX =
  /(?:\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b|\b(?:19|20)\d{2}\b|[$€£₹]\s?\d[\d,]*(?:\.\d+)?|\b\d+(?:\.\d+)?%|\b\d[\d,]*(?:\.\d+)?\s*(?:million|billion|thousand|users|pages|days|months|years|hours|ms|kg|mb|gb|tb)\b)/i;

function scoreSentences(sentences: IndexedSentence[]): void {
  if (sentences.length === 0) return;

  const tf = new Map<string, number>();
  const sentenceFreq = new Map<string, number>();

  for (const s of sentences) {
    const seen = new Set<string>();
    for (const tok of s.tokens) {
      tf.set(tok, (tf.get(tok) || 0) + 1);
      if (!seen.has(tok)) {
        seen.add(tok);
        sentenceFreq.set(tok, (sentenceFreq.get(tok) || 0) + 1);
      }
    }
  }

  const N = sentences.length;
  const wordWeights = new Map<string, number>();
  for (const [word, count] of tf.entries()) {
    const df = sentenceFreq.get(word) || 1;
    const idf = Math.log((N + 1) / (df + 0.5)) + 1;
    wordWeights.set(word, Math.log1p(count) * idf);
  }

  for (const s of sentences) {
    let keywordScore = 0;
    for (const tok of s.tokenSet) {
      keywordScore += wordWeights.get(tok) || 0;
    }
    const norm = Math.sqrt(Math.max(4, s.tokens.length));
    let score = keywordScore / norm;

    const wordCount = s.text.split(/\s+/).length;
    if (wordCount < 7) score *= 0.68;
    if (wordCount > 55) score *= 0.78;

    if (FINDING_CUE_REGEX.test(s.text)) score *= 1.22;
    if (FACT_DATE_NUMBER_REGEX.test(s.text)) score *= 1.15;
    if (CONCLUSION_CUE_REGEX.test(s.text)) score *= 1.18;

    s.score = score;
  }

  // LexRank-style graph centrality boost (capped to 400 sentences for O(N^2) speed)
  if (N >= 4 && N <= 400) {
    const centrality = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const sim = jaccardSimilarity(sentences[i].tokenSet, sentences[j].tokenSet);
        if (sim > 0.08) {
          centrality[i] += sim;
          centrality[j] += sim;
        }
      }
    }
    const maxCent = Math.max(...centrality, 1e-6);
    for (let i = 0; i < N; i++) {
      // Blend 75% TF-IDF/cue score + 25% normalized centrality
      sentences[i].score = sentences[i].score * (0.85 + 0.35 * (centrality[i] / maxCent));
    }
  }
}

/**
 * Selects top-N non-redundant sentences using Maximal Marginal Relevance (MMR)
 * while enforcing topic/section coverage across the entire document.
 */
function selectDiverseSentences(
  sentences: IndexedSentence[],
  targetCount: number,
  lambda = 0.7
): IndexedSentence[] {
  if (sentences.length <= targetCount) {
    return [...sentences];
  }

  // Group by section (or equal page buckets if only 1 section) to ensure coverage across the whole document
  const bucketMap = new Map<string, IndexedSentence[]>();
  const uniqueSections = new Set(sentences.map((s) => s.section));

  if (uniqueSections.size > 1) {
    for (const s of sentences) {
      if (!bucketMap.has(s.section)) bucketMap.set(s.section, []);
      bucketMap.get(s.section)!.push(s);
    }
  } else {
    const bucketCount = Math.min(targetCount, Math.max(2, Math.ceil(sentences.length / 8)));
    const bucketSize = Math.ceil(sentences.length / bucketCount);
    for (let i = 0; i < sentences.length; i++) {
      const key = `part-${Math.floor(i / bucketSize)}`;
      if (!bucketMap.has(key)) bucketMap.set(key, []);
      bucketMap.get(key)!.push(sentences[i]);
    }
  }

  const selected: IndexedSentence[] = [];
  const selectedIds = new Set<number>();

  const maxScore = Math.max(...sentences.map((s) => s.score), 1e-6);

  const pickBestMMR = (candidates: IndexedSentence[]): IndexedSentence | null => {
    let best: IndexedSentence | null = null;
    let bestVal = -Infinity;

    for (const cand of candidates) {
      if (selectedIds.has(cand.globalIndex)) continue;
      let maxSim = 0;
      for (const sel of selected) {
        const sim = jaccardSimilarity(cand.tokenSet, sel.tokenSet);
        if (sim > maxSim) maxSim = sim;
      }
      if (maxSim > 0.6) continue; // skip near-duplicates

      const normRel = cand.score / maxScore;
      const mmr = lambda * normRel - (1 - lambda) * maxSim;
      if (mmr > bestVal) {
        bestVal = mmr;
        best = cand;
      }
    }
    return best;
  };

  // Phase 1: Pick at least 1 representative sentence from each section/bucket (round-robin by bucket score)
  const buckets = Array.from(bucketMap.values());
  for (const bucket of buckets) {
    if (selected.length >= targetCount) break;
    const pick = pickBestMMR(bucket);
    if (pick) {
      selected.push(pick);
      selectedIds.add(pick.globalIndex);
    }
  }

  // Phase 2: Fill remaining slots globally using MMR
  while (selected.length < targetCount) {
    const pick = pickBestMMR(sentences);
    if (!pick) break;
    selected.push(pick);
    selectedIds.add(pick.globalIndex);
  }

  // Restore original document reading order
  return selected.sort((a, b) => a.globalIndex - b.globalIndex);
}

function buildLocalStructuredSummary(
  filename: string,
  pages: PageText[],
  length: SummaryLength,
  warning?: string
): StructuredSummary {
  const totalPages = pages.length;
  const nonEmptyPages = pages.filter((p) => p.text.trim().length > 0);
  const { sentences, chunks } = buildSentenceAndChunkIndex(nonEmptyPages);

  if (nonEmptyPages.length === 0 || sentences.length === 0) {
    return {
      length,
      mode: 'local-extractive',
      executiveSummary:
        totalPages > 0
          ? `No selectable text was found across ${totalPages} page(s) of "${filename}". This appears to be a scanned or image-only PDF. Try running OCR or uploading a text-based document.`
          : `No readable text was found in "${filename}". The file may be empty or contain only non-text elements.`,
      keyPoints: [],
      importantKeywords: [],
      factsDatesNumbers: [],
      mainFindings: [],
      conclusion: '',
      sectionSummaries: [],
      isScannedOrEmpty: true,
      analyzedPages: nonEmptyPages.length,
      totalPages,
      generatedAt: Date.now(),
      warning,
    };
  }

  scoreSentences(sentences);

  // Target sentence counts by length
  const execCount = length === 'short' ? 4 : length === 'medium' ? 10 : 14;
  const keyPointCount = length === 'short' ? 4 : length === 'medium' ? 7 : 11;
  const keywordCount = length === 'short' ? 8 : length === 'medium' ? 12 : 16;
  const factCount = length === 'short' ? 4 : length === 'medium' ? 6 : 10;
  const findingCount = length === 'short' ? 3 : length === 'medium' ? 5 : 8;

  const execSentences = selectDiverseSentences(sentences, execCount, 0.72);

  let executiveSummary = '';
  if (length === 'short') {
    executiveSummary = execSentences.map((s) => s.text).join(' ');
  } else {
    // Group into 2-4 coherent paragraphs by document progression / section
    const paragraphCount = Math.min(length === 'medium' ? 3 : 4, Math.max(2, Math.ceil(execSentences.length / 3)));
    const perPara = Math.ceil(execSentences.length / paragraphCount);
    const paragraphs: string[] = [];
    for (let i = 0; i < execSentences.length; i += perPara) {
      paragraphs.push(
        execSentences
          .slice(i, i + perPara)
          .map((s) => s.text)
          .join(' ')
      );
    }
    executiveSummary = paragraphs.join('\n\n');
  }

  const importantKeywords = extractImportantKeywords(sentences, keywordCount);

  // Key Points (diverse high-scoring sentences across sections)
  const keyPointSentences = selectDiverseSentences(sentences, keyPointCount, 0.65);
  const keyPoints: ReferencedItem[] = keyPointSentences.map((s) => ({
    text: s.text,
    page: s.page,
    section: s.section,
  }));

  // Facts, Dates, and Numbers (strictly grounded in extracted sentences)
  const factCandidates = sentences.filter((s) => FACT_DATE_NUMBER_REGEX.test(s.text));
  const selectedFacts = selectDiverseSentences(factCandidates, factCount, 0.68);
  const factsDatesNumbers: ReferencedItem[] = selectedFacts.map((s) => ({
    text: s.text,
    page: s.page,
    section: s.section,
  }));

  // Main Findings
  const findingCandidates = sentences.filter((s) => FINDING_CUE_REGEX.test(s.text));
  const selectedFindings = selectDiverseSentences(
    findingCandidates.length > 0 ? findingCandidates : sentences,
    findingCount,
    0.7
  );
  const mainFindings: ReferencedItem[] = selectedFindings.map((s) => ({
    text: s.text,
    page: s.page,
    section: s.section,
  }));

  // Conclusion: prefer explicit conclusion section or late-document synthesizing sentences
  const conclusionSectionSentences = sentences.filter((s) =>
    /conclusion|summary|closing|recommendation|final|takeaway/i.test(s.section)
  );
  const lateTailStart = Math.floor(sentences.length * 0.72);
  const lateConclusionCandidates = sentences
    .slice(lateTailStart)
    .filter((s) => CONCLUSION_CUE_REGEX.test(s.text) || FINDING_CUE_REGEX.test(s.text));

  let conclusionSentences: IndexedSentence[] = [];
  if (conclusionSectionSentences.length > 0) {
    conclusionSentences = selectDiverseSentences(conclusionSectionSentences, length === 'short' ? 2 : 3, 0.75);
  } else if (lateConclusionCandidates.length > 0) {
    conclusionSentences = selectDiverseSentences(lateConclusionCandidates, length === 'short' ? 2 : 3, 0.75);
  } else {
    conclusionSentences = selectDiverseSentences(sentences.slice(lateTailStart), length === 'short' ? 2 : 3, 0.75);
  }
  const conclusion = conclusionSentences.map((s) => s.text).join(' ');

  // Section-by-section summaries for Detailed mode (and multi-section docs)
  const sectionSummaries: SectionSummary[] = [];
  if (length === 'detailed' || chunks.length > 1) {
    const bySection = new Map<string, { sentences: IndexedSentence[]; pages: Set<number> }>();
    for (const s of sentences) {
      if (!bySection.has(s.section)) {
        bySection.set(s.section, { sentences: [], pages: new Set() });
      }
      const entry = bySection.get(s.section)!;
      entry.sentences.push(s);
      entry.pages.add(s.page);
    }

    const maxSections = length === 'detailed' ? 12 : 6;
    for (const [title, data] of Array.from(bySection.entries()).slice(0, maxSections)) {
      const picked = selectDiverseSentences(data.sentences, length === 'detailed' ? 3 : 2, 0.75);
      if (picked.length > 0) {
        sectionSummaries.push({
          title,
          summary: picked.map((p) => p.text).join(' '),
          pages: Array.from(data.pages).sort((a, b) => a - b),
        });
      }
    }
  }

  return {
    length,
    mode: 'local-extractive',
    executiveSummary,
    keyPoints,
    importantKeywords,
    factsDatesNumbers,
    mainFindings,
    conclusion,
    sectionSummaries,
    isScannedOrEmpty: false,
    analyzedPages: nonEmptyPages.length,
    totalPages: Math.max(totalPages, nonEmptyPages.length),
    generatedAt: Date.now(),
    warning,
  };
}

function extractKeyEntities(text: string): string[] {
  const entities = new Set<string>();
  const emails = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  emails.slice(0, 3).forEach((e) => entities.add(e));

  const amounts = text.match(/[$€£₹]\s?\d[\d,]*(?:\.\d{2})?/g) || [];
  amounts.slice(0, 4).forEach((a) => entities.add(a));

  const dates =
    text.match(
      /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
    ) || [];
  dates.slice(0, 4).forEach((d) => entities.add(d));

  const phrases = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}\b/g) || [];
  phrases.slice(0, 6).forEach((p) => {
    if (p.length > 4 && p.length < 36) entities.add(p);
  });

  return Array.from(entities).slice(0, 10);
}

/**
 * Splits pages into ~7,000-character chunks for external LLM map-reduce summarization.
 */
function buildLlmChunks(pages: PageText[], maxChunkChars = 7000): Array<{ label: string; content: string }> {
  const chunks: Array<{ label: string; content: string }> = [];
  let buf = '';
  let startPage = pages[0]?.pageNumber ?? 1;
  let endPage = startPage;

  for (const p of pages) {
    const pageBlock = `[Page ${p.pageNumber}]\n${p.text.trim()}`;
    if (!p.text.trim()) continue;
    if (buf.length + pageBlock.length > maxChunkChars && buf.length > 0) {
      chunks.push({ label: `Pages ${startPage}-${endPage}`, content: buf });
      buf = pageBlock;
      startPage = p.pageNumber;
      endPage = p.pageNumber;
    } else {
      buf = buf ? `${buf}\n\n${pageBlock}` : pageBlock;
      endPage = p.pageNumber;
    }
  }
  if (buf) {
    chunks.push({ label: `Pages ${startPage}-${endPage}`, content: buf });
  }
  return chunks;
}

async function callOpenAICompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  messages: Array<{ role: 'system' | 'user'; content: string }>
): Promise<string> {
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`API error ${resp.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`);
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('External AI returned an empty response.');
  }
  return content;
}

async function runExternalChunkedSummarization(
  filename: string,
  pages: PageText[],
  length: SummaryLength,
  settings: AppSettings,
  fallbackCategory: { category: string; folder: string; tags: string[] }
): Promise<{
  aiCategory: string;
  suggestedFolder: string;
  suggestedTags: string[];
  keyEntities: string[];
  structuredSummary: StructuredSummary;
}> {
  const endpoint = settings.aiEndpoint?.trim() || 'https://api.openai.com/v1/chat/completions';
  const model = settings.aiModel?.trim() || 'gpt-4o-mini';
  const apiKey = settings.aiApiKey!.trim();

  const nonEmptyPages = pages.filter((p) => p.text.trim().length > 0);
  const chunks = buildLlmChunks(nonEmptyPages, 7000);

  // Map step: summarize each chunk if document spans multiple chunks
  const chunkSummaries: string[] = [];
  if (chunks.length > 1) {
    for (const chunk of chunks.slice(0, 12)) {
      const chunkNote = await callOpenAICompatible(endpoint, apiKey, model, [
        {
          role: 'system',
          content:
            'Summarize this document chunk concisely using ONLY facts present in the text. Preserve exact numbers, dates, section topics, and [Page N] references. Never invent missing information.',
        },
        {
          role: 'user',
          content: `Document: ${filename} (${chunk.label})\n\n${chunk.content}`,
        },
      ]);
      chunkSummaries.push(`### ${chunk.label}\n${chunkNote}`);
    }
  }

  const combinedContext =
    chunkSummaries.length > 0
      ? chunkSummaries.join('\n\n')
      : chunks[0]?.content || '';

  const lengthGuidance =
    length === 'short'
      ? 'executiveSummary must be 3-5 sentences.'
      : length === 'medium'
        ? 'executiveSummary must be 2-4 well-structured paragraphs.'
        : 'executiveSummary must be a thorough multi-paragraph overview, and sectionSummaries must cover every major section with page numbers.';

  const rawJson = await callOpenAICompatible(endpoint, apiKey, model, [
    {
      role: 'system',
      content: `Return strict JSON ONLY (no markdown fences) grounded strictly in the provided document content. Do NOT invent facts. Keys:
{
  "aiCategory": string,
  "suggestedFolder": string,
  "suggestedTags": string[],
  "keyEntities": string[],
  "executiveSummary": string,
  "keyPoints": [{"text": string, "page": number, "section": string}],
  "importantKeywords": string[],
  "factsDatesNumbers": [{"text": string, "page": number}],
  "mainFindings": [{"text": string, "page": number}],
  "conclusion": string,
  "sectionSummaries": [{"title": string, "summary": string, "pages": number[]}]
}
Requirement: ${lengthGuidance}`,
    },
    {
      role: 'user',
      content: `Filename: ${filename}\nTotal Pages: ${pages.length}\n\nContent:\n${combinedContext}`,
    },
  ]);

  const jsonMatch = rawJson.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('External AI response was not valid JSON.');
  }
  const parsed = JSON.parse(jsonMatch[0]);

  const toRefItems = (arr: unknown): ReferencedItem[] =>
    Array.isArray(arr)
      ? arr
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            text: String(item.text || '').trim(),
            page: typeof item.page === 'number' ? item.page : undefined,
            section: typeof item.section === 'string' ? item.section : undefined,
          }))
          .filter((i) => i.text.length > 0)
      : [];

  const sectionSummaries: SectionSummary[] = Array.isArray(parsed.sectionSummaries)
    ? parsed.sectionSummaries
        .filter((s: unknown): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s: Record<string, unknown>) => ({
          title: String(s.title || 'Section'),
          summary: String(s.summary || ''),
          pages: Array.isArray(s.pages) ? s.pages.filter((p): p is number => typeof p === 'number') : [],
        }))
        .filter((s: SectionSummary) => s.summary.length > 0)
    : [];

  return {
    aiCategory: parsed.aiCategory || fallbackCategory.category,
    suggestedFolder: parsed.suggestedFolder || fallbackCategory.folder,
    suggestedTags: Array.isArray(parsed.suggestedTags)
      ? parsed.suggestedTags.slice(0, 6).map(String)
      : fallbackCategory.tags,
    keyEntities: Array.isArray(parsed.keyEntities) ? parsed.keyEntities.slice(0, 10).map(String) : [],
    structuredSummary: {
      length,
      mode: 'external-abstractive',
      executiveSummary: String(parsed.executiveSummary || '').trim(),
      keyPoints: toRefItems(parsed.keyPoints),
      importantKeywords: Array.isArray(parsed.importantKeywords)
        ? parsed.importantKeywords.slice(0, 16).map(String)
        : [],
      factsDatesNumbers: toRefItems(parsed.factsDatesNumbers),
      mainFindings: toRefItems(parsed.mainFindings),
      conclusion: String(parsed.conclusion || '').trim(),
      sectionSummaries,
      isScannedOrEmpty: false,
      analyzedPages: nonEmptyPages.length,
      totalPages: pages.length,
      generatedAt: Date.now(),
    },
  };
}

/**
 * Analyzes document text locally using full-document extractive NLP,
 * or delegates to an optional user-configured OpenAI-compatible endpoint
 * ONLY when explicitly enabled by the user (`settings.aiEnabled === true`).
 */
export async function analyzeDocument(
  filename: string,
  text: string,
  settings?: AppSettings,
  options?: AnalyzeOptions
): Promise<DocumentAnalysis> {
  const length: SummaryLength = options?.length || 'medium';
  const pages = normalizePages(text, options?.pages);
  const fullText = pages.map((p) => p.text).join('\n\n') || text;
  const combined = `${filename} ${fullText}`.toLowerCase();

  let bestRule = {
    category: 'General Document',
    folder: 'Documents',
    tags: ['document'],
    score: 0,
  };

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (combined.includes(kw)) score += 1;
    }
    if (score > bestRule.score) {
      bestRule = { ...rule, score };
    }
  }

  const entities = extractKeyEntities(fullText);
  let externalAiError: string | undefined;

  // 1. Check unified AI Control Center provider (Gemini, OpenRouter, Claude, OpenAI, Custom)
  await loadAIState().catch(() => {});
  if (isActiveAIConfiguredAndConsented() && fullText.trim().length > 20) {
    try {
      const nonEmptyPages = pages.filter((p) => p.text.trim().length > 0);
      const chunks = buildLlmChunks(nonEmptyPages, 7000);
      const chunkNotes: string[] = [];
      if (chunks.length > 1) {
        for (const chunk of chunks.slice(0, 12)) {
          const noteRes = await runAIRequest(
            `Document: ${filename} (${chunk.label})\n\n${chunk.content}`,
            {
              systemPrompt:
                'Summarize this chunk concisely using ONLY facts in the text. Preserve numbers, dates, and [Page N] references.',
              temperature: 0.2,
              feature: 'documind-chunk',
            }
          );
          chunkNotes.push(`### ${chunk.label}\n${noteRes.text}`);
        }
      }
      const contextStr = chunkNotes.length > 0 ? chunkNotes.join('\n\n') : chunks[0]?.content || fullText.slice(0, 8000);
      const lengthGuidance =
        length === 'short'
          ? 'executiveSummary must be 3-5 sentences.'
          : length === 'medium'
            ? 'executiveSummary must be 2-4 paragraphs.'
            : 'executiveSummary must be a thorough multi-paragraph overview with sectionSummaries covering major sections.';

      const jsonRes = await runAIRequest(
        `Filename: ${filename}\nTotal Pages: ${pages.length}\n\nContent:\n${contextStr}`,
        {
          systemPrompt: `Return strict JSON ONLY (no markdown fences) grounded strictly in the provided document. Keys: aiCategory, suggestedFolder, suggestedTags (string[]), keyEntities (string[]), executiveSummary, keyPoints ([{text, page, section}]), importantKeywords (string[]), factsDatesNumbers ([{text, page}]), mainFindings ([{text, page}]), conclusion, sectionSummaries ([{title, summary, pages}]). ${lengthGuidance}`,
          temperature: 0.2,
          jsonMode: true,
          feature: 'documind-summary',
        }
      );
      const jsonMatch = jsonRes.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const toRef = (arr: unknown): ReferencedItem[] =>
          Array.isArray(arr)
            ? arr
                .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
                .map((i) => ({
                  text: String(i.text || '').trim(),
                  page: typeof i.page === 'number' ? i.page : undefined,
                  section: typeof i.section === 'string' ? i.section : undefined,
                }))
                .filter((i) => i.text.length > 0)
            : [];
        const secSums: SectionSummary[] = Array.isArray(parsed.sectionSummaries)
          ? parsed.sectionSummaries
              .filter((s: unknown): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
              .map((s: Record<string, unknown>) => ({
                title: String(s.title || 'Section'),
                summary: String(s.summary || ''),
                pages: Array.isArray(s.pages) ? s.pages.filter((p): p is number => typeof p === 'number') : [],
              }))
              .filter((s: SectionSummary) => s.summary.length > 0)
          : [];

        const exec = String(parsed.executiveSummary || '').trim();
        if (exec) {
          return {
            aiCategory: parsed.aiCategory || bestRule.category,
            suggestedFolder: parsed.suggestedFolder || bestRule.folder,
            suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags.slice(0, 6).map(String) : bestRule.tags,
            summary: exec,
            keyEntities: Array.isArray(parsed.keyEntities) ? parsed.keyEntities.slice(0, 10).map(String) : entities,
            usedExternalAI: true,
            structuredSummary: {
              length,
              mode: 'external-abstractive',
              executiveSummary: exec,
              keyPoints: toRef(parsed.keyPoints),
              importantKeywords: Array.isArray(parsed.importantKeywords) ? parsed.importantKeywords.slice(0, 16).map(String) : [],
              factsDatesNumbers: toRef(parsed.factsDatesNumbers),
              mainFindings: toRef(parsed.mainFindings),
              conclusion: String(parsed.conclusion || '').trim(),
              sectionSummaries: secSums,
              isScannedOrEmpty: false,
              analyzedPages: nonEmptyPages.length,
              totalPages: pages.length,
              generatedAt: Date.now(),
            },
          };
        }
      }
    } catch (err) {
      externalAiError =
        err instanceof Error ? err.message : 'Active AI provider failed; fell back to local summarization.';
    }
  }

  // 2. Legacy Settings External Generative AI fallback (only when explicitly enabled)
  const canUseExternalAI =
    Boolean(settings?.aiEnabled) &&
    Boolean(settings?.aiApiKey && settings.aiApiKey.trim().length > 10) &&
    fullText.trim().length > 20;

  if (canUseExternalAI && settings) {
    try {
      const extResult = await runExternalChunkedSummarization(filename, pages, length, settings, bestRule);
      if (extResult.structuredSummary.executiveSummary) {
        return {
          aiCategory: extResult.aiCategory,
          suggestedFolder: extResult.suggestedFolder,
          suggestedTags: extResult.suggestedTags,
          summary: extResult.structuredSummary.executiveSummary,
          keyEntities: extResult.keyEntities.length > 0 ? extResult.keyEntities : entities,
          usedExternalAI: true,
          structuredSummary: extResult.structuredSummary,
        };
      }
    } catch (err) {
      externalAiError =
        err instanceof Error ? err.message : 'External AI request failed; fell back to local summarization.';
    }
  } else if (settings?.aiEnabled && !settings?.aiApiKey?.trim()) {
    externalAiError = 'External AI is enabled, but no API key is configured. Using local extractive summarization.';
  }

  const structuredSummary = buildLocalStructuredSummary(filename, pages, length, externalAiError);

  return {
    aiCategory: bestRule.category,
    suggestedFolder: bestRule.folder,
    suggestedTags: bestRule.tags,
    summary: structuredSummary.executiveSummary,
    keyEntities: entities,
    usedExternalAI: false,
    structuredSummary,
    externalAiError,
  };
}

/**
 * Answers a user question grounded strictly in the document's extracted text across all pages.
 */
export async function answerDocumentQuestion(
  question: string,
  filename: string,
  text: string,
  settings?: AppSettings,
  pages?: PageText[]
): Promise<{ answer: string; usedExternalAI: boolean }> {
  const cleanText = text.trim();
  if (!cleanText) {
    return {
      answer: `I cannot answer questions about "${filename}" because no readable text was extracted from this file.`,
      usedExternalAI: false,
    };
  }

  const normalizedPages = normalizePages(cleanText, pages);

  await loadAIState().catch(() => {});
  if (isActiveAIConfiguredAndConsented()) {
    try {
      const contextPayload = normalizedPages
        .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
        .join('\n\n')
        .slice(0, 16000);
      const res = await runAIRequest(`Document (${filename}):\n${contextPayload}\n\nQuestion: ${question}`, {
        systemPrompt:
          'Answer the user question concisely using ONLY the provided document text. Cite [Page N] references where applicable. If the answer is not in the document, say so clearly.',
        temperature: 0.2,
        feature: 'documind-qa',
      });
      return { answer: res.text, usedExternalAI: true };
    } catch {
      // Fall back to local grounded retrieval
    }
  }

  if (settings?.aiEnabled && settings?.aiApiKey && settings.aiApiKey.trim().length > 10) {
    const endpoint = settings.aiEndpoint?.trim() || 'https://api.openai.com/v1/chat/completions';
    const model = settings.aiModel?.trim() || 'gpt-4o-mini';
    try {
      const contextPayload = normalizedPages
        .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
        .join('\n\n')
        .slice(0, 14000);
      const content = await callOpenAICompatible(endpoint, settings.aiApiKey.trim(), model, [
        {
          role: 'system',
          content:
            'Answer the user question concisely using ONLY the provided document text. Cite [Page N] references where applicable. If the answer is not in the document, say so clearly.',
        },
        {
          role: 'user',
          content: `Document (${filename}):\n${contextPayload}\n\nQuestion: ${question}`,
        },
      ]);
      return { answer: content, usedExternalAI: true };
    } catch {
      // Fall back to local grounded retrieval
    }
  }

  // Local grounded sentence-retrieval Q&A across all pages
  const terms = tokenize(question);
  const { sentences } = buildSentenceAndChunkIndex(normalizedPages);

  if (terms.length === 0) {
    const preview = sentences.slice(0, 2).map((s) => `${s.text} (p. ${s.page})`).join(' ');
    return {
      answer: preview ? `Based on "${filename}": ${preview}` : `From "${filename}": ${cleanText.slice(0, 300)}`,
      usedExternalAI: false,
    };
  }

  const scored = sentences
    .map((s) => {
      const lower = s.text.toLowerCase();
      let hits = 0;
      for (const term of terms) {
        if (lower.includes(term)) hits += 1;
      }
      return { s, hits };
    })
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits - a.hits || b.s.score - a.s.score);

  if (scored.length === 0) {
    return {
      answer: `I searched all ${normalizedPages.length} page(s) of "${filename}" locally for [${terms.join(', ')}], but didn't find a direct match in the extracted text. Try asking with keywords that appear in the document.`,
      usedExternalAI: false,
    };
  }

  const topExcerpts = scored
    .slice(0, 3)
    .map((item) => `${item.s.text} (p. ${item.s.page})`)
    .join(' ');
  return {
    answer: `From "${filename}": ${topExcerpts}`,
    usedExternalAI: false,
  };
}
