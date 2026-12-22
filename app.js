import { rankConcept, compact, size, ago, daysSince, licenceLabel } from './lib/score.mjs';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };
const get = async (p) => { const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw new Error(p); return r.json(); };

const COLUMNS = [
  { id: 'rank', label: '#', cls: 'rank' },
  { id: 'tool', label: 'Tool', first: 1, value: (r) => (r.name ?? r.repo.split('/')[1]).toLowerCase() },
  { id: 'score', label: 'Score', cls: 'num score', first: -1, value: (r) => r.score },
  { id: 'stars', label: 'Stars', cls: 'num', first: -1, value: (r) => r.stars },
  { id: 'forks', label: 'Forks', cls: 'num', first: -1, value: (r) => r.forks },
  { id: 'size', label: 'Size', cls: 'num', first: -1, value: (r) => r.sizeKb },
  { id: 'language', label: 'Language', cls: 'lang', first: 1, value: (r) => (r.language || '~').toLowerCase() },
  { id: 'licence', label: 'Licence', first: 1, value: (r) => licenceLabel(r.license).toLowerCase() },
  { id: 'updated', label: 'Updated', first: 1, value: (r) => r.days },
];
const RANGES = {
  stars: [['Stars', ''], ['Over 1k', '1000'], ['Over 10k', '10000'], ['Over 50k', '50000']],
  size: [['Size', ''], ['Under 10 MB', '0-10240'], ['10 to 100 MB', '10240-102400'], ['Over 100 MB', '102400-']],
  updated: [['Updated', ''], ['Last 7 days', '7'], ['Last 30 days', '30'], ['Last year', '365']],
};
const FILTERS = ['language', 'licence', 'stars', 'size', 'updated'];

let all = [];
let concepts = [];
const state = { concept: '', q: '', language: '', licence: '', stars: '', size: '', updated: '', sort: 'score', dir: -1 };

function fromUrl() {
  const p = new URLSearchParams(location.search);
  for (const k of ['concept', 'q', ...FILTERS]) state[k] = p.get(k) || '';
  const col = COLUMNS.find((c) => c.id === p.get('sort') && c.value) || COLUMNS[2];
  state.sort = col.id;
  state.dir = p.get('dir') === 'asc' ? 1 : p.get('dir') === 'desc' ? -1 : col.first;
  if (state.concept && state.concept !== 'all' && !concepts.some((c) => c.id === state.concept)) state.concept = '';
  if (!state.concept) state.concept = concepts[0].id;
}
function url(over = {}) {
  const s = { ...state, ...over };
  const p = new URLSearchParams();
  for (const k of ['concept', 'q', ...FILTERS]) if (s[k]) p.set(k, s[k]);
  const col = COLUMNS.find((c) => c.id === s.sort);
  if (s.sort !== 'score' || s.dir !== -1) { p.set('sort', s.sort); if (s.dir !== col.first) p.set('dir', s.dir === 1 ? 'asc' : 'desc'); }
  return '?' + p;
}
const save = () => history.replaceState(null, '', url() + location.hash);

