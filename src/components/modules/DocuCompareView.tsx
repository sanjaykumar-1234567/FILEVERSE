import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Download,
  FileDiff,
  Loader2,
  Minus,
  Plus,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  compareDocuments,
  ComparisonDocumentInput,
  DocumentComparisonResult,
  extractCompareInputFromFile,
  formatComparisonReportTxt,
  SUPPORTED_COMPARE_EXTENSIONS,
} from '../../services/comparisonService';
import { extractPdfText } from '../../services/pdfService';
import { storageAdapter } from '../../services/storageAdapter';
import { FileRecord } from '../../types/fileverse';

export const DocuCompareView: React.FC = () => {
  const { files, logActivity, pushToast } = useFileverse();

  const comparableDocs = useMemo(
    () => files.filter((f) => SUPPORTED_COMPARE_EXTENSIONS.has(f.extension.toLowerCase())),
    [files]
  );

  const [docAId, setDocAId] = useState<string>(() => comparableDocs[0]?.id || '');
  const [docBId, setDocBId] = useState<string>(() => comparableDocs[1]?.id || comparableDocs[0]?.id || '');
  const [uploadedA, setUploadedA] = useState<ComparisonDocumentInput | null>(null);
  const [uploadedB, setUploadedB] = useState<ComparisonDocumentInput | null>(null);

  const [comparing, setComparing] = useState(false);
  const [result, setResult] = useState<DocumentComparisonResult | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(true);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'modified'>('side-by-side');

  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  const resolveInputFromRecord = async (doc: FileRecord): Promise<ComparisonDocumentInput> => {
    const ext = doc.extension.toLowerCase();
    let text = doc.extractedText || '';
    let pages = doc.pageTexts;
    let isLikelyScanned = false;

    if (ext === 'pdf' && (!pages || pages.length === 0) && !doc.isDemo) {
      try {
        const blob = await storageAdapter.getFileBlob(doc.id);
        if (blob) {
          const pdfRes = await extractPdfText(blob);
          text = pdfRes.text;
          pages = pdfRes.pages;
          isLikelyScanned = pdfRes.isLikelyScanned;
        }
      } catch {
        // Use existing extractedText
      }
    }

    return {
      name: doc.name,
      extension: ext,
      text,
      pages,
      isLikelyScanned,
    };
  };

  const handleUploadSide = async (side: 'A' | 'B', file: File) => {
    try {
      const input = await extractCompareInputFromFile(file);
      if (side === 'A') setUploadedA(input);
      else setUploadedB(input);
      pushToast({
        type: 'success',
        title: `Loaded "${file.name}" for Document ${side}`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Unsupported or unreadable file',
        description: err instanceof Error ? err.message : 'Could not read file.',
      });
    }
  };

  const handleCompare = async () => {
    setComparing(true);
    try {
      let inputA: ComparisonDocumentInput | null = uploadedA;
      let inputB: ComparisonDocumentInput | null = uploadedB;

      if (!inputA) {
        const recA = comparableDocs.find((d) => d.id === docAId);
        if (recA) inputA = await resolveInputFromRecord(recA);
      }
      if (!inputB) {
        const recB = comparableDocs.find((d) => d.id === docBId);
        if (recB) inputB = await resolveInputFromRecord(recB);
      }

      if (!inputA || !inputB) {
        pushToast({
          type: 'warning',
          title: 'Select two documents',
          description: 'Choose two files from My Files or upload two PDF/TXT/MD/CSV files.',
        });
        return;
      }

      const comparison = compareDocuments(inputA, inputB);
      setResult(comparison);
      await logActivity('Compared documents', `${inputA.name} vs ${inputB.name}`, 'docucompare');
    } finally {
      setComparing(false);
    }
  };

  const handleDownloadReport = () => {
    if (!result) return;
    const txt = formatComparisonReportTxt(result);
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `docucompare-${result.docAName.replace(/\.[^.]+$/, '')}-vs-${result.docBName.replace(/\.[^.]+$/, '')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({ type: 'success', title: 'Comparison report downloaded' });
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <FileDiff className="h-3.5 w-3.5" />
            DocuCompare • Textual Diff Engine
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Side-by-Side Document Comparison</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Compare PDF, TXT, MD, or CSV files locally. Highlights additions, deletions, modified paragraphs, and changed dates or numbers.
          </p>
        </div>

        {result && (
          <button
            onClick={handleDownloadReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478FF]/40 bg-[#3478FF]/15 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25"
          >
            <Download className="h-4 w-4" />
            Download TXT Report
          </button>
        )}
      </div>

      {/* Document Selection */}
      <div className="glass-card rounded-2xl p-5">
        <div className="grid gap-4 md:grid-cols-2">
          {/* Document A */}
          <div className="rounded-xl border border-white/10 bg-[#070B18]/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8E9BB8]">
                Document A (Baseline)
              </span>
              <input
                ref={inputARef}
                type="file"
                accept=".pdf,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleUploadSide('A', e.target.files[0]);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => inputARef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#00E5FF] hover:bg-white/10"
              >
                <Upload className="h-3 w-3" /> Upload File
              </button>
            </div>

            {uploadedA ? (
              <div className="flex items-center justify-between rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-3 py-2 text-xs text-white">
                <span className="truncate font-semibold">{uploadedA.name} (Uploaded)</span>
                <button
                  onClick={() => setUploadedA(null)}
                  className="ml-2 text-[11px] text-[#8E9BB8] hover:text-white"
                >
                  Clear
                </button>
              </div>
            ) : (
              <select
                value={docAId}
                onChange={(e) => setDocAId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0D1528] px-3 py-2 text-xs text-white"
              >
                {comparableDocs.length === 0 && <option value="">No comparable files in My Files</option>}
                {comparableDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.extension.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Document B */}
          <div className="rounded-xl border border-white/10 bg-[#070B18]/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8E9BB8]">
                Document B (Comparison)
              </span>
              <input
                ref={inputBRef}
                type="file"
                accept=".pdf,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleUploadSide('B', e.target.files[0]);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => inputBRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#00E5FF] hover:bg-white/10"
              >
                <Upload className="h-3 w-3" /> Upload File
              </button>
            </div>

            {uploadedB ? (
              <div className="flex items-center justify-between rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-3 py-2 text-xs text-white">
                <span className="truncate font-semibold">{uploadedB.name} (Uploaded)</span>
                <button
                  onClick={() => setUploadedB(null)}
                  className="ml-2 text-[11px] text-[#8E9BB8] hover:text-white"
                >
                  Clear
                </button>
              </div>
            ) : (
              <select
                value={docBId}
                onChange={(e) => setDocBId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0D1528] px-3 py-2 text-xs text-white"
              >
                {comparableDocs.length === 0 && <option value="">No comparable files in My Files</option>}
                {comparableDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.extension.toUpperCase()})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            onClick={handleCompare}
            disabled={comparing}
            className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {comparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeftRight className="h-4 w-4" />}
            {comparing ? 'Comparing...' : 'Compare Documents'}
          </button>
        </div>
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-5">
          {result.warnings.length > 0 && (
            <div className="space-y-2">
              {result.warnings.map((w, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Metrics Row */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Textual Similarity</div>
              <div className="mt-1 text-2xl font-extrabold text-[#00E5FF]">{result.similarityPercentage}%</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Added Blocks</div>
              <div className="mt-1 text-2xl font-extrabold text-[#10B981]">+{result.addedBlocks.length}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Removed Blocks</div>
              <div className="mt-1 text-2xl font-extrabold text-red-400">-{result.removedBlocks.length}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Modified Paragraphs</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-300">{result.modifiedParagraphs.length}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Unchanged Blocks</div>
              <div className="mt-1 text-2xl font-extrabold text-white">{result.unchangedBlocks.length}</div>
            </div>
          </div>

          {/* Summary of Differences & Changed Dates/Numbers */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="glass-card rounded-2xl p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Summary of Important Differences
              </h3>
              <ul className="space-y-1.5 text-xs text-[#E2E8F0]">
                {result.summaryOfDifferences.map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
            </div>

            <div className="glass-card rounded-2xl p-4 space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#10B981]">
                <Calendar className="h-3.5 w-3.5" />
                Changed Dates &amp; Numbers
              </h3>
              {result.changedDatesAndNumbers.length === 0 ? (
                <p className="text-xs text-[#8E9BB8]">No differing dates, currencies, or percentages detected.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {result.changedDatesAndNumbers.map((item, idx) => (
                    <span
                      key={idx}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        item.side === 'added-in-b'
                          ? 'border border-[#10B981]/30 bg-[#10B981]/15 text-[#10B981]'
                          : 'border border-red-400/30 bg-red-500/15 text-red-300'
                      }`}
                    >
                      {item.side === 'added-in-b' ? '+' : '-'} {item.value}
                      {item.page ? <span className="opacity-75">(p.{item.page})</span> : null}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* View Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                onClick={() => setViewMode('side-by-side')}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  viewMode === 'side-by-side'
                    ? 'neon-btn-primary text-white'
                    : 'border border-white/10 bg-[#0D1528] text-[#8E9BB8]'
                }`}
              >
                Side-by-Side View
              </button>
              <button
                onClick={() => setViewMode('modified')}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  viewMode === 'modified'
                    ? 'neon-btn-primary text-white'
                    : 'border border-white/10 bg-[#0D1528] text-[#8E9BB8]'
                }`}
              >
                Modified Paragraphs ({result.modifiedParagraphs.length})
              </button>
            </div>

            {viewMode === 'side-by-side' && (
              <button
                onClick={() => setShowUnchanged((v) => !v)}
                className="rounded-xl border border-white/10 bg-[#0D1528] px-3 py-1.5 text-xs text-[#8E9BB8] hover:text-white"
              >
                {showUnchanged ? 'Hide Unchanged Sections' : 'Show Unchanged Sections'}
              </button>
            )}
          </div>

          {/* Side-by-side Diff Table */}
          {viewMode === 'side-by-side' && (
            <div className="glass-card overflow-hidden rounded-2xl">
              <div className="grid grid-cols-2 border-b border-white/10 bg-[#070B18] px-4 py-2.5 text-xs font-bold text-[#8E9BB8]">
                <div className="truncate pr-2">A: {result.docAName}</div>
                <div className="truncate pl-2">B: {result.docBName}</div>
              </div>

              <div className="max-h-[540px] divide-y divide-white/5 overflow-y-auto">
                {result.sideBySideRows
                  .filter((r) => showUnchanged || r.type !== 'equal')
                  .map((row, idx) => (
                    <div key={idx} className="grid grid-cols-1 md:grid-cols-2 text-xs">
                      {/* Left (A) */}
                      <div
                        className={`p-3 leading-relaxed border-b md:border-b-0 md:border-r border-white/5 ${
                          row.type === 'removed'
                            ? 'bg-red-500/12 text-red-200'
                            : row.type === 'modified'
                              ? 'bg-amber-500/10 text-amber-100'
                              : 'text-[#CBD5E1]'
                        }`}
                      >
                        {row.left ? (
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-start gap-1.5">
                              {row.type === 'removed' && <Minus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />}
                              <span>{row.left.text}</span>
                            </span>
                            {row.left.page && (
                              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#8E9BB8]">
                                p.{row.left.page}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8E9BB8]/40 italic">—</span>
                        )}
                      </div>

                      {/* Right (B) */}
                      <div
                        className={`p-3 leading-relaxed ${
                          row.type === 'added'
                            ? 'bg-[#10B981]/12 text-emerald-100'
                            : row.type === 'modified'
                              ? 'bg-amber-500/10 text-amber-100'
                              : 'text-[#CBD5E1]'
                        }`}
                      >
                        {row.right ? (
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-start gap-1.5">
                              {row.type === 'added' && <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />}
                              {row.type === 'modified' && row.wordDiff ? (
                                <span>
                                  {row.wordDiff.map((tok, tIdx) => (
                                    <span
                                      key={tIdx}
                                      className={
                                        tok.type === 'added'
                                          ? 'rounded bg-[#10B981]/30 px-0.5 text-emerald-100'
                                          : tok.type === 'removed'
                                            ? 'rounded bg-red-500/25 px-0.5 line-through text-red-200'
                                            : ''
                                      }
                                    >
                                      {tok.value}{' '}
                                    </span>
                                  ))}
                                </span>
                              ) : (
                                <span>{row.right.text}</span>
                              )}
                            </span>
                            {row.right.page && (
                              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#8E9BB8]">
                                p.{row.right.page}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8E9BB8]/40 italic">—</span>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Modified Paragraphs View */}
          {viewMode === 'modified' && (
            <div className="space-y-3">
              {result.modifiedParagraphs.length === 0 ? (
                <div className="glass-card rounded-2xl p-8 text-center text-xs text-[#8E9BB8]">
                  No modified paragraphs detected.
                </div>
              ) : (
                result.modifiedParagraphs.map((m, idx) => (
                  <div key={idx} className="glass-card rounded-2xl p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-[#8E9BB8]">
                      <span>Paragraph Change #{idx + 1}</span>
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300">
                        {m.similarity}% match
                      </span>
                    </div>
                    <div className="leading-relaxed text-[#E2E8F0]">
                      {m.wordDiff.map((tok, tIdx) => (
                        <span
                          key={tIdx}
                          className={
                            tok.type === 'added'
                              ? 'rounded bg-[#10B981]/30 px-1 text-emerald-100'
                              : tok.type === 'removed'
                                ? 'rounded bg-red-500/25 px-1 line-through text-red-200'
                                : ''
                          }
                        >
                          {tok.value}{' '}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
