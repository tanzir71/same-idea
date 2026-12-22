// Ranking used by the page and by the weekly post image. Change weights here only.
export const WEIGHTS = { stars: 40, activity: 30, forks: 20, licence: 10 };

const DAY = 86400000;
const FLOOR = 10; // ten stars or fewer count as zero, the leader of the concept counts as one
const ratio = (n, max) => {
  if (max <= FLOOR) return n > 0 && n === max ? 1 : 0;
  return Math.max(0, Math.log10(Math.max(n, FLOOR) / FLOOR) / Math.log10(max / FLOOR));
};

export function daysSince(date, now) {
  return Math.max(0, Math.floor((new Date(now) - new Date(date)) / DAY));
}

export function licenceLabel(id) {
  if (!id) return 'None';
  return id === 'NOASSERTION' ? 'Custom' : id;
}

export function parts(f, maxStars, maxForks, now) {
  const days = daysSince(f.pushed, now);
  const fresh = f.archived ? 0 : days <= 7 ? 1 : Math.max(0, 1 - (days - 7) / 358);
  const lic = !f.license ? 0 : f.license === 'NOASSERTION' ? 0.5 : 1;
  return {
    stars: ratio(f.stars, maxStars) * WEIGHTS.stars,
    activity: fresh * WEIGHTS.activity,
    forks: ratio(f.forks, maxForks) * WEIGHTS.forks,
    licence: lic * WEIGHTS.licence,
  };
}

/** Join one concept's tools with their figures, score them against each other and rank them. */
export function rankConcept(concept, figures, now) {
  const rows = concept.tools
    .filter((t) => figures[t.repo])
    .map((t) => ({ ...t, ...figures[t.repo], concept: concept.id, conceptName: concept.name }));
  const maxStars = Math.max(0, ...rows.map((r) => r.stars));
  const maxForks = Math.max(0, ...rows.map((r) => r.forks));
  for (const r of rows) {
    r.parts = parts(r, maxStars, maxForks, now);
    r.score = Math.round(Object.values(r.parts).reduce((a, b) => a + b, 0));
  }
  rows.sort((a, b) => b.score - a.score || b.stars - a.stars || a.repo.localeCompare(b.repo));
  rows.forEach((r, i) => { r.rank = i + 1; r.of = rows.length; });
  return rows;
}

export const compact = (n) =>
  n >= 999500 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
  : n >= 1000 ? (n / 1e3).toFixed(n < 99950 ? 1 : 0).replace(/\.0$/, '') + 'k'
  : String(n);

export const size = (kb) =>
  kb >= 1000 * 1024 ? (kb / 1048576).toFixed(1) + ' GB'
  : kb >= 1024 ? Math.round(kb / 1024) + ' MB'
  : kb > 0 ? kb + ' KB' : 'n/a';

export const ago = (days) =>
  days < 1 ? 'Today' : days === 1 ? '1 day' : days < 60 ? days + ' days'
  : days < 730 ? Math.round(days / 30.4) + ' months' : Math.floor(days / 365) + ' years';
