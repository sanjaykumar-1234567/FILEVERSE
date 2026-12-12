import Tesseract from 'tesseract.js';

export interface ImageConversionOptions {
  format: 'image/png' | 'image/jpeg' | 'image/webp';
  quality: number; // 0.1 to 1.0
  width?: number;
  height?: number;
}

export async function getImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap !== 'undefined') {
    const bmp = await createImageBitmap(blob);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image dimensions.'));
    };
    img.src = url;
  });
}

function runImageWorker(blob: Blob, options: ImageConversionOptions): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/imageWorker.ts', import.meta.url), { type: 'module' });
    const id = Math.random().toString(36).slice(2);
    worker.onmessage = (e: MessageEvent<{ id: string; ok: boolean; blob?: Blob; error?: string }>) => {
      if (e.data.id !== id) return;
      worker.terminate();
      if (e.data.ok && e.data.blob) resolve(e.data.blob);
      else reject(new Error(e.data.error || 'Image Worker failed'));
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'Image Worker error'));
    };
    worker.postMessage({ id, blob, ...options });
  });
}

/**
 * Converts and/or resizes an image Blob off the main thread via OffscreenCanvas Web Worker,
 * falling back to main-thread Canvas if OffscreenCanvas is unsupported.
 */
export async function processImage(blob: Blob, options: ImageConversionOptions): Promise<Blob> {
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    try {
      return await runImageWorker(blob, options);
    } catch {
      // Fallback to main-thread Canvas
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image for processing.'));
      el.src = url;
    });

    const targetW = options.width && options.width > 0 ? options.width : img.naturalWidth;
    const targetH = options.height && options.height > 0 ? options.height : img.naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    if (options.format === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Canvas failed to encode target image format.'));
        },
        options.format,
        options.quality
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImageElement(source: Blob | string): Promise<{ img: HTMLImageElement; revokeUrl?: string }> {
  return new Promise((resolve, reject) => {
    const isBlob = typeof source !== 'string';
    const url = isBlob ? URL.createObjectURL(source) : source;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve({ img, revokeUrl: isBlob ? url : undefined });
    img.onerror = () => {
      if (isBlob) URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image for OCR preprocessing.'));
    };
    img.src = url;
  });
}

function computeOtsuThreshold(histogram: Uint32Array, totalPixels: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = totalPixels - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}

async function buildPreprocessedOcrCanvases(
  source: Blob | string
): Promise<{ normalizedCanvas: HTMLCanvasElement; binarizedCanvas: HTMLCanvasElement } | null> {
  if (typeof document === 'undefined') return null;

  const { img, revokeUrl } = await loadImageElement(source);
  try {
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    if (!origW || !origH) return null;

    // Upscale small images so tiny fonts are crisp for Tesseract (~300 DPI equivalent)
    const minTargetW = 1600;
    let scale = origW < minTargetW ? Math.min(2.8, minTargetW / origW) : 1;
    if (origW * scale > 3000) scale = 3000 / origW;
    if (origH * scale > 3000) scale = Math.min(scale, 3000 / origH);

    const w = Math.max(1, Math.round(origW * scale));
    const h = Math.max(1, Math.round(origH * scale));

    const normCanvas = document.createElement('canvas');
    normCanvas.width = w;
    normCanvas.height = h;
    const normCtx = normCanvas.getContext('2d', { willReadFrequently: true });
    if (!normCtx) return null;

    // Paint white background first for transparent PNGs
    normCtx.fillStyle = '#FFFFFF';
    normCtx.fillRect(0, 0, w, h);
    normCtx.imageSmoothingEnabled = true;
    normCtx.imageSmoothingQuality = 'high';
    normCtx.drawImage(img, 0, 0, w, h);

    const imgData = normCtx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const totalPixels = w * h;
    const lum = new Uint8Array(totalPixels);
    const hist = new Uint32Array(256);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      lum[p] = y;
      hist[y]++;
    }

    // Find 2% and 98% percentiles for robust contrast stretching across colored/gradient backgrounds
    let cum = 0;
    let p2 = 0;
    let p98 = 255;
    let foundLow = false;
    for (let i = 0; i < 256; i++) {
      cum += hist[i];
      if (!foundLow && cum >= totalPixels * 0.02) {
        p2 = i;
        foundLow = true;
      }
      if (cum >= totalPixels * 0.98) {
        p98 = i;
        break;
      }
    }
    const range = Math.max(16, p98 - p2);

    // Check median luminance to detect dark-mode / white-on-dark images
    let medianCum = 0;
    let median = 128;
    for (let i = 0; i < 256; i++) {
      medianCum += hist[i];
      if (medianCum >= totalPixels * 0.5) {
        median = i;
        break;
      }
    }
    const invert = median < 118;

    const normHist = new Uint32Array(256);
    const stretched = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      let val = Math.round(((lum[p] - p2) / range) * 255);
      val = Math.max(0, Math.min(255, val));
      if (invert) val = 255 - val;
      stretched[p] = val;
      normHist[val]++;
      const idx = p * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
    normCtx.putImageData(imgData, 0, 0);

    // Pass B: Otsu Binarization for noisy/colored/stylized backgrounds
    const otsu = computeOtsuThreshold(normHist, totalPixels);
    const binCanvas = document.createElement('canvas');
    binCanvas.width = w;
    binCanvas.height = h;
    const binCtx = binCanvas.getContext('2d');
    if (binCtx) {
      const binData = binCtx.createImageData(w, h);
      const bArr = binData.data;
      for (let p = 0; p < totalPixels; p++) {
        const bw = stretched[p] > otsu ? 255 : 0;
        const idx = p * 4;
        bArr[idx] = bw;
        bArr[idx + 1] = bw;
        bArr[idx + 2] = bw;
        bArr[idx + 3] = 255;
      }
      binCtx.putImageData(binData, 0, 0);
    }

    return { normalizedCanvas: normCanvas, binarizedCanvas: binCanvas };
  } finally {
    if (revokeUrl) URL.revokeObjectURL(revokeUrl);
  }
}

