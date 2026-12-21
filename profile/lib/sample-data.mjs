/**
 * Deterministic sample GitHub data used ONLY when profile/data/github.json does not exist.
 * Cards rendered from this data display a visible "Sample data" label.
 */
export function buildSampleData(username = 'itkhair05') {
  // Deterministic PRNG (Mulberry32)
  let seed = 20261221;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Build 53 weeks (371 days) ending on 2026-12-20 (or aligned to Sunday..Saturday)
  const endDate = new Date(Date.UTC(2026, 11, 21));
  // Rewind to the Sunday 52 weeks earlier
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 364 - startDate.getUTCDay());

  const weeks = [];
  let cursor = new Date(startDate);
  let totalContributions = 0;

  // Create a deliberate, realistic longest streak in mid-year (18 days) and active current streak (5 days)
  const allDays = [];
  while (cursor <= endDate) {
    allDays.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const totalDays = allDays.length;
  const longestStartIdx = Math.max(0, totalDays - 140);
  const longestEndIdx = longestStartIdx + 17; // 18-day streak
  const currentStartIdx = totalDays - 5; // 5-day current streak

  const counts = allDays.map((_, idx) => {
    if (idx >= longestStartIdx && idx <= longestEndIdx) {
      return 3 + Math.floor(rand() * 8);
    }
    if (idx >= currentStartIdx) {
      return 2 + Math.floor(rand() * 5);
    }
    // Keep a break right before current streak and around longest streak so boundaries are exact
    if (idx === currentStartIdx - 1 || idx === longestStartIdx - 1 || idx === longestEndIdx + 1) {
      return 0;
    }
    const r = rand();
    if (r < 0.42) return 0;
    if (r < 0.70) return 1 + Math.floor(rand() * 2);
    if (r < 0.88) return 3 + Math.floor(rand() * 3);
    if (r < 0.96) return 6 + Math.floor(rand() * 4);
    return 10 + Math.floor(rand() * 6);
  });

  let currentWeek = [];
  allDays.forEach((d, idx) => {
    const count = counts[idx];
    totalContributions += count;
    currentWeek.push({
      date: d.toISOString().slice(0, 10),
      contributionCount: count,
      weekday: d.getUTCDay(),
    });
    if (d.getUTCDay() === 6 || idx === allDays.length - 1) {
      weeks.push({ contributionDays: currentWeek });
      currentWeek = [];
    }
  });

  return {
    isSample: true,
    username,
    stats: {
      commits: 412,
      prs: 28,
      issues: 14,
      stars: 19,
      repos: 16,
      followers: 24,
    },
    languages: [
      { name: 'Java', size: 420000 },
      { name: 'Go', size: 250000 },
      { name: 'TypeScript', size: 170000 },
      { name: 'PHP', size: 110000 },
      { name: 'Python', size: 50000 },
    ],
    calendar: {
      totalContributions,
      weeks,
    },
  };
}
