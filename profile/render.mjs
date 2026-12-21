import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAvatarGrid, avatarShadeColor } from './lib/avatar.mjs';
import { buildFontFaceCss } from './lib/font.mjs';
import { renderIconSvg } from './lib/icons.mjs';
import { renderPixelText } from './lib/pixelfont.mjs';
import { buildSampleData } from './lib/sample-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT_DIR, 'profile', 'config.json');
const DATA_PATH = path.join(ROOT_DIR, 'profile', 'data', 'github.json');
const CARDS_DIR = path.join(ROOT_DIR, 'profile', 'cards');
const README_PATH = path.join(ROOT_DIR, 'README.md');

const FULL_W = 1280;
const HALF_W = 630;
const LINK_W = 300;
const FONT_STACK = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const LANG_DOT_COLORS = {
  Java: { light: '#C94B2B', dark: '#F26D4B' },
  Go: { light: '#008CB3', dark: '#4CC9F0' },
  PHP: { light: '#5F66A3', dark: '#98A0E6' },
  TypeScript: { light: '#2B6CB0', dark: '#63B3ED' },
  JavaScript: { light: '#C49A00', dark: '#F6E05E' },
  Python: { light: '#2F74B5', dark: '#66A8E8' },
  Rust: { light: '#B85D3B', dark: '#E88B66' },
};

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function seededRand(seedVal) {
  let s = seedVal | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getTheme(config, mode) {
  const base = config.colors[mode];
  return {
    mode,
    card: base.card,
    border: base.border,
    text: base.text,
    secondary: base.secondary,
    squares: base.squares,
    tileBg: mode === 'light' ? '#F6EAE1' : '#1B0E10',
    badgeBg: mode === 'light' ? '#F1E2DD' : '#24100F',
    sweepHighlight: mode === 'light' ? '#FFEAE8' : '#FFD1D3',
    streakHighlight: mode === 'light' ? '#9A0B10' : '#FF8588',
    streakStroke: mode === 'light' ? '#1E0B0C' : '#FBF3EC',
    langPalette:
      mode === 'light'
        ? ['#9A0B10', '#E1141A', '#F08A80', '#F7C6BF', '#BDA39D']
        : ['#FF5A5E', '#E1141A', '#9A1218', '#5A0D12', '#705856'],
  };
}

function createTextTracker() {
  let regular = '';
  let bold = '';
  return {
    reg(s) {
      regular += String(s ?? '');
      return escXml(s);
    },
    bld(s) {
      bold += String(s ?? '');
      return escXml(s);
    },
    usage() {
      return { regular, bold };
    },
  };
}

function wrapSvg({ width, height, title, fontCss, styleCss, body }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escXml(title)}">
  <title>${escXml(title)}</title>
  <style>
    ${fontCss}
    text { font-family: ${FONT_STACK}; }
    ${styleCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  ${body}
</svg>
`;
}

function cardFrame(w, h, t) {
  return `<rect x="0.75" y="0.75" width="${(w - 1.5).toFixed(2)}" height="${(h - 1.5).toFixed(2)}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>`;
}

function sampleBadge(xRight, yCenter, t, txt) {
  const label = 'Sample data';
  const w = 96;
  const h = 24;
  const x = xRight - w;
  const y = yCenter - h / 2;
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1"/>
    <rect x="${x + 8}" y="${yCenter - 3}" width="6" height="6" rx="1.5" fill="${t.squares[3]}"/>
    <text x="${x + 20}" y="${yCenter + 4}" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg(label)}</text>
  </g>`;
}

function sectionHeader(label, x, y, t, txt) {
  return `<g>
    <rect x="${x}" y="${y - 10}" width="10" height="10" rx="2.2" fill="${t.squares[3]}"/>
    <rect x="${x + 13}" y="${y - 10}" width="10" height="10" rx="2.2" fill="${t.squares[2]}"/>
    <text x="${x + 32}" y="${y}" font-size="14" font-weight="700" letter-spacing="0.8" fill="${t.text}">${txt.bld(label)}</text>
  </g>`;
}

function wordWrap(text, maxChars) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      line = word;
    } else if ((line + ' ' + word).length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatShortDate(iso, includeYear = false) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const base = `${months[(m || 1) - 1]} ${String(d || 1).padStart(2, '0')}`;
  return includeYear ? `${base}, ${y}` : base;
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function computeStreaks(calendar) {
  const days = [];
  for (const week of calendar?.weeks || []) {
    for (const day of week.contributionDays || []) {
      days.push(day);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longestLen = 0;
  let longestStart = null;
  let longestEnd = null;
  let longestDates = [];

  let runLen = 0;
  let runStart = null;
  let runDates = [];

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runLen === 0) runStart = day.date;
      runLen++;
      runDates.push(day.date);
      if (runLen >= longestLen) {
        longestLen = runLen;
        longestStart = runStart;
        longestEnd = day.date;
        longestDates = [...runDates];
      }
    } else {
      runLen = 0;
      runStart = null;
      runDates = [];
    }
  }

  // Current streak: allow the very last day to be 0 if the previous day has contributions
  let currentLen = 0;
  let currentStart = null;
  let currentEnd = null;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx--;
  }
  if (idx >= 0 && days[idx].contributionCount > 0) {
    currentEnd = days[idx].date;
    while (idx >= 0 && days[idx].contributionCount > 0) {
      currentStart = days[idx].date;
      currentLen++;
      idx--;
    }
  }

  const firstDate = days[0]?.date || '';
  const lastDate = days[days.length - 1]?.date || '';

  return {
    days,
    totalContributions: calendar?.totalContributions ?? days.reduce((s, d) => s + d.contributionCount, 0),
    firstDate,
    lastDate,
    longest: {
      length: longestLen,
      start: longestStart,
      end: longestEnd,
      dates: longestDates,
    },
    current: {
      length: currentLen,
      start: currentStart,
      end: currentEnd,
    },
  };
}

// ============================================================================
// CARD 1: HEADER (1280 x 420)
// ============================================================================
async function renderHeaderCard(config, avatarGrid, t) {
  const W = FULL_W;
  const H = 420;
  const txt = createTextTracker();
  const dur = 12;

  // --- Left: 40x40 portrait mosaic ---
  const pStep = 8.8;
  const pSize = 7.4;
  const pGridW = 40 * pStep - (pStep - pSize); // 350.6
  const pX0 = 36;
  const pY0 = (H - pGridW) / 2;

  const avatarBuckets = 24;
  const avatarRects = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const level = avatarGrid[y][x];
      const rx = (pX0 + x * pStep).toFixed(1);
      const ry = (pY0 + y * pStep).toFixed(1);
      const fill = avatarShadeColor(level, t.mode);
      if (level === 0) {
        avatarRects.push(`<rect x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.6" fill="${fill}" opacity="0.65"/>`);
      } else {
        const diag = Math.floor(((x + y) / 78) * (avatarBuckets - 1));
        avatarRects.push(`<rect class="ap ad${diag}" x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.6" fill="${fill}"/>`);
      }
    }
  }

  // --- Right: 5x7 Pixel Name on Contribution Grid ---
  const pixelText = renderPixelText(config.name);
  const padCols = 2;
  const padRows = 2;
  const cols = pixelText.width + padCols * 2;
  const rows = pixelText.height + padRows * 2; // 11 rows

  const rightX0 = 426;
  const rightW = W - rightX0 - 36; // 818px
  const gStep = Math.min(16.6, Math.floor((rightW / cols) * 10) / 10);
  const gSize = Number((gStep * 0.78).toFixed(2));
  const gTotalW = cols * gStep - (gStep - gSize);
  const gTotalH = rows * gStep - (gStep - gSize);
  const gX0 = rightX0 + (rightW - gTotalW) / 2;
  const gY0 = 78;

  const rand = seededRand(4201337);
  const nameRects = [];
  const colDelayClasses = new Set();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bx = c - padCols;
      const by = r - padRows;
      const isName =
        by >= 0 &&
        by < pixelText.height &&
        bx >= 0 &&
        bx < pixelText.width &&
        pixelText.bitmap[by][bx];

      // Random starting contribution graph level (0..4)
      const p = rand();
      const randLevel = p < 0.34 ? 0 : p < 0.62 ? 1 : p < 0.82 ? 2 : p < 0.94 ? 3 : 4;

      const x = (gX0 + c * gStep).toFixed(1);
      const y = (gY0 + r * gStep).toFixed(1);
      const cBucket = Math.min(24, Math.floor((c / Math.max(1, cols - 1)) * 24));
      colDelayClasses.add(cBucket);

      if (isName) {
        nameRects.push(
          `<rect class="nm n${randLevel} cd${cBucket}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2.5" fill="${t.squares[4]}"/>`
        );
      } else if (randLevel === 0) {
        nameRects.push(
          `<rect x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2.5" fill="${t.squares[0]}"/>`
        );
      } else {
        nameRects.push(
          `<rect class="bg b${randLevel} cd${cBucket}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2.5" fill="${t.squares[0]}"/>`
        );
      }
    }
  }

  // Generate compact CSS for portrait ripple + name grid transformation + light sweep
  let delayCss = '';
  for (let i = 0; i < avatarBuckets; i++) {
    delayCss += `.ad${i}{animation-delay:${(i * 0.065).toFixed(3)}s;}\n`;
  }
  for (const cBucket of [...colDelayClasses].sort((a, b) => a - b)) {
    delayCss += `.cd${cBucket}{animation-delay:${(cBucket * 0.055).toFixed(3)}s;}\n`;
  }

  let bgKeyframes = '';
  let nmKeyframes = '';
  for (let lvl = 0; lvl <= 4; lvl++) {
    const startColor = t.squares[lvl];
    if (lvl > 0) {
      bgKeyframes += `
        @keyframes bgToEmpty${lvl} {
          0%, 8% { fill: ${startColor}; opacity: 0.9; }
          18%, 84% { fill: ${t.squares[0]}; opacity: 1; }
          92%, 100% { fill: ${startColor}; opacity: 0.9; }
        }
        .b${lvl} { animation-name: bgToEmpty${lvl}; }
      `;
    }
    nmKeyframes += `
      @keyframes nmLight${lvl} {
        0%, 8% { fill: ${startColor}; transform: scale(1); }
        16% { fill: ${t.squares[3]}; transform: scale(1.08); }
        22% { fill: ${t.squares[4]}; transform: scale(1); }
        32% { fill: ${t.squares[4]}; transform: scale(1); }
        37% { fill: ${t.sweepHighlight}; transform: scale(1.09); }
        43% { fill: ${t.squares[3]}; transform: scale(1.02); }
        48%, 84% { fill: ${t.squares[4]}; transform: scale(1); }
        92%, 100% { fill: ${startColor}; transform: scale(1); }
      }
      .n${lvl} { animation-name: nmLight${lvl}; }
    `;
  }

  const styleCss = `
    .ap {
      transform-box: fill-box;
      transform-origin: center;
      animation: avatarPop ${dur}s ease-in-out infinite both;
    }
    @keyframes avatarPop {
      0% { opacity: 0; transform: scale(0.2); }
      5% { opacity: 1; transform: scale(1.08); }
      9%, 84% { opacity: 1; transform: scale(1); }
      90%, 100% { opacity: 0; transform: scale(0.25); }
    }
    .bg {
      animation-duration: ${dur}s;
      animation-timing-function: ease-in-out;
      animation-iteration-count: infinite;
      animation-fill-mode: both;
    }
    .nm {
      transform-box: fill-box;
      transform-origin: center;
      animation-duration: ${dur}s;
      animation-timing-function: ease-in-out;
      animation-iteration-count: infinite;
      animation-fill-mode: both;
    }
    .meta-in {
      animation: metaReveal ${dur}s ease-out infinite both;
    }
    @keyframes metaReveal {
      0%, 12% { opacity: 0; transform: translateY(6px); }
      22%, 85% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(4px); }
    }
    ${delayCss}
    ${bgKeyframes}
    ${nmKeyframes}
  `;

  // Top legend squares
  const legendStartX = W - 36 - 118;
  const legendSquares = t.squares
    .map((c, idx) => `<rect x="${legendStartX + 34 + idx * 13}" y="38" width="10" height="10" rx="2" fill="${c}"/>`)
    .join('');

  // Bottom decorative squares
  const decoSquares = [0, 1, 2, 3, 4]
    .map(
      (idx) =>
        `<rect class="ap ad${16 + idx}" x="${W - 36 - (5 - idx) * 16 + 4}" y="352" width="12" height="12" rx="2.5" fill="${t.squares[idx]}"/>`
    )
    .join('');

  // Adaptive role typography so both short and detailed role lines fit cleanly inside 796px
  const roleText = String(config.role || '').trim();
  let roleFontSize = 25;
  let roleLines = [roleText];
  if (roleText.length > 74) {
    roleFontSize = 17;
    roleLines = wordWrap(roleText, 72).slice(0, 2);
  } else if (roleText.length > 52) {
    roleFontSize = 17.5;
  } else if (roleText.length > 34) {
    roleFontSize = 21;
  }

  const roleY = roleLines.length > 1 ? 307 : 316;
  const roleLinePitch = 23;
  const locY = roleLines.length > 1 ? 364 : 358;
  const roleTextSvg = roleLines
    .map(
      (line, idx) =>
        `<text x="${rightX0 + 22}" y="${roleY + idx * roleLinePitch}" font-size="${roleFontSize}" font-weight="700" fill="${t.text}">${txt.bld(line)}</text>`
    )
    .join('\n      ');

  const body = `
    ${cardFrame(W, H, t)}
    <!-- Portrait frame & 40x40 mosaic -->
    <rect x="28" y="26.5" width="367" height="367" rx="12" fill="none" stroke="${t.border}" stroke-width="1"/>
    <g>${avatarRects.join('')}</g>

    <!-- Right top bar -->
    <rect x="${rightX0}" y="38" width="10" height="10" rx="2" fill="${t.squares[3]}"/>
    <text x="${rightX0 + 18}" y="47" font-size="13" font-weight="700" fill="${t.secondary}">${txt.bld(`@${config.username}`)}</text>
    <text x="${legendStartX}" y="47" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg('Less')}</text>
    ${legendSquares}
    <text x="${legendStartX + 102}" y="47" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg('More')}</text>

    <!-- Pixel Name Grid -->
    <rect x="${(gX0 - 10).toFixed(1)}" y="${(gY0 - 10).toFixed(1)}" width="${(gTotalW + 20).toFixed(1)}" height="${(gTotalH + 20).toFixed(1)}" rx="12" fill="none" stroke="${t.border}" stroke-width="1"/>
    <g>${nameRects.join('')}</g>

    <!-- Role & Location underneath -->
    <g class="meta-in">
      <rect x="${rightX0}" y="${roleY - 12}" width="12" height="12" rx="2.5" fill="${t.squares[3]}"/>
      ${roleTextSvg}

      <!-- Minimal square pin icon for location -->
      <g transform="translate(${rightX0}, ${locY - 12})" fill="none" stroke="${t.secondary}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M7 13s4.5-3.6 4.5-7a4.5 4.5 0 1 0-9 0c0 3.4 4.5 7 4.5 7z"/>
        <rect x="5.5" y="4.5" width="3" height="3" rx="0.6" fill="${t.squares[3]}" stroke="none"/>
      </g>
      <text x="${rightX0 + 22}" y="${locY}" font-size="16" font-weight="400" fill="${t.secondary}">${txt.reg(config.location)}</text>
    </g>

    ${decoSquares}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `${config.name} — ${config.role}, ${config.location}`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 2: ABOUT (git log --graph, 1280 x 268)
// ============================================================================
async function renderAboutCard(config, t) {
  const W = FULL_W;
  const H = 96 + config.about.length * 42 + 12;
  const txt = createTextTracker();
  const dur = 12;

  const branchX = 52;
  const firstY = 100;
  const rowPitch = 42;
  const lastY = firstY + (config.about.length - 1) * rowPitch;
  const lineLen = Math.max(10, lastY - firstY + 14);

  const commitRows = config.about
    .map((entry, idx) => {
      const y = firstY + idx * rowPitch;
      const hash = shortHash(`${entry.message}|${entry.date}`);
      const isHead = idx === 0;
      const nodeColor = isHead ? t.squares[4] : idx === 1 ? t.squares[3] : t.squares[2];

      // Split conventional commit prefix (e.g. "feat:", "chore:", "init:")
      const match = /^([a-z]+:)(.*)$/i.exec(entry.message);
      const prefix = match ? match[1] : '';
      const rest = match ? match[2] : entry.message;

      const msgX = isHead ? 284 : 158;
      const delay = (idx * 0.42).toFixed(2);

      const headBadge = isHead
        ? `<g>
            <rect x="152" y="${y - 13}" width="120" height="22" rx="5" fill="${t.badgeBg}" stroke="${t.squares[3]}" stroke-width="1"/>
            <text x="212" y="${y + 2}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${t.squares[3]}">${txt.bld('(HEAD -> main)')}</text>
          </g>`
        : '';

      return `<g class="commit-row" style="animation-delay:${delay}s">
        <rect class="commit-node" x="${branchX - 6}" y="${y - 6}" width="12" height="12" rx="2.5" fill="${nodeColor}" stroke="${t.card}" stroke-width="2" style="animation-delay:${delay}s"/>
        <text x="78" y="${y + 4}" font-size="14" font-weight="700" fill="${t.squares[3]}">${txt.bld(hash)}</text>
        ${headBadge}
        <text x="${msgX}" y="${y + 4}" font-size="14" font-weight="400" fill="${t.text}">
          ${prefix ? `<tspan font-weight="700" fill="${t.text}">${txt.bld(prefix)}</tspan>` : ''}${txt.reg(rest)}
        </text>
        <text x="${W - 36}" y="${y + 4}" text-anchor="end" font-size="13" font-weight="400" fill="${t.secondary}">${txt.reg(entry.date)}</text>
      </g>`;
    })
    .join('\n');

  const styleCss = `
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawBranch ${dur}s ease-in-out infinite both;
    }
    @keyframes drawBranch {
      0% { stroke-dashoffset: ${lineLen}; opacity: 0.4; }
      20%, 84% { stroke-dashoffset: 0; opacity: 1; }
      92%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0.3; }
    }
    .commit-row {
      animation: rowPop ${dur}s ease-out infinite both;
    }
    @keyframes rowPop {
      0% { opacity: 0; transform: translateX(-10px); }
      6%, 84% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(-6px); }
    }
    .commit-node {
      transform-box: fill-box;
      transform-origin: center;
      animation: nodePop ${dur}s ease-out infinite both;
    }
    @keyframes nodePop {
      0% { transform: scale(0.2); opacity: 0; }
      5% { transform: scale(1.25); opacity: 1; }
      9%, 84% { transform: scale(1); opacity: 1; }
      91%, 100% { transform: scale(0.2); opacity: 0; }
    }
  `;

  const body = `
    ${cardFrame(W, H, t)}
    <!-- Header bar -->
    <rect x="36" y="29" width="10" height="10" rx="2.2" fill="${t.squares[3]}"/>
    <text x="56" y="39" font-size="14" font-weight="700" fill="${t.squares[3]}">${txt.bld('$')}</text>
    <text x="72" y="39" font-size="14" font-weight="700" fill="${t.text}">${txt.bld('git log --graph --oneline')}</text>

    <rect x="${W - 108}" y="22" width="72" height="24" rx="6" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1"/>
    <rect x="${W - 96}" y="31" width="6" height="6" rx="1.5" fill="${t.squares[4]}"/>
    <text x="${W - 83}" y="38" font-size="12" font-weight="700" fill="${t.secondary}">${txt.bld('main')}</text>

    <line x1="36" y1="58" x2="${W - 36}" y2="58" stroke="${t.border}" stroke-width="1"/>

    <!-- Vertical branch line -->
    <line x1="${branchX}" y1="${firstY}" x2="${branchX}" y2="${lastY + 14}" stroke="${t.squares[0]}" stroke-width="3" stroke-linecap="round"/>
    <line class="branch-line" x1="${branchX}" y1="${firstY}" x2="${branchX}" y2="${lastY + 14}" stroke="${t.squares[3]}" stroke-width="3" stroke-linecap="round"/>

    ${commitRows}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `About ${config.name} — git log`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 3: STACK (8 square tiles per row, 1280 x 392)
