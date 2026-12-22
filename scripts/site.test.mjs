import test from 'node:test';
import assert from 'node:assert/strict';
import { weekId, read } from './common.mjs';
import { parse } from './scan.mjs';
import { story, captions } from './render-post.mjs';
import { rankConcept, compact, size, ago } from '../lib/score.mjs';

test('week changes at midnight in Dhaka', () => {
  assert.equal(weekId('2026-12-22T00:00:00Z'), '2026-W52');
  assert.equal(weekId('2026-12-27T17:59:00Z'), '2026-W52');
  assert.equal(weekId('2026-12-27T18:01:00Z'), '2026-W53');
  assert.equal(weekId('2027-01-04T12:00:00Z'), '2027-W01');
});
test('a feed list is read, with links cleaned and strange lines left out', () => {
  const r = parse('# one 2026-12-22\nhttps://github.com/a-b/c.d\nx/y.git\nnot a repo\n\n# two failed HTTP 403');
  assert.deepEqual(r, { one: { ok: true, newest: '2026-12-22', repos: ['a-b/c.d', 'x/y'] }, two: { ok: false, error: 'HTTP 403', repos: [] } });
});
test('score stays in range, archived repos lose activity points, ranks have no gaps', () => {
  const { concepts } = read('data/tools.json');
  const f = read('data/figures.json');
  for (const c of concepts) {
    const rows = rankConcept(c, f.repos, f.readAt);
    rows.forEach((r, i) => {
      assert.ok(r.score >= 0 && r.score <= 100);
      assert.equal(r.rank, i + 1);
      if (r.archived) assert.equal(r.parts.activity, 0);
    });
  }
});
test('labels', () => {
  assert.deepEqual([compact(999), compact(1000), compact(99950), compact(203255)], ['999', '1k', '100k', '203k']);
  assert.deepEqual([size(0), size(500), size(2048), size(1038769)], ['n/a', '500 KB', '2 MB', '1.0 GB']);
  assert.deepEqual([ago(0), ago(1), ago(90), ago(800)], ['Today', '1 day', '3 months', '2 years']);
});
test('a week with finds has a post that fits X, an empty week has none', () => {
  const week = read('data/weeks/2026-W52.json').week;
  const s = story(week);
  assert.ok(s.rows.length <= 8 && s.fresh.length > 0);
  assert.ok(captions(s).xLength <= 280);
  assert.equal(story('2020-W01'), null);
});
