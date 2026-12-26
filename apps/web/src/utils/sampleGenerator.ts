/**
 * 1. Generate a crisp high-resolution sample image (PNG ~1.5-2.2MB with fine texture)
 * so the user immediately sees dramatic target-size compression & interactive before/after slider.
 */
export async function generateSampleImage(): Promise<File> {
  const width = 1920;
  const height = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Rich twilight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.42, '#1d4ed8');
  sky.addColorStop(0.76, '#f97316');
  sky.addColorStop(1, '#fde68a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Subtle glowing sun
  const sun = ctx.createRadialGradient(1320, 620, 20, 1320, 620, 340);
  sun.addColorStop(0, 'rgba(255, 251, 235, 0.96)');
  sun.addColorStop(0.35, 'rgba(253, 186, 116, 0.55)');
  sun.addColorStop(1, 'rgba(253, 186, 116, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(900, 240, 840, 760);

  // Layered mountain silhouettes
  const drawRidge = (baseY: number, amp: number, freq: number, phase: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 12) {
      const y =
        baseY +
        Math.sin(x * freq + phase) * amp +
        Math.cos(x * freq * 2.3 + phase) * (amp * 0.45);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  drawRidge(760, 95, 0.0032, 0.4, '#1e293b');
  drawRidge(880, 70, 0.0048, 2.1, '#0f172a');
  drawRidge(990, 48, 0.0065, 4.2, '#020617');

  // Fine architectural grid + photographic grain so PNG is realistically heavy (~1.5MB+)
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const grain = ((seed >>> 24) & 31) - 16;
    data[i] = Math.min(255, Math.max(0, data[i] + grain));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + grain));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + grain));
  }
  ctx.putImageData(imgData, 0, 0);

  // Crisp studio watermark card for sharpness comparison in the before/after slider
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(80, 80, 520, 150);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(80, 80, 520, 150);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('TransDock Sample', 112, 146);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '24px monospace';
  ctx.fillText('1920 x 1200 · Lossless PNG Test Chart', 112, 194);

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  return new File([blob], 'sample-landscape-raw.png', { type: 'image/png' });
}

/**
 * 2. Generate a real playable 3.5s WebM short video using Canvas + MediaRecorder.
 */
export async function generateSampleVideo(): Promise<File> {
  const width = 960;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_200_000
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const recordingDone = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start();

  const totalFrames = 75; // ~2.5s at 30fps
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / totalFrames;
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Animated network nodes & packets (fitting for a Network Engineering project!)
    const nodes = [
      { x: 180, y: 270, label: 'Client' },
      { x: 480, y: 150, label: 'WASM Core' },
      { x: 480, y: 390, label: 'Edge Node' },
      { x: 780, y: 270, label: 'Output' }
    ];

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 3;
    const edges = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [1, 2]
    ];
    for (const [a, b] of edges) {
      ctx.beginPath();
      ctx.moveTo(nodes[a].x, nodes[a].y);
      ctx.lineTo(nodes[b].x, nodes[b].y);
      ctx.stroke();

      // Moving packet dot
      const px = nodes[a].x + (nodes[b].x - nodes[a].x) * ((t * 2 + a * 0.25) % 1);
      const py = nodes[a].y + (nodes[b].y - nodes[a].y) * ((t * 2 + a * 0.25) % 1);
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    }

    for (const n of nodes) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.label, n.x, n.y + 56);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('TransDock Media Benchmark Clip', 42, 62);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '18px monospace';
    ctx.fillText(`960x540 · 30fps · Frame ${String(frame + 1).padStart(2, '0')}/${totalFrames}`, 42, 94);

    await new Promise((r) => setTimeout(r, 22));
  }

  recorder.stop();
  const blob = await recordingDone;
  return new File([blob], 'sample-network-demo.webm', { type: 'video/webm' });
}

/**
 * 3. Generate a real, valid OpenXML .docx file in memory using fflate
 * so docx-preview renders it natively and Gotenberg/ZetaJS can also consume it.
 */