function scoreOcrOutput(text: string, confidence: number): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  const words = cleaned.match(/[a-zA-Z0-9]{2,}/g) || [];
  const noiseChars = (cleaned.match(/[|~`^_]/g) || []).length;
  return confidence * 0.65 + Math.min(60, words.length * 2.2) - noiseChars * 1.5;
}

function cleanOcrText(raw: string): string {
  return raw
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Runs multi-pass client-side OCR on an image Blob or Data URL using tesseract.js.
 * Automatically upscales small text, stretches contrast, inverts dark-mode backgrounds,
 * and compares normalized vs Otsu-binarized passes to maximize accuracy across fonts & colors.
 */
export async function runImageOCR(
  source: Blob | string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const canvases = await buildPreprocessedOcrCanvases(source).catch(() => null);

  const runPass = async (
    input: Blob | string | HTMLCanvasElement,
    psm: Tesseract.PSM,
    weightStart: number,
    weightSpan: number
  ) => {
    const res = await Tesseract.recognize(input, 'eng', {
      tessedit_pageseg_mode: psm,
      logger: (m: { status?: string; progress?: number }) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number' && onProgress) {
          onProgress(Math.min(99, Math.round(weightStart + m.progress * weightSpan)));
        }
      },
    } as Partial<Tesseract.WorkerOptions>);
    return {
      text: cleanOcrText(res.data.text || ''),
      confidence: res.data.confidence || 0,
    };
  };

  if (!canvases) {
    const fallback = await runPass(source, Tesseract.PSM.AUTO, 0, 100);
    if (onProgress) onProgress(100);
    return fallback.text;
  }

  // Pass 1: Contrast-normalized grayscale (handles most fonts & colors)
  const pass1 = await runPass(canvases.normalizedCanvas, Tesseract.PSM.AUTO, 0, 50);
  let best = pass1;
  let bestScore = scoreOcrOutput(pass1.text, pass1.confidence);

  // Pass 2: Otsu binarized (handles gradients, watermarks, stylized/colored text)
  if (pass1.confidence < 78 || (pass1.text.match(/[a-zA-Z0-9]{2,}/g) || []).length < 10) {
    const pass2 = await runPass(canvases.binarizedCanvas, Tesseract.PSM.AUTO, 50, 35);
    const s2 = scoreOcrOutput(pass2.text, pass2.confidence);
    if (s2 > bestScore) {
      best = pass2;
      bestScore = s2;
    }

    // Pass 3: Sparse text mode for scattered UI labels / posters / multi-column screenshots
    if (best.confidence < 68 || (best.text.match(/[a-zA-Z0-9]{2,}/g) || []).length < 6) {
      const pass3 = await runPass(canvases.normalizedCanvas, Tesseract.PSM.SPARSE_TEXT, 85, 15);
      const s3 = scoreOcrOutput(pass3.text, pass3.confidence);
      if (s3 > bestScore) {
        best = pass3;
      }
    }
  }

  if (onProgress) onProgress(100);
  return best.text;
}
