import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CopyCheck,
  Eye,
  Image as ImageIcon,
  ScanText,
  Search,
  Tag,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { runImageOCR } from '../../services/imageService';
import { storageAdapter } from '../../services/storageAdapter';
import { FileRecord } from '../../types/fileverse';
import { getDemoImageDataUrl } from '../../utils/demoData';
import { formatBytes } from '../../utils/format';

const ImageThumbnail: React.FC<{ file: FileRecord; onOpen: () => void }> = ({ file, onOpen }) => {
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    let revoke: string | null = null;
    if (file.isDemo) {
      setSrc(getDemoImageDataUrl(file));
      return;
    }
    storageAdapter.getFileBlob(file.id).then((blob) => {
      if (blob) {
        revoke = URL.createObjectURL(blob);
        setSrc(revoke);
      }
    });
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [file]);

  return (
    <button
      onClick={onOpen}
      className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#070B18]"
    >
      {src ? (
        <img src={src} alt={file.name} className="h-full w-full object-cover transition duration-300 hover:scale-105" />
      ) : (
        <div className="flex h-full items-center justify-center text-[#8E9BB8]">
          <ImageIcon className="h-8 w-8" />
        </div>
      )}
      <span className="absolute right-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#00E5FF]">
        {file.extension || 'IMG'}
      </span>
    </button>
  );
};

