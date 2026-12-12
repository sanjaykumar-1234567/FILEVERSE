interface ImageWorkerRequest {
  id: string;
  blob: Blob;
  format: 'image/png' | 'image/jpeg' | 'image/webp';
  quality: number;
  width?: number;
  height?: number;
}

self.onmessage = async (event: MessageEvent<ImageWorkerRequest>) => {
  const { id, blob, format, quality, width, height } = event.data;
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      throw new Error('OffscreenCanvas unavailable');
    }

    const bitmap = await createImageBitmap(blob);
    const targetW = width && width > 0 ? width : bitmap.width;
    const targetH = height && height > 0 ? height : bitmap.height;

    const canvas = new OffscreenCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable');

    if (format === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const outBlob = await canvas.convertToBlob({ type: format, quality });
    (self as unknown as Worker).postMessage({ id, ok: true, blob: outBlob });
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Image Worker failed',
    });
  }
};
