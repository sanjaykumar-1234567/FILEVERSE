import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  FolderCheck,
  Hash,
  Lightbulb,
  ListChecks,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Tag,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { analyzeDocument, answerDocumentQuestion } from '../../services/aiService';
import { extractPdfText } from '../../services/pdfService';
import { storageAdapter } from '../../services/storageAdapter';
import { FileRecord, StructuredSummary, SummaryLength } from '../../types/fileverse';
import { formatBytes } from '../../utils/format';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  mode?: string;
}

const LENGTH_OPTIONS: Array<{ id: SummaryLength; label: string; hint: string }> = [
  { id: 'short', label: 'Short', hint: '3–5 sentences' },
  { id: 'medium', label: 'Medium', hint: '2–4 paragraphs' },
  { id: 'detailed', label: 'Detailed', hint: 'All sections' },
];

function formatSummaryAsText(doc: FileRecord, summary: StructuredSummary): string {
  const lines: string[] = [
    `FILEVERSE DocuMind Summary`,
    `Document: ${doc.name}`,
    `Mode: ${summary.mode === 'external-abstractive' ? 'External Generative AI (Abstractive)' : 'Local Extractive NLP'}`,
    `Length: ${summary.length.toUpperCase()}`,
    `Pages Analyzed: ${summary.analyzedPages} / ${summary.totalPages}`,
    `Generated: ${new Date(summary.generatedAt).toLocaleString()}`,
    '',
    '=== EXECUTIVE SUMMARY ===',
    summary.executiveSummary,
  ];

  if (summary.keyPoints.length > 0) {
    lines.push('', '=== KEY POINTS ===');
    summary.keyPoints.forEach((kp) => {
      const ref = kp.page ? ` (p. ${kp.page})` : '';
      lines.push(`- ${kp.text}${ref}`);
    });
  }

  if (summary.importantKeywords.length > 0) {
    lines.push('', '=== IMPORTANT KEYWORDS ===', summary.importantKeywords.join(', '));
  }

  if (summary.factsDatesNumbers.length > 0) {
    lines.push('', '=== IMPORTANT FACTS, DATES & NUMBERS ===');
    summary.factsDatesNumbers.forEach((f) => {
      const ref = f.page ? ` (p. ${f.page})` : '';
      lines.push(`- ${f.text}${ref}`);
    });
  }

  if (summary.mainFindings.length > 0) {
    lines.push('', '=== MAIN FINDINGS ===');
    summary.mainFindings.forEach((mf) => {
      const ref = mf.page ? ` (p. ${mf.page})` : '';
      lines.push(`- ${mf.text}${ref}`);
    });
  }

  if (summary.conclusion) {
    lines.push('', '=== CONCLUSION ===', summary.conclusion);
  }

  if (summary.sectionSummaries && summary.sectionSummaries.length > 0) {
    lines.push('', '=== SECTION COVERAGE ===');
    summary.sectionSummaries.forEach((sec) => {
      const pagesLabel = sec.pages.length > 0 ? ` [Pages ${sec.pages.join(', ')}]` : '';
      lines.push(`\n[${sec.title}]${pagesLabel}`, sec.summary);
    });
  }

  return lines.join('\n');
}

