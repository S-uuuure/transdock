export function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return (
    name.endsWith('.heic') ||
    name.endsWith('.heif') ||
    type === 'image/heic' ||
    type === 'image/heif'
  );
}

/**
 * Lazily loads libheif-js WASM bundle and decodes an Apple HEIC/HEIF file into an HTMLCanvasElement.
 */
export async function decodeHeicToCanvas(
  file: File
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const mod = await import('libheif-js/wasm-bundle');
  const DecoderCtor = mod.HeifDecoder ?? mod.default?.HeifDecoder;
  if (!DecoderCtor) {
    throw new Error('libheif-js WASM 解码器初始化失败');
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const decoder = new DecoderCtor();
  const images = decoder.decode(buffer);
  if (!images || images.length === 0) {
    throw new Error('无法从该 HEIC/HEIF 文件中解析出图像帧');
  }

  const image = images[0];
  try {
    const width = image.get_width();
    const height = image.get_height();
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建 2D Canvas 上下文');

    const imageData = ctx.createImageData(width, height);
    const displayData = await new Promise<{ data: Uint8ClampedArray; width: number; height: number }>(
      (resolve, reject) => {
        image.display(imageData, (res) => {
          if (!res) reject(new Error('HEIC 像素渲染失败'));
          else resolve(res);
        });
      }
    );

    const safePixels = new Uint8ClampedArray(displayData.data);
    ctx.putImageData(new ImageData(safePixels, width, height), 0, 0);
    return { canvas, width, height };
  } finally {
    try {
      image.free?.();
    } catch {
      // ignore cleanup errors
    }
  }
}

/**
 * Generates a lightweight JPEG preview Blob URL and dimensions for a HEIC/HEIF file.
 */
export async function decodeHeicToPreview(
  file: File
): Promise<{ previewUrl: string; width: number; height: number }> {
  const { canvas, width, height } = await decodeHeicToCanvas(file);
  const maxPreview = 1600;
  let targetCanvas = canvas;

  if (Math.max(width, height) > maxPreview) {
    const ratio = maxPreview / Math.max(width, height);
    const scaled = document.createElement('canvas');
    scaled.width = Math.round(width * ratio);
    scaled.height = Math.round(height * ratio);
    const ctx = scaled.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    targetCanvas = scaled;
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    targetCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('HEIC 预览生成失败'))),
      'image/jpeg',
      0.85
    )
  );
  return {
    previewUrl: URL.createObjectURL(blob),
    width,
    height
  };
}
