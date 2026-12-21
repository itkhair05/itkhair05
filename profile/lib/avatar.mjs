import sharp from 'sharp';

/**
 * 7 accent shades for the 40x40 portrait mosaic (index 0 = empty square).
 * Light mode: shade 1 (lightest skin highlight) -> shade 7 (deepest dark hair/eyes/suit).
 * Dark mode: flipped luminance polarity so shade 1 (darkest hair/suit) -> shade 7 (brightest skin highlight),
 * ensuring the portrait always reads naturally as a face on both light and dark backgrounds.
 */
export const AVATAR_SHADES = {
  light: [
    '#F1E2DD', // 0: empty background square
    '#FADAD4', // 1: brightest highlight
    '#F6BEB6', // 2: light skin
    '#F09A91', // 3: mid skin
    '#E86A63', // 4: shadow / contour
    '#E1141A', // 5: strong feature
    '#B00E14', // 6: dark hair / suit / glasses
    '#6E060A', // 7: deepest darks
  ],
  dark: [
    '#24100F', // 0: empty background square
    '#3E0A0E', // 1: darkest hair / suit (still lifts cleanly off empty bg)
    '#5E0E14', // 2: dark shadows
    '#821118', // 3: mid-dark contour
    '#AE151C', // 4: warm shadow
    '#DC242B', // 5: mid skin
    '#F45459', // 6: light skin
    '#FF9699', // 7: brightest skin highlight
  ],
};

/**
 * Crops the avatar image to the face/head-and-shoulders, segments plain background pixels
 * into empty squares (level 0), and quantizes foreground pixels into 7 shades (levels 1..7).
 *
 * Returns a 40x40 matrix of integers:
 *   - 0 for plain background (empty square)
 *   - 1..7 for foreground darkness (1 = brightest pixel, 7 = darkest pixel)
 *   In light mode, index directly into AVATAR_SHADES.light[level].
 *   In dark mode, flip shade index (8 - level) into AVATAR_SHADES.dark[8 - level]
 *   so bright skin gets bright glowing coral and dark hair gets deep crimson!
 */
