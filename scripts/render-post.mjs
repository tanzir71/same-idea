// Draws the weekly post from the data files: one image for X, one for Facebook, and both captions.
//   node scripts/render-post.mjs [2026-W52] [--if-missing]
// A week with nothing new writes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { satori } from '../vendor/satori.mjs';
import { Resvg, initWasm } from '../vendor/resvg.mjs';
import { ROOT, read, write, exists, list } from './common.mjs';
import { rankConcept, compact } from '../lib/score.mjs';

export const PAGE = 'https://tanzir71.github.io/same-idea/';
const args = process.argv.slice(2);
const C = { ground: '#f7f7f8', surface: '#ffffff', line: '#e6e6e9', ink: '#17171a', muted: '#62626b', faint: '#73737d', accent: '#2b4fcf', soft: '#edf1fd' };
const font = (f, w, name) => ({ name, weight: w, style: 'normal', data: fs.readFileSync(path.join(ROOT, 'assets/fonts', f)) });
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const word = (n) => NUM[n] ?? String(n);
const lower = (n) => word(n).toLowerCase();
const countFinds = (n) => (n === 1 ? 'One new find' : `${word(n)} new finds`);
const and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const short = (r) => r.name ?? r.repo.split('/')[1];
// Concept names start a heading on the page. Inside a sentence only real names keep their capitals.
const inline = (name) => name.split(' ').map((w, i) => (i === 0 && !/^(AI|LLM|PC|DIY|Windows|Linux)$/.test(w) ? w.toLowerCase() : w)).join(' ');

/** Everything the post says, worked out from the data for one week. */
export function story(week) {
  const { concepts } = read('data/tools.json');
  const figures = read('data/figures.json');
  const w = exists(`data/weeks/${week}.json`) ? read(`data/weeks/${week}.json`) : {};
  const ranked = concepts.map((c) => ({ c, rows: rankConcept(c, figures.repos, figures.readAt) }));
  const isNew = (r) => r.added === week && r.via !== 'github-search';
  const finds = ranked.flatMap((x) => x.rows.filter(isNew));
  if (!finds.length) return null;
  const chosen = ranked.find((x) => x.c.id === w.concept && x.rows.some(isNew))
    ?? ranked.filter((x) => x.rows.some(isNew)).sort((a, b) => b.rows.filter(isNew).length - a.rows.filter(isNew).length || Math.max(...b.rows.filter(isNew).map((r) => r.stars)) - Math.max(...a.rows.filter(isNew).map((r) => r.stars)))[0];
  const fresh = chosen.rows.filter(isNew);
  const others = chosen.rows.length - fresh.length;
  // Eight rows: the best ranked, with every new find kept in view (up to eight).
  const keep = new Set(fresh.slice(0, 8).map((r) => r.repo));
  for (const r of chosen.rows) { if (keep.size >= Math.min(8, chosen.rows.length)) break; keep.add(r.repo); }
  const rows = chosen.rows.filter((r) => keep.has(r.repo));
  const rest = finds.filter((r) => r.concept !== chosen.c.id).sort((a, b) => b.stars - a.stars);
  const [year, n] = week.split('-W');
  const name = inline(chosen.c.name);
  return {
    week, concept: chosen.c, rows, fresh, rest, isNew,
    meta: `Same Idea, week ${+n} of ${year}`,
    headline: `${countFinds(fresh.length)} in ${name}${others ? `, beside ${lower(others)} that do the same job` : ', compared'}`,
    also: rest.length ? `Also found: ${rest.length > 4 ? `${rest.slice(0, 4).map(short).join(', ')} and ${rest.length - 4} more` : and(rest.map(short))}` : '',
    others, total: finds.length,
  };
}

const h = (style, ...children) => ({ type: 'div', props: { style: { display: 'flex', boxSizing: 'border-box', ...style }, children: children.flat().filter((c) => c !== null && c !== '') } });
const cell = (w, right, style, ...kids) => h({ ...(w ? { width: w, flexShrink: 0 } : { flexGrow: 1, flexBasis: 0, overflow: 'hidden' }), justifyContent: right ? 'flex-end' : 'flex-start', alignItems: 'center', ...style }, ...kids);

function table(s, width, rowH) {
  const line = (last, bg, height, ...kids) => h({ width: '100%', height, alignItems: 'center', padding: '0 32px', gap: 20, background: bg, borderBottom: last ? 'none' : `1px solid ${C.line}` }, ...kids);
  const head = (color, weight) => ({ fontSize: 20, color, fontWeight: weight });
  return h({ flexDirection: 'column', width, borderRadius: 16, border: `1px solid ${C.line}`, background: C.surface, overflow: 'hidden' },
    line(false, C.surface, 60, cell(36, false, head(C.faint, 400), '#'), cell(0, false, head(C.faint, 400), s.concept.name), cell(140, false, head(C.faint, 400), 'Language'), cell(80, true, head(C.ink, 500), 'Score'), cell(96, true, head(C.faint, 400), 'Stars')),
    ...s.rows.map((r, i) => line(i === s.rows.length - 1, s.isNew(r) ? C.soft : C.surface, rowH,
      cell(36, false, { fontFamily: 'Mono', fontSize: 22, color: C.faint }, String(r.rank)),
      cell(0, false, { fontSize: 26, fontWeight: 500, letterSpacing: -0.3, color: C.ink, gap: 14 },
        short(r).length > 24 ? short(r).slice(0, 23) + '…' : short(r),
        s.isNew(r) ? h({ fontFamily: 'Mono', fontWeight: 400, fontSize: 18, letterSpacing: 0, color: C.accent, background: C.surface, borderRadius: 7, padding: '3px 10px' }, 'New') : null),
      cell(140, false, { fontSize: 22, color: C.muted }, (r.language || 'Mixed').replace('Jupyter Notebook', 'Notebook')),
      cell(80, true, { fontFamily: 'Mono', fontSize: 24, color: C.ink }, String(r.score)),
      cell(96, true, { fontFamily: 'Mono', fontSize: 24, color: C.muted }, compact(r.stars)))));
}

