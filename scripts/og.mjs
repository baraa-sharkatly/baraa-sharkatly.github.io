// Builds public/og.jpg (1200x630): a strip of vertical frames behind the name.
// Usage: node scripts/og.mjs   (run after `npm run media`)
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ids = ['clinic-final', 'salma-salem-ai-1', 'varx-emenu', 'tata-ad', 'gmc-r6', 'thiqa-ad', 'salma-salem-ai-2'];
const W = 1200;
const H = 630;
const fh = 470;
const fw = Math.round((fh * 9) / 16);
const gap = 18;
const total = ids.length * fw + (ids.length - 1) * gap;
const x0 = Math.round((W - total) / 2);
const y0 = Math.round((H - fh) / 2);

const frames = await Promise.all(
  ids.map(async (id, i) => ({
    input: await sharp(join(root, 'public/media', id, 'poster-400.webp'))
      .resize(fw, fh, { fit: 'cover' })
      .modulate({ brightness: 0.55 })
      .composite([{ input: Buffer.from(`<svg width="${fw}" height="${fh}"><rect width="100%" height="100%" rx="6" fill="#fff"/></svg>`), blend: 'dest-in' }])
      .png()
      .toBuffer(),
    left: x0 + i * (fw + gap),
    top: y0,
  })),
);

const overlay = Buffer.from(`
<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a0a0b" stop-opacity="0.15"/>
      <stop offset="1" stop-color="#0a0a0b" stop-opacity="0.85"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="60" y="470" font-family="Arial Narrow, Arial, sans-serif" font-weight="900" font-size="118" fill="#ede9e3" letter-spacing="-3">BARAA SHARKATLY</text>
  <circle cx="72" cy="530" r="9" fill="#ff3d2e"/>
  <text x="92" y="540" font-family="Consolas, monospace" font-size="28" fill="#ede9e3" letter-spacing="2">MOTION DESIGNER &amp; AI VIDEO CREATOR</text>
</svg>`);

await sharp({ create: { width: W, height: H, channels: 3, background: '#0a0a0b' } })
  .composite([...frames, { input: overlay, left: 0, top: 0 }])
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile(join(root, 'public/og.jpg'));
console.log('public/og.jpg written');