export async function buildAvatarGrid(imagePath, cropConfig = {}) {
  const GRID = 40;
  const meta = await sharp(imagePath).metadata();
  const imgW = meta.width;
  const imgH = meta.height;

  const centerX = cropConfig.centerX ?? 0.515;
  const centerY = cropConfig.centerY ?? 0.378;
  const sizeRatio = cropConfig.size ?? 0.34;

  const cropSize = Math.max(
    40,
    Math.min(imgW, imgH, Math.round(Math.min(imgW, imgH) * sizeRatio))
  );
  const left = Math.max(0, Math.min(imgW - cropSize, Math.round(imgW * centerX - cropSize / 2)));
  const top = Math.max(0, Math.min(imgH - cropSize, Math.round(imgH * centerY - cropSize / 2)));

  // Extract face crop with slight contrast enhancement & mild sharpening for crisp 40x40 readability
  const { data } = await sharp(imagePath)
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(GRID, GRID, { fit: 'cover', kernel: 'lanczos3' })
    .sharpen({ sigma: 0.8 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = [];
  for (let y = 0; y < GRID; y++) {
    const row = [];
    for (let x = 0; x < GRID; x++) {
      const idx = (y * GRID + x) * 3;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      const warmth = r - b;
      row.push({ r, g, b, lum, chroma, warmth });
    }
    pixels.push(row);
  }

  // Border-seeded flood fill to detect plain neutral background (e.g. elevator door / wall / studio backdrop)
  // Sample top-row corners to determine typical background chroma & brightness
  const isBackgroundCandidate = (p, x, y) => {
    // Protect lower-center torso/shoulders & center face core from accidental leakage
    // Background is neutral grey (low chroma, not warm skin) and not dark hair/suit
    const isWarmSkin = p.warmth >= 16 && p.r > p.g && p.g >= p.b - 4;
    if (isWarmSkin) return false;
    if (p.lum < 86) return false; // dark hair, glasses, suit
    if (p.chroma > 22) return false; // colored foreground
    // Also protect bottom-center collar/shirt zone if very low
    if (y > 32 && x >= 11 && x <= 28 && p.lum < 120) return false;
    return true;
  };

  const isBg = Array.from({ length: GRID }, () => Array(GRID).fill(false));
  const queue = [];

  // Seed along top border, left border, and right border
  for (let x = 0; x < GRID; x++) {
    if (isBackgroundCandidate(pixels[0][x], x, 0)) {
      isBg[0][x] = true;
      queue.push([x, 0]);
    }
  }
  for (let y = 1; y < GRID; y++) {
    if (isBackgroundCandidate(pixels[y][0], 0, y)) {
      isBg[y][0] = true;
      queue.push([0, y]);
    }
    if (isBackgroundCandidate(pixels[y][GRID - 1], GRID - 1, y)) {
      isBg[y][GRID - 1] = true;
      queue.push([GRID - 1, y]);
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    const curr = pixels[cy][cx];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID || isBg[ny][nx]) continue;
      const next = pixels[ny][nx];
      if (!isBackgroundCandidate(next, nx, ny)) continue;
      // Allow smooth metallic/lighting gradients in the background while stopping at sharp edges
      if (Math.abs(next.lum - curr.lum) <= 34) {
        isBg[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }

  // Remove tiny isolated foreground speckles (e.g. ceiling/door reflections) disconnected from the portrait
  const visited = Array.from({ length: GRID }, () => Array(GRID).fill(false));
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (isBg[y][x] || visited[y][x]) continue;
      const comp = [];
      const q = [[x, y]];
      visited[y][x] = true;
      let qi = 0;
      while (qi < q.length) {
        const [cx, cy] = q[qi++];
        comp.push([cx, cy]);
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) continue;
          if (isBg[ny][nx] || visited[ny][nx]) continue;
          visited[ny][nx] = true;
          q.push([nx, ny]);
        }
      }
      if (comp.length < 30) {
        for (const [cx, cy] of comp) {
          isBg[cy][cx] = true;
        }
      }
    }
  }

  // Collect foreground luminances for percentile contrast stretch across the 7 shades
  const fgLums = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (!isBg[y][x]) fgLums.push(pixels[y][x].lum);
    }
  }
  fgLums.sort((a, b) => a - b);

  // Use 3rd..97th percentile bounds so highlights and shadows span all 7 shades crisply
  const pLow = fgLums.length ? fgLums[Math.floor(fgLums.length * 0.03)] : 20;
  const pHigh = fgLums.length ? fgLums[Math.floor(fgLums.length * 0.97)] : 220;
  const span = Math.max(1, pHigh - pLow);

  const grid = Array.from({ length: GRID }, () => Array(GRID).fill(0));
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (isBg[y][x]) {
        grid[y][x] = 0;
        continue;
      }
      const norm = Math.max(0, Math.min(1, (pixels[y][x].lum - pLow) / span));
      // Mild gamma curve (0.9) to bring out facial features (eyes, glasses, nose, lips) cleanly
      const adjusted = Math.pow(norm, 0.9);
      // 1 = brightest highlight, 7 = darkest shadow/hair
      const level = Math.max(1, Math.min(7, 7 - Math.floor(adjusted * 6.999)));
      grid[y][x] = level;
    }
  }

  return grid;
}

export function avatarShadeColor(level, theme) {
  if (level <= 0) return AVATAR_SHADES[theme][0];
  if (theme === 'dark') {
    // Flip shades between light and dark so bright skin stays bright and dark hair stays deep
    const flipped = 8 - level;
    return AVATAR_SHADES.dark[Math.max(1, Math.min(7, flipped))];
  }
  return AVATAR_SHADES.light[Math.max(1, Math.min(7, level))];
}
