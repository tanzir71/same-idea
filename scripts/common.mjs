import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (p) => path.join(ROOT, p);
export const exists = (p) => fs.existsSync(at(p));
export const read = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
export const write = (p, v) => {
  fs.mkdirSync(path.dirname(at(p)), { recursive: true });
  fs.writeFileSync(at(p), typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v, null, 1) + '\n');
};
export const list = (p) => (exists(p) ? fs.readdirSync(at(p)).sort() : []);

/** ISO week of a date in Dhaka time, for example 2026-W52. Every account must agree on it. */
export function weekId(date = new Date()) {
  const d = new Date(new Date(date).getTime() + 6 * 3600e3);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const start = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t - start) / 86400e3 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(n).padStart(2, '0')}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let hasGh;
async function searchOnce(q) {
  hasGh ??= spawnSync('gh', ['--version']).status === 0;
  if (hasGh) {
    const r = spawnSync('gh', ['api', '-X', 'GET', 'search/repositories', '-f', `q=${q}`, '-f', 'per_page=100'], { encoding: 'utf8', maxBuffer: 1e8 });
    if (r.status === 0) return JSON.parse(r.stdout);
    const status = +(r.stderr.match(/HTTP (\d+)/)?.[1] ?? 0);
    throw Object.assign(new Error((r.stderr || String(r.error)).trim().slice(0, 200)), { status });
  }
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'same-idea' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch(`https://api.github.com/search/repositories?per_page=100&q=${encodeURIComponent(q)}`, { headers, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Object.assign(new Error(`GitHub search answered ${r.status}`), { status: r.status });
  return r.json();
}

/**
 * Reads many public repos with a few searches, 40 to a search. Search reaches every public repo,
 * so no token for those repos is needed. A repo that was renamed, deleted or made private is left out.
 */
export async function readRepos(names) {
  const out = new Map();
  for (let i = 0; i < names.length; i += 40) {
    const part = names.slice(i, i + 40);
    for (let go = 1; ; go++) {
      try {
        const found = await searchOnce([...part.map((n) => `repo:${n}`), 'fork:true'].join(' '));
        if (found.incomplete_results && go < 4) throw Object.assign(new Error('GitHub gave part of the list'), { status: 503 });
        for (const r of found.items) out.set(r.full_name.toLowerCase(), r);
        break;
      } catch (e) {
        if (e.status === 422) break; // none of these names exists
        if (go >= 4) throw e;
        await sleep(e.status === 403 || e.status === 429 ? 25000 : 3000);
      }
    }
  }
  return out;
}
