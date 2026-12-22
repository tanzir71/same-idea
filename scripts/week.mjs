// Lets several accounts share one weekly run. A push to main is the lock: only one claim can land.
//   node scripts/week.mjs status
//   node scripts/week.mjs claim <runner-label>
//   node scripts/week.mjs finish <runner-label> [concept-id]
// Exit codes: 0 go on, 3 this week is done, 4 another run holds it.
import { execFileSync } from 'node:child_process';
import { ROOT, read, write, exists, weekId } from './common.mjs';

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const [cmd = 'status', runner, concept] = process.argv.slice(2);
const week = weekId();
const file = `data/weeks/${week}.json`;
const now = () => new Date().toISOString().replace(/\.\d+Z/, 'Z');
const HOLD = 24 * 3600e3;

function state() {
  if (!exists(file)) return { code: 0, text: `${week} is open` };
  const w = read(file);
  if (w.status === 'done') return { code: 3, text: `${week} is already done by ${w.by}. Post: ${w.post?.status}` };
  if (w.by === runner) return { code: 0, text: `${week} is yours` };
  if (Date.now() - Date.parse(w.startedAt) > HOLD) return { code: 0, text: `${week} was claimed by ${w.by} over a day ago and can be taken over` };
  return { code: 4, text: `${week} is held by ${w.by} since ${w.startedAt}` };
}
function pushFile(message) {
  git('add', file);
  git('commit', '-m', message);
  try { git('push', 'origin', 'HEAD:main'); return true; } catch { git('reset', '--hard', 'HEAD~1'); git('pull', '--ff-only', 'origin', 'main'); return false; }
}

if (cmd !== 'status' && !runner) { console.error('Give a runner label'); process.exit(1); }
if (cmd === 'claim') {
  if (git('status', '--porcelain')) { console.error('Commit or drop local changes first'); process.exit(1); }
  for (let i = 0; i < 4; i++) {
    git('pull', '--ff-only', 'origin', 'main');
    const s = state();
    if (s.code) { console.log(s.text); process.exit(s.code); }
    if (exists(file) && read(file).by === runner) { console.log(s.text); process.exit(0); }
    write(file, { week, status: 'claimed', by: runner, startedAt: now() });
    if (pushFile(`Claim ${week}`)) { console.log(`${week} claimed`); process.exit(0); }
  }
  console.error('Could not claim the week'); process.exit(1);
}
if (cmd === 'finish') {
  const w = exists(file) ? read(file) : null;
  if (w?.by !== runner || w.status !== 'claimed') { console.error(`${week} is not claimed by ${runner}`); process.exit(1); }
  const found = read('data/tools.json').concepts.flatMap((c) => c.tools).filter((t) => t.added === week && t.via !== 'github-search').length;
  write(file, { ...w, status: 'done', finishedAt: now(), ...(concept ? { concept } : {}), post: { status: found ? 'waiting' : 'none' } });
  console.log(`${week} marked done with ${found} finds. Commit it together with data/tools.json.`);
} else { const s = state(); console.log(s.text); process.exit(s.code); }
