// Reads every listed repo at GitHub and writes data/figures.json. Never edits the list itself.
import { read, write, exists, list, weekId, github, pool } from './common.mjs';

const tools = read('data/tools.json');
const old = exists('data/figures.json') ? read('data/figures.json') : { repos: {} };
const names = [...new Set(tools.concepts.flatMap((c) => c.tools.map((t) => t.repo)))];
const repos = {};
const failed = [];

await pool(names, 6, async (name) => {
  try {
    const r = await github(`/repos/${name}`);
    const langs = await github(`/repos/${name}/languages`).catch(() => ({}));
    const total = Object.values(langs).reduce((a, b) => a + b, 0);
    repos[name] = {
      stars: r.stargazers_count, forks: r.forks_count, sizeKb: r.size, language: r.language,
      languages: Object.entries(langs).map(([n, b]) => [n, Math.round((b / total) * 100)]).filter(([, p]) => p >= 5).slice(0, 4),
      topics: (r.topics || []).slice(0, 8), license: r.license?.spdx_id ?? null, archived: r.archived,
      created: r.created_at.slice(0, 10), pushed: r.pushed_at.slice(0, 10), issues: r.open_issues_count,
      homepage: r.homepage || null, movedTo: r.full_name.toLowerCase() === name.toLowerCase() ? undefined : r.full_name,
    };
  } catch (e) {
    failed.push(`${name}: ${e.message}`);
    if (old.repos[name]) repos[name] = { ...old.repos[name], stale: true };
  }
});

// A broad failure means GitHub or the token is the problem: keep the last good file.
if (failed.length > names.length / 4) {
  console.error(failed.join('\n'));
  throw new Error(`${failed.length} of ${names.length} repos could not be read. Nothing was changed.`);
}

const week = weekId();
const before = list('data/history').map((f) => f.replace('.json', '')).filter((w) => w < week).pop();
if (before) {
  const past = read(`data/history/${before}.json`);
  for (const [n, f] of Object.entries(repos)) if (past[n] != null) f.starsSince = { week: before, change: f.stars - past[n] };
}
const sorted = Object.fromEntries(names.filter((n) => repos[n]).map((n) => [n, repos[n]]));
write('data/figures.json', { readAt: new Date().toISOString().replace(/\.\d+Z/, 'Z'), repos: sorted });
write(`data/history/${week}.json`, Object.fromEntries(Object.entries(sorted).map(([n, f]) => [n, f.stars])));
console.log(`${Object.keys(sorted).length} repos read, ${failed.length} failed`);
if (failed.length) console.log(failed.join('\n'));
