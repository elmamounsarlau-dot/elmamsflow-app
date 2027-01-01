import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import boxes from './assets/boxes.json';

const DIR = path.join(process.cwd(), 'src/lib/roadmap/assets');
type Box = { x: number; top: number; w: number; h: number };

/** Fit one line: shrink to a minimum size, then cut with an ellipsis. */
function fitLine(text: string, font: PDFFont, size: number, min: number, width: number): { text: string; size: number } {
  let s = size;
  while (s > min && font.widthOfTextAtSize(text, s) > width) s -= 0.25;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(t, s) > width) t = t.slice(0, -2) + '…';
  return { text: t, size: s };
}

/** Wrap into at most `max` lines; the last line ends with an ellipsis when the text is longer. */
function wrap(text: string, font: PDFFont, size: number, width: number, max: number): string[] {
  const words = text.split(' '), lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= width) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = w;
    if (lines.length === max) break;
  }
  if (lines.length < max && cur) lines.push(cur);
  const all = lines.slice(0, max);
  const used = all.join(' ').length;
  if (used < text.length && all.length) {
    let last = all[all.length - 1];
    while (last.length > 1 && font.widthOfTextAtSize(`${last}…`, size) > width) last = last.slice(0, -1);
    all[all.length - 1] = `${last.replace(/[\s,.;:]+$/, '')}…`;
  }
  return all;
}

/** The stage roadmap with this lead's name, markets, date and situation written onto page 1. */
export async function personalisedRoadmap(stage: number, f: Record<'m1' | 'm2' | 'm3' | 's1' | 's2' | 's3' | 's4', string>): Promise<Uint8Array> {
  const [tpl, sora, manrope] = await Promise.all([
    readFile(path.join(DIR, `stage-${stage}.pdf`)),
    readFile(path.join(DIR, 'Sora-SemiBold.ttf')),
    readFile(path.join(DIR, 'Manrope-Medium.ttf')),
  ]);
  const doc = await PDFDocument.load(tpl);
  doc.registerFontkit(fontkit);
  const head = await doc.embedFont(sora, { subset: true });
  const body = await doc.embedFont(manrope, { subset: true });
  const page = doc.getPage(0);
  const b = (boxes as Record<string, Record<string, Box>>)[String(stage)];

  for (const k of ['m1', 'm2', 'm3'] as const) {
    const line = fitLine(f[k], head, 9, 6.5, b[k].w);
    page.drawText(line.text, { x: b[k].x, y: b[k].top - line.size * 0.95, size: line.size, font: head, color: rgb(1, 1, 1) });
  }
  const navy = rgb(11 / 255, 27 / 255, 52 / 255);
  for (const k of ['s1', 's2', 's3', 's4'] as const) {
    const size = 9, lh = size * 1.38;
    const lines = wrap(f[k], body, size, b[k].w, k === 's4' ? 3 : Math.max(1, Math.floor(b[k].h / lh)));
    lines.forEach((ln, i) => page.drawText(ln, { x: b[k].x, y: b[k].top - size * 0.95 - i * lh, size, font: body, color: navy }));
  }
  doc.setTitle(`Brand Roadmap · Stage ${stage}`);
  doc.setAuthor('Elmamsflow');
  return doc.save();
}
