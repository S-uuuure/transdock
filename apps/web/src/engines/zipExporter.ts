import { zipSync } from 'fflate';
import type { TaskItem } from '../types';

export async function exportTasksAsZip(tasks: TaskItem[]): Promise<void> {
  const completed = tasks.filter((t) => t.status === 'done' && (t.outputBlob || t.outputFiles?.length));
  if (completed.length === 0) return;

  const filesMap: Record<string, Uint8Array> = {};
  const usedNames = new Set<string>();

  const uniqueName = (name: string) => {
    let candidate = name;
    let counter = 1;
    while (usedNames.has(candidate)) {
      const dot = name.lastIndexOf('.');
      candidate = dot > 0 ? `${name.slice(0, dot)}-${counter}${name.slice(dot)}` : `${name}-${counter}`;
      counter++;
    }
    usedNames.add(candidate);
    return candidate;
  };

  for (const task of completed) {
    if (task.outputFiles && task.outputFiles.length > 0) {
      for (const f of task.outputFiles) {
        filesMap[uniqueName(f.name)] = new Uint8Array(await f.blob.arrayBuffer());
      }
    } else if (task.outputBlob && task.outputName) {
      filesMap[uniqueName(task.outputName)] = new Uint8Array(await task.outputBlob.arrayBuffer());
    }
  }

  const zipped = zipSync(filesMap, { level: 6 });
  const buffer = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'application/zip' });
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

  triggerBlobDownload(blob, `TransDock-Batch-${stamp}.zip`);
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