function options(select, pairs, value) {
  select.replaceChildren(...pairs.map(([label, v]) => el('option', { value: v, textContent: label, selected: v === value })));
  select.classList.toggle('on', !!value && select.id !== 'sort' && select.id !== 'pick');
}
const tally = (rows, key) => [...rows.reduce((m, r) => m.set(key(r), (m.get(key(r)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

const stack = (r) => [...new Set([r.language, ...(r.languages || []).map(([n]) => n)].filter(Boolean))];

function matches(r) {
  if (state.language && !stack(r).includes(state.language)) return false;
  if (state.licence && licenceLabel(r.license) !== state.licence) return false;
  if (state.stars && r.stars < +state.stars) return false;
  if (state.size) { const [a, b] = state.size.split('-'); if (r.sizeKb < +a || (b && r.sizeKb >= +b)) return false; }
  if (state.updated && r.days > +state.updated) return false;
  if (state.q) {
    const hay = `${r.name ?? ''} ${r.repo} ${r.does} ${r.conceptName} ${stack(r).join(' ')} ${(r.topics || []).join(' ')}`.toLowerCase();
    if (!state.q.toLowerCase().trim().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

function row(r, wide) {
  const [owner, name] = r.repo.split('/');
  const mix = r.languages?.length > 1 ? r.languages.map(([n, p]) => `${n} ${p}%`).join(', ') : '';
  const change = r.starsSince?.change ? `${r.starsSince.change > 0 ? '+' : ''}${r.starsSince.change} since ${r.starsSince.week}` : '';
  const updated = ago(r.days);
  // A repo can match a language filter by a language that is not its main one, so show both.
  const lang = [r.language || 'Mixed', state.language !== r.language && state.language].filter(Boolean).join(', ');
  return el('tr', {},
    el('td', { className: 'rank', textContent: r.rank, title: wide ? `${r.rank} of ${r.of} in ${r.conceptName}` : '' }),
    el('td', { className: 'tool' },
      el('div', { className: 'name' },
        el('a', { href: `https://github.com/${r.repo}`, textContent: r.name ?? name, rel: 'noopener' }),
        el('span', { className: 'owner', textContent: owner }),
        r.isNew ? el('span', { className: 'tag new', textContent: 'New', title: 'Added in the latest round' }) : null,
        r.archived ? el('span', { className: 'tag', textContent: 'Archived' }) : null),
      wide ? `${r.conceptName}. ${r.does}` : r.does,
      el('div', { className: 'meta' }, ...[`${compact(r.stars)} stars`, `${compact(r.forks)} forks`, size(r.sizeKb), lang, licenceLabel(r.license), updated === 'Today' ? 'Updated today' : `Updated ${updated} ago`].map((t) => el('span', { textContent: t })))),
    el('td', { className: 'num score', textContent: r.score, title: Object.entries(r.parts).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ') }),
    el('td', { className: 'num', textContent: compact(r.stars), title: change }),
    el('td', { className: 'num', textContent: compact(r.forks) }),
    el('td', { className: 'num', textContent: size(r.sizeKb) }),
    el('td', { className: 'lang', textContent: lang, title: mix }),
    el('td', { textContent: licenceLabel(r.license) }),
    el('td', { textContent: updated, title: r.pushed }));
}

function draw() {
  const searching = !!state.q.trim();
  const wide = searching || state.concept === 'all';
  const concept = concepts.find((c) => c.id === state.concept);
  const base = wide ? all : all.filter((r) => r.concept === state.concept);
  const rows = base.filter(matches);
  const col = COLUMNS.find((c) => c.id === state.sort);
  rows.sort((a, b) => { const x = col.value(a), y = col.value(b); return (x < y ? -1 : x > y ? 1 : 0) * state.dir || b.score - a.score || b.stars - a.stars; });

  $('title').textContent = searching ? 'Search results' : concept?.name || 'All concepts';
  $('about').textContent = searching ? 'Across every concept. The number on the left is the rank inside its own concept.' : concept?.about || 'Every repo on one list. The number on the left is the rank inside its own concept.';
  document.title = concept && !searching ? `${concept.name} compared, Same Idea` : 'Same Idea: open source tools, ranked against others that do the same job';

  const links = [['all', 'All concepts', all.length], ...concepts.map((c) => [c.id, c.name, c.tools.length])];
  $('rail').replaceChildren(...links.map(([id, label, n]) => {
    const a = el('a', { href: url({ concept: id, q: '' }) }, label, el('span', { textContent: n }));
    if (!searching && id === state.concept) a.setAttribute('aria-current', 'page');
    a.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(id); };
    return a;
  }));
  options($('pick'), links.map(([id, l, n]) => [`${l} (${n})`, id]), state.concept);

  options($('language'), [['Language', ''], ...tally(base.flatMap(stack), (l) => l).map(([l, n]) => [`${l} (${n})`, l])], state.language);
  if (state.language && !$('language').value) $('language').append(el('option', { value: state.language, textContent: state.language, selected: true }));
  options($('licence'), [['Licence', ''], ...tally(base, (r) => licenceLabel(r.license)).map(([l, n]) => [`${l} (${n})`, l])], state.licence);
  if (state.licence && $('licence').value !== state.licence) $('licence').append(el('option', { value: state.licence, textContent: state.licence, selected: true }));
  for (const k of ['stars', 'size', 'updated']) options($(k), RANGES[k], state[k]);
  options($('sort'), COLUMNS.filter((c) => c.value).map((c) => [`Sort: ${c.label}`, c.id]), state.sort);

  $('head').replaceChildren(...COLUMNS.map((c) => {
    const th = el('th', { className: c.cls || '', scope: 'col' });
    if (!c.value) { th.append(el('span', { textContent: c.label })); return th; }
    const on = c.id === state.sort;
    if (on) th.setAttribute('aria-sort', state.dir === 1 ? 'ascending' : 'descending');
    const b = el('button', { type: 'button', textContent: c.label + (on ? (state.dir === 1 ? ' ↑' : ' ↓') : '') });
    b.onclick = () => { state.dir = on ? -state.dir : c.first; state.sort = c.id; save(); draw(); $('head').children[COLUMNS.indexOf(c)].firstChild.focus(); };
    th.append(b);
    return th;
  }));
  $('rows').replaceChildren(...rows.map((r) => row(r, wide)));
  $('none').hidden = rows.length > 0;
  $('count').textContent = rows.length === base.length ? `${rows.length} repos` : `${rows.length} of ${base.length} repos`;
  $('clear').hidden = !(state.q || FILTERS.some((k) => state[k]));
}
function go(id) { state.concept = id; state.q = ''; $('q').value = ''; history.pushState(null, '', url()); draw(); }

try {
  const [tools, figures] = await Promise.all([get('data/tools.json'), get('data/figures.json')]);
  concepts = tools.concepts;
  const latest = concepts.flatMap((c) => c.tools.map((t) => t.added)).sort().pop();
  all = concepts.flatMap((c) => rankConcept(c, figures.repos, figures.readAt));
  for (const r of all) { r.days = daysSince(r.pushed, figures.readAt); r.isNew = r.added === latest && r.via !== 'github-search'; }
  const day = new Date(figures.readAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' });
  $('read').textContent = `${all.length} repos in ${concepts.length} concepts. Figures read from GitHub on ${day}.`;
  fromUrl();
  $('q').value = state.q;
  $('q').oninput = (e) => { state.q = e.target.value; save(); draw(); };
  $('pick').onchange = (e) => go(e.target.value);
  for (const k of FILTERS) $(k).onchange = (e) => { state[k] = e.target.value; save(); draw(); };
  $('sort').onchange = (e) => { state.sort = e.target.value; state.dir = COLUMNS.find((c) => c.id === state.sort).first; save(); draw(); };
  $('clear').onclick = () => { for (const k of ['q', ...FILTERS]) state[k] = ''; $('q').value = ''; save(); draw(); };
  addEventListener('popstate', () => { fromUrl(); $('q').value = state.q; draw(); });
  draw();
} catch (e) {
  $('read').textContent = 'The figures could not be loaded. Reload the page to try again.';
  console.error(e);
}
