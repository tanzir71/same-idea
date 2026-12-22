// Reads the feeds marked "weekly" in data/sources.json, collects GitHub links that are not listed yet,
// and writes data/candidates.json for the weekly scan to sort. It never adds a tool by itself.
import { read, write, github, pool, weekId } from './common.mjs';

const DAYS = 8;
const MAX = 80;
const NOT_REPOS = new Set(['topics', 'features', 'sponsors', 'orgs', 'apps', 'marketplace', 'trending', 'collections',
  'about', 'login', 'settings', 'search', 'explore', 'pricing', 'enterprise', 'user-attachments', 'readme', 'users', 'events']);

// Kept out of a public file. The weekly scan still judges what is left.
const UNFIT = /hentai|nsfw|porn|xxx|adult content|成人|crack(ed|s)?\b|keygen|warez|stealer|ransomware|aimbot|wallhack/i;

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x2F;|&#47;/g, '/').replace(/&amp;/g, '&');

export function repoLinks(text) {
  const out = new Set();
  for (const m of decode(text).matchAll(/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)/g)) {
    const repo = m[2].replace(/\.git$/, '').replace(/[.]+$/, '');
    if (repo && !NOT_REPOS.has(m[1].toLowerCase())) out.add(`${m[1]}/${repo}`);
  }
  return [...out];
}

export function items(type, body) {
  if (type === 'bluesky') return (JSON.parse(body).feed || []).map((f) => ({ date: f.post?.record?.createdAt, text: JSON.stringify(f.post?.record) + JSON.stringify(f.post?.embed ?? '') }));
  if (type === 'hn-algolia') return (JSON.parse(body).hits || []).map((h) => ({ date: h.created_at, text: `${h.url} ${h.story_text ?? ''}` }));
  if (type === 'telegram') return body.split('tgme_widget_message_wrap').slice(1).map((t) => ({ date: t.match(/datetime="([^"]+)"/)?.[1], text: t }));
  return body.split(/<(?:item|entry)[\s>]/).slice(1).map((t) => ({
    date: t.match(/<(?:pubDate|published|updated|dc:date)[^>]*>(?:<!\[CDATA\[)?([^<\]]+)/)?.[1], text: t }));
}

async function main() {
  const { sources } = read('data/sources.json');
  const known = new Set(read('data/tools.json').concepts.flatMap((c) => c.tools.map((t) => t.repo.toLowerCase())));
  const skipped = new Set(Object.keys(read('data/skipped.json').repos).map((r) => r.toLowerCase()));
  const since = Date.now() - DAYS * 86400e3;
  const found = new Map();
  const status = {};

  await pool(sources.filter((s) => s.state === 'weekly' && s.feed), 5, async (s) => {
    try {
      const r = await fetch(s.feed, { headers: { 'user-agent': 'same-idea weekly feed reader' }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const all = items(s.feedType, await r.text());
      const dated = all.map((i) => ({ ...i, time: Date.parse(i.date ?? '') }));
      const recent = dated.filter((i) => Number.isNaN(i.time) || i.time >= since);
      let links = 0;
      for (const i of recent) for (const repo of repoLinks(i.text)) {
        links++;
        const k = repo.toLowerCase();
        if (known.has(k) || skipped.has(k)) continue;
        if (!found.has(k)) found.set(k, { repo, via: new Set() });
        found.get(k).via.add(s.id);
      }
      const newest = Math.max(...dated.map((i) => i.time).filter((t) => !Number.isNaN(t)));
      status[s.id] = { ok: all.length > 0, items: all.length, recent: recent.length, links, newest: Number.isFinite(newest) ? new Date(newest).toISOString().slice(0, 10) : null };
    } catch (e) {
      status[s.id] = { ok: false, error: String(e.message).slice(0, 120) };
    }
  });

  // Repos named by several sources come first, then each is checked at GitHub.
  const queue = [...found.values()].sort((a, b) => b.via.size - a.via.size).slice(0, 250);
  const rows = [];
  await pool(queue, 6, async (c) => {
    try {
      const r = await github(`/repos/${c.repo}`);
      if (r.fork || r.archived || r.stargazers_count < 100) return;
      if (UNFIT.test(`${r.full_name} ${r.description ?? ''} ${(r.topics || []).join(' ')}`)) return;
      const days = Math.max(1, Math.round((Date.now() - new Date(r.created_at)) / 86400e3));
      rows.push({ repo: r.full_name, about: (r.description || '').slice(0, 160), stars: r.stargazers_count, language: r.language,
        topics: (r.topics || []).slice(0, 6), created: r.created_at.slice(0, 10), starsPerDay: Math.round(r.stargazers_count / days), via: [...c.via] });
    } catch { /* gone or renamed: leave it out */ }
  });
  const unique = [...new Map(rows.filter((r) => !known.has(r.repo.toLowerCase())).map((r) => [r.repo, r])).values()];
  unique.sort((a, b) => b.via.length - a.via.length || b.starsPerDay - a.starsPerDay);
  const checkedAt = new Date().toISOString().replace(/\.\d+Z/, 'Z');
  write('data/candidates.json', { week: weekId(), checkedAt, linksFound: found.size, candidates: unique.slice(0, MAX) });
  write('data/source-status.json', { checkedAt, sources: Object.fromEntries(Object.entries(status).sort()) });
  const bad = Object.entries(status).filter(([, v]) => !v.ok);
  console.log(`${Object.keys(status).length - bad.length} feeds read, ${bad.length} not. ${found.size} unlisted repos linked, ${unique.length} kept.`);
  for (const [id, v] of Object.entries(status)) console.log(id, JSON.stringify(v));
}
if (process.argv[1]?.endsWith('scan.mjs')) await main();
