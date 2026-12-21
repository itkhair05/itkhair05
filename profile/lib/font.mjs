import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = path.resolve(__dirname, '..', 'fonts');

let regularBufPromise = null;
let boldBufPromise = null;
const subsetCache = new Map();

function loadFont(weight) {
  if (weight === 700) {
    if (!boldBufPromise) {
      boldBufPromise = fs.readFile(path.join(FONTS_DIR, 'JetBrainsMono-Bold.ttf'));
    }
    return boldBufPromise;
  }
  if (!regularBufPromise) {
    regularBufPromise = fs.readFile(path.join(FONTS_DIR, 'JetBrainsMono-Regular.ttf'));
  }
  return regularBufPromise;
}

function uniqueSortedChars(text) {
  const set = new Set([...text]);
  return [...set].sort().join('');
}

async function subsetWeight(weight, text) {
  const chars = uniqueSortedChars(text);
  if (!chars) return '';
  const cacheKey = `${weight}:${chars}`;
  if (subsetCache.has(cacheKey)) {
    return subsetCache.get(cacheKey);
  }
  const buf = await loadFont(weight);
  const woff2 = await subsetFont(buf, chars, { targetFormat: 'woff2' });
  const b64 = Buffer.from(woff2).toString('base64');
  const css = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  subsetCache.set(cacheKey, css);
  return css;
}

/**
 * Generates @font-face CSS embedding JetBrains Mono (weights 400 and/or 700)
 * subsetted strictly to the unique characters used by a card.
 * @param {{ regular?: string, bold?: string }} usage
 */
export async function buildFontFaceCss(usage) {
  const parts = [];
  if (usage.regular && usage.regular.length > 0) {
    parts.push(await subsetWeight(400, usage.regular));
  }
  if (usage.bold && usage.bold.length > 0) {
    parts.push(await subsetWeight(700, usage.bold));
  }
  return parts.join('\n');
}