const text = (size, lh, color, extra, value) => h({ fontSize: size, lineHeight: `${lh}px`, color, ...extra }, value);
const LAYOUTS = {
  x: { width: 1600, height: 900, draw: (s) => h({ width: '100%', height: '100%', background: C.ground, padding: 72, justifyContent: 'space-between', fontFamily: 'Sans' },
    h({ flexDirection: 'column', justifyContent: 'space-between', width: 560 },
      h({ flexDirection: 'column', gap: 32 }, text(20, 28, C.muted, { fontFamily: 'Mono' }, s.meta), text(54, 60, C.ink, { fontWeight: 500, letterSpacing: -1.6 }, s.headline)),
      s.also ? text(24, 34, C.muted, {}, s.also) : null),
    h({ alignItems: 'center' }, table(s, 824, 86))) },
  facebook: { width: 1080, height: 1350, draw: (s) => h({ width: '100%', height: '100%', background: C.ground, padding: 64, flexDirection: 'column', justifyContent: 'space-between', fontFamily: 'Sans' },
    h({ flexDirection: 'column' }, text(22, 30, C.muted, { fontFamily: 'Mono', marginBottom: 28 }, s.meta), text(58, 64, C.ink, { fontWeight: 500, letterSpacing: -1.7, marginBottom: 48 }, s.headline), table(s, 952, 88)),
    s.also ? text(26, 36, C.muted, {}, s.also) : null) },
};

export function captions(s) {
  const link = `${PAGE}?concept=${s.concept.id}`;
  const name = inline(s.concept.name);
  const names = and(s.fresh.map(short));
  const beside = s.others ? `, ranked beside ${lower(s.others)} that do the same job` : '';
  const x = (list) => `${countFinds(s.fresh.length)} in ${name}${list ? `: ${list}` : ''}${beside}.\n\nSort by stars, forks, size, language or last update.\n\n${link}`;
  // X counts any link as 23 characters.
  const count = (t) => t.length - link.length + 23;
  const xText = count(x(names)) <= 280 ? x(names) : x('');
  const bullets = [...s.fresh, ...s.rest].slice(0, 8).map((r) => `• ${short(r)}: ${r.does}`);
  const more = s.total - bullets.length;
  const fb = `${countFinds(s.fresh.length)} in ${name} this week${beside}.\n\n${bullets.join('\n')}${more > 0 ? `\n\nAnd ${more} more on the page.` : ''}\n\nThe full table sorts and filters by stars, forks, repo size, language, licence and last update:\n${link}`;
  return { x: xText, xLength: count(xText), facebook: fb };
}

let ready;
export async function render(week) {
  const s = story(week);
  if (!s) return null;
  const fonts = [font('geist-sans-latin-400-normal.woff', 400, 'Sans'), font('geist-sans-latin-500-normal.woff', 500, 'Sans'), font('geist-mono-latin-400-normal.woff', 400, 'Mono')];
  await (ready ??= initWasm(fs.readFileSync(path.join(ROOT, 'vendor/resvg.wasm'))));
  for (const [id, l] of Object.entries(LAYOUTS)) {
    const svg = await satori(l.draw(s), { width: l.width, height: l.height, fonts });
    write(`posts/${week}/${id}.png`, Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: l.width } }).render().asPng()));
  }
  const c = captions(s);
  write(`posts/${week}/x.txt`, c.x + '\n');
  write(`posts/${week}/facebook.txt`, c.facebook + '\n');
  return { ...c, headline: s.headline };
}

if (process.argv[1]?.endsWith('render-post.mjs')) {
  const given = args.find((a) => /^\d{4}-W\d\d$/.test(a));
  const done = list('data/weeks').map((f) => read(`data/weeks/${f}`)).filter((w) => w.status === 'done').map((w) => w.week);
  const week = given ?? done.pop();
  if (!week) console.log('No finished week yet');
  else if (args.includes('--if-missing') && exists(`posts/${week}/x.png`)) console.log(`${week} already has a post`);
  else { const r = await render(week); console.log(r ? `${week}: ${r.headline}\nX caption ${r.xLength} of 280\n\n${r.x}\n\n---\n\n${r.facebook}` : `${week} had nothing new, so there is no post`); }
}