export const DocuMindView: React.FC = () => {
  const {
    files,
    folders,
    settings,
    uploadFiles,
    updateFile,
    createFolder,
    logActivity,
    pushToast,
  } = useFileverse();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docFiles = useMemo(
    () => files.filter((f) => f.category === 'Document' || f.category === 'Spreadsheet' || f.category === 'Code'),
    [files]
  );

  const [selectedId, setSelectedId] = useState<string | null>(() => docFiles[0]?.id || null);
  const selectedDoc = useMemo(
    () => docFiles.find((d) => d.id === selectedId) || docFiles[0] || null,
    [docFiles, selectedId]
  );

  const [summaryLength, setSummaryLength] = useState<SummaryLength>('medium');
  const [analyzing, setAnalyzing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<Record<string, ChatMessage[]>>({});

  const externalAiActive = Boolean(settings.aiEnabled && settings.aiApiKey && settings.aiApiKey.trim().length > 10);

  const handleUploadDoc = async (list: FileList) => {
    const uploaded = await uploadFiles(list);
    if (uploaded.length > 0) {
      setSelectedId(uploaded[0].id);
    }
  };

  const runSummarization = async (doc: FileRecord, targetLength: SummaryLength) => {
    setAnalyzing(true);
    try {
      let textToAnalyze = doc.extractedText || '';
      let pagesToAnalyze = doc.pageTexts;
      let pageCount = doc.pageCount;

      // If this is a PDF without per-page extraction yet, try re-extracting all pages from IndexedDB blob
      const isPdf = doc.extension === 'pdf' || doc.mimeType === 'application/pdf';
      if (isPdf && (!pagesToAnalyze || pagesToAnalyze.length === 0) && !doc.isDemo) {
        try {
          const blob = await storageAdapter.getFileBlob(doc.id);
          if (blob) {
            const pdfRes = await extractPdfText(blob);
            textToAnalyze = pdfRes.text;
            pagesToAnalyze = pdfRes.pages;
            pageCount = pdfRes.pageCount;
          }
        } catch {
          // Proceed with existing extractedText if blob re-extraction fails
        }
      }

      const res = await analyzeDocument(doc.name, textToAnalyze, settings, {
        pages: pagesToAnalyze,
        length: targetLength,
      });

      const mergedTags = Array.from(new Set([...doc.tags, ...res.suggestedTags]));
      await updateFile({
        ...doc,
        extractedText: textToAnalyze,
        pageCount,
        pageTexts: pagesToAnalyze,
        aiCategory: res.aiCategory,
        suggestedFolder: res.suggestedFolder,
        summary: res.summary,
        structuredSummary: res.structuredSummary,
        keyEntities: res.keyEntities,
        tags: mergedTags,
      });

      await logActivity(`Summarized (${targetLength})`, doc.name, 'documind');

      if (res.externalAiError) {
        pushToast({
          type: 'warning',
          title: 'Fell back to local summarization',
          description: res.externalAiError,
        });
      } else {
        pushToast({
          type: 'success',
          title: `${targetLength.charAt(0).toUpperCase() + targetLength.slice(1)} summary ready`,
          description: res.usedExternalAI
            ? 'Generated via external AI (chunked abstractive).'
            : `Analyzed ${res.structuredSummary.analyzedPages} page(s) locally using DocuMind NLP.`,
        });
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLengthChange = async (newLength: SummaryLength) => {
    setSummaryLength(newLength);
    if (selectedDoc) {
      await runSummarization(selectedDoc, newLength);
    }
  };

  const handleRegenerate = async () => {
    if (!selectedDoc) return;
    await runSummarization(selectedDoc, summaryLength);
  };

  const activeStructured: StructuredSummary | null = useMemo(() => {
    if (!selectedDoc) return null;
    if (selectedDoc.structuredSummary) return selectedDoc.structuredSummary;
    if (!selectedDoc.summary) return null;
    return {
      length: summaryLength,
      mode: 'local-extractive',
      executiveSummary: selectedDoc.summary,
      keyPoints: [],
      importantKeywords: selectedDoc.tags || [],
      factsDatesNumbers: [],
      mainFindings: [],
      conclusion: '',
      analyzedPages: selectedDoc.pageCount || 1,
      totalPages: selectedDoc.pageCount || 1,
      generatedAt: selectedDoc.lastModified,
    };
  }, [selectedDoc, summaryLength]);

  const handleCopySummary = async () => {
    if (!selectedDoc || !activeStructured) return;
    const text = formatSummaryAsText(selectedDoc, activeStructured);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    pushToast({ type: 'success', title: 'Summary copied to clipboard' });
  };

  const handleDownloadTxt = () => {
    if (!selectedDoc || !activeStructured) return;
    const text = formatSummaryAsText(selectedDoc, activeStructured);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedDoc.name.replace(/\.[^.]+$/, '')}-summary-${activeStructured.length}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({ type: 'success', title: 'Downloaded TXT summary' });
  };

  const handleApplySuggestedFolder = async () => {
    if (!selectedDoc?.suggestedFolder) return;
    let targetFolder = folders.find(
      (fld) => fld.name.toLowerCase() === selectedDoc.suggestedFolder!.toLowerCase()
    );
    if (!targetFolder) {
      targetFolder = await createFolder(selectedDoc.suggestedFolder, null, '#3478FF');
    }
    await updateFile({ ...selectedDoc, folderId: targetFolder.id });
    pushToast({
      type: 'success',
      title: `Moved to "${targetFolder.name}"`,
    });
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !question.trim()) return;
    const q = question.trim();
    setQuestion('');
    const docId = selectedDoc.id;

    setChatHistory((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] || []), { role: 'user', content: q }],
    }));

    setAsking(true);
    try {
      const res = await answerDocumentQuestion(
        q,
        selectedDoc.name,
        selectedDoc.extractedText || selectedDoc.summary || '',
        settings,
        selectedDoc.pageTexts
      );
      setChatHistory((prev) => ({
        ...prev,
        [docId]: [
          ...(prev[docId] || []),
          {
            role: 'assistant',
            content: res.answer,
            mode: res.usedExternalAI ? 'External LLM' : 'Local Grounded Retrieval',
          },
        ],
      }));
    } finally {
      setAsking(false);
    }
  };

  const activeChat = selectedDoc ? chatHistory[selectedDoc.id] || [] : [];

  return (
    <div className="page-transition space-y-5">
      {/* Header Banner */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <BrainCircuit className="h-3.5 w-3.5" />
            DocuMind AI • Full-Document Intelligence
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Document Summarizer & Q&A</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Extracts and analyzes every page locally with extractive NLP, page-level citations, and optional opt-in LLM summarization.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,.json,.rtf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleUploadDoc(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Upload className="h-4 w-4" />
            Upload Document
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Document List */}
        <div className="glass-card rounded-2xl p-4 lg:col-span-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#8E9BB8]">
            Indexed Documents ({docFiles.length})
          </h3>
          <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
            {docFiles.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#8E9BB8]">
                No documents yet. Upload a PDF or TXT file to begin.
              </p>
            ) : (
              docFiles.map((doc) => {
                const isSelected = selectedDoc?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    onClick={() => setSelectedId(doc.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'neon-border-active bg-[#3478FF]/18'
                        : 'border-white/5 bg-[#070B18]/70 hover:border-[#3478FF]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-white">{doc.name}</span>
                      {doc.isDemo && (
                        <span className="shrink-0 rounded bg-[#D6B66A]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#D6B66A]">
                          DEMO
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#8E9BB8]">
                      <span className="text-[#00E5FF]">{doc.aiCategory || doc.category}</span>
                      <span>
                        {doc.pageCount ? `${doc.pageCount}p • ` : ''}
                        {formatBytes(doc.size)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Document Insights + Structured Summary + Q&A */}
        <div className="space-y-5 lg:col-span-8">
          {!selectedDoc ? (
            <div className="glass-card flex h-64 items-center justify-center rounded-2xl text-sm text-[#8E9BB8]">
              Select a document to view AI insights and chat.
            </div>
          ) : (
            <>
              <div className="glass-card rounded-2xl p-5">
                {/* Document Title & Actions */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-white">{selectedDoc.name}</h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-lg bg-[#3478FF]/20 px-2.5 py-0.5 font-semibold text-[#00E5FF]">
                        {selectedDoc.aiCategory || 'Uncategorized'}
                      </span>
                      {activeStructured && (
                        <span
                          className={`rounded-lg px-2.5 py-0.5 text-[11px] font-semibold ${
                            activeStructured.mode === 'external-abstractive'
                              ? 'border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#DDD6FE]'
                              : 'border border-white/10 bg-white/5 text-[#CBD5E1]'
                          }`}
                        >
                          {activeStructured.mode === 'external-abstractive'
                            ? 'External Generative AI'
                            : 'Local Extractive NLP'}
                        </span>
                      )}
                      {activeStructured && activeStructured.totalPages > 0 && (
                        <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-[#8E9BB8]">
                          {activeStructured.analyzedPages}/{activeStructured.totalPages} pages analyzed
                        </span>
                      )}
                      {selectedDoc.suggestedFolder && (
                        <button
                          onClick={handleApplySuggestedFolder}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/35 bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/25"
                        >
                          <FolderCheck className="h-3.5 w-3.5" />
                          Move to &quot;{selectedDoc.suggestedFolder}&quot;
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleCopySummary}
                      disabled={!activeStructured || analyzing}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      onClick={handleDownloadTxt}
                      disabled={!activeStructured || analyzing}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download TXT
                    </button>
                    <button
                      onClick={handleRegenerate}
                      disabled={analyzing}
                      className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${analyzing ? 'animate-spin' : ''}`} />
                      {analyzing ? 'Summarizing...' : 'Regenerate'}
                    </button>
                  </div>
                </div>

                {/* Length Controls */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B18]/70 p-2.5">
                  <span className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#8E9BB8]">
                    Summary Length
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {LENGTH_OPTIONS.map((opt) => {
                      const active = (activeStructured?.length || summaryLength) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={analyzing}
                          onClick={() => handleLengthChange(opt.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#3478FF] text-white shadow-sm'
                              : 'bg-white/5 text-[#8E9BB8] hover:bg-white/10 hover:text-white'
                          } disabled:opacity-50`}
                        >
                          {opt.label}{' '}
                          <span className="ml-1 text-[10px] opacity-75">({opt.hint})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Loading Indicator */}
                {analyzing && (
                  <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/10 p-4 text-xs text-[#00E5FF]">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <div>
                      <div className="font-bold">Analyzing entire document...</div>
                      <div className="text-[11px] text-[#CBD5E1]">
                        {externalAiActive
                          ? 'Chunking pages and generating abstractive summary via your configured AI endpoint.'
                          : 'Scoring sentences across all pages, extracting key points, facts, and section coverage locally.'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Warning Banner (API fallback or Scanned PDF) */}
                {!analyzing && activeStructured?.warning && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{activeStructured.warning}</span>
                  </div>
                )}

                {/* Structured Summary Sections */}
                {!analyzing && activeStructured ? (
                  <div className="mt-4 space-y-4">
                    {/* Executive Summary */}
                    <div className="rounded-xl border border-[#3478FF]/25 bg-[#070B18]/80 p-4">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#00E5FF]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Executive Summary
                      </div>
                      <div className="space-y-2.5 text-xs leading-relaxed text-[#E2E8F0] whitespace-pre-line">
                        {activeStructured.executiveSummary}
                      </div>
                    </div>

                    {/* Key Points */}
                    {activeStructured.keyPoints.length > 0 && (
                      <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-4">
                        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-white">
                          <ListChecks className="h-3.5 w-3.5 text-[#3478FF]" />
                          Key Points
                        </div>
                        <ul className="space-y-2 text-xs text-[#CBD5E1]">
                          {activeStructured.keyPoints.map((kp, idx) => (
                            <li key={idx} className="flex items-start justify-between gap-3 leading-relaxed">
                              <span className="flex gap-2">
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00E5FF]" />
                                <span>{kp.text}</span>
                              </span>
                              {kp.page && (
                                <span className="shrink-0 rounded bg-[#3478FF]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#00E5FF]">
                                  p. {kp.page}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Important Keywords */}
                    {activeStructured.importantKeywords.length > 0 && (
                      <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-4">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-white">
                          <Hash className="h-3.5 w-3.5 text-[#8B5CF6]" />
                          Important Keywords
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeStructured.importantKeywords.map((kw) => (
                            <span
                              key={kw}
                              className="rounded-lg border border-[#3478FF]/30 bg-[#3478FF]/10 px-2.5 py-1 text-[11px] font-medium text-[#93C5FD]"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Facts, Dates & Numbers + Main Findings */}
                    {(activeStructured.factsDatesNumbers.length > 0 ||
                      activeStructured.mainFindings.length > 0) && (
                      <div className="grid gap-4 md:grid-cols-2">
                        {activeStructured.factsDatesNumbers.length > 0 && (
                          <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-4">
                            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-white">
                              <Calendar className="h-3.5 w-3.5 text-[#10B981]" />
                              Important Facts, Dates &amp; Numbers
                            </div>
                            <ul className="space-y-2 text-xs text-[#CBD5E1]">
                              {activeStructured.factsDatesNumbers.map((fact, idx) => (
                                <li key={idx} className="flex items-start justify-between gap-2 leading-relaxed">
                                  <span>• {fact.text}</span>
                                  {fact.page && (
                                    <span className="shrink-0 rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                                      p. {fact.page}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {activeStructured.mainFindings.length > 0 && (
                          <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-4">
                            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-white">
                              <Lightbulb className="h-3.5 w-3.5 text-[#F59E0B]" />
                              Main Findings
                            </div>
                            <ul className="space-y-2 text-xs text-[#CBD5E1]">
                              {activeStructured.mainFindings.map((finding, idx) => (
                                <li key={idx} className="flex items-start justify-between gap-2 leading-relaxed">
                                  <span>• {finding.text}</span>
                                  {finding.page && (
                                    <span className="shrink-0 rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCD34D]">
                                      p. {finding.page}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Conclusion */}
                    {activeStructured.conclusion && (
                      <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/5 p-4">
                        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#10B981]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Conclusion
                        </div>
                        <p className="text-xs leading-relaxed text-[#E2E8F0]">{activeStructured.conclusion}</p>
                      </div>
                    )}

                    {/* Section-by-Section Coverage (Detailed / Multi-section) */}
                    {activeStructured.sectionSummaries && activeStructured.sectionSummaries.length > 0 && (
                      <div className="rounded-xl border border-white/10 bg-[#070B18]/70 p-4">
                        <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-white">
                          <BookOpen className="h-3.5 w-3.5 text-[#00E5FF]" />
                          Section-by-Section Coverage
                        </div>
                        <div className="space-y-3">
                          {activeStructured.sectionSummaries.map((sec, idx) => (
                            <div key={idx} className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#00E5FF]">{sec.title}</span>
                                {sec.pages.length > 0 && (
                                  <span className="text-[10px] text-[#8E9BB8]">
                                    Page{sec.pages.length > 1 ? 's' : ''} {sec.pages.join(', ')}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs leading-relaxed text-[#CBD5E1]">{sec.summary}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  !analyzing && (
                    <div className="mt-4 rounded-xl border border-[#3478FF]/20 bg-[#070B18]/80 p-4 text-xs text-[#8E9BB8]">
                      Click <strong className="text-white">Regenerate</strong> to analyze this document across all pages.
                    </div>
                  )
                )}

                {/* Entities & Tags */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E9BB8]">
                      Key Extracted Entities
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDoc.keyEntities && selectedDoc.keyEntities.length > 0 ? (
                        selectedDoc.keyEntities.map((ent) => (
                          <span
                            key={ent}
                            className="rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/15 px-2 py-0.5 text-[11px] text-[#DDD6FE]"
                          >
                            {ent}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#8E9BB8]">None detected</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#8E9BB8]">
                      <Tag className="h-3 w-3" /> Suggested Tags
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDoc.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-lg border border-[#3478FF]/25 bg-[#3478FF]/10 px-2 py-0.5 text-[11px] text-[#00E5FF]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Extracted Text Snippet */}
                {selectedDoc.extractedText && (
                  <details className="mt-4 rounded-xl border border-white/10 bg-[#070B18]/70 p-3">
                    <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#8E9BB8] hover:text-white">
                      <FileText className="h-3.5 w-3.5 text-[#3478FF]" />
                      View Extracted Text ({selectedDoc.extractedText.length.toLocaleString()} chars)
                    </summary>
                    <pre className="mt-2 max-h-44 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-[#CBD5E1]">
                      {selectedDoc.extractedText}
                    </pre>
                  </details>
                )}
              </div>

              {/* AI Document Chat */}
              <div className="glass-card rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#00E5FF]" />
                    <h3 className="text-sm font-bold text-white">Ask DocuMind About This File</h3>
                  </div>
                  <span className="text-[11px] text-[#8E9BB8]">
                    {externalAiActive ? 'External AI Enabled' : 'Local Grounded Mode'}
                  </span>
                </div>

                <div className="mb-3 max-h-56 space-y-2.5 overflow-y-auto rounded-xl border border-white/10 bg-[#070B18]/80 p-3">
                  {activeChat.length === 0 ? (
                    <p className="text-xs text-[#8E9BB8]">
                      Ask a question like &quot;What are the main findings?&quot;, &quot;What is the total amount?&quot;, or &quot;What does the conclusion say?&quot;.
                    </p>
                  ) : (
                    activeChat.map((msg, i) => (
                      <div
                        key={i}
                        className={`rounded-xl p-2.5 text-xs ${
                          msg.role === 'user'
                            ? 'ml-8 bg-[#3478FF]/25 text-white'
                            : 'mr-8 border border-[#00E5FF]/20 bg-[#0D1528] text-[#E2E8F0]'
                        }`}
                      >
                        <div className="leading-relaxed">{msg.content}</div>
                        {msg.mode && (
                          <div className="mt-1 text-[10px] text-[#8E9BB8]">Source: {msg.mode}</div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAskQuestion} className="flex gap-2">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={`Ask about ${selectedDoc.name}...`}
                    className="flex-1 rounded-xl border border-[#3478FF]/30 bg-[#070B18] px-3.5 py-2.5 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {asking ? 'Thinking...' : 'Ask'}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
