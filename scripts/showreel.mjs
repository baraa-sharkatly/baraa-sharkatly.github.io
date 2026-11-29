// Cuts the ~15s muted hero showreel from the raw masters in _source/.
// Usage: node scripts/showreel.mjs
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, '_source');
const OUT = join(root, 'public', 'media', 'showreel');
mkdirSync(OUT, { recursive: true });

// [source, start, duration] — fast cuts across every campaign and discipline.
const cuts = [
  ['ai/clinic-final.mp4', 0.8, 1.4],
  ['ai/salma-salem-ai-1.mp4', 16.5, 1.2],
  ['ai/varx-emenu.mp4', 13.0, 1.2],
  ['ai/tata-ad.mp4', 23.4, 1.4],
  ['presenter/R-6.mp4', 7.5, 1.1],
  ['reel/thiqa-ad.mp4', 15.0, 1.1],
  ['presenter/R-3.mp4', 6.0, 1.1],
  ['ai/clinic-final.mp4', 9.0, 1.3],
  ['ai/salma-salem-ai-2.mp4', 6.8, 1.1],
  ['presenter/R-7.mp4', 9.5, 1.1],
  ['ai/varx-emenu.mp4', 22.0, 1.3],
  ['ai/salma-salem-ai-3.mp4', 13.5, 1.2],
];

const inputs = cuts.flatMap(([src, ss, t]) => ['-ss', String(ss), '-t', String(t), '-i', join(SRC, src)]);
const chains = cuts
  .map((_, i) => `[${i}:v]scale=540:960:force_original_aspect_ratio=increase,crop=540:960,fps=30,setsar=1,format=yuv420p[v${i}]`)
  .join(';');
const concat = `${cuts.map((_, i) => `[v${i}]`).join('')}concat=n=${cuts.length}:v=1:a=0[out]`;
const out = join(OUT, 'reel.mp4');

await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  ...inputs,
  '-filter_complex', `${chains};${concat}`,
  '-map', '[out]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-an', '-movflags', '+faststart', out,
], { maxBuffer: 1 << 26 });

const still = join(OUT, '_still.png');
// Poster comes from the 1080p master (first cut, same frame) so it stays sharp at 720w.
const [firstSrc, firstSs] = cuts[0];
await run(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(firstSs + 0.4), '-i', join(SRC, firstSrc), '-frames:v', '1', '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280', still]);
for (const w of [400, 720]) {
  await sharp(still).resize({ width: w }).avif({ quality: 50, effort: 6 }).toFile(join(OUT, `poster-${w}.avif`));
  await sharp(still).resize({ width: w }).webp({ quality: 72 }).toFile(join(OUT, `poster-${w}.webp`));
}
const { rmSync, writeFileSync } = await import('node:fs');
rmSync(still);
console.log(`showreel: ${(statSync(out).size / 1048576).toFixed(2)} MB`);

// ── Director's cut: the ~32s reel WITH sound, played in the viewer when a visitor asks
// for it. Longer cuts than the silent loop so each film's own music/voice lands; every
// cut gets a short audio fade so the edits breathe, then the mix is loudness-normalised.
const cutsWithSound = [
  ['ai/tata-ad.mp4', 22.6, 2.8],
  ['ai/varx-emenu.mp4', 12.4, 2.8],
  ['ai/salma-salem-ai-1.mp4', 15.4, 2.8],
  ['ai/clinic-final.mp4', 8.4, 3.0],
  ['presenter/R-6.mp4', 6.4, 2.6],
  ['reel/thiqa-ad.mp4', 14.4, 2.6],
  ['presenter/R-3.mp4', 5.2, 2.6],
  ['ai/salma-salem-ai-2.mp4', 6.4, 2.6],
  ['presenter/R-7.mp4', 9.0, 2.6],
  ['ai/varx-pos.mp4', 5.0, 2.6],
  ['ai/salma-salem-ai-3.mp4', 13.0, 2.6],
  ['ai/varx-emenu.mp4', 21.4, 3.2],
];
const sInputs = cutsWithSound.flatMap(([src, ss, t]) => ['-ss', String(ss), '-t', String(t), '-i', join(SRC, src)]);
const sChains = cutsWithSound
  .map(([, , t], i) => {
    const v = `[${i}:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30,setsar=1,format=yuv420p[v${i}]`;
    const a = `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.08,afade=t=out:st=${(t - 0.22).toFixed(2)}:d=0.22[a${i}]`;
    return `${v};${a}`;
  })
  .join(';');
const sConcat = `${cutsWithSound.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${cutsWithSound.length}:v=1:a=1[vout][amix];[amix]loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
const full = join(OUT, 'full.mp4');
await run(ffmpegPath, [
  '-hide_banner', '-loglevel', 'error', '-y',
  ...sInputs,
  '-filter_complex', `${sChains};${sConcat}`,
  '-map', '[vout]', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '128k', '-ar', '48000',
  '-movflags', '+faststart', full,
], { maxBuffer: 1 << 26 });
const fullDuration = cutsWithSound.reduce((s, [, , t]) => s + t, 0);
writeFileSync(
  join(root, 'src/data/showreel.json'),
  `${JSON.stringify({ duration: Math.round(fullDuration * 10) / 10, color: '#141414' }, null, 2)}\n`,
);
console.log(`director's cut: ${(statSync(full).size / 1048576).toFixed(2)} MB, ${fullDuration.toFixed(1)}s`);
