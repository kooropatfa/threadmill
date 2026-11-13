#!/usr/bin/env node
// THROWAWAY recon spike - read-only inventory of every worktree of one repo.
// Writes nothing into the repo: merge-tree objects go to a temp object dir.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const run = promisify(execFile);
const REPO = process.argv[2] || process.cwd();
const OUT = process.argv[3] || path.join(os.tmpdir(), 'wt-scan.json');
const REMOTE = process.env.WT_REMOTE || 'gh';
const BASES = (process.env.WT_BASES || 'main,stg').split(',').map((b) => `${REMOTE}/${b}`);
const POOL = 6;
// Regenerable = a tool rebuilds it from tracked files (npm ci, terraform init, a build, a test run).
const REGEN = /(^|\/)(node_modules|dist|\.astro|\.vercel|\.cache|\.turbo|coverage|playwright-report|test-results|\.DS_Store|\.vite|\.npm|\.terraform|\.bundle)(\/|$)|^tmp\/cache\/|^log\/|\.log(\.\d+)?$/;
const SECRET = /(^|\/)(\.env[^/]*|[^/]*\.key|[^/]*\.pem|master\.key)$/;

const tmpObjs = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-objs-'));

async function git(cwd, args, extraEnv = {}) {
  try {
    const { stdout } = await run('git', ['-C', cwd, ...args], {
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', ...extraEnv },
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120000,
    });
    return { ok: true, out: stdout.trimEnd() };
  } catch (e) {
    return { ok: false, out: (e.stdout || '').trimEnd(), code: e.code, err: String(e.stderr || e.message).slice(0, 300) };
  }
}

async function du(p) {
  if (!fs.existsSync(p)) return 0;
  try {
    const { stdout } = await run('du', ['-sk', p], { timeout: 300000 });
    return Number(stdout.split('\t')[0]) || 0;
  } catch (e) {
    return Number(String(e.stdout || '').split('\t')[0]) || 0;
  }
}

