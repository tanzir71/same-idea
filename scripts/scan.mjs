// Sorts what the weekly run read from the feeds. The run reads each feed itself and writes a plain list:
//   # source-id 2026-12-22        the feed was read, and this is the date of its newest post
//   owner/repo                    one line for each repo named in the last 8 days
//   # other-source failed HTTP 403
// node scripts/scan.mjs <list-file>
// It drops repos that are listed or skipped, checks the rest at GitHub and writes data/candidates.json. It never adds a tool.
import fs from 'node:fs';
import { read, write, weekId, readRepos } from './common.mjs';

const MAX = 80;
// Kept out of a public file. The weekly scan still judges what is left.
export const UNFIT = /hentai|nsfw|porn|xxx|adult content|成人|crack(ed|s)?\b|keygen|warez|stealer|ransomware|aimbot|wallhack|jailbreak/i;

export function parse(text) {
  const out = {};
  let now = null;
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const head = line.match(/^#\s+(\S+)\s*(.*)$/);
    if (head) {
      const bad = head[2].match(/^failed\s*(.*)$/i);
      now = out[head[1]] = bad ? { ok: false, error: bad[1].slice(0, 120) || 'not read', repos: [] } : { ok: true, newest: head[2].match(/\d{4}-\d\d-\d\d/)?.[0] ?? null, repos: [] };
      continue;
    }
    const repo = line.replace(/^(https?:\/\/)?github\.com\//i, '').match(/^([A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]+)$/)?.[1]?.replace(/\.git$/, '');
    if (now && repo) now.repos.push(repo);
    else console.error(`Not used: ${line.slice(0, 80)}`);
  }
  return out;
}

async function main(file) {
  if (!file) throw new Error('Give the list file');
  const feeds = parse(fs.readFileSync(file, 'utf8'));
  const weekly = read('data/sources.json').sources.filter((s) => s.state === 'weekly').map((s) => s.id);
  const strange = Object.keys(feeds).filter((id) => !weekly.includes(id));
  if (strange.length) throw new Error(`Not a weekly source: ${strange.join(', ')}`);
  const known = new Set(read('data/tools.json').concepts.flatMap((c) => c.tools.map((t) => t.repo.toLowerCase())));
  const skipped = new Set(Object.keys(read('data/skipped.json').repos).map((r) => r.toLowerCase()));

  const found = new Map();
  for (const [id, f] of Object.entries(feeds)) for (const repo of f.repos) {
    const k = repo.toLowerCase();
    if (known.has(k) || skipped.has(k)) continue;
    if (!found.has(k)) found.set(k, { repo, via: new Set() });
    found.get(k).via.add(id);
  }
  const at = await readRepos([...found.values()].map((c) => c.repo));
  const rows = [];
  for (const [k, c] of found) {
    const r = at.get(k);
    if (!r || r.fork || r.archived || r.stargazers_count < 100) continue;
    if (UNFIT.test(`${r.full_name} ${r.description ?? ''} ${(r.topics || []).join(' ')}`)) continue;
    const days = Math.max(1, Math.round((Date.now() - new Date(r.created_at)) / 86400e3));
    rows.push({ repo: r.full_name, about: (r.description || '').slice(0, 160), stars: r.stargazers_count, language: r.language,
      topics: (r.topics || []).slice(0, 6), created: r.created_at.slice(0, 10), starsPerDay: Math.round(r.stargazers_count / days), via: [...c.via] });
  }
  // Repos named by several sources come first.
  rows.sort((a, b) => b.via.length - a.via.length || b.starsPerDay - a.starsPerDay);
  const checkedAt = new Date().toISOString().replace(/\.\d+Z/, 'Z');
  write('data/candidates.json', { week: weekId(), checkedAt, linksFound: found.size, candidates: rows.slice(0, MAX) });
  const status = Object.fromEntries(weekly.sort().map((id) => {
    const f = feeds[id];
    return [id, !f ? { ok: false, error: 'not read this week' } : f.ok ? { ok: true, links: f.repos.length, newest: f.newest } : { ok: false, error: f.error }];
  }));
  write('data/source-status.json', { checkedAt, sources: status });
  const bad = Object.entries(status).filter(([, v]) => !v.ok);
  console.log(`${weekly.length - bad.length} feeds read, ${bad.length} not. ${found.size} unlisted repos named, ${rows.length} kept.`);
  for (const [id, v] of bad) console.log(`${id}: ${v.error}`);
}
if (process.argv[1]?.endsWith('scan.mjs')) await main(process.argv[2]);
