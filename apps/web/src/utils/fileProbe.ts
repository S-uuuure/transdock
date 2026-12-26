import type { FileCategory, FileMetadata, PdfPageItem } from '../types';

export async function probeFileMetadata(
  file: File,
  category: FileCategory
): Promise<{ metadata: FileMetadata; pdfPages?: PdfPageItem[] }> {
  if (category === 'image') {
    if (/\.(heic|heif)$/i.test(file.name) || file.type === 'image/heic' || file.type === 'image/heif') {
      try {
        const { decodeHeicToPreview } = await import('../engines/heicDecoder');
        const info = await decodeHeicToPreview(file);
        return {
          metadata: {
            width: info.width,
            height: info.height,
            hasExif: true,
            previewUrl: info.previewUrl
          }
        };
      } catch {
        return { metadata: { hasExif: true } };
      }
    }

    const previewUrl = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = reject;
        img.src = previewUrl;
      });
      // Heuristic check for EXIF marker (FFE1) in JPEG
      let hasExif = false;
      if (file.type === 'image/jpeg' || /\.(jpe?g|heic)$/i.test(file.name)) {
        const slice = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
        for (let i = 0; i < slice.length - 1; i++) {
          if (slice[i] === 0xff && slice[i + 1] === 0xe1) {
            hasExif = true;
            break;
          }
        }
      }
      return {
        metadata: {
          width: dims.width,
          height: dims.height,
          hasExif,
          previewUrl
        }
      };
    } catch {
      return { metadata: { previewUrl } };
    }
  }

  if (category === 'video' || category === 'audio') {
    const previewUrl = URL.createObjectURL(file);
    try {
      const meta = await new Promise<FileMetadata>((resolve) => {
        const el = document.createElement(category === 'video' ? 'video' : 'audio');
        el.preload = 'metadata';
        el.onloadedmetadata = () => {
          resolve({
            duration: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 4,
            width: category === 'video' ? (el as HTMLVideoElement).videoWidth || undefined : undefined,
            height: category === 'video' ? (el as HTMLVideoElement).videoHeight || undefined : undefined,
            previewUrl
          });
        };
        el.onerror = () => resolve({ duration: 4, previewUrl });
        el.src = previewUrl;
      });
      return { metadata: meta };
    } catch {
      return { metadata: { previewUrl } };
    }
  }

  if (category === 'pdf') {
    try {
      const { probePdfDocument } = await import('../engines/pdfEngine');
      const info = await probePdfDocument(file);
      return {
        metadata: {
          pageCount: info.pageCount,
          isVectorPdf: info.isVectorPdf,
          previewUrl: info.pages[0]?.thumbUrl
        },
        pdfPages: info.pages
      };
    } catch {
      return { metadata: { pageCount: 1 } };
    }
  }

  return { metadata: {} };
}