function sessionInfo(wtPath) {
  const slug = wtPath.replace(/[/.]/g, '-');
  const dir = path.join(os.homedir(), '.claude', 'projects', slug);
  if (!fs.existsSync(dir)) return { sessions: 0 };
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'))
    .map((f) => ({ f, st: fs.statSync(path.join(dir, f)) }))
    .sort((a, b) => a.st.mtimeMs - b.st.mtimeMs);
  if (!files.length) return { sessions: 0 };
  let firstPrompt = null;
  try {
    const oldest = files.slice().sort((a, b) => a.st.birthtimeMs - b.st.birthtimeMs)[0];
    const fd = fs.openSync(path.join(dir, oldest.f), 'r');
    const buf = Buffer.alloc(400000);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    for (const line of buf.subarray(0, n).toString('utf8').split('\n')) {
      if (!line.includes('"type":"user"')) continue;
      try {
        const j = JSON.parse(line);
        const c = j.message?.content;
        let t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x.type === 'text').map((x) => x.text).join(' ') : '';
        t = t.replace(/<[^>]+>[\s\S]*?<\/[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (t.length > 8) { firstPrompt = t.slice(0, 140); break; }
      } catch { /* partial line */ }
    }
  } catch { /* unreadable transcript is not an empty one - leave null */ }
  return { sessions: files.length, lastSession: new Date(files[files.length - 1].st.mtimeMs).toISOString(), firstPrompt };
}

async function scan(wt, baseTrees) {
  const r = { path: wt.path, branch: wt.branch, head: wt.head, detached: wt.detached, prunable: wt.prunable };
  if (!fs.existsSync(wt.path)) { r.missing = true; return r; }
  const env = { GIT_OBJECT_DIRECTORY: tmpObjs, GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(REPO, '.git', 'objects') };

  const st = await git(wt.path, ['status', '--porcelain', '--ignored=traditional', '--untracked-files=normal']);
  r.statusOk = st.ok;
  const lines = st.out ? st.out.split('\n') : [];
  r.tracked = lines.filter((l) => !l.startsWith('??') && !l.startsWith('!!')).length;
  r.untracked = lines.filter((l) => l.startsWith('??')).length;
  const ignored = lines.filter((l) => l.startsWith('!!')).map((l) => l.slice(3));
  const keep = ignored.filter((p) => !REGEN.test(p));
  r.ignoredKept = keep.length;
  r.ignoredKeptList = keep.slice(0, 120);
  r.secrets = keep.filter((p) => SECRET.test(p));
  r.regenList = ignored.filter((p) => REGEN.test(p)).slice(0, 80);
  r.regenKb = 0;
  for (const p of r.regenList) r.regenKb += await du(path.join(wt.path, p));

  const lc = await git(wt.path, ['log', '-1', '--format=%cI|%s', 'HEAD']);
  [r.lastCommit, r.subject] = lc.out.split('|');

  r.bases = {};
  for (const base of BASES) {
    if (!baseTrees[base]) continue;
    const b = {};
    const lr = await git(wt.path, ['rev-list', '--left-right', '--count', `${base}...HEAD`]);
    [b.behind, b.ahead] = lr.out.split(/\s+/).map(Number);
    if (b.ahead === 0) { b.absorbed = true; } else {
      const mt = await git(wt.path, ['merge-tree', '--write-tree', '--no-messages', base, 'HEAD'], env);
      const tree = mt.out.split('\n')[0];
      b.conflict = !mt.ok;
      b.absorbed = mt.ok && tree === baseTrees[base];
      if (!b.absorbed && b.ahead <= 400) {
        const ch = await git(wt.path, ['cherry', base, 'HEAD']);
        b.uniquePatches = ch.ok ? ch.out.split('\n').filter((l) => l.startsWith('+')).length : null;
      }
    }
    r.bases[base] = b;
  }

  if (wt.branch) {
    const up = await git(wt.path, ['rev-parse', '--verify', '-q', `refs/remotes/${REMOTE}/${wt.branch}`]);
    if (up.ok) {
      const c = await git(wt.path, ['rev-list', '--count', `${REMOTE}/${wt.branch}..HEAD`]);
      r.unpushed = Number(c.out);
    } else r.unpushed = null; // no remote branch at all
  }

  [r.kb, r.nmKb, r.distKb, r.astroKb, r.vercelKb] = await Promise.all([
    du(wt.path), du(path.join(wt.path, 'node_modules')), du(path.join(wt.path, 'dist')),
    du(path.join(wt.path, '.astro')), du(path.join(wt.path, '.vercel')),
  ]);
  Object.assign(r, sessionInfo(wt.path));
  return r;
}

const list = (await git(REPO, ['worktree', 'list', '--porcelain'])).out.split('\n\n').map((blk) => {
  const o = {};
  for (const l of blk.split('\n')) {
    if (l.startsWith('worktree ')) o.path = l.slice(9);
    else if (l.startsWith('HEAD ')) o.head = l.slice(5, 14);
    else if (l.startsWith('branch ')) o.branch = l.slice(7).replace('refs/heads/', '');
    else if (l === 'detached') o.detached = true;
    else if (l.startsWith('prunable')) o.prunable = true;
  }
  return o;
}).filter((o) => o.path);

const baseTrees = {};
for (const b of BASES) {
  const t = await git(REPO, ['rev-parse', '--verify', '-q', `${b}^{tree}`]);
  if (t.ok) baseTrees[b] = t.out;
}

const results = [];
let i = 0;
await Promise.all(Array.from({ length: POOL }, async () => {
  while (i < list.length) {
    const wt = list[i++];
    results.push(await scan(wt, baseTrees));
    process.stderr.write(`\r${results.length}/${list.length}`);
  }
}));
process.stderr.write('\n');
fs.rmSync(tmpObjs, { recursive: true, force: true });
results.sort((a, b) => (b.kb || 0) - (a.kb || 0));
fs.writeFileSync(OUT, JSON.stringify({ repo: REPO, scannedAt: new Date().toISOString(), bases: baseTrees, worktrees: results }, null, 1));
console.log(`wrote ${OUT} (${results.length} worktrees)`);
