// Read-only: builds the exact list of regenerable paths in NON-ACTIVE worktrees, with sizes.
import fs from 'node:fs'; import path from 'node:path';
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile);
const [scanFile, richFile, outFile] = process.argv.slice(2);
const scan = JSON.parse(fs.readFileSync(scanFile, 'utf8')), rich = JSON.parse(fs.readFileSync(richFile, 'utf8'));
const verdict = new Map(rich.worktrees.map((r) => [r.path, r.verdict]));
const kind = (p) => /\.terraform\/?$/.test(p) ? '.terraform' : /(^|\/)node_modules\/?$/.test(p) ? 'node_modules' : /(^|\/)coverage\/?$/.test(p) ? 'coverage' : /^log\/|\.log(\.\d+)?$/.test(p) ? 'logi' : /^tmp\/cache\//.test(p) ? 'tmp/cache' : 'inne (dist, .astro, cache)';
const du = async (p) => { try { return Number((await run('du', ['-sk', p])).stdout.split('\t')[0]) || 0; } catch (e) { return Number(String(e.stdout || '').split('\t')[0]) || 0; } };
const jobs = [];
for (const w of scan.worktrees) {
  const v = verdict.get(w.path);
  if (!v || v === 'aktywne' || v === 'brak') continue;
  for (const rel of w.regenList || []) jobs.push({ wt: w.path, rel, kind: kind(rel) });
}
const out = []; let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (i < jobs.length) { const j = jobs[i++]; const abs = path.join(j.wt, j.rel); const st = fs.lstatSync(abs, { throwIfNoEntry: false }); if (!st) continue; j.symlink = st.isSymbolicLink(); j.kb = await du(abs); if (j.kind === '.terraform') j.providersKb = await du(path.join(abs, 'providers')); out.push(j); } }));
fs.writeFileSync(outFile, JSON.stringify(out));
const by = {}; for (const j of out) { (by[j.kind] ||= { n: 0, kb: 0 }); by[j.kind].n++; by[j.kind].kb += j.kb; }
const gb = (k) => (k / 1048576).toFixed(1);
console.log(`${rich.label}: ${new Set(out.map((j) => j.wt)).size} nieaktywnych worktree, ${out.length} pozycji, ${gb(out.reduce((a, j) => a + j.kb, 0))} GB`);
for (const [k, v] of Object.entries(by).sort((a, b) => b[1].kb - a[1].kb)) console.log(`  ${k.padEnd(28)} ${String(v.n).padStart(5)} szt. ${gb(v.kb).padStart(6)} GB`);
console.log(`  w tym same .terraform/providers: ${gb(out.reduce((a, j) => a + (j.providersKb || 0), 0))} GB | dowiazania symboliczne: ${out.filter((j) => j.symlink).length}`);
