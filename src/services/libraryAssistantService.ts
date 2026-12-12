import {
  AppSettings,
  AskMyFilesCitation,
  FileRecord,
} from '../types/fileverse';
import {
  isActiveAIConfiguredAndConsented,
  loadAIState,
  runAIRequest,
} from './ai/aiProviderService';
import { normalizePages } from './aiService';

export interface LibraryChunk {
  id: string;
  fileId: string;
  fileName: string;
  category: string;
  aiCategory?: string;
  tags: string[];
  folderId: string | null;
  page?: number;
  text: string;
  lowerText: string;
}

export interface LibraryAnswerResult {
  answer: string;
  citations: AskMyFilesCitation[];
  mode: 'Local Extractive Retrieval' | 'External Generative AI';
}

const QUERY_STOPWORDS = new Set([
  'what', 'which', 'where', 'when', 'who', 'whom', 'why', 'how', 'find', 'show', 'list',
  'all', 'the', 'and', 'for', 'with', 'from', 'about', 'that', 'this', 'these', 'those',
  'are', 'was', 'were', 'does', 'did', 'has', 'have', 'had', 'contain', 'contains',
  'containing', 'mention', 'mentions', 'mentioning', 'documents', 'document', 'files',
  'file', 'my', 'our', 'your', 'into', 'compare', 'between', 'information', 'particular',
]);

function extractQueryTerms(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s./-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !QUERY_STOPWORDS.has(t));
}

export function buildLibraryChunks(files: FileRecord[], maxChunkChars = 900): LibraryChunk[] {
  const chunks: LibraryChunk[] = [];

  for (const file of files) {
    const combinedText = [file.extractedText, file.ocrText].filter(Boolean).join('\n\n').trim();

    if (file.pageTexts && file.pageTexts.length > 0) {
      for (const page of file.pageTexts) {
        const clean = page.text.trim();
        if (!clean) continue;
        for (let offset = 0; offset < clean.length; offset += maxChunkChars) {
          const slice = clean.slice(offset, offset + maxChunkChars).trim();
          if (slice.length > 10) {
            chunks.push({
              id: `${file.id}-p${page.pageNumber}-${offset}`,
              fileId: file.id,
              fileName: file.name,
              category: file.category,
              aiCategory: file.aiCategory,
              tags: file.tags,
              folderId: file.folderId,
              page: page.pageNumber,
              text: slice,
              lowerText: slice.toLowerCase(),
            });
          }
        }
      }
    } else if (combinedText) {
      const pages = normalizePages(combinedText);
      for (const p of pages) {
        for (let offset = 0; offset < p.text.length; offset += maxChunkChars) {
          const slice = p.text.slice(offset, offset + maxChunkChars).trim();
          if (slice.length > 10) {
            chunks.push({
              id: `${file.id}-p${p.pageNumber}-${offset}`,
              fileId: file.id,
              fileName: file.name,
              category: file.category,
              aiCategory: file.aiCategory,
              tags: file.tags,
              folderId: file.folderId,
              page: p.pageNumber,
              text: slice,
              lowerText: slice.toLowerCase(),
            });
          }
        }
      }
    } else if (file.summary || file.description) {
      const fallback = [file.summary, file.description].filter(Boolean).join(' ').trim();
      if (fallback) {
        chunks.push({
          id: `${file.id}-meta`,
          fileId: file.id,
          fileName: file.name,
          category: file.category,
          aiCategory: file.aiCategory,
          tags: file.tags,
          folderId: file.folderId,
          text: fallback,
          lowerText: fallback.toLowerCase(),
        });
      }
    } else {
      // Metadata-only fallback chunk so filename/category/tag queries can still match
      const metaText = `${file.name} ${file.aiCategory || file.category} ${file.tags.join(' ')}`;
      chunks.push({
        id: `${file.id}-name`,
        fileId: file.id,
        fileName: file.name,
        category: file.category,
        aiCategory: file.aiCategory,
        tags: file.tags,
        folderId: file.folderId,
        text: metaText,
        lowerText: metaText.toLowerCase(),
      });
    }
  }

  return chunks;
}

function extractBestSnippet(chunkText: string, terms: string[]): string {
  const sentences = chunkText
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  if (sentences.length === 0) return chunkText.slice(0, 220);

  let best = sentences[0];
  let bestHits = -1;
  for (const s of sentences) {
    const lower = s.toLowerCase();
    let hits = 0;
    for (const t of terms) {
      if (lower.includes(t)) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = s;
    }
  }
  return best.length > 260 ? `${best.slice(0, 260)}…` : best;
}

