import { PDFDocument, degrees } from 'pdf-lib';
import { zipSync, strToU8 } from 'fflate';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfOptions, PdfPageItem } from '../types';
import { replaceExtension } from '../utils/format';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfProbeResult {
  pageCount: number;
  isVectorPdf: boolean;
  pages: PdfPageItem[];
}

export async function probePdfDocument(file: File): Promise<PdfProbeResult> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  let textCharsTotal = 0;
  const pages: PdfPageItem[] = [];
  const maxThumbPages = Math.min(pageCount, 24);

  for (let i = 1; i <= pageCount; i++) {
    let thumbUrl: string | undefined;
    if (i <= maxThumbPages) {
      const page = await pdf.getPage(i);
      if (i <= 3) {
        try {
          const textContent = await page.getTextContent();
          textCharsTotal += textContent.items.reduce(
            (sum, item) => sum + ('str' in item ? item.str.length : 0),
            0
          );
        } catch {
          // ignore
        }
      }
      const viewport = page.getViewport({ scale: 0.35 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      thumbUrl = canvas.toDataURL('image/jpeg', 0.72);
    }

    pages.push({
      id: `p-${i}-${Math.random().toString(36).slice(2, 7)}`,
      pageNumber: i,
      rotation: 0,
      deleted: false,
      thumbUrl
    });
  }

  // Heuristic: compact vector PDF if avg size per page < 180KB AND contains significant selectable text
  const avgBytesPerPage = file.size / Math.max(1, pageCount);
  const isVectorPdf = textCharsTotal > 60 && avgBytesPerPage < 220 * 1024;

  await pdf.destroy();
  return { pageCount, isVectorPdf, pages };
}

export interface PdfProcessResult {
  blob: Blob;
  outputName: string;
  engineUsed: string;
  outputFiles?: { name: string; blob: Blob }[];
}

export async function processPdfTask(
  file: File,
  options: PdfOptions,
  onProgress: (pct: number, note: string) => void,
  signal: AbortSignal
): Promise<PdfProcessResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (options.mode === 'toWord') {
    onProgress(12, '解析 PDF 文本流与版面段落...');
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const pageParagraphs: string[][] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      if (signal.aborted) {
        await pdf.destroy();
        throw new DOMException('Cancelled', 'AbortError');
      }
      onProgress(12 + Math.round((i / pdf.numPages) * 70), `提取第 ${i}/${pdf.numPages} 页正文...`);
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();

      // Group text items into visual lines using transform[5] (Y coordinate)
      const lines: { y: number; text: string }[] = [];
      for (const item of textContent.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round((item.transform?.[5] ?? 0) / 4) * 4;
        const existing = lines.find((l) => Math.abs(l.y - y) <= 4);
        if (existing) {
          existing.text += (existing.text.endsWith(' ') ? '' : ' ') + item.str;
        } else {
          lines.push({ y, text: item.str });
        }
      }
      lines.sort((a, b) => b.y - a.y);
      const paras = lines.map((l) => l.text.trim()).filter(Boolean);
      pageParagraphs.push(
        paras.length > 0
          ? paras
          : [`[第 ${i} 页未检测到可选中文本，可能为纯扫描图片页]`]
      );
    }

    await pdf.destroy();
    onProgress(88, '封装标准 OpenXML (.docx) 文档...');

    const bodyXmlParts: string[] = [];
    pageParagraphs.forEach((paras, pageIdx) => {
      paras.forEach((line, lineIdx) => {
        const isHeading = lineIdx === 0 && line.length <= 60;
        bodyXmlParts.push(
          `<w:p><w:r>${
            isHeading ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : '<w:rPr><w:sz w:val="22"/></w:rPr>'
          }<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
        );
      });
      if (pageIdx < pageParagraphs.length - 1) {
        bodyXmlParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      }
    });

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXmlParts.join('\n    ')}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

    const zipped = zipSync({
      '[Content_Types].xml': strToU8(contentTypes),
      '_rels/.rels': strToU8(rels),
      'word/document.xml': strToU8(docXml)
    });
    const outBuffer = zipped.buffer.slice(
      zipped.byteOffset,
      zipped.byteOffset + zipped.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([outBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    onProgress(100, '已生成 Word 文档');
    return {
      blob,
      outputName: replaceExtension(file.name, 'docx'),
      engineUsed: `pdf.js 本地文本重构 → .docx (${pageParagraphs.length} 页)`
    };
  }

  if (options.mode === 'organize') {
    onProgress(20, '加载 PDF 页面树...');
    const srcDoc = await PDFDocument.load(bytes);
    const outDoc = await PDFDocument.create();

    const activePages = options.pages.filter((p) => !p.deleted);
    if (activePages.length === 0) {
      throw new Error('至少需要保留 1 页才能导出 PDF');
    }

    for (let i = 0; i < activePages.length; i++) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      const item = activePages[i];
      onProgress(20 + Math.round(((i + 1) / activePages.length) * 65), `重组第 ${i + 1}/${activePages.length} 页...`);
      const [copied] = await outDoc.copyPages(srcDoc, [item.pageNumber - 1]);
      if (item.rotation !== 0) {
        const currentRot = copied.getRotation().angle;
        copied.setRotation(degrees((currentRot + item.rotation) % 360));
      }
      outDoc.addPage(copied);
    }

    onProgress(92, '封装输出 PDF...');
    const outBytes = await outDoc.save();
    const outBuffer = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength) as ArrayBuffer;
    const blob = new Blob([outBuffer], { type: 'application/pdf' });
    onProgress(100, '完成');
    return {
      blob,
      outputName: replaceExtension(file.name, 'edited.pdf'),
      engineUsed: `pdf-lib 本地无损重组 (${activePages.length} 页)`
    };
  }

  if (options.mode === 'toImages') {
    onProgress(10, '初始化 pdf.js 渲染引擎...');
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const scale = options.exportDpi / 72;
    const ext = options.exportImageFormat === 'image/png' ? 'png' : 'jpg';
    const baseName = file.name.replace(/\.pdf$/i, '');
    const outputFiles: { name: string; blob: Blob }[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      if (signal.aborted) {
        await pdf.destroy();
        throw new DOMException('Cancelled', 'AbortError');
      }
      onProgress(10 + Math.round((i / pdf.numPages) * 85), `渲染第 ${i}/${pdf.numPages} 页 (${options.exportDpi} DPI)...`);
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), options.exportImageFormat, 0.92)
      );
      outputFiles.push({
        name: `${baseName}-page-${String(i).padStart(2, '0')}.${ext}`,
        blob
      });
    }

    await pdf.destroy();
    onProgress(100, `已导出 ${outputFiles.length} 张图片`);
    return {
      blob: outputFiles[0].blob,
      outputName: outputFiles.length === 1 ? outputFiles[0].name : `${baseName}-pages.zip`,
      outputFiles,
      engineUsed: `pdf.js 本地逐页导出 (${options.exportDpi} DPI · ${outputFiles.length}张)`
    };
  }

  // Mode: compress (adaptive DPI re-render & JPEG repackage for scanned/image PDFs)
  onProgress(10, '分析 PDF 页面与目标红线...');
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const targetBytes = Math.max(0.2, options.targetSizeMB) * 1024 * 1024;
  const perPageBudget = targetBytes / Math.max(1, pdf.numPages);

  // Adaptive DPI based on per-page budget
  let dpi = 150;
  let jpegQuality = 0.76;
  if (perPageBudget < 90 * 1024) {
    dpi = 96;
    jpegQuality = 0.56;
  } else if (perPageBudget < 200 * 1024) {
    dpi = 120;
    jpegQuality = 0.68;
  }

  const outDoc = await PDFDocument.create();
  for (let i = 1; i <= pdf.numPages; i++) {
    if (signal.aborted) {
      await pdf.destroy();
      throw new DOMException('Cancelled', 'AbortError');
    }
    onProgress(12 + Math.round((i / pdf.numPages) * 78), `自适应 ${dpi} DPI 重压第 ${i}/${pdf.numPages} 页...`);
    const page = await pdf.getPage(i);
    const origViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale: dpi / 72 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(renderViewport.width);
    canvas.height = Math.round(renderViewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;

    const jpgBlob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', jpegQuality)
    );
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await outDoc.embedJpg(jpgBytes);
    const newPage = outDoc.addPage([origViewport.width, origViewport.height]);
    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: origViewport.width,
      height: origViewport.height
    });
  }

  await pdf.destroy();
  onProgress(95, '重构压缩 PDF...');
  const outBytes = await outDoc.save({ useObjectStreams: true });
  const outBuffer = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength) as ArrayBuffer;
  const blob = new Blob([outBuffer], { type: 'application/pdf' });
  onProgress(100, '完成');

  return {
    blob,
    outputName: replaceExtension(file.name, 'compressed.pdf'),
    engineUsed: `pdf.js + pdf-lib 自适应 ${dpi} DPI 压制`
  };
}

/**
 * Merge multiple image files into a single unified A4-width PDF document.
 */
export async function mergeImagesToPdf(files: File[]): Promise<Blob> {
  const doc = await PDFDocument.create();

  for (const file of files) {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    }).finally(() => URL.revokeObjectURL(url));

    // Re-encode via canvas to clean JPEG so WebP/SVG/BMP/PNG all merge seamlessly
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    const jpgBlob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9)
    );
    const embedded = await doc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));

    // Normalize onto A4 width (595pt) while preserving orientation & aspect ratio
    const isLandscape = img.naturalWidth > img.naturalHeight;
    const pageW = isLandscape ? 842 : 595;
    const pageH = isLandscape ? 595 : 842;
    const margin = 24;
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;

    const page = doc.addPage([pageW, pageH]);
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH
    });
  }

  const bytes = await doc.save();
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([buffer], { type: 'application/pdf' });
}
