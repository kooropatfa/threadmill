#!/usr/bin/env node
// One-off, fail-closed: deletes ONLY rebuildable, git-ignored paths in idle worktrees.
// usage: slim-apply.mjs <repo> <slim.json> <kinds,comma> <--dry-run|--apply> [journal]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { execFileSync } from 'node:child_process';
const [repo, listFile, kindsArg, mode, journal] = process.argv.slice(2);
if (!['--dry-run', '--apply'].includes(mode)) { console.error('mode must be --dry-run or --apply'); process.exit(2); }
const kinds = new Set(kindsArg.split(','));
const REGEN = /(^|\/)(node_modules|dist|\.astro|\.vercel|\.cache|\.turbo|coverage|playwright-report|test-results|\.DS_Store|\.vite|\.npm|\.terraform|\.bundle)(\/|$)|^tmp\/cache\/|^log\/|\.log(\.\d+)?$/;
const git = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }).trim();
const die = (m) => { console.error('STOP: ' + m); process.exit(3); };

const registered = new Set(git(repo, ['worktree', 'list', '--porcelain']).split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9)));
if (registered.size < 2) die('worktree list came back (nearly) empty - refusing to trust it');
const all = JSON.parse(fs.readFileSync(listFile, 'utf8')).filter((j) => kinds.has(j.kind));
if (!all.length) die('empty selection for kinds=' + kindsArg + ' - nothing matches, which is suspicious, not fine');

const idleCache = new Map();
function idleDays(wt) {
  if (idleCache.has(wt)) return idleCache.get(wt);
  const gd = git(wt, ['rev-parse', '--absolute-git-dir']);
  let last = 0;
  try { last = fs.statSync(path.join(gd, 'index')).mtimeMs; } catch { /* none */ }
  try { const m = (fs.readFileSync(path.join(gd, 'logs/HEAD'), 'utf8').trimEnd().split('\n').pop() || '').match(/> (\d{9,11}) [+-]\d{4}\t/); if (m) last = Math.max(last, +m[1] * 1000); } catch { /* none */ }
  if (!last) die('cannot read last activity of ' + wt);
  const d = (Date.now() - last) / 864e5; idleCache.set(wt, d); return d;
}

const plan = []; const skipped = [];
for (const j of all) {
  if (!registered.has(j.wt)) die('not a registered worktree: ' + j.wt);
  const abs = path.resolve(j.wt, j.rel);
  if (!abs.startsWith(j.wt + path.sep)) die('path escapes its worktree: ' + abs);
  if (!REGEN.test(j.rel)) die('not on the rebuildable list: ' + j.rel);
  if (idleDays(j.wt) <= 3) { skipped.push([abs, 'worktree became active']); continue; }
  const st = fs.lstatSync(abs, { throwIfNoEntry: false });
  if (!st) { skipped.push([abs, 'already gone']); continue; }
  if (st.isSymbolicLink()) { skipped.push([abs, 'symlink - left alone']); continue; }
  try { git(j.wt, ['check-ignore', '-q', j.rel.replace(/\/$/, '')]); } catch { die('git does NOT ignore ' + abs + ' - it may hold tracked work'); }
  // Terraform: only the downloaded provider binaries go; backend pointer and workspace choice stay.
  const target = j.kind === '.terraform' ? path.join(abs, 'providers') : abs;
  const kb = j.kind === '.terraform' ? (j.providersKb || 0) : j.kb;
  if (!fs.lstatSync(target, { throwIfNoEntry: false })) { skipped.push([target, 'already gone']); continue; }
  plan.push({ target, kb, kind: j.kind });
}
if (!plan.length) die('after the checks nothing is left to delete - stopping instead of reporting success');
const gb = (k) => (k / 1048576).toFixed(1);
const free = () => Number(execFileSync('df', ['-k', '/System/Volumes/Data'], { encoding: 'utf8' }).trim().split('\n').pop().split(/\s+/)[3]);
console.log(`${mode}: ${plan.length} paths in ${new Set(plan.map((p) => p.target.split('/').slice(0, 7).join('/'))).size} worktrees, ${gb(plan.reduce((a, p) => a + p.kb, 0))} GB; skipped ${skipped.length}`);
const why = {}; for (const [, r] of skipped) why[r] = (why[r] || 0) + 1; if (skipped.length) console.log('skipped:', why);
if (mode === '--dry-run') { for (const p of plan.slice(0, 4)) console.log('  would delete', p.target); process.exit(0); }
const before = free(); let done = 0, kbDone = 0;
const jf = journal || path.join(os.homedir(), 'Archiwum-worktree', `ODCHUDZANIE-${new Date().toISOString().slice(0, 10)}.jsonl`);
fs.mkdirSync(path.dirname(jf), { recursive: true });
for (const p of plan) {
  fs.rmSync(p.target, { recursive: true, force: false });
  fs.appendFileSync(jf, JSON.stringify({ ts: new Date().toISOString(), deleted: p.target, kb: p.kb, kind: p.kind }) + '\n');
  done++; kbDone += p.kb;
}
console.log(`deleted ${done} paths (${gb(kbDone)} GB by du). free: ${gb(before)} GB -> ${gb(free())} GB. journal: ${jf}`);
