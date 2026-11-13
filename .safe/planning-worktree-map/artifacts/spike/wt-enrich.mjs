#!/usr/bin/env node
// THROWAWAY spike - turns the raw scan into "what is this worktree about" + a verdict.
// Read-only. usage: wt-enrich.mjs <scan.json> <prs.json> <mentions.txt> <out.json> <label>
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const run = promisify(execFile);
const [scanFile, prsFile, mentionsFile, outFile, label] = process.argv.slice(2);
const scan = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
const prs = JSON.parse(fs.readFileSync(prsFile, 'utf8'));
const HOME = os.homedir();
const PROJ = path.join(HOME, '.claude', 'projects');
const norm = (p) => p.replace('/.superset/', '/.paradev/');
const slugOf = (p) => p.replace(/[/.]/g, '-');
const CURRENT = norm(process.env.WT_CURRENT || '');

async function git(cwd, args) {
  try {
    const { stdout } = await run('git', ['-C', cwd, ...args], { env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' }, maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    return stdout.trimEnd();
  } catch { return ''; }
}

// --- PRs: best PR per branch (merged beats open beats closed, then newest)
const rank = { MERGED: 3, OPEN: 2, CLOSED: 1 };
const prBy = new Map();
for (const p of prs) {
  const cur = prBy.get(p.headRefName);
  if (!cur || rank[p.state] > rank[cur.state] || (rank[p.state] === rank[cur.state] && p.updatedAt > cur.updatedAt)) prBy.set(p.headRefName, p);
}

// --- mentions: worktree path -> transcript files that name it
const mention = new Map();
for (const line of fs.readFileSync(mentionsFile, 'utf8').split('\n')) {
  const i = line.indexOf('.jsonl:');
  if (i < 0) continue;
  const file = line.slice(2, i + 6);
  const p = norm(line.slice(i + 7, -1));
  if (!mention.has(p)) mention.set(p, new Set());
  mention.get(p).add(file);
}

// --- Paradev v1 database: workspace name is the prompt that opened it
const paradev = new Map();
try {
  const out = execFileSync('sqlite3', ['-readonly', '-separator', '\t', path.join(HOME, '.paradev', 'local.db'),
    "select w.path, replace(replace(ws.name, char(10), ' '), char(9), ' ') from worktrees w join workspaces ws on ws.worktree_id = w.id"], { encoding: 'utf8' });
  for (const l of out.split('\n')) { const [p, n] = l.split('\t'); if (p && n) paradev.set(norm(p), n.slice(0, 160)); }
} catch { /* no database, no names */ }

function firstPrompt(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(400000);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    for (const line of buf.subarray(0, n).toString('utf8').split('\n')) {
      if (!line.includes('"type":"user"')) continue;
      try {
        const c = JSON.parse(line).message?.content;
        let t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x.type === 'text').map((x) => x.text).join(' ') : '';
        if (t.includes('ARGUMENTS:')) t = t.split('ARGUMENTS:').pop();
        else if (t.startsWith('Base directory for this skill')) continue;
        const args = t.match(/<command-args>([\s\S]*?)<\/command-args>/);
        if (args && args[1].trim()) t = args[1];
        t = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (/^(The command below was run directly|Caveat: The messages below)/.test(t)) continue;
        if (t.length > 8) return t.slice(0, 200);
      } catch { /* cut line */ }
    }
  } catch { /* unreadable */ }
  return null;
}

// Pure Node on purpose: `rg` is a shell function here, so a spawned rg is ENOENT - and a
// swallowed ENOENT reads as "no mention", which is how the first version of this lied.
async function firstMentionAt(file, wtPath) {
  const forms = [wtPath, wtPath.replace('/.paradev/', '/.superset/')];
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (!forms.some((f) => line.includes(f))) continue;
      const m = line.match(/"timestamp":"([^"]+)"/);
      if (m) return m[1];
    }
  } finally { rl.close(); }
  return null;
}

const allSlugs = new Map(scan.worktrees.map((w) => [slugOf(norm(w.path)), w.path]));
for (const w of scan.worktrees) allSlugs.set(slugOf(w.path), w.path);

