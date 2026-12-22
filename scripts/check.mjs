// Run before every push. Stops on a broken list so a bad edit never reaches the page.
import { read, list } from './common.mjs';
const { concepts } = read('data/tools.json');
const sources = new Set(read('data/sources.json').sources.map((s) => s.id));
const errors = [];
const seen = new Map();
const ids = new Set();
for (const c of concepts) {
  if (!/^[a-z0-9-]+$/.test(c.id) || ids.has(c.id)) errors.push(`Concept id is wrong or used twice: ${c.id}`);
  ids.add(c.id);
  if (!c.name || !c.about) errors.push(`${c.id} needs a name and an about line`);
  if (c.tools.length < 4) errors.push(`${c.id} has ${c.tools.length} tools. A concept needs at least 4 to compare.`);
  for (const t of c.tools) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(t.repo)) errors.push(`Not owner/name: ${t.repo}`);
    const k = t.repo.toLowerCase();
    if (seen.has(k)) errors.push(`${t.repo} is in ${seen.get(k)} and ${c.id}`);
    seen.set(k, c.id);
    if (!t.does || t.does.length > 70) errors.push(`${t.repo}: "does" must be 1 to 70 characters`);
    if (t.name !== undefined && (!t.name || t.name.length > 24)) errors.push(`${t.repo}: "name" must be 1 to 24 characters`);
    if (t.via !== 'github-search' && !sources.has(t.via)) errors.push(`${t.repo}: unknown source ${t.via}`);
    if (!/^\d{4}-W\d\d$/.test(t.added)) errors.push(`${t.repo}: added must look like 2026-W52`);
  }
}
for (const f of list('data/weeks')) {
  const w = read(`data/weeks/${f}`);
  if (f !== `${w.week}.json` || !['claimed', 'done'].includes(w.status)) errors.push(`data/weeks/${f} is not valid`);
}
const figures = read('data/figures.json').repos;
const missing = [...seen.keys()].filter((k) => !Object.keys(figures).some((n) => n.toLowerCase() === k));
if (missing.length) errors.push(`No figures yet, run scripts/refresh.mjs: ${missing.join(', ')}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`${seen.size} repos in ${concepts.length} concepts, all fine`);
