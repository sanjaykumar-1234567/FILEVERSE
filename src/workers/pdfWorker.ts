import { PDFDocument } from 'pdf-lib';

type PdfWorkerRequest =
  | { id: string; op: 'merge'; buffers: ArrayBuffer[] }
  | { id: string; op: 'split'; buffer: ArrayBuffer; pageIndices: number[] }
  | { id: string; op: 'optimize'; buffer: ArrayBuffer };

self.onmessage = async (event: MessageEvent<PdfWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.op === 'merge') {
      const mergedPdf = await PDFDocument.create();
      for (const bytes of req.buffers) {
        const srcDoc = await PDFDocument.load(bytes);
        const copiedPages = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }
      const out = await mergedPdf.save({ useObjectStreams: true });
      const copy = out.slice().buffer;
      (self as unknown as Worker).postMessage({ id: req.id, ok: true, buffer: copy }, [copy]);
      return;
    }

    if (req.op === 'split') {
      const srcDoc = await PDFDocument.load(req.buffer);
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, req.pageIndices);
      copied.forEach((p) => outDoc.addPage(p));
      const out = await outDoc.save({ useObjectStreams: true });
      const copy = out.slice().buffer;
      (self as unknown as Worker).postMessage(
        { id: req.id, ok: true, buffer: copy, pageCount: req.pageIndices.length },
        [copy]
      );
      return;
    }

    if (req.op === 'optimize') {
      const doc = await PDFDocument.load(req.buffer);
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setProducer('FILEVERSE FileForge');
      doc.setCreator('FILEVERSE');
      const out = await doc.save({ useObjectStreams: true, addDefaultPage: false });
      const copy = out.slice().buffer;
      (self as unknown as Worker).postMessage({ id: req.id, ok: true, buffer: copy }, [copy]);
    }
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'PDF Worker processing failed',
    });
  }
};