async function provenance(w) {
  const p = norm(w.path);
  const own = new Set([slugOf(p), slugOf(p.replace('/.paradev/', '/.superset/'))]);
  const files = [...(mention.get(p) || [])];
  const out = { mentions: files.length, paradevName: paradev.get(p) || null };
  let born = 0;
  try { born = fs.statSync(w.path).birthtimeMs; } catch { /* gone */ }
  out.born = born ? new Date(born).toISOString().slice(0, 10) : null;
  const nested = p.match(/^(.*)\/\.claude\/worktrees\/[^/]+$/);
  if (nested) { out.parent = path.basename(nested[1]); out.parentIsWorktree = true; out.how = 'zagnieżdżony w katalogu rodzica'; return out; }
  if (/\/\.paradev\/worktrees\//.test(p)) out.how = 'sesja otwarta przez Ciebie w Paradev';
  const DAY = 864e5;
  const cand = files.filter((f) => !own.has(f.split('/')[0])).map((f) => {
    try { const st = fs.statSync(path.join(PROJ, f)); return { f, born: st.birthtimeMs, mtime: st.mtimeMs }; } catch { return null; }
  }).filter((c) => c && born && c.born <= born + DAY && c.mtime >= born - DAY).sort((x, y) => y.born - x.born).slice(0, 8);
  let best = null;
  for (const c of cand) {
    const at = await firstMentionAt(path.join(PROJ, c.f), p);
    if (!at) continue;
    const gap = Math.abs(Date.parse(at) - born);
    if (gap <= 1.5 * DAY && (!best || at < best.at)) best = { ...c, at };
  }
  if (!best) { if (!out.how) out.how = files.length ? 'transkrypt z dnia założenia już nie istnieje' : 'brak śladu w transkryptach'; return out; }
  const parts = best.f.split('/');
  const slug = parts[0];
  const session = parts[1].replace('.jsonl', '');
  const parentPath = allSlugs.get(slug);
  out.parent = parentPath ? path.basename(parentPath) : slug.replace(/^-Users-[^-]+-+/, '').replace(/^(paradev|superset)-worktrees-/, '');
  out.parentIsWorktree = !!parentPath;
  out.session = session.slice(0, 8);
  out.agent = parts.length > 2 ? parts[parts.length - 1].replace('.jsonl', '').slice(0, 14) : null;
  out.at = best.at.slice(0, 10);
  out.how = out.agent ? 'założył podagent tej sesji' : 'założyła ta sesja';
  out.parentPrompt = firstPrompt(path.join(PROJ, slug, `${session}.jsonl`));
  return out;
}

async function planInfo(wtPath, mb) {
  if (!mb) return null;
  const changed = (await git(wtPath, ['diff', '--name-only', mb, 'HEAD', '--', '.safe', '.ledger'])).split('\n').filter((f) => /planning[^/]*\/index\.md$/.test(f));
  if (!changed.length) return null;
  try {
    const txt = fs.readFileSync(path.join(wtPath, changed[0]), 'utf8');
    const title = (txt.match(/^# (?!STATUS)(.+)$/m) || [])[1] || null;
    const next = (txt.match(/^- \**Next step:?\**:?\s*(.+)$/mi) || [])[1] || null;
    let runId = null;
    try { runId = JSON.parse(fs.readFileSync(path.join(wtPath, '.safe', 'run.json'), 'utf8')).run_id || null; } catch { /* no run */ }
    return { title: title?.replace(/^Planning( index)?\s*[-:\u2014]\s*/i, '').slice(0, 140), next: next?.replace(/\*\*/g, '').slice(0, 220), runId, file: changed[0] };
  } catch { return null; }
}

async function enrich(w) {
  const baseKeys = Object.keys(w.bases || {});
  const main = baseKeys[0];
  const b = w.bases?.[main] || {};
  const absorbed = baseKeys.some((k) => w.bases[k].absorbed);
  const pr = w.branch ? prBy.get(w.branch) : null;
  // Threadmill's own liveness files are runtime exhaust of a dead agent, not work.
  const kept = (w.ignoredKeptList || []).filter((p) => !/(^|\/)\.agent-(beacon\.local\.json|heartbeat)$/.test(p));
  const r = {
    repo: label, path: w.path, name: w.path.replace(/^.*\/(worktrees|[a-z-]+-worktrees)\//, '').replace(/^\/Users\/[^/]+\/projects\//, ''),
    branch: w.branch || null, detached: !!w.detached, head: w.head,
    kb: w.kb || 0, regenKb: w.regenKb || 0, nmKb: w.nmKb || 0,
    tracked: w.tracked || 0, untracked: w.untracked || 0, ignoredKept: kept.length + Math.max(0, (w.ignoredKept || 0) - (w.ignoredKeptList || []).length),
    ignoredKeptList: kept.slice(0, 14), secrets: w.secrets || [],
    ahead: b.ahead ?? null, behind: b.behind ?? null, unique: b.uniquePatches ?? null, conflict: !!b.conflict, absorbed,
    unpushed: w.unpushed, lastCommit: w.lastCommit, lastSubject: w.subject, sessions: w.sessions || 0, ownPrompt: w.firstPrompt || null,
    pr: pr ? { n: pr.number, state: pr.state, title: pr.title.slice(0, 110), base: pr.baseRefName, mergedAt: pr.mergedAt } : null,
  };
  if (w.missing) { r.verdict = 'brak'; return r; }
  const mb = main ? await git(w.path, ['merge-base', main, 'HEAD']) : '';
  r.subjects = (await git(w.path, ['log', '-5', '--format=%s', mb && r.ahead ? `${mb}..HEAD` : '-1'])).split('\n').filter(Boolean).map((s) => s.slice(0, 120));
  if (mb && r.ahead) {
    r.shortstat = (await git(w.path, ['diff', '--shortstat', mb, 'HEAD'])).trim();
    r.dirs = (await git(w.path, ['diff', '--dirstat=files,8', mb, 'HEAD'])).split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 4);
  }
  if (r.tracked + r.untracked) r.dirtyList = (await git(w.path, ['status', '--porcelain'])).split('\n').slice(0, 10);
  r.plan = await planInfo(w.path, mb);
  r.prov = await provenance(w);

  const gitDir = await git(w.path, ['rev-parse', '--absolute-git-dir']);
  // The reflog FILE's mtime lies (gc rewrites every reflog at once) - read the last entry's own stamp.
  let headLog = 0;
  try { headLog = fs.statSync(path.join(gitDir, 'index')).mtimeMs; } catch { /* absent */ }
  try {
    const log = fs.readFileSync(path.join(gitDir, 'logs/HEAD'), 'utf8').trimEnd().split('\n').pop() || '';
    const m = log.match(/> (\d{9,11}) [+-]\d{4}\t/);
    if (m) headLog = Math.max(headLog, Number(m[1]) * 1000);
  } catch { /* absent */ }
  r.isRecord = /(^|\/)_safe[^/]*$/.test(w.path) || /^safe[-/]/.test(w.branch || '') || /\/(minigra-polish|clumsy-clementine)$/.test(w.path);
  const last = Math.max(Date.parse(w.lastCommit || 0) || 0, Date.parse(w.lastSession || 0) || 0, headLog);
  r.lastActivity = new Date(last).toISOString();
  r.idleDays = Math.floor((Date.now() - last) / 864e5);

  const merged = absorbed || pr?.state === 'MERGED';
  r.merged = merged;
  r.isMain = norm(w.path) === norm(scan.repo);
  r.isCurrent = norm(w.path) === CURRENT;
  r.localOnly = w.unpushed === null || w.unpushed > 0;
  const why = [];
  if (r.isMain) { r.verdict = 'aktywne'; why.push('główny katalog repo'); }
  else if (r.isCurrent) { r.verdict = 'aktywne'; why.push('tu działa ta sesja'); }
  else if (r.idleDays <= 3) { r.verdict = 'aktywne'; why.push(`ruch ${r.idleDays} d temu`); }
  else if (r.tracked + r.untracked > 0) {
    r.verdict = 'ratuj';
    why.push(`${r.tracked} zmienionych i ${r.untracked} nowych plików bez commita`);
  } else if (r.ignoredKept > 0) {
    r.verdict = 'archiwum';
    why.push(`${r.ignoredKept} plików poza gitem, których nic nie odtworzy`);
  } else if (merged) { r.verdict = 'scalone'; } else { r.verdict = 'parkuj'; }
  if (r.verdict !== 'aktywne') {
    if (pr?.state === 'MERGED') why.push(`PR #${pr.number} scalony do ${pr.baseRefName}`);
    else if (absorbed) why.push('cała treść jest już w gałęzi bazowej');
    else if (r.ahead) why.push(`${r.ahead} commitów spoza gałęzi bazowej`);
    if (r.secrets.length) why.push(`sekrety poza gitem: ${r.secrets.slice(0, 3).join(', ')}`);
    if (!merged && r.localOnly && r.ahead) why.push(w.unpushed === null ? 'gałęzi nie ma na GitHubie' : `${w.unpushed} commitów niewypchniętych`);
    if (r.conflict) why.push('konflikt z gałęzią bazową');
    if (pr?.state === 'OPEN') why.push(`otwarty PR #${pr.number}`);
  }
  r.why = why;
  return r;
}

const out = [];
let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < scan.worktrees.length) {
    const w = scan.worktrees[i++];
    out.push(await enrich(w));
    process.stderr.write(`\r${out.length}/${scan.worktrees.length}`);
  }
}));
process.stderr.write('\n');
fs.writeFileSync(outFile, JSON.stringify({ repo: scan.repo, label, scannedAt: scan.scannedAt, worktrees: out }));
const by = {};
for (const r of out) { (by[r.verdict] ||= { n: 0, kb: 0, regen: 0 }); by[r.verdict].n++; by[r.verdict].kb += r.kb; by[r.verdict].regen += r.regenKb; }
const gb = (k) => (k / 1048576).toFixed(1);
console.log(`${label}: ${out.length} worktree, ${gb(out.reduce((a, r) => a + r.kb, 0))} GB, odtwarzalne ${gb(out.reduce((a, r) => a + r.regenKb, 0))} GB`);
for (const [k, v] of Object.entries(by)) console.log(`  ${k.padEnd(9)} ${String(v.n).padStart(4)}  ${gb(v.kb).padStart(6)} GB  (odtwarzalne ${gb(v.regen)} GB)`);
console.log(`  z rodowodem: ${out.filter((r) => r.prov?.parent).length}, z PR: ${out.filter((r) => r.pr).length}, z planem: ${out.filter((r) => r.plan).length}`);
