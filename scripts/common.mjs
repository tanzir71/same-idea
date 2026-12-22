import fs from 'node:fs';
import path from 'node:path';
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

export async function github(route) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'same-idea' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch('https://api.github.com' + route, { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${route}`), { status: r.status });
  return r.json();
}

export async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}