// ============================================================================
async function renderStackCard(config, t) {
  const W = FULL_W;
  const cols = 8;
  const items = config.stack;
  const rows = Math.ceil(items.length / cols);
  const tileSize = 134;
  const gap = 18;
  const gridW = cols * tileSize + (cols - 1) * gap;
  const startX = (W - gridW) / 2;
  const startY = 72;
  const H = startY + rows * tileSize + (rows - 1) * gap + 34;
  const txt = createTextTracker();
  const dur = 13;

  const tiles = items
    .map((tech, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (tileSize + gap);
      const y = startY + row * (tileSize + gap);
      const delay = (idx * 0.1).toFixed(2);
      const dotColor = t.squares[1 + (idx % 4)];
      const iconSvg = renderIconSvg(tech, x + (tileSize - 42) / 2, y + 30, 42, t.text);

      return `<g class="tile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="12" fill="${t.tileBg}" stroke="${t.border}" stroke-width="1.2"/>
        <rect x="${x + tileSize - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${dotColor}"/>
        ${iconSvg}
        <text x="${x + tileSize / 2}" y="${y + 106}" text-anchor="middle" font-size="13" font-weight="700" fill="${t.text}">${txt.bld(tech)}</text>
      </g>`;
    })
    .join('\n');

  const styleCss = `
    .tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip ${dur}s ease-in-out infinite both;
    }
    @keyframes tileFlip {
      0% { opacity: 0; transform: scaleX(0); }
      4.5% { opacity: 1; transform: scaleX(1.05); }
      7.5%, 83% { opacity: 1; transform: scaleX(1); }
      89%, 100% { opacity: 0; transform: scaleX(0); }
    }
  `;

  const countLabel = `${items.length} technologies`;
  const body = `
    ${cardFrame(W, H, t)}
    ${sectionHeader('STACK', 41, 42, t, txt)}
    <text x="${W - 41}" y="42" text-anchor="end" font-size="13" font-weight="400" fill="${t.secondary}">${txt.reg(countLabel)}</text>
    ${tiles}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `Tech Stack — ${items.join(', ')}`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 3B: AI WORKFLOW (4 balanced square tiles in one row, 1280px wide)
// ============================================================================
async function renderAiWorkflowCard(config, t) {
  const W = FULL_W;
  const items = (config.aiTools || []).map((item) =>
    typeof item === 'string' ? { name: item } : item
  );
  const count = Math.max(1, items.length);
  const sidePad = 41;
  const innerW = W - sidePad * 2; // 1198px (aligns edge-to-edge with Stack)
  const tileSize = count <= 4 ? 172 : Math.min(172, Math.floor((innerW - (count - 1) * 24) / count));
  const gap = count > 1 ? (innerW - count * tileSize) / (count - 1) : 0;
  const startX = count === 1 ? (W - tileSize) / 2 : sidePad;
  const startY = 72;
  const H = startY + tileSize + 34;

  const txt = createTextTracker();
  const dur = 12;

  const tiles = items
    .map((tool, idx) => {
      const x = startX + idx * (tileSize + gap);
      const y = startY;
      const delay = (idx * 0.34).toFixed(2);
      const dotColor = t.squares[1 + (idx % 4)];
      const iconSize = Math.round(tileSize * 0.3); // ~52px on 172px tile
      const iconSvg = renderIconSvg(
        tool.name,
        x + (tileSize - iconSize) / 2,
        y + Math.round(tileSize * 0.22),
        iconSize,
        t.text
      );

      // Animated pixel-square connector chain between adjacent tiles
      let connectors = '';
      if (idx < count - 1 && gap >= 48) {
        const dotCount = 5;
        const dotSize = 9;
        const dotGap = 11;
        const chainW = dotCount * dotSize + (dotCount - 1) * dotGap;
        const chainX0 = x + tileSize + (gap - chainW) / 2;
        const chainY = y + tileSize / 2 - dotSize / 2;
        connectors = Array.from({ length: dotCount }, (_, dIdx) => {
          const cx = chainX0 + dIdx * (dotSize + dotGap);
          const shade = t.squares[1 + (dIdx % 4)];
          const cDelay = (idx * 0.34 + 0.14 + dIdx * 0.045).toFixed(3);
          return `<rect class="ai-dot" x="${cx.toFixed(1)}" y="${chainY.toFixed(1)}" width="${dotSize}" height="${dotSize}" rx="2.2" fill="${shade}" style="animation-delay:${cDelay}s"/>`;
        }).join('');
      }

      return `<g class="ai-tile" style="animation-delay:${delay}s">
        <rect x="${x.toFixed(1)}" y="${y}" width="${tileSize}" height="${tileSize}" rx="14" fill="${t.tileBg}" stroke="${t.border}" stroke-width="1.2"/>
        <rect x="${(x + tileSize - 18).toFixed(1)}" y="${y + 12}" width="7" height="7" rx="1.8" fill="${dotColor}"/>
        ${iconSvg}
        <text x="${(x + tileSize / 2).toFixed(1)}" y="${y + Math.round(tileSize * 0.78)}" text-anchor="middle" font-size="15" font-weight="700" fill="${t.text}">${txt.bld(tool.name)}</text>
      </g>
      ${connectors}`;
    })
    .join('\n');

  const styleCss = `
    .ai-tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: aiFlip ${dur}s ease-in-out infinite both;
    }
    @keyframes aiFlip {
      0% { opacity: 0; transform: scaleX(0); }
      5% { opacity: 1; transform: scaleX(1.04); }
      8%, 83% { opacity: 1; transform: scaleX(1); }
      90%, 100% { opacity: 0; transform: scaleX(0); }
    }
    .ai-dot {
      transform-box: fill-box;
      transform-origin: center;
      animation: aiDotPop ${dur}s ease-out infinite both;
    }
    @keyframes aiDotPop {
      0% { opacity: 0; transform: scale(0.2); }
      4% { opacity: 1; transform: scale(1.2); }
      7%, 83% { opacity: 1; transform: scale(1); }
      90%, 100% { opacity: 0; transform: scale(0.2); }
    }
  `;

  const countLabel = `${items.length} AI agents & tools`;
  const body = `
    ${cardFrame(W, H, t)}
    ${sectionHeader('AI WORKFLOW', 41, 42, t, txt)}
    <text x="${W - 41}" y="42" text-anchor="end" font-size="13" font-weight="400" fill="${t.secondary}">${txt.reg(countLabel)}</text>
    ${tiles}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `AI Workflow — ${items.map((i) => i.name).join(', ')}`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 4: STATS (half width, 630 x 340)