export async function generateSampleDocx(): Promise<File> {
  const { zipSync, strToU8 } = await import('fflate');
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

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="0F172A"/></w:rPr>
        <w:t>TransDock 本地优先文件处理架构说明</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:sz w:val="20"/><w:color w:val="64748B"/></w:rPr>
        <w:t>网络工程课程开源实践项目 · 示例 DOCX 文档</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="1D4ED8"/></w:rPr>
        <w:t>一、核心设计目标</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:sz w:val="22"/></w:rPr>
        <w:t>1. 隐私零上传：常规图片、音视频、PDF 处理完全运行于浏览器本地 OffscreenCanvas 与 WebAssembly 沙箱，源文件永不离开用户设备。</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:sz w:val="22"/></w:rPr>
        <w:t>2. 三层 Office 转换路由：联网优先走无状态 Gotenberg 容器加速（内存即焚）；断网无缝切换至 PWA 缓存的 ZetaJS (LibreOffice WASM)；零依赖环境下自动降级为 docx-preview 矢量排版打印。</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="1D4ED8"/></w:rPr>
        <w:t>二、关键网络与性能指标</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:sz w:val="22"/></w:rPr>
        <w:t>• 跨源隔离：通过 COOP / COEP 响应头开启 SharedArrayBuffer，支持多线程 WASM 并行加速。</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:sz w:val="22"/></w:rPr>
        <w:t>• 卡红线压缩：内置二分搜索质量因子算法，严格确保输出文件体积低于微信 25MB 或证件照 200KB 红线。</w:t>
      </w:r>
    </w:p>
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const zipped = zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    'word/document.xml': strToU8(documentXml)
  });

  const buffer = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
  return new File([buffer], 'TransDock架构说明示例.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}

/**
 * 4. Generate a 4-page vector/mixed sample PDF using pdf-lib for instant PDF workbench testing.
 */
export async function generateSamplePdf(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const bodyFont = await doc.embedFont(StandardFonts.Helvetica);

  const pagesMeta = [
    { title: 'Page 1: TransDock PDF Workbench', accent: rgb(0.15, 0.39, 0.92), note: 'Try rotating, deleting, or reordering pages!' },
    { title: 'Page 2: Network Topology & COOP/COEP', accent: rgb(0.06, 0.72, 0.51), note: 'Cross-Origin Isolation enables SharedArrayBuffer.' },
    { title: 'Page 3: Adaptive DPI Compression', accent: rgb(0.96, 0.62, 0.04), note: 'Target redline: < 2MB / < 5MB with vector warning.' },
    { title: 'Page 4: Local-First Privacy Guarantee', accent: rgb(0.55, 0.36, 0.96), note: 'All pages processed via pdf.js + pdf-lib in browser.' }
  ];

  for (let i = 0; i < pagesMeta.length; i++) {
    const p = doc.addPage([595, 842]);
    const meta = pagesMeta[i];

    p.drawRectangle({ x: 0, y: 720, width: 595, height: 122, color: meta.accent });
    p.drawText(meta.title, { x: 44, y: 775, size: 22, font, color: rgb(1, 1, 1) });
    p.drawText(`Sample Document · ${i + 1} / ${pagesMeta.length}`, {
      x: 44,
      y: 745,
      size: 12,
      font: bodyFont,
      color: rgb(0.92, 0.96, 1)
    });

    p.drawRectangle({
      x: 44,
      y: 440,
      width: 507,
      height: 220,
      color: rgb(0.96, 0.98, 1),
      borderColor: meta.accent,
      borderWidth: 1.5
    });

    p.drawText(meta.note, { x: 64, y: 580, size: 16, font, color: rgb(0.06, 0.09, 0.16) });
    p.drawText('You can test:', { x: 64, y: 540, size: 13, font, color: rgb(0.2, 0.25, 0.35) });
    p.drawText('- 90 degree page rotation & deletion', { x: 76, y: 512, size: 12, font: bodyFont, color: rgb(0.3, 0.35, 0.45) });
    p.drawText('- Page reordering & re-export via pdf-lib', { x: 76, y: 490, size: 12, font: bodyFont, color: rgb(0.3, 0.35, 0.45) });
    p.drawText('- Export every page as crisp PNG / JPG images', { x: 76, y: 468, size: 12, font: bodyFont, color: rgb(0.3, 0.35, 0.45) });
  }

  const bytes = await doc.save();
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new File([buffer], 'sample-network-slides.pdf', { type: 'application/pdf' });
}

/**
 * 5. Generate a pleasant 3-second synthesized stereo WAV audio clip for testing audio conversion.
 */
export function generateSampleAudio(): File {
  const sampleRate = 44100;
  const durationSec = 3;
  const numSamples = sampleRate * durationSec;
  const numChannels = 2;
  const dataSize = numSamples * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  // Soft C-major arpeggio chime
  const notes = [523.25, 659.25, 783.99, 1046.5];
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.min(notes.length - 1, Math.floor(t / 0.72));
    const localT = t - noteIdx * 0.72;
    const env = Math.exp(-localT * 3.8) * Math.min(1, localT * 40);
    const freq = notes[noteIdx];
    const sample =
      (Math.sin(2 * Math.PI * freq * t) * 0.6 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.2) *
      env *
      0.45;
    const s16 = Math.max(-32767, Math.min(32767, Math.round(sample * 32767)));
    view.setInt16(offset, s16, true);
    view.setInt16(offset + 2, s16, true);
    offset += 4;
  }

  return new File([buffer], 'sample-chime-audio.wav', { type: 'audio/wav' });
}
