// Reads every listed repo at GitHub and writes data/figures.json. Never edits the list itself.
import { read, write, exists, list, weekId, readRepos } from './common.mjs';

const tools = read('data/tools.json');
const old = exists('data/figures.json') ? read('data/figures.json') : { repos: {} };
const names = [...new Set(tools.concepts.flatMap((c) => c.tools.map((t) => t.repo)))];
const repos = {};
const failed = [];

const read1 = await readRepos(names);
for (const name of names) {
  const r = read1.get(name.toLowerCase());
  const was = old.repos[name];
  if (!r) {
    failed.push(`${name}: not found. Renamed, deleted or private?`);
    if (was) repos[name] = { ...was, stale: true };
    continue;
  }
  // Search gives the main language only. The full mix was read on 22 Dec 2026 and is kept while the main language stays the same.
  const mix = was?.language === r.language ? was?.languages : undefined;
  repos[name] = {
    stars: r.stargazers_count, forks: r.forks_count, sizeKb: r.size, language: r.language, languages: mix,
    topics: (r.topics || []).slice(0, 8), license: r.license?.spdx_id ?? null, archived: r.archived,
    created: r.created_at.slice(0, 10), pushed: r.pushed_at.slice(0, 10), issues: r.open_issues_count, homepage: r.homepage || null,
  };
}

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
