import * as si from 'simple-icons';

const bySlug = new Map();
const byTitle = new Map();

for (const value of Object.values(si)) {
  if (value && typeof value === 'object' && value.slug && value.path) {
    bySlug.set(value.slug.toLowerCase(), value);
    // Only set byTitle if not already set by an exact-slug match so "spring" beats "spring_creators"
    const titleKey = value.title.toLowerCase();
    if (!byTitle.has(titleKey) || value.slug.toLowerCase() === titleKey) {
      byTitle.set(titleKey, value);
    }
  }
}

const SLUG_OVERRIDES = {
  spring: 'spring',
  'spring boot': 'springboot',
  go: 'go',
  golang: 'go',
  php: 'php',
  python: 'python',
  typescript: 'typescript',
  javascript: 'javascript',
  react: 'react',
  mongodb: 'mongodb',
  postgresql: 'postgresql',
  sqlite: 'sqlite',
  docker: 'docker',
  git: 'git',
  github: 'github',
  postman: 'postman',
  cloudflare: 'cloudflare',
  facebook: 'facebook',
  claude: 'claude',
  opencode: 'opencode',
};

// Extract only the recognizable dolphin silhouette + eye from simple-icons' siMysql
// (omitting the "MySQL" wordmark subpaths) and scale it cleanly to fill a 24x24 box.
function buildMysqlDolphinPath() {
  const mysql = bySlug.get('mysql');
  if (!mysql || !mysql.path) return null;
  const parts = mysql.path.match(/[Mm][^Mm]*/g);
  if (!parts || parts.length < 8) return null;
  const num = '(-?(?:\\d+\\.?\\d*|\\.\\d+))';
  const moveRe = new RegExp(`^([Mm])\\s*${num}[,\\s]*${num}`);
  const p5 = parts[5].match(moveRe);
  const p6 = parts[6].match(moveRe);
  const p7 = parts[7].match(moveRe);
  if (!p5 || !p6 || !p7) return null;
  const absX = +(Number(p5[2]) + Number(p6[2]) + Number(p7[2])).toFixed(3);
  const absY = +(Number(p5[3]) + Number(p6[3]) + Number(p7[3])).toFixed(3);
  return parts[0] + `M${absX} ${absY}` + parts[7].slice(p7[0].length);
}

const MYSQL_DOLPHIN_PATH = buildMysqlDolphinPath();

// Clean 24x24 vector line icons for brands absent from simple-icons (plus generic fallback)
const CUSTOM_LINE_ICONS = {
  java: {
    kind: 'stroke',
    elements: [
      '<path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5z"/>',
      '<path d="M16 11h2.2a2.3 2.3 0 0 1 0 4.6H16"/>',
      '<path d="M4 22h14"/>',
      '<path d="M8.5 7c0-1.4 1.3-1.6 1.3-3"/>',
      '<path d="M12.5 7c0-1.4 1.3-1.6 1.3-3"/>',
    ].join(''),
  },
  linkedin: {
    kind: 'stroke',
    elements: [
      '<rect x="3" y="3" width="18" height="18" rx="3.5"/>',
      '<path d="M8 10.5v6.5"/>',
      '<circle cx="8" cy="7.5" r="0.8" fill="currentColor" stroke="none"/>',
      '<path d="M12 17v-6.5"/>',
      '<path d="M12 13a2.5 2.5 0 0 1 5 0v4"/>',
    ].join(''),
  },
  email: {
    kind: 'stroke',
    elements: [
      '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/>',
      '<path d="M3.5 6.5L12 13l8.5-6.5"/>',
    ].join(''),
  },
  codex: {
    kind: 'stroke',
    elements: [
      '<polygon points="12,2.5 20.2,7.25 20.2,16.75 12,21.5 3.8,16.75 3.8,7.25"/>',
      '<path d="M9.5 9.5L7 12l2.5 2.5"/>',
      '<path d="M14.5 9.5L17 12l-2.5 2.5"/>',
      '<path d="M12.8 8.8l-1.6 6.4"/>',
    ].join(''),
  },
  antigravity: {
    kind: 'stroke',
    elements: [
      '<path d="M12 3.5L19.5 19.5H15.6L12 11.6L8.4 19.5H4.5L12 3.5Z"/>',
      '<path d="M5.5 15.8c4.2 1.8 8.8 1.8 13 0"/>',
      '<rect x="10.7" y="16.4" width="2.6" height="2.6" rx="0.6" fill="currentColor" stroke="none"/>',
    ].join(''),
  },
  default: {
    kind: 'stroke',
    elements: [
      '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/>',
      '<path d="M9 9.5L6.5 12 9 14.5"/>',
      '<path d="M15 9.5L17.5 12 15 14.5"/>',
      '<path d="M13 8.5l-2 7"/>',
    ].join(''),
  },
};

/**
 * Returns an SVG <g> snippet normalized to a 24x24 viewBox, scaled & positioned at (x, y, size).
 */
export function renderIconSvg(name, x, y, size, color) {
  const key = String(name || '').trim().toLowerCase();
  const scale = size / 24;

  // MySQL: render only the recognizable simple-icons dolphin scaled up cleanly into the 24x24 box
  if (key === 'mysql' && MYSQL_DOLPHIN_PATH) {
    // Dolphin bbox inside siMysql's 24x24 viewBox is x:[14.1..23.9], y:[3.8..13.4] (center 19.0, 8.6; size 9.8x9.6)
    const innerScale = 2.18;
    const tx = 12 - 19.0 * innerScale;
    const ty = 12 - 8.6 * innerScale;
    return `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})"><g transform="translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${innerScale})"><path d="${MYSQL_DOLPHIN_PATH}" fill="${color}" stroke="${color}" stroke-width="0.16" stroke-linejoin="round"/></g></g>`;
  }

  // Prefer explicit custom icons (e.g. Java, LinkedIn, Email, Codex, Antigravity)
  if (CUSTOM_LINE_ICONS[key]) {
    const custom = CUSTOM_LINE_ICONS[key];
    return `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" color="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${custom.elements}</g>`;
  }

  const slug = SLUG_OVERRIDES[key] || key.replace(/[^a-z0-9]/g, '');
  const icon = bySlug.get(slug) || byTitle.get(key);

  if (icon && icon.path) {
    return `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  const fallback = CUSTOM_LINE_ICONS.default;
  return `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" color="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${fallback.elements}</g>`;
}