// ============================================================================
async function renderStatsCard(config, data, t) {
  const W = HALF_W;
  const H = 340;
  const txt = createTextTracker();
  const dur = 12;

  const stats = data.stats || {};
  const metrics = [
    { label: 'Commits', value: stats.commits || 0 },
    { label: 'PRs', value: stats.prs || 0 },
    { label: 'Issues', value: stats.issues || 0 },
    { label: 'Stars', value: stats.stars || 0 },
    { label: 'Repos', value: stats.repos || 0 },
  ];

  const maxBlocks = 10;
  const maxVal = Math.max(100, ...metrics.map((m) => m.value));
  const sq = 15;
  const sqGap = 3;
  const levelPitch = sq + sqGap; // 18px
  const baseY = 282; // bottom of lowest block

  const colSpacing = 114;
  const firstCx = 87;

  const towersSvg = metrics
    .map((m, colIdx) => {
      const cx = firstCx + colIdx * colSpacing;
      const blocks =
        m.value <= 0
          ? 0
          : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / Math.log10(maxVal + 1)) * maxBlocks)));

      const leftX = cx - sq - sqGap / 2;
      const rightX = cx + sqGap / 2;

      const ghosts = [];
      const filled = [];
      for (let lvl = 0; lvl < maxBlocks; lvl++) {
        const y = baseY - (lvl + 1) * levelPitch + sqGap;
        ghosts.push(
          `<rect x="${leftX.toFixed(1)}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${t.squares[0]}" opacity="0.45"/>`,
          `<rect x="${rightX.toFixed(1)}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${t.squares[0]}" opacity="0.45"/>`
        );
        if (lvl < blocks) {
          // Color ramp across the tower height using the 4 filled square shades
          const ratio = blocks <= 1 ? 1 : lvl / (blocks - 1);
          const shadeIdx = Math.min(4, Math.max(1, 1 + Math.round(ratio * 3)));
          const color = t.squares[shadeIdx];
          const delay = (colIdx * 0.16 + lvl * 0.08).toFixed(2);
          filled.push(
            `<g class="blk" style="animation-delay:${delay}s">
              <rect x="${leftX.toFixed(1)}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${color}"/>
              <rect x="${rightX.toFixed(1)}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${color}"/>
            </g>`
          );
        }
      }

      const topY = baseY - blocks * levelPitch - 8;
      const numDelay = (colIdx * 0.16 + Math.max(1, blocks) * 0.08 + 0.06).toFixed(2);
      const valStr = formatNumber(m.value);

      return `<g>
        ${ghosts.join('')}
        ${filled.join('')}
        <text class="stat-num" x="${cx}" y="${topY}" text-anchor="middle" font-size="15" font-weight="700" fill="${t.text}" style="animation-delay:${numDelay}s">${txt.bld(valStr)}</text>
        <text x="${cx}" y="310" text-anchor="middle" font-size="13" font-weight="700" fill="${t.secondary}">${txt.bld(m.label)}</text>
      </g>`;
    })
    .join('\n');

  const styleCss = `
    .blk {
      transform-box: fill-box;
      transform-origin: center;
      animation: dropBlock ${dur}s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes dropBlock {
      0% { opacity: 0; transform: translateY(-24px) scale(0.75); }
      5% { opacity: 1; transform: translateY(2px) scale(1.03); }
      8%, 84% { opacity: 1; transform: translateY(0) scale(1); }
      91%, 100% { opacity: 0; transform: translateY(10px) scale(0.75); }
    }
    .stat-num {
      animation: numPop ${dur}s ease-out infinite both;
    }
    @keyframes numPop {
      0% { opacity: 0; transform: translateY(-6px); }
      6%, 84% { opacity: 1; transform: translateY(0); }
      91%, 100% { opacity: 0; transform: translateY(-4px); }
    }
  `;

  const topRight = data.isSample
    ? sampleBadge(W - 32, 36, t, txt)
    : `<text x="${W - 32}" y="40" text-anchor="end" font-size="12" font-weight="400" fill="${t.secondary}">${txt.reg(`${formatNumber(stats.followers || 0)} followers`)}</text>`;

  const body = `
    ${cardFrame(W, H, t)}
    ${sectionHeader('STATS', 32, 40, t, txt)}
    ${topRight}
    <line x1="32" y1="58" x2="${W - 32}" y2="58" stroke="${t.border}" stroke-width="1"/>
    ${towersSvg}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `GitHub Stats — ${metrics.map((m) => `${m.label}: ${m.value}`).join(', ')}`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 5: LANGUAGES (half width, 630 x 340, 10x10 grid = 100%)
// ============================================================================
function normalizeLanguageBuckets(rawLanguages) {
  const sorted = [...(rawLanguages || [])].filter((l) => l.size > 0).sort((a, b) => b.size - a.size);
  if (sorted.length === 0) {
    return [{ name: 'No data', pct: 100 }];
  }

  let buckets;
  if (sorted.length <= 5) {
    buckets = sorted.map((l) => ({ name: l.name, size: l.size }));
  } else {
    const top4 = sorted.slice(0, 4).map((l) => ({ name: l.name, size: l.size }));
    const otherSize = sorted.slice(4).reduce((s, l) => s + l.size, 0);
    buckets = [...top4, { name: 'Other', size: otherSize }];
  }

  const total = buckets.reduce((s, b) => s + b.size, 0);
  // Largest-remainder rounding so integer percentages sum to exactly 100
  const exact = buckets.map((b) => ({
    name: b.name,
    raw: (b.size / total) * 100,
    floor: Math.floor((b.size / total) * 100),
  }));
  let remainder = 100 - exact.reduce((s, e) => s + e.floor, 0);
  const byFrac = [...exact].sort((a, b) => b.raw - b.floor - (a.raw - a.floor));
  for (let i = 0; i < remainder; i++) {
    byFrac[i % byFrac.length].floor += 1;
  }

  return exact.map((e) => ({ name: e.name, pct: e.floor })).filter((e) => e.pct > 0);
}

async function renderLanguagesCard(config, data, t) {
  const W = HALF_W;
  const H = 340;
  const txt = createTextTracker();
  const dur = 12;

  const buckets = normalizeLanguageBuckets(data.languages);
  const colors = t.langPalette;

  // Map 100 squares to bucket colors
  const cellColors = [];
  buckets.forEach((b, bIdx) => {
    const color = colors[bIdx % colors.length];
    for (let i = 0; i < b.pct; i++) {
      cellColors.push(color);
    }
  });
  while (cellColors.length < 100) {
    cellColors.push(t.squares[0]);
  }

  const sq = 17;
  const gap = 4;
  const step = sq + gap; // 21px -> 206px grid
  const gx0 = 34;
  const gy0 = 84;

  const baseRects = [];
  const fillRects = [];
  for (let idx = 0; idx < 100; idx++) {
    const row = Math.floor(idx / 10);
    const col = idx % 10;
    const x = gx0 + col * step;
    const y = gy0 + row * step;
    const delay = (idx * 0.022).toFixed(3);
    baseRects.push(`<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${t.squares[0]}" opacity="0.5"/>`);
    fillRects.push(
      `<rect class="lsq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${cellColors[idx]}" style="animation-delay:${delay}s"/>`
    );
  }

  // Right-side legend
  const legX = 278;
  const legRight = W - 34;
  const legStartY = 104 + Math.max(0, (5 - buckets.length) * 16);
  const legPitch = 40;

  const legendSvg = buckets
    .map((b, idx) => {
      const y = legStartY + idx * legPitch;
      const color = colors[idx % colors.length];
      const delay = (0.18 + idx * 0.22).toFixed(2);
      const pctText = `${b.pct}%`;
      return `<g class="leg-row" style="animation-delay:${delay}s">
        <rect x="${legX}" y="${y - 12}" width="14" height="14" rx="3" fill="${color}"/>
        <text x="${legX + 24}" y="${y}" font-size="14.5" font-weight="700" fill="${t.text}">${txt.bld(b.name)}</text>
        <text x="${legRight}" y="${y}" text-anchor="end" font-size="14.5" font-weight="700" fill="${t.secondary}">${txt.bld(pctText)}</text>
        <line x1="${legX}" y1="${y + 14}" x2="${legRight}" y2="${y + 14}" stroke="${t.border}" stroke-width="1" opacity="0.7"/>
      </g>`;
    })
    .join('\n');

  const styleCss = `
    .lsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqFill ${dur}s ease-out infinite both;
    }
    @keyframes sqFill {
      0% { opacity: 0; transform: scale(0.2); }
      3.5% { opacity: 1; transform: scale(1.1); }
      6%, 80% { opacity: 1; transform: scale(1); }
      87%, 100% { opacity: 0; transform: scale(0.2); }
    }
    .leg-row {
      animation: legIn ${dur}s ease-out infinite both;
    }
    @keyframes legIn {
      0% { opacity: 0; transform: translateX(8px); }
      7%, 84% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(6px); }
    }
  `;

  const topRight = data.isSample
    ? sampleBadge(W - 32, 36, t, txt)
    : `<text x="${W - 32}" y="40" text-anchor="end" font-size="12" font-weight="400" fill="${t.secondary}">${txt.reg('1 square = 1%')}</text>`;

  const body = `
    ${cardFrame(W, H, t)}
    ${sectionHeader('LANGUAGES', 32, 40, t, txt)}
    ${topRight}
    <line x1="32" y1="58" x2="${W - 32}" y2="58" stroke="${t.border}" stroke-width="1"/>
    ${baseRects.join('')}
    ${fillRects.join('')}
    <text x="${gx0}" y="314" font-size="11.5" font-weight="400" fill="${t.secondary}">${txt.reg('10×10 grid · each square = 1%')}</text>
    ${legendSvg}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `Top Languages — ${buckets.map((b) => `${b.name} ${b.pct}%`).join(', ')}`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 6: STREAK (full year graph + longest streak highlight + stats, 1280 x 268)
// ============================================================================
function contributionLevel(count, maxCount) {
  if (count <= 0) return 0;
  if (maxCount <= 4) return Math.min(4, count);
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

async function renderStreakCard(config, data, t) {
  const W = FULL_W;
  const H = 268;
  const txt = createTextTracker();
  const dur = 14;

  const info = computeStreaks(data.calendar);
  const weeks = (data.calendar?.weeks || []).slice(-53);
  const maxCount = Math.max(1, ...info.days.map((d) => d.contributionCount));

  const longestOrder = new Map();
  info.longest.dates.forEach((date, idx) => longestOrder.set(date, idx));

  const sq = 11;
  const gap = 3;
  const step = sq + gap; // 14px
  const gx0 = 64;
  const gy0 = 104;

  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let lastMonth = -1;
  let lastMonthX = -999;

  const weekDelayClasses = new Set();
  const dayRects = [];
  const streakOverlayRects = [];

  weeks.forEach((week, wIdx) => {
    const x = gx0 + wIdx * step;
    const firstDay = week.contributionDays?.[0];
    if (firstDay) {
      const m = Number(firstDay.date.split('-')[1]) - 1;
      if (m !== lastMonth && x - lastMonthX >= 36) {
        monthLabels.push(
          `<text x="${x}" y="${gy0 - 12}" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg(monthsShort[m])}</text>`
        );
        lastMonth = m;
        lastMonthX = x;
      }
    }

    const wBucket = Math.min(26, Math.floor((wIdx / Math.max(1, weeks.length - 1)) * 26));
    weekDelayClasses.add(wBucket);

    for (const day of week.contributionDays || []) {
      const y = gy0 + day.weekday * step;
      const lvl = contributionLevel(day.contributionCount, maxCount);
      const fill = t.squares[lvl];
      dayRects.push(
        `<rect class="cg w${wBucket}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.2" fill="${fill}"/>`
      );

      if (longestOrder.has(day.date)) {
        const sIdx = longestOrder.get(day.date);
        // Light up one day at a time AFTER the full graph finishes rippling in (~2.2s)
        const sDelay = (2.15 + sIdx * 0.095).toFixed(3);
        streakOverlayRects.push(
          `<rect class="st-day" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.2" fill="${t.streakHighlight}" stroke="${t.streakStroke}" stroke-width="1.2" style="animation-delay:${sDelay}s"/>`
        );
      }
    }
  });

  let weekDelayCss = '';
  for (const b of [...weekDelayClasses].sort((a, b) => a - b)) {
    weekDelayCss += `.w${b}{animation-delay:${(b * 0.065).toFixed(3)}s;}\n`;
  }

  const styleCss = `
    .cg {
      transform-box: fill-box;
      transform-origin: center;
      animation: graphIn ${dur}s ease-out infinite both;
    }
    @keyframes graphIn {
      0% { opacity: 0; transform: scale(0.25); }
      4%, 85% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.25); }
    }
    .st-day {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakIgnite ${dur}s ease-out infinite both;
    }
    @keyframes streakIgnite {
      0% { opacity: 0; transform: scale(0.3); }
      2.5% { opacity: 1; transform: scale(1.3); }
      5%, 68% { opacity: 1; transform: scale(1.04); }
      74%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .st-metric {
      animation: metricIn ${dur}s ease-out infinite both;
    }
    @keyframes metricIn {
      0% { opacity: 0; transform: translateX(10px); }
      6%, 85% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(6px); }
    }
    ${weekDelayCss}
  `;

  // Date strings for right-hand metrics
  const yearRange =
    info.firstDate && info.lastDate
      ? `${formatShortDate(info.firstDate, true)} – ${formatShortDate(info.lastDate, true)}`
      : 'Past 12 months';
  const currentRange =
    info.current.length > 0
      ? `${formatShortDate(info.current.start)} – ${formatShortDate(info.current.end, true)}`
      : 'No active streak';
  const longestRange =
    info.longest.length > 0
      ? `${formatShortDate(info.longest.start)} – ${formatShortDate(info.longest.end, true)}`
      : '—';

  const metrics = [
    {
      label: 'TOTAL CONTRIBUTIONS',
      value: formatNumber(info.totalContributions),
      sub: yearRange,
      accent: false,
      delay: '0.25s',
    },
    {
      label: 'CURRENT STREAK',
      value: `${info.current.length} ${info.current.length === 1 ? 'day' : 'days'}`,
      sub: currentRange,
      accent: false,
      delay: '0.55s',
    },
    {
      label: 'LONGEST STREAK',
      value: `${info.longest.length} ${info.longest.length === 1 ? 'day' : 'days'}`,
      sub: longestRange,
      accent: true,
      delay: '0.85s',
    },
  ];

  const statsX = 852;
  const statsRight = W - 36;
  const metricsSvg = metrics
    .map((m, idx) => {
      const y = 86 + idx * 58;
      const boxBg = m.accent ? t.tileBg : 'none';
      const boxStroke = m.accent ? t.squares[3] : t.border;
      return `<g class="st-metric" style="animation-delay:${m.delay}">
        <rect x="${statsX - 12}" y="${y - 18}" width="${statsRight - statsX + 22}" height="48" rx="9" fill="${boxBg}" stroke="${boxStroke}" stroke-width="${m.accent ? '1.3' : '1'}"/>
        <rect x="${statsX}" y="${y - 4}" width="8" height="8" rx="2" fill="${m.accent ? t.squares[4] : t.squares[3]}"/>
        <text x="${statsX + 16}" y="${y + 3}" font-size="11.5" font-weight="700" letter-spacing="0.6" fill="${t.secondary}">${txt.bld(m.label)}</text>
        <text x="${statsX + 16}" y="${y + 21}" font-size="11.5" font-weight="400" fill="${t.secondary}">${txt.reg(m.sub)}</text>
        <text x="${statsRight}" y="${y + 12}" text-anchor="end" font-size="21" font-weight="700" fill="${m.accent ? t.squares[3] : t.text}">${txt.bld(m.value)}</text>
      </g>`;
    })
    .join('\n');

  const legendStartX = 682;
  const legendSquares = t.squares
    .map((c, idx) => `<rect x="${legendStartX + 34 + idx * 13}" y="224" width="10" height="10" rx="2" fill="${c}"/>`)
    .join('');

  const body = `
    ${cardFrame(W, H, t)}
    ${sectionHeader('CONTRIBUTIONS & STREAK', 36, 40, t, txt)}
    ${data.isSample ? sampleBadge(W - 36, 35, t, txt) : ''}
    <line x1="36" y1="58" x2="${W - 36}" y2="58" stroke="${t.border}" stroke-width="1"/>

    <!-- Month & Weekday labels -->
    ${monthLabels.join('')}
    <text x="32" y="${gy0 + 1 * step + 9}" font-size="10.5" font-weight="400" fill="${t.secondary}">${txt.reg('Mon')}</text>
    <text x="32" y="${gy0 + 3 * step + 9}" font-size="10.5" font-weight="400" fill="${t.secondary}">${txt.reg('Wed')}</text>
    <text x="32" y="${gy0 + 5 * step + 9}" font-size="10.5" font-weight="400" fill="${t.secondary}">${txt.reg('Fri')}</text>

    <!-- Year grid + longest streak highlight -->
    <g>${dayRects.join('')}</g>
    <g>${streakOverlayRects.join('')}</g>

    <!-- Bottom graph legend -->
    <rect x="${gx0}" y="224" width="10" height="10" rx="2" fill="${t.streakHighlight}" stroke="${t.streakStroke}" stroke-width="1"/>
    <text x="${gx0 + 17}" y="233" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg('Longest streak highlighted')}</text>

    <text x="${legendStartX}" y="233" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg('Less')}</text>
    ${legendSquares}
    <text x="${legendStartX + 102}" y="233" font-size="11" font-weight="400" fill="${t.secondary}">${txt.reg('More')}</text>

    <!-- Right divider & streak metrics -->
    <line x1="824" y1="70" x2="824" y2="242" stroke="${t.border}" stroke-width="1"/>
    ${metricsSvg}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `Contribution Graph & Streak — ${info.totalContributions} total, ${info.longest.length}-day longest streak`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 7A: PROJECTS HEADING (1280 x 70)
// ============================================================================
async function renderProjectsHeadingCard(config, t) {
  const W = FULL_W;
  const H = 70;
  const txt = createTextTracker();
  const dur = 11;

  const stripCount = 8;
  const stripX = W - 36 - stripCount * 14;
  const strip = Array.from({ length: stripCount }, (_, i) => {
    const color = t.squares[1 + (i % 4)];
    return `<rect class="psq" x="${stripX + i * 14}" y="29" width="10" height="10" rx="2.2" fill="${color}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`;
  }).join('');

  const styleCss = `
    .psq {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqPop ${dur}s ease-out infinite both;
    }
    @keyframes sqPop {
      0% { opacity: 0; transform: scale(0.2); }
      5% { opacity: 1; transform: scale(1.15); }
      9%, 84% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.2); }
    }
  `;

  const sub = `${config.projects.length} featured repositories`;
  const body = `
    ${cardFrame(W, H, t)}
    ${sectionHeader('PROJECTS', 36, 40, t, txt)}
    <text x="${stripX - 18}" y="39" text-anchor="end" font-size="13" font-weight="400" fill="${t.secondary}">${txt.reg(sub)}</text>
    ${strip}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: 'Featured Projects',
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 7B: INDIVIDUAL PROJECT CARD (half width, 630px wide, uniform auto-height)
// ============================================================================
const PROJECT_WRAP_CHARS = 66;

async function renderProjectCard(project, index, maxDescLines, t) {
  const W = HALF_W;
  const linePitch = 20;
  const descStartY = 76;
  const descLines = wordWrap(project.description, PROJECT_WRAP_CHARS);
  const effectiveMaxLines = Math.max(2, maxDescLines, descLines.length);
  const footerY = descStartY + (effectiveMaxLines - 1) * linePitch + 42;
  const stripY = footerY + 26;
  const H = stripY + 26;

  const txt = createTextTracker();
  const dur = 11;

  const langColor =
    (LANG_DOT_COLORS[project.language] && LANG_DOT_COLORS[project.language][t.mode]) || t.squares[3];

  // Pixel ↗ arrow in top-right (made of tiny 4x4 squares!)
  const arrowPixels = [
    [1, 0], [2, 0], [3, 0],
    [2, 1], [3, 1],
    [1, 2], [3, 2],
    [0, 3],
  ];
  const arrowSvg = arrowPixels
    .map(
      ([ax, ay], i) =>
        `<rect class="arr" x="${W - 48 + ax * 5}" y="${26 + ay * 5}" width="4" height="4" rx="1" fill="${t.squares[3]}" style="animation-delay:${(0.15 + i * 0.04).toFixed(2)}s"/>`
    )
    .join('');

  // Tag pills right-aligned
  let tagCursorX = W - 28;
  const tagPills = [];
  for (let i = project.tags.length - 1; i >= 0; i--) {
    const tag = project.tags[i];
    const pillW = Math.round(tag.length * 7.4 + 20);
    tagCursorX -= pillW;
    const delay = (0.32 + i * 0.1).toFixed(2);
    tagPills.unshift(`<g class="tag-in" style="animation-delay:${delay}s">
      <rect x="${tagCursorX}" y="${footerY - 16}" width="${pillW}" height="24" rx="6" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1"/>
      <text x="${tagCursorX + pillW / 2}" y="${footerY}" text-anchor="middle" font-size="11.5" font-weight="400" fill="${t.secondary}">${txt.reg(tag)}</text>
    </g>`);
    tagCursorX -= 8;
  }

  // Bottom decorative mini square ripple strip (32 squares)
  const rand = seededRand(900 + index * 73);
  const miniCount = 32;
  const miniStrip = Array.from({ length: miniCount }, (_, i) => {
    const r = rand();
    const lvl = r < 0.35 ? 0 : r < 0.65 ? 1 : r < 0.85 ? 2 : r < 0.95 ? 3 : 4;
    const delay = (i * 0.035).toFixed(3);
    return `<rect class="msq" x="${28 + i * 18}" y="${stripY}" width="12" height="8" rx="2" fill="${t.squares[lvl]}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const styleCss = `
    .msq, .arr {
      transform-box: fill-box;
      transform-origin: center;
      animation: popSq ${dur}s ease-out infinite both;
    }
    @keyframes popSq {
      0% { opacity: 0; transform: scale(0.2); }
      5% { opacity: 1; transform: scale(1.12); }
      9%, 84% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.2); }
    }
    .tag-in {
      animation: tagFade ${dur}s ease-out infinite both;
    }
    @keyframes tagFade {
      0% { opacity: 0; transform: translateY(6px); }
      8%, 84% { opacity: 1; transform: translateY(0); }
      91%, 100% { opacity: 0; transform: translateY(4px); }
    }
    .card-body {
      animation: bodyFade ${dur}s ease-out infinite both;
    }
    @keyframes bodyFade {
      0% { opacity: 0; transform: translateY(5px); }
      8%, 85% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(3px); }
    }
  `;

  const body = `
    ${cardFrame(W, H, t)}
    <!-- 2x2 square repo badge -->
    <g class="card-body">
      <rect x="28" y="27" width="8" height="8" rx="1.8" fill="${t.squares[3]}"/>
      <rect x="38" y="27" width="8" height="8" rx="1.8" fill="${t.squares[1]}"/>
      <rect x="28" y="37" width="8" height="8" rx="1.8" fill="${t.squares[2]}"/>
      <rect x="38" y="37" width="8" height="8" rx="1.8" fill="${t.squares[4]}"/>

      <text x="58" y="42" font-size="18.5" font-weight="700" fill="${t.text}">${txt.bld(project.name)}</text>

      ${descLines
        .map(
          (line, i) =>
            `<text x="28" y="${descStartY + i * linePitch}" font-size="13" font-weight="400" fill="${t.secondary}">${txt.reg(line)}</text>`
        )
        .join('')}

      <!-- Language square dot -->
      <rect x="28" y="${footerY - 9}" width="10" height="10" rx="2.5" fill="${langColor}"/>
      <text x="45" y="${footerY}" font-size="13" font-weight="700" fill="${t.text}">${txt.bld(project.language)}</text>
    </g>

    ${arrowSvg}
    ${tagPills.join('')}
    ${miniStrip}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} — ${project.description} (${project.language})`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 8: LINK BUTTONS (4 buttons, 300 x 84 each)
// ============================================================================
function linkSubtitle(link) {
  if (link.handle) {
    return String(link.handle);
  }
  if (link.url.startsWith('mailto:')) {
    return link.url.replace(/^mailto:/, '').split('@')[0];
  }
  try {
    const u = new URL(link.url);
    const seg = (u.pathname.replace(/^\/+|\/+$/g, '').split('/').pop() || u.hostname).replace(/\.profile$/i, '');
    return seg.length > 18 ? seg.slice(0, 17) + '…' : seg;
  } catch {
    return link.name;
  }
}

async function renderLinkCard(link, index, t) {
  const W = LINK_W;
  const H = 84;
  const txt = createTextTracker();
  const dur = 10;

  const iconSvg = renderIconSvg(link.name, 28, 30, 24, t.text);
  const sub = linkSubtitle(link);

  const arrowPixels = [
    [1, 0], [2, 0],
    [2, 1],
    [0, 2],
  ];
  const arrowSvg = arrowPixels
    .map(
      ([ax, ay], i) =>
        `<rect class="lsq" x="${W - 34 + ax * 5}" y="${34 + ay * 5}" width="4" height="4" rx="1" fill="${t.squares[3]}" style="animation-delay:${(0.18 + i * 0.06).toFixed(2)}s"/>`
    )
    .join('');

  const styleCss = `
    .icon-box {
      transform-box: fill-box;
      transform-origin: center;
      animation: iconPop ${dur}s ease-out infinite both;
    }
    @keyframes iconPop {
      0% { opacity: 0; transform: scale(0.5); }
      7% { opacity: 1; transform: scale(1.06); }
      11%, 84% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.5); }
    }
    .lbl-in {
      animation: lblFade ${dur}s ease-out infinite both;
      animation-delay: 0.14s;
    }
    @keyframes lblFade {
      0% { opacity: 0; transform: translateX(-6px); }
      9%, 84% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(-4px); }
    }
    .lsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: dotPop ${dur}s ease-out infinite both;
    }
    @keyframes dotPop {
      0% { opacity: 0; transform: scale(0.2); }
      6%, 84% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.2); }
    }
  `;

  const body = `
    ${cardFrame(W, H, t)}
    <g class="icon-box">
      <rect x="16" y="18" width="48" height="48" rx="10" fill="${t.tileBg}" stroke="${t.border}" stroke-width="1.2"/>
      <rect x="54" y="22" width="5" height="5" rx="1.2" fill="${t.squares[3]}"/>
      ${iconSvg}
    </g>
    <g class="lbl-in">
      <text x="78" y="39" font-size="16" font-weight="700" fill="${t.text}">${txt.bld(link.name)}</text>
      <text x="78" y="59" font-size="11.5" font-weight="400" fill="${t.secondary}">${txt.reg(sub)}</text>
    </g>
    ${arrowSvg}
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: `${link.name} — ${link.url}`,
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// CARD 9: FOOTER ("git push origin main" + square progress bar + "Everything up-to-date", 1280 x 104)
// ============================================================================
async function renderFooterCard(t) {
  const W = FULL_W;
  const H = 104;
  const txt = createTextTracker();
  const dur = 12;

  const barCount = 34;
  const sq = 14;
  const gap = 5;
  const step = sq + gap; // 19px -> 641px wide
  const barX0 = 310;
  const barY = 45;

  const baseSquares = [];
  const fillSquares = [];
  for (let i = 0; i < barCount; i++) {
    const x = barX0 + i * step;
    const ratio = i / (barCount - 1);
    const shadeIdx = Math.min(4, Math.max(1, 1 + Math.round(ratio * 3)));
    const delay = (0.35 + i * 0.07).toFixed(3); // fills from 0.35s to 2.66s
    baseSquares.push(`<rect x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3" fill="${t.squares[0]}"/>`);
    fillSquares.push(
      `<rect class="bar-sq" x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3" fill="${t.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
    );
  }

  const styleCss = `
    .cmd-in {
      animation: cmdFade ${dur}s ease-out infinite both;
    }
    @keyframes cmdFade {
      0% { opacity: 0; transform: translateX(-8px); }
      4%, 85% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(-4px); }
    }
    .bar-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: barPop ${dur}s ease-out infinite both;
    }
    @keyframes barPop {
      0% { opacity: 0; transform: scale(0.2); }
      3% { opacity: 1; transform: scale(1.15); }
      6%, 80% { opacity: 1; transform: scale(1); }
      87%, 100% { opacity: 0; transform: scale(0.2); }
    }
    .done-in {
      animation: doneReveal ${dur}s ease-out infinite both;
    }
    @keyframes doneReveal {
      0%, 24% { opacity: 0; transform: translateX(8px); }
      30%, 84% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(6px); }
    }
  `;

  const doneX = 1030;
  const body = `
    ${cardFrame(W, H, t)}
    <g class="cmd-in">
      <rect x="36" y="47" width="10" height="10" rx="2.2" fill="${t.squares[3]}"/>
      <text x="56" y="57" font-size="15" font-weight="700" fill="${t.squares[3]}">${txt.bld('$')}</text>
      <text x="72" y="57" font-size="15" font-weight="700" fill="${t.text}">${txt.bld('git push origin main')}</text>
    </g>

    <g>${baseSquares.join('')}</g>
    <g>${fillSquares.join('')}</g>

    <g class="done-in">
      <rect x="${doneX}" y="44" width="16" height="16" rx="3.5" fill="${t.squares[4]}"/>
      <path d="M${doneX + 4} 52.2l2.6 2.6 5.4-5.4" fill="none" stroke="${t.card}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="${W - 36}" y="57" text-anchor="end" font-size="15" font-weight="700" fill="${t.text}">${txt.bld('Everything up-to-date')}</text>
    </g>
  `;

  const fontCss = await buildFontFaceCss(txt.usage());
  return wrapSvg({
    width: W,
    height: H,
    title: 'git push origin main — Everything up-to-date',
    fontCss,
    styleCss,
    body,
  });
}

// ============================================================================
// README GENERATOR
// ============================================================================
function pictureTag(cardBase, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${cardBase}-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="profile/cards/${cardBase}-light.svg" /><img alt="${escXml(alt)}" src="profile/cards/${cardBase}-light.svg" width="${width}" /></picture>`;
}