export const SnapSortView: React.FC = () => {
  const { files, uploadFiles, updateFile, setPreviewFile, logActivity, pushToast } = useFileverse();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [extFilter, setExtFilter] = useState('all');
  const [ocrRunningId, setOcrRunningId] = useState<string | null>(null);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [editingDescId, setEditingDescId] = useState<string | null>(null);
  const [descInput, setDescInput] = useState('');

  const images = useMemo(() => files.filter((f) => f.category === 'Image'), [files]);

  const extensions = useMemo(
    () => Array.from(new Set(images.map((i) => i.extension.toLowerCase()).filter(Boolean))),
    [images]
  );

  const duplicateHashes = useMemo(() => {
    const counts = new Map<string, number>();
    images.forEach((img) => {
      if (img.hash) counts.set(img.hash, (counts.get(img.hash) || 0) + 1);
    });
    const dups = new Set<string>();
    counts.forEach((cnt, h) => {
      if (cnt > 1) dups.add(h);
    });
    return dups;
  }, [images]);

  const filteredImages = useMemo(() => {
    return images.filter((img) => {
      if (extFilter !== 'all' && img.extension.toLowerCase() !== extFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          img.name.toLowerCase().includes(q) ||
          img.tags.some((t) => t.toLowerCase().includes(q)) ||
          (img.ocrText || '').toLowerCase().includes(q) ||
          (img.description || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [images, extFilter, search]);

  const handleRunOcr = async (img: FileRecord) => {
    setOcrRunningId(img.id);
    setOcrProgress(0);
    try {
      const source = img.isDemo
        ? getDemoImageDataUrl(img)
        : await storageAdapter.getFileBlob(img.id);

      if (!source) {
        pushToast({ type: 'error', title: 'Image data unavailable for OCR' });
        return;
      }

      const text = await runImageOCR(source, (pct) => setOcrProgress(pct));
      await updateFile({ ...img, ocrText: text || '(No readable text detected)' });
      await logActivity('Extracted OCR text', img.name, 'snapsort');
      pushToast({
        type: 'success',
        title: 'OCR Complete',
        description: text ? `Extracted ${text.length} characters.` : 'No text detected in image.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'OCR failed',
        description: err instanceof Error ? err.message : 'Tesseract error',
      });
    } finally {
      setOcrRunningId(null);
      setOcrProgress(0);
    }
  };

  const handleSaveDescription = async (img: FileRecord) => {
    await updateFile({ ...img, description: descInput.trim() });
    setEditingDescId(null);
    pushToast({ type: 'success', title: 'Description updated' });
  };

  return (
    <div className="page-transition space-y-6">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-3 py-1 text-[11px] font-semibold text-[#DDD6FE]">
            <ImageIcon className="h-3.5 w-3.5 text-[#8B5CF6]" />
            SnapSort • Image & Screenshot Organizer
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Visual Gallery & Client-Side OCR</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Browse previews, group by format, detect exact duplicate images, and extract searchable text with Tesseract OCR.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) uploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Upload className="h-4 w-4" />
            Upload Images
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9BB8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by filename, tag, or OCR text..."
            className="w-full rounded-xl border border-white/10 bg-[#070B18] py-2 pl-9 pr-3 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setExtFilter('all')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              extFilter === 'all' ? 'neon-border-active bg-[#3478FF]/20 text-white' : 'bg-[#070B18] text-[#8E9BB8]'
            }`}
          >
            All ({images.length})
          </button>
          {extensions.map((ext) => (
            <button
              key={ext}
              onClick={() => setExtFilter(ext)}
              className={`rounded-xl px-3 py-1.5 font-mono text-xs font-semibold uppercase ${
                extFilter === ext ? 'neon-border-active bg-[#3478FF]/20 text-white' : 'bg-[#070B18] text-[#8E9BB8]'
              }`}
            >
              .{ext}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {filteredImages.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-xs text-[#8E9BB8]">
          No images match your filter. Upload PNG, JPG, or WebP screenshots to organize them here.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredImages.map((img) => {
            const isDup = Boolean(img.hash && duplicateHashes.has(img.hash));
            const isRunning = ocrRunningId === img.id;
            return (
              <div key={img.id} className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
                <div>
                  <ImageThumbnail file={img} onOpen={() => setPreviewFile(img)} />

                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-bold text-white">{img.name}</h4>
                      <p className="text-[11px] text-[#8E9BB8]">
                        {formatBytes(img.size)}
                        {img.width && img.height ? ` • ${img.width}×${img.height}` : ''}
                      </p>
                    </div>
                    {isDup && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#D6B66A]/20 px-2 py-0.5 text-[10px] font-bold text-[#D6B66A]">
                        <CopyCheck className="h-3 w-3" /> DUP
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  {editingDescId === img.id ? (
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        value={descInput}
                        onChange={(e) => setDescInput(e.target.value)}
                        className="flex-1 rounded-lg border border-[#00E5FF]/40 bg-[#070B18] px-2 py-1 text-xs text-white"
                      />
                      <button
                        onClick={() => handleSaveDescription(img)}
                        className="rounded-lg bg-[#3478FF] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <p
                      onClick={() => {
                        setEditingDescId(img.id);
                        setDescInput(img.description || '');
                      }}
                      className="mt-2 cursor-pointer text-xs text-[#8E9BB8] hover:text-white"
                      title="Click to edit description"
                    >
                      {img.description || 'Click to add description...'}
                    </p>
                  )}

                  {/* OCR Text */}
                  {img.ocrText && (
                    <div className="mt-2.5 rounded-xl border border-[#8B5CF6]/25 bg-[#070B18]/80 p-2.5">
                      <div className="mb-1 text-[10px] font-bold uppercase text-[#8B5CF6]">OCR Text</div>
                      <p className="line-clamp-3 font-mono text-[11px] text-[#E2E8F0]">{img.ocrText}</p>
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {img.tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-[#8E9BB8]"
                      >
                        <Tag className="h-2.5 w-2.5" /> {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                  <button
                    onClick={() => handleRunOcr(img)}
                    disabled={isRunning}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-2.5 py-1.5 text-xs font-semibold text-[#DDD6FE] hover:bg-[#8B5CF6]/25 disabled:opacity-60"
                  >
                    <ScanText className="h-3.5 w-3.5" />
                    {isRunning ? `OCR ${ocrProgress}%` : img.ocrText ? 'Re-run OCR' : 'Extract OCR'}
                  </button>
                  <button
                    onClick={() => setPreviewFile(img)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#00E5FF] hover:underline"
                  >
                    <Eye className="h-3.5 w-3.5" /> Full View
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
