import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSearch,
  FileStack,
  Image as ImageIcon,
  Scissors,
  Sliders,
  Wrench,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { getImageDimensions, processImage } from '../../services/imageService';
import { extractPdfText, mergePdfs, optimizePdf, splitPdf } from '../../services/pdfService';
import { formatBytes } from '../../utils/format';
import { computeSHA256 } from '../../utils/hash';

type ForgeTab = 'merge' | 'split' | 'optimize' | 'image' | 'inspect';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const FileForgeView: React.FC = () => {
  const { uploadFiles, logActivity, pushToast } = useFileverse();
  const [tab, setTab] = useState<ForgeTab>('merge');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Merge state
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);

  // Split state
  const [splitFile, setSplitFile] = useState<File | null>(null);
  const [splitRange, setSplitRange] = useState('1-2');

  // Optimize state
  const [optFile, setOptFile] = useState<File | null>(null);
  const [optResult, setOptResult] = useState<{ original: number; next: number } | null>(null);

  // Image state
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgFormat, setImgFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/webp');
  const [imgQuality, setImgQuality] = useState(0.85);
  const [imgWidth, setImgWidth] = useState('');
  const [imgHeight, setImgHeight] = useState('');

  // Inspector state
  const [inspectInfo, setInspectInfo] = useState<{
    name: string;
    size: number;
    mime: string;
    hash: string;
    extra: string;
  } | null>(null);

  const clearFeedback = () => {
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleMerge = async () => {
    clearFeedback();
    setBusy(true);
    try {
      const mergedBytes = await mergePdfs(mergeFiles);
      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      const outName = `merged_${Date.now()}.pdf`;
      triggerDownload(blob, outName);
      await uploadFiles([new File([blob], outName, { type: 'application/pdf' })]);
      await logActivity('Merged PDFs in FileForge', `${mergeFiles.length} files → ${outName}`, 'fileforge');
      setStatusMsg(`Merged ${mergeFiles.length} PDFs (${formatBytes(blob.size)}) and downloaded ${outName}.`);
      pushToast({ type: 'success', title: 'PDF Merge Complete' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF merge failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSplit = async () => {
    if (!splitFile) return;
    clearFeedback();
    setBusy(true);
    try {
      const res = await splitPdf(splitFile, splitRange);
      const blob = new Blob([res.bytes], { type: 'application/pdf' });
      const outName = `${splitFile.name.replace(/\.pdf$/i, '')}_pages_${splitRange.replace(/\s+/g, '')}.pdf`;
      triggerDownload(blob, outName);
      await logActivity('Split PDF in FileForge', `${splitFile.name} (${res.pageCount} pages)`, 'fileforge');
      setStatusMsg(`Extracted ${res.pageCount} page(s) into ${outName} (${formatBytes(blob.size)}).`);
      pushToast({ type: 'success', title: 'PDF Split Complete' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF split failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleOptimize = async () => {
    if (!optFile) return;
    clearFeedback();
    setBusy(true);
    try {
      const res = await optimizePdf(optFile);
      const blob = new Blob([res.bytes], { type: 'application/pdf' });
      const outName = `${optFile.name.replace(/\.pdf$/i, '')}_optimized.pdf`;
      triggerDownload(blob, outName);
      setOptResult({ original: res.originalSize, next: res.newSize });
      await logActivity('Optimized PDF in FileForge', optFile.name, 'fileforge');
      setStatusMsg(
        `Processed ${optFile.name}: ${formatBytes(res.originalSize)} → ${formatBytes(res.newSize)}.`
      );
      pushToast({ type: 'success', title: 'PDF Optimization Complete' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF optimization failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleImageProcess = async () => {
    if (!imgFile) return;
    clearFeedback();
    setBusy(true);
    try {
      const outBlob = await processImage(imgFile, {
        format: imgFormat,
        quality: imgQuality,
        width: imgWidth ? Number(imgWidth) : undefined,
        height: imgHeight ? Number(imgHeight) : undefined,
      });
      const ext = imgFormat.split('/')[1];
      const base = imgFile.name.replace(/\.[^.]+$/, '');
      const outName = `${base}_converted.${ext}`;
      triggerDownload(outBlob, outName);
      await uploadFiles([new File([outBlob], outName, { type: imgFormat })]);
      await logActivity('Processed image in FileForge', outName, 'fileforge');
      setStatusMsg(`Converted ${imgFile.name} → ${outName} (${formatBytes(outBlob.size)}).`);
      pushToast({ type: 'success', title: 'Image Processed' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image processing failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleInspect = async (file: File) => {
    clearFeedback();
    setBusy(true);
    try {
      const hash = await computeSHA256(file);
      let extra = `Last modified: ${new Date(file.lastModified).toLocaleString()}`;
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        try {
          const pdf = await extractPdfText(file);
          extra += ` • Pages: ${pdf.pageCount} • Extracted chars: ${pdf.text.length}`;
        } catch {
          extra += ' • Could not parse PDF structure';
        }
      } else if (file.type.startsWith('image/')) {
        try {
          const dims = await getImageDimensions(file);
          extra += ` • Dimensions: ${dims.width}×${dims.height}px`;
        } catch {
          // ignore
        }
      }
      setInspectInfo({
        name: file.name,
        size: file.size,
        mime: file.type || 'application/octet-stream',
        hash,
        extra,
      });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: ForgeTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'merge', label: 'PDF Merge', icon: FileStack },
    { id: 'split', label: 'PDF Split', icon: Scissors },
    { id: 'optimize', label: 'PDF Optimize', icon: Sliders },
    { id: 'image', label: 'Image Convert & Resize', icon: ImageIcon },
    { id: 'inspect', label: 'File Inspector', icon: FileSearch },
  ];

  return (
    <div className="page-transition space-y-6">
      <div className="glass-card rounded-2xl p-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
          <Wrench className="h-3.5 w-3.5" />
          FileForge • Client-Side Processing Studio
        </div>
        <h2 className="mt-2 text-xl font-extrabold text-white">Real Browser-Based File Processing</h2>
        <p className="mt-0.5 text-xs text-[#8E9BB8]">
          Powered locally by <code className="text-[#00E5FF]">pdf-lib</code>,{' '}
          <code className="text-[#00E5FF]">pdfjs-dist</code>, and HTML5 Canvas. No server uploads required.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  clearFeedback();
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  tab === t.id
                    ? 'neon-border-active bg-[#3478FF]/20 text-white'
                    : 'border border-white/10 bg-[#070B18] text-[#8E9BB8] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#00E5FF]" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback banners */}
      {statusMsg && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/15 p-4 text-xs text-[#A7F3D0]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-[#FF5263]/40 bg-[#FF5263]/15 p-4 text-xs text-[#FECACA]">
          {errorMsg}
        </div>
      )}

      {/* Tab Content */}
      <div className="glass-card rounded-2xl p-6">
        {tab === 'merge' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">Merge Multiple PDFs</h3>
            <p className="text-xs text-[#8E9BB8]">Select 2 or more PDF files from your computer to combine into a single PDF.</p>
            <input
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={(e) => setMergeFiles(Array.from(e.target.files || []))}
              className="block w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-[#8E9BB8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#3478FF]/25 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            {mergeFiles.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs">
                {mergeFiles.map((f, idx) => (
                  <div key={`${f.name}-${idx}`} className="flex justify-between text-[#E2E8F0]">
                    <span>{idx + 1}. {f.name}</span>
                    <span className="text-[#8E9BB8]">{formatBytes(f.size)}</span>
                  </div>
                ))}
              </div>
            )}
            <button
              onClick={handleMerge}
              disabled={busy || mergeFiles.length < 2}
              className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {busy ? 'Merging PDFs...' : 'Merge & Download PDF'}
            </button>
          </div>
        )}

        {tab === 'split' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">Split / Extract PDF Pages</h3>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => setSplitFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-[#8E9BB8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#3478FF]/25 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            <div>
              <label className="mb-1 block text-xs text-[#8E9BB8]">Page Ranges (1-based, e.g. 1-2, 4)</label>
              <input
                type="text"
                value={splitRange}
                onChange={(e) => setSplitRange(e.target.value)}
                className="w-full max-w-xs rounded-xl border border-white/15 bg-[#070B18] px-3.5 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
            <button
              onClick={handleSplit}
              disabled={busy || !splitFile}
              className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Scissors className="h-4 w-4" />
              {busy ? 'Splitting...' : 'Extract Pages & Download'}
            </button>
          </div>
        )}

        {tab === 'optimize' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">Optimize PDF Structure</h3>
            <p className="text-xs text-[#8E9BB8]">
              Re-serializes PDFs with object stream compression and strips redundant metadata tags.
            </p>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                setOptFile(e.target.files?.[0] || null);
                setOptResult(null);
              }}
              className="block w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-[#8E9BB8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#3478FF]/25 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            {optResult && (
              <div className="rounded-xl border border-[#00E5FF]/30 bg-[#070B18] p-3 text-xs text-white">
                Original: {formatBytes(optResult.original)} → Optimized: {formatBytes(optResult.next)}
              </div>
            )}
            <button
              onClick={handleOptimize}
              disabled={busy || !optFile}
              className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Sliders className="h-4 w-4" />
              {busy ? 'Optimizing...' : 'Optimize & Download'}
            </button>
          </div>
        )}

        {tab === 'image' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">Image Format Converter & Resizer</h3>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setImgFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-[#8E9BB8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#3478FF]/25 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-[#8E9BB8]">Target Format</label>
                <select
                  value={imgFormat}
                  onChange={(e) => setImgFormat(e.target.value as typeof imgFormat)}
                  className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                >
                  <option value="image/webp">WebP</option>
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPEG</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#8E9BB8]">Quality ({Math.round(imgQuality * 100)}%)</label>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={imgQuality}
                  onChange={(e) => setImgQuality(Number(e.target.value))}
                  className="mt-2 w-full accent-[#00E5FF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#8E9BB8]">Width (px, optional)</label>
                <input
                  type="number"
                  min="1"
                  value={imgWidth}
                  onChange={(e) => setImgWidth(e.target.value)}
                  placeholder="Auto"
                  className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#8E9BB8]">Height (px, optional)</label>
                <input
                  type="number"
                  min="1"
                  value={imgHeight}
                  onChange={(e) => setImgHeight(e.target.value)}
                  placeholder="Auto"
                  className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <button
              onClick={handleImageProcess}
              disabled={busy || !imgFile}
              className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {busy ? 'Converting...' : 'Convert & Download'}
            </button>
          </div>
        )}

        {tab === 'inspect' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">File Information Inspector</h3>
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleInspect(f);
              }}
              className="block w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-[#8E9BB8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#3478FF]/25 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            {inspectInfo && (
              <div className="space-y-2 rounded-xl border border-[#3478FF]/30 bg-[#070B18] p-4 text-xs">
                <div><span className="text-[#8E9BB8]">Filename:</span> <strong className="text-white">{inspectInfo.name}</strong></div>
                <div><span className="text-[#8E9BB8]">Size:</span> <strong className="text-white">{formatBytes(inspectInfo.size)} ({inspectInfo.size.toLocaleString()} bytes)</strong></div>
                <div><span className="text-[#8E9BB8]">MIME Type:</span> <code className="text-[#00E5FF]">{inspectInfo.mime}</code></div>
                <div><span className="text-[#8E9BB8]">Details:</span> <span className="text-white">{inspectInfo.extra}</span></div>
                <div>
                  <span className="text-[#8E9BB8]">SHA-256:</span>
                  <div className="mt-0.5 break-all font-mono text-[11px] text-[#D6B66A]">{inspectInfo.hash}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
