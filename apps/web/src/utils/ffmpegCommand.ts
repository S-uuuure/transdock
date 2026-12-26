import type { MediaOptions } from '../types';
import { calculateBitratePlan, replaceExtension } from './format';

/**
 * Generates the exact transparent FFmpeg CLI command for educational & WASM execution parity.
 */
export function buildFfmpegCommand(
  inputName: string,
  options: MediaOptions,
  durationSec = 10
): string {
  const plan = calculateBitratePlan(options.targetSizeMB, durationSec);
  switch (options.mode) {
    case 'compress':
      return `ffmpeg -i "${inputName}" -c:v libx264 -b:v ${plan.videoKbps}k -maxrate ${Math.round(
        plan.videoKbps * 1.15
      )}k -bufsize ${plan.videoKbps * 2}k -c:a aac -b:a ${plan.audioKbps}k -movflags +faststart "${replaceExtension(
        inputName,
        'compressed.mp4'
      )}"`;
    case 'gif':
      return `ffmpeg -ss ${options.gifStart.toFixed(1)} -to ${options.gifEnd.toFixed(
        1
      )} -i "${inputName}" -vf "fps=${options.gifFps},scale=${options.gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse=dither=bayer" "${replaceExtension(
        inputName,
        'gif'
      )}"`;
    case 'remux':
      return `ffmpeg -i "${inputName}" -c:v copy -c:a aac -movflags +faststart "${replaceExtension(
        inputName,
        'mp4'
      )}"`;
    case 'audio': {
      const fmt = options.audioFormat || 'mp3';
      const codecMap: Record<string, string> = {
        mp3: `-c:a libmp3lame -b:a ${options.audioBitrate}k`,
        wav: '-c:a pcm_s16le',
        m4a: `-c:a aac -b:a ${options.audioBitrate}k`,
        aac: `-c:a aac -b:a ${options.audioBitrate}k`,
        ogg: `-c:a libvorbis -b:a ${options.audioBitrate}k`,
        flac: '-c:a flac'
      };
      return `ffmpeg -i "${inputName}" -vn ${codecMap[fmt] || codecMap.mp3} ${
        options.preserveTags ? '-map_metadata 0 ' : '-map_metadata -1 '
      }"${replaceExtension(inputName, fmt)}"`;
    }
  }
}

/**
 * Generates exact argument array for FFmpeg.wasm exec().
 */
export function buildFfmpegArgs(
  inputVirtualName: string,
  outputVirtualName: string,
  options: MediaOptions,
  durationSec = 10
): string[] {
  const plan = calculateBitratePlan(options.targetSizeMB, durationSec);
  switch (options.mode) {
    case 'compress':
      return [
        '-i',
        inputVirtualName,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-b:v',
        `${plan.videoKbps}k`,
        '-maxrate',
        `${Math.round(plan.videoKbps * 1.15)}k`,
        '-bufsize',
        `${plan.videoKbps * 2}k`,
        '-c:a',
        'aac',
        '-b:a',
        `${plan.audioKbps}k`,
        '-movflags',
        '+faststart',
        outputVirtualName
      ];
    case 'gif':
      return [
        '-ss',
        options.gifStart.toFixed(2),
        '-to',
        options.gifEnd.toFixed(2),
        '-i',
        inputVirtualName,
        '-vf',
        `fps=${options.gifFps},scale=${options.gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse=dither=bayer`,
        outputVirtualName
      ];
    case 'remux': {
      const lower = inputVirtualName.toLowerCase();
      if (lower.endsWith('.webm') || lower.endsWith('.mkv')) {
        return [
          '-i',
          inputVirtualName,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-movflags',
          '+faststart',
          outputVirtualName
        ];
      }
      return [
        '-i',
        inputVirtualName,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-movflags',
        '+faststart',
        outputVirtualName
      ];
    }
    case 'audio': {
      const fmt = options.audioFormat || 'mp3';
      const br = `${options.audioBitrate}k`;
      const codecArgs: Record<string, string[]> = {
        mp3: ['-c:a', 'libmp3lame', '-b:a', br],
        wav: ['-c:a', 'pcm_s16le'],
        m4a: ['-c:a', 'aac', '-b:a', br],
        aac: ['-c:a', 'aac', '-b:a', br],
        ogg: ['-c:a', 'libvorbis', '-b:a', br],
        flac: ['-c:a', 'flac']
      };
      return [
        '-i',
        inputVirtualName,
        '-vn',
        ...(codecArgs[fmt] || codecArgs.mp3),
        ...(options.preserveTags ? ['-map_metadata', '0'] : ['-map_metadata', '-1']),
        outputVirtualName
      ];
    }
  }
}
