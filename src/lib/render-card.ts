import { createRequire } from 'node:module';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import type { SocialCard } from './social-cards';

const require = createRequire(import.meta.url);
for (const weight of [500, 800]) {
  const font = require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`);
  if (!GlobalFonts.registerFromPath(font, 'Card' + weight)) throw new Error('Cannot load ' + font);
}
const logo = loadImage('public/images/ZC.svg');
const stripe = ['#C084FC', '#38BDF8', '#4ADE80', '#475569', '#FCA5A5', '#FDE047'];

export async function renderCard({ title, detail }: SocialCard) {
  const canvas = createCanvas(1200, 630);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 1200, 630);
  stripe.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(200 * i, 0, 200, 14);
  });
  ctx.drawImage(await logo, 854, 152, 290, 320);
  const ink = '#0f172a';
  ctx.font = '36px Card800';
  let x = 72;
  for (const [word, color] of [['Better', ink], ['Zamboanga', '#2563eb'], ['City', '#b45309']]) {
    ctx.fillStyle = color;
    ctx.fillText(word, x, 101);
    x += ctx.measureText(word).width;
  }

  // Measure with the same font used to draw. Never truncate a service or office name.
  function fit(text: string, weight: number, max: number, lines: number) {
    for (let size = max; size >= 24; size -= 2) {
      const font = `${size}px Card${weight}`;
      ctx.font = font;
      const rows = [''];
      for (const word of text.split(/\s+/)) {
        const next = (rows.at(-1) + ' ' + word).trim();
        if (ctx.measureText(next).width > 730) rows.push(word);
        else rows[rows.length - 1] = next;
      }
      if (rows.length === 3 && size > 68) continue;
      if (rows.length <= lines && rows.every(row => row && ctx.measureText(row).width <= 730)) {
        return { font, rows, height: Math.round(size * 1.14) };
      }
    }
    throw new Error('Social card text does not fit: ' + text);
  }
  const heading = fit(title, 800, 82, 3);
  const caption = fit(detail, 500, 36, 3);
  const height = heading.height * heading.rows.length + caption.height * caption.rows.length + 22;
  if (height > 380) throw new Error('Social card is too tall: ' + title);
  let y = 312 - height / 2;
  ctx.textBaseline = 'top';
  for (const block of [heading, caption]) {
    ctx.font = block.font;
    ctx.fillStyle = block === heading ? ink : '#475569';
    for (const row of block.rows) {
      ctx.fillText(row, 72, y);
      y += block.height;
    }
    y += 22;
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(72, 523, 1056, 2);
  ctx.fillStyle = '#334155';
  ctx.font = '26px Card500';
  ctx.fillText('betterzamboangacity.org', 72, 552);
  return canvas.encode('png');
}
