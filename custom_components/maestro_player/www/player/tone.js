const SIZE = 24;
const TARGET = 5;
const cache = new Map();

const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (top, bottom, a) => top.map((v, i) => v * a + bottom[i] * (1 - a));

function sample(url) {
  if (cache.has(url)) return cache.get(url);
  const job = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = cv.height = SIZE;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0, SIZE, SIZE);
        const d = cx.getImageData(0, 0, SIZE, SIZE).data;
        const px = [];
        for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
        resolve(px);
      } catch (_) { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  cache.set(url, job);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return job;
}

export async function shadeFor(url, fgHex, shadeHex, base) {
  const px = url && await sample(url);
  if (!px) return null;
  const fg = rgb(fgHex), sh = rgb(shadeHex);
  const ok = (a) => {
    const worst = px.map((p) => contrast(fg, mix(sh, p, a))).sort((x, y) => x - y);
    return worst[Math.floor(worst.length * 0.15)] >= TARGET;
  };
  for (let a = Math.max(0, base); a < 0.95; a += 0.05) if (ok(a)) return Math.round(a * 100) / 100;
  return 0.95;
}