function buildReadme(config) {
  const projectPairs = [];
  for (let i = 0; i < config.projects.length; i += 2) {
    const pair = config.projects.slice(i, i + 2);
    const items = pair
      .map((p) => {
        const base = `project-${slugify(p.name)}`;
        const alt = `${p.name} — ${p.description} (${p.language})`;
        return `<a href="${escXml(p.url)}">${pictureTag(base, alt, '49%')}</a>`;
      })
      .join(' ');
    projectPairs.push(`<p align="center">\n  ${items}\n</p>`);
  }

  const linkRow = config.links
    .map((l) => {
      const base = `link-${slugify(l.name)}`;
      const alt = `${l.name} (${l.url})`;
      return `<a href="${escXml(l.url)}">${pictureTag(base, alt, '23%')}</a>`;
    })
    .join(' ');

  const aiToolsList = (config.aiTools || []).map((i) => (typeof i === 'string' ? i : i.name));
  const aiSection =
    aiToolsList.length > 0
      ? `\n<p align="center">\n  ${pictureTag('ai-workflow', `AI Workflow: ${aiToolsList.join(', ')}`, '100%')}\n</p>\n`
      : '';

  return `<!-- Generated by profile/render.mjs from profile/config.json. Edit profile/config.json instead. -->
<p align="center">
  ${pictureTag('header', `${config.name} — ${config.role}, ${config.location}`, '100%')}
</p>

<p align="center">
  ${pictureTag('about', `About ${config.name} as git log`, '100%')}
</p>

<p align="center">
  ${pictureTag('stack', `Tech stack: ${config.stack.join(', ')}`, '100%')}
</p>
${aiSection}
<p align="center">
  ${pictureTag('stats', `GitHub statistics for ${config.username}`, '49%')} ${pictureTag('languages', `Top programming languages for ${config.username}`, '49%')}
</p>

<p align="center">
  ${pictureTag('streak', `GitHub contribution graph and streak for ${config.username}`, '100%')}
</p>

<p align="center">
  ${pictureTag('projects-heading', 'Featured projects', '100%')}
</p>

${projectPairs.join('\n\n')}

<p align="center">
  ${linkRow}
</p>

<p align="center">
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

// ============================================================================
// MAIN ORCHESTRATOR
// ============================================================================
async function loadGithubData(username) {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    console.log('No profile/data/github.json found — rendering Stats, Languages, and Streak with labeled sample data.');
    return buildSampleData(username);
  }
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGithubData(config.username);

  const avatarPath = path.resolve(ROOT_DIR, config.avatar);
  const avatarGrid = await buildAvatarGrid(avatarPath, config.avatarCrop);

  await fs.mkdir(CARDS_DIR, { recursive: true });
  // Clean stale SVGs if projects/links were renamed in config.json
  const existing = await fs.readdir(CARDS_DIR);
  for (const file of existing) {
    if (file.endsWith('.svg')) {
      await fs.unlink(path.join(CARDS_DIR, file));
    }
  }

  let cardCount = 0;
  async function writeCard(baseName, mode, svgContent) {
    const outPath = path.join(CARDS_DIR, `${baseName}-${mode}.svg`);
    await fs.writeFile(outPath, svgContent, 'utf8');
    cardCount++;
  }

  for (const mode of ['light', 'dark']) {
    const t = getTheme(config, mode);

    await writeCard('header', mode, await renderHeaderCard(config, avatarGrid, t));
    await writeCard('about', mode, await renderAboutCard(config, t));
    await writeCard('stack', mode, await renderStackCard(config, t));
    if (config.aiTools && config.aiTools.length > 0) {
      await writeCard('ai-workflow', mode, await renderAiWorkflowCard(config, t));
    }
    await writeCard('stats', mode, await renderStatsCard(config, data, t));
    await writeCard('languages', mode, await renderLanguagesCard(config, data, t));
    await writeCard('streak', mode, await renderStreakCard(config, data, t));
    await writeCard('projects-heading', mode, await renderProjectsHeadingCard(config, t));

    const maxProjectDescLines = Math.max(
      2,
      ...config.projects.map((p) => wordWrap(p.description, PROJECT_WRAP_CHARS).length)
    );
    for (let i = 0; i < config.projects.length; i++) {
      const p = config.projects[i];
      await writeCard(`project-${slugify(p.name)}`, mode, await renderProjectCard(p, i, maxProjectDescLines, t));
    }

    for (let i = 0; i < config.links.length; i++) {
      const l = config.links[i];
      await writeCard(`link-${slugify(l.name)}`, mode, await renderLinkCard(l, i, t));
    }

    await writeCard('footer', mode, await renderFooterCard(t));
  }

  const readme = buildReadme(config);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(`Rendered ${cardCount} SVG cards into profile/cards/ and wrote README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