export async function askMyFiles(
  question: string,
  files: FileRecord[],
  settings?: AppSettings,
  scope?: { folderId?: string | null; fileIds?: string[] }
): Promise<LibraryAnswerResult> {
  const trimmedQ = question.trim();
  if (!trimmedQ) {
    return {
      answer: 'Please enter a question about your uploaded files.',
      citations: [],
      mode: 'Local Extractive Retrieval',
    };
  }

  let targetFiles = files;
  if (scope?.fileIds && scope.fileIds.length > 0) {
    const idSet = new Set(scope.fileIds);
    targetFiles = targetFiles.filter((f) => idSet.has(f.id));
  } else if (scope?.folderId) {
    targetFiles = targetFiles.filter((f) => f.folderId === scope.folderId);
  }

  if (targetFiles.length === 0) {
    return {
      answer: 'No files match the selected scope. Upload documents or expand your folder/file filter.',
      citations: [],
      mode: 'Local Extractive Retrieval',
    };
  }

  const terms = extractQueryTerms(trimmedQ);
  const chunks = buildLibraryChunks(targetFiles);

  if (terms.length === 0) {
    return {
      answer: 'Try asking with specific keywords, topics, dates, or document types (e.g., "academic certificates", "internship", or "2026").',
      citations: [],
      mode: 'Local Extractive Retrieval',
    };
  }

  const scoredChunks = chunks
    .map((chunk) => {
      let score = 0;
      const metaCorpus = `${chunk.fileName} ${chunk.aiCategory || ''} ${chunk.category} ${chunk.tags.join(' ')}`.toLowerCase();
      let matchedTerms = 0;

      for (const term of terms) {
        let termHit = false;
        if (chunk.lowerText.includes(term)) {
          // Count occurrences (capped)
          const matches = chunk.lowerText.split(term).length - 1;
          score += 10 + Math.min(5, matches) * 2;
          termHit = true;
        }
        if (metaCorpus.includes(term)) {
          score += 8;
          termHit = true;
        }
        if (termHit) matchedTerms++;
      }

      // Bonus for multi-term coverage
      if (terms.length > 1 && matchedTerms > 1) {
        score += matchedTerms * 6;
      }

      // Exact phrase bonus
      const normalizedPhrase = terms.join(' ');
      if (terms.length > 1 && chunk.lowerText.includes(normalizedPhrase)) {
        score += 18;
      }

      return { chunk, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredChunks.length === 0) {
    return {
      answer: `I searched ${targetFiles.length} file(s) locally for [${terms.join(', ')}], but found no matching evidence in their extracted text, OCR text, or metadata.`,
      citations: [],
      mode: 'Local Extractive Retrieval',
    };
  }

  // Deduplicate top citations per (fileId + page) so multiple files are represented
  const citations: AskMyFilesCitation[] = [];
  const seenKey = new Set<string>();
  const perFileCount = new Map<string, number>();

  for (const item of scoredChunks) {
    const key = `${item.chunk.fileId}:${item.chunk.page ?? 'meta'}`;
    if (seenKey.has(key)) continue;
    const count = perFileCount.get(item.chunk.fileId) || 0;
    if (count >= 2) continue;

    seenKey.add(key);
    perFileCount.set(item.chunk.fileId, count + 1);
    citations.push({
      fileId: item.chunk.fileId,
      fileName: item.chunk.fileName,
      page: item.chunk.page,
      snippet: extractBestSnippet(item.chunk.text, terms),
      score: item.score,
    });
    if (citations.length >= 6) break;
  }

  // Optional external AI synthesis ONLY when explicitly enabled
  await loadAIState().catch(() => {});
  if (isActiveAIConfiguredAndConsented()) {
    try {
      const evidenceBlock = citations
        .map(
          (c, i) =>
            `[${i + 1}] File: ${c.fileName}${c.page ? ` (Page ${c.page})` : ''}\nExcerpt: ${c.snippet}`
        )
        .join('\n\n');
      const res = await runAIRequest(`Question: ${trimmedQ}\n\nRetrieved Evidence:\n${evidenceBlock}`, {
        systemPrompt:
          'Answer the question using ONLY the provided file excerpts. Cite filenames and page numbers. If the excerpts do not contain the answer, say so.',
        temperature: 0.2,
        feature: 'askmyfiles',
      });
      return {
        answer: res.text,
        citations,
        mode: 'External Generative AI',
      };
    } catch {
      // Fall back cleanly to local extractive answer
    }
  }

  if (settings?.aiEnabled && settings?.aiApiKey && settings.aiApiKey.trim().length > 10) {
    try {
      const endpoint = settings.aiEndpoint?.trim() || 'https://api.openai.com/v1/chat/completions';
      const model = settings.aiModel?.trim() || 'gpt-4o-mini';
      const evidenceBlock = citations
        .map(
          (c, i) =>
            `[${i + 1}] File: ${c.fileName}${c.page ? ` (Page ${c.page})` : ''}\nExcerpt: ${c.snippet}`
        )
        .join('\n\n');

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.aiApiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content:
                'Answer the question using ONLY the provided file excerpts. Cite filenames and page numbers. If the excerpts do not contain the answer, say so.',
            },
            {
              role: 'user',
              content: `Question: ${trimmedQ}\n\nRetrieved Evidence:\n${evidenceBlock}`,
            },
          ],
          temperature: 0.2,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        const content = data?.choices?.[0]?.message?.content;
        if (content) {
          return {
            answer: content,
            citations,
            mode: 'External Generative AI',
          };
        }
      }
    } catch {
      // Fall back cleanly to local extractive answer
    }
  }

  // Construct honest extractive answer from retrieved evidence
  const uniqueFileNames = Array.from(new Set(citations.map((c) => c.fileName)));
  const evidenceLines = citations.map(
    (c) =>
      `• ${c.fileName}${c.page ? ` (p. ${c.page})` : ''}: "${c.snippet}"`
  );

  const answer = [
    `Found relevant evidence across ${uniqueFileNames.length} file(s) (${uniqueFileNames.join(', ')}):`,
    '',
    ...evidenceLines,
  ].join('\n');

  return {
    answer,
    citations,
    mode: 'Local Extractive Retrieval',
  };
}
