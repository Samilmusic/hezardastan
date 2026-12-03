// Prepares film assets from the website's own files (read-only) + procedural textures.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const dist = path.resolve(root, '..', 'dist');
const pub = path.join(root, 'public');
const mk = d => fs.mkdirSync(path.join(pub, d), {recursive: true});
['brand', 'fonts', 'tex', 'data', 'instruments', 'teachers', 'art'].forEach(mk);

// deterministic RNG
let s = 1234567; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

// 1. brand + fonts + photos (straight copies of the site's assets)
fs.copyFileSync(path.join(dist, 'logo.png'), path.join(pub, 'brand/logo.jpg')); // file is a JPEG
for (const f of ['naskh-display-600.woff', 'noto-naskh-arabic-600.ttf', 'vazirmatn-400.ttf', 'vazirmatn-700.ttf', 'Vazir-Light.woff', 'Vazir-Thin.woff', 'Vazir-Medium.woff', 'OFL-Vazirmatn.txt', 'OFL-NotoNaskhArabic.txt'])
  fs.copyFileSync(path.join(dist, 'fonts', f), path.join(pub, 'fonts', f));
for (const d of ['instrument-photos', 'teachers', 'art']) {
  const out = d === 'instrument-photos' ? 'instruments' : d;
  for (const f of fs.readdirSync(path.join(dist, d))) if (/\.(webp|json)$/.test(f)) fs.copyFileSync(path.join(dist, d, f), path.join(pub, out, f));
}

// 2. logo → particle targets. Emblem + wordmark, gold on black.
{
  const W = 640;
  const {data} = await sharp(path.join(dist, 'logo.png')).resize(W, W).raw().toBuffer({resolveWithObject: true});
  const cand = [];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
    const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    if (l > 0.16) cand.push([x, y, l, r, g, b]);
  }
  const N = 110000, out = new Float32Array(N * 6);
  for (let k = 0; k < N; k++) {
    // importance sample by luminance
    let c; do { c = cand[(rnd() * cand.length) | 0]; } while (rnd() > c[2] + 0.25);
    out[k * 6] = (c[0] + rnd()) / W - 0.5; out[k * 6 + 1] = 0.5 - (c[1] + rnd()) / W; out[k * 6 + 2] = c[2];
    out[k * 6 + 3] = c[3] / 255; out[k * 6 + 4] = c[4] / 255; out[k * 6 + 5] = c[5] / 255;
  }
  fs.writeFileSync(path.join(pub, 'data/logo-points.bin'), Buffer.from(out.buffer));
  // logo with true alpha (luminance key) for compositing over non-black backgrounds
  const big = await sharp(path.join(dist, 'logo.png')).raw().toBuffer({resolveWithObject: true});
  const n = big.info.width * big.info.height, rgba = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const r = big.data[i * 3], g = big.data[i * 3 + 1], b = big.data[i * 3 + 2];
    const m = Math.max(r, g, b), a = Math.min(1, Math.max(0, (m - 14) / 70));
    const u = m > 0 ? 255 / Math.max(m, 90) : 0; // un-premultiply a little so edges stay golden
    rgba[i * 4] = Math.min(255, r * (a < 1 ? u * 0.75 + 0.25 : 1)); rgba[i * 4 + 1] = Math.min(255, g * (a < 1 ? u * 0.75 + 0.25 : 1)); rgba[i * 4 + 2] = Math.min(255, b * (a < 1 ? u * 0.75 + 0.25 : 1)); rgba[i * 4 + 3] = a * 255;
  }
  await sharp(rgba, {raw: {width: big.info.width, height: big.info.height, channels: 4}}).png().toFile(path.join(pub, 'brand/logo-alpha.png'));
}

// 3. tileable fbm fog + grain
const fbm = (W, oct, seedOff) => {
  const g = new Float32Array(W * W);
  for (let o = 0; o < oct; o++) {
    const cells = 4 << o, amp = 1 / (1 << o), lat = new Float32Array(cells * cells).map(() => rnd());
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const fx = x / W * cells, fy = y / W * cells, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1], c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
      g[y * W + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    }
  }
  let mn = 1e9, mx = -1e9; for (const v of g) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  return g.map(v => (v - mn) / (mx - mn));
};
for (let k = 0; k < 2; k++) {
  const W = 1024, g = fbm(W, 6), buf = Buffer.alloc(W * W);
  for (let i = 0; i < W * W; i++) buf[i] = Math.pow(Math.max(0, g[i] - 0.25) / 0.75, 1.6) * 255;
  await sharp(buf, {raw: {width: W, height: W, channels: 1}}).png().toFile(path.join(pub, `tex/fog${k}.png`));
}
for (let k = 0; k < 6; k++) {
  const W = 512, buf = Buffer.alloc(W * W);
  for (let i = 0; i < W * W; i++) { const u = (rnd() + rnd() + rnd() + rnd()) / 4; buf[i] = Math.max(0, Math.min(255, 128 + (u - 0.5) * 420)); }
  await sharp(buf, {raw: {width: W, height: W, channels: 1}}).png().toFile(path.join(pub, `tex/grain${k}.png`));
}
console.log('assets ready');
