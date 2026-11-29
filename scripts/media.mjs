// Media pipeline: turns the raw 1080x1920 masters in _source/ into web-ready assets.
//   full.mp4      720x1280 H.264, CRF 23, <=30fps, AAC 96k, faststart (viewer playback)
//   preview.mp4   432x768, 6s, muted, CRF 29 (hover / in-view loops)
//   poster-*.avif|webp  400w + 720w stills
// Also writes src/data/media.json (duration, dominant colour, byte sizes).
// Usage: npm run media            (skips assets that already exist)
//        npm run media -- --force (rebuild everything)

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import ffmpegPath from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';
import sharp from 'sharp';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, '_source');
const OUT = join(root, 'public', 'media');
const force = process.argv.includes('--force');
const works = JSON.parse(readFileSync(join(root, 'src/data/works.json'), 'utf8'));
const videos = works.campaigns.flatMap((c) => c.videos);

const ff = (args) => run(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 26 });

async function probeDuration(file) {
  const { stdout } = await run(ffprobe.path, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number.parseFloat(stdout.trim());
}

async function processVideo(v) {
  const input = join(SRC, v.src);
  if (!existsSync(input)) throw new Error(`Missing source: ${v.src}`);
  const dir = join(OUT, v.id);
  mkdirSync(dir, { recursive: true });
  const full = join(dir, 'full.mp4');
  const preview = join(dir, 'preview.mp4');
  const still = join(dir, '_still.png');

  if (force || !existsSync(full)) {
    await ff([
      '-i', input,
      '-vf', "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps='min(30,source_fps)'",
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
      '-movflags', '+faststart', full,
    ]);
  }

  if (force || !existsSync(preview)) {
    await ff([
      '-ss', String(v.previewAt), '-t', '6', '-i', input,
      '-vf', "scale=432:768:force_original_aspect_ratio=increase,crop=432:768,fps='min(30,source_fps)'",
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '29', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-an', '-movflags', '+faststart', preview,
    ]);
  }

  const posterBase = join(dir, 'poster');
  if (force || !existsSync(`${posterBase}-720.avif`)) {
    await ff(['-ss', String(v.posterAt), '-i', input, '-frames:v', '1', '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280', still]);
    for (const w of [400, 720]) {
      const img = sharp(still).resize({ width: w });
      await img.clone().avif({ quality: 52, effort: 6 }).toFile(`${posterBase}-${w}.avif`);
      await img.clone().webp({ quality: 74 }).toFile(`${posterBase}-${w}.webp`);
    }
  }

  let color = '#111111';
  const colorSource = existsSync(still) ? still : `${posterBase}-400.webp`;
  const { dominant } = await sharp(colorSource).stats();
  color = `#${[dominant.r, dominant.g, dominant.b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  if (existsSync(still)) rmSync(still);

  return {
    id: v.id,
    duration: Math.round((await probeDuration(input)) * 10) / 10,
    color,
    bytes: { full: statSync(full).size, preview: statSync(preview).size },
  };
}

async function pool(items, size, fn) {
  const results = [];
  let i = 0;
  const workers = Array.from({ length: size }, async () => {
    while (i < items.length) {
      const idx = i++;
      const t = Date.now();
      results[idx] = await fn(items[idx]);
      console.log(`✓ ${items[idx].id} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
    }
  });
  await Promise.all(workers);
  return results;
}

const concurrency = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 3)));
const results = await pool(videos, concurrency, processVideo);
const media = Object.fromEntries(results.map((r) => [r.id, { duration: r.duration, color: r.color, bytes: r.bytes }]));
writeFileSync(join(root, 'src/data/media.json'), `${JSON.stringify(media, null, 2)}\n`);
const total = results.reduce((s, r) => s + r.bytes.full + r.bytes.preview, 0);
console.log(`Done: ${results.length} videos, ${(total / 1048576).toFixed(1)} MB video total`);
