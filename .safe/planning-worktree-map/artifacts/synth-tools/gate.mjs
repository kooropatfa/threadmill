// Sanity gate (SKILL.md "For planners", points 1-7) + lint against the REAL bootstrap parser.
// parseDoc/flowList are lifted verbatim from bootstrap-agents.mjs (not imported: importing would
// run the bin, which writes agent files). Usage: node gate.mjs <bootstrap-agents.mjs> <milestones-dir>
import fs from "node:fs";
import path from "node:path";

const [bootstrap, dir] = process.argv.slice(2);
const src = fs.readFileSync(bootstrap, "utf8");
const a = src.indexOf("function flowList(");
const b = src.indexOf("let count = 0;");
if (a < 0 || b < 0) throw new Error("could not find parser in bootstrap-agents.mjs");
const { parseDoc } = new Function(src.slice(a, b) + "\nreturn { parseDoc, flowList };")();

const fails = [];
const ms = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md")).sort()) {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  let r;
  try { r = parseDoc(text); } catch (e) { fails.push(`${f}: parser refused: ${e.message}`); continue; }
  const { fm, scope } = r;
  // flat frontmatter: every line is `key: value` or a `  - item` under a list key
  const block = text.match(/^---\n([\s\S]*?)\n---/)[1];
  for (const line of block.split("\n"))
    if (!/^[A-Za-z_]\w*:/.test(line) && !/^\s+-\s+/.test(line)) fails.push(`${f}: non-flat frontmatter line: ${line.slice(0, 60)}`);
  if (`${fm.id}-${fm.slug}.md` !== f) fails.push(`${f}: file name is not <id>-<slug>.md`);
  const words = scope.split(/\s+/).filter(Boolean).length;
  if (!scope) fails.push(`${f}: empty scope`);
  if (words > 80) fails.push(`${f}: scope ${words} words > 80`);
  if (!Array.isArray(fm.out_of_scope) || fm.out_of_scope.length < 3) fails.push(`${f}: out_of_scope < 3`);
  if (typeof fm.done_when !== "string" || !fm.done_when) fails.push(`${f}: done_when missing or not a scalar`);
  else {
    if (!/worktree-map\.mjs --selftest|generate-aliases\.mjs/.test(fm.done_when)) fails.push(`${f}: done_when names no gate`);
    // one sentence: no sentence-ending period followed by a capital outside backticks
    const bare = fm.done_when.replace(/`[^`]*`/g, "X");
    if (/[.!?]\s+[A-Z]/.test(bare.slice(0, -1))) fails.push(`${f}: done_when looks like more than one sentence`);
  }
  ms.push({ f, id: fm.id, slug: fm.slug, owns: fm.owns || [], deps: fm.depends_on || [],
            coord: (fm.expected_coordination || []).join("\n"), words, oos: (fm.out_of_scope || []).length });
}

// 1. unique id/slug
const ids = new Map(); const slugs = new Map();
for (const m of ms) {
  if (ids.has(m.id)) fails.push(`duplicate id ${m.id}`); ids.set(m.id, m);
  if (slugs.has(m.slug)) fails.push(`duplicate slug ${m.slug}`); slugs.set(m.slug, m);
}
// 2. owns disjoint: two globs overlap when one could match a path the other matches.
const toRe = (g) => new RegExp("^" + g.split("/").map((s) => s === "**" ? "(?:.*)" :
  s.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")).join("/").replace(/\/\(\?:\.\*\)/g, "(?:/.*)?") + "$");
const probe = (g) => [g.replace(/\/\*\*$/, "/x/y.mjs").replace(/\*\*/g, "x").replace(/\*/g, "x"),
                      g.replace(/\/\*\*$/, "/z.mjs").replace(/\*\*/g, "x").replace(/\*/g, "x"),
                      g.replace(/\/\*\*$/, "").replace(/\*/g, "x")];
const owners = [];
for (const m of ms) for (const g of m.owns) owners.push({ id: m.id, g });
for (let i = 0; i < owners.length; i++) for (let j = i + 1; j < owners.length; j++) {
  const A = owners[i], B = owners[j];
  if (A.id === B.id) continue;
  const hit = probe(A.g).some((p) => toRe(B.g).test(p)) || probe(B.g).some((p) => toRe(A.g).test(p)) || A.g === B.g;
  if (hit) fails.push(`owns overlap: ${A.id} ${A.g}  <->  ${B.id} ${B.g}`);
}
// dangling deps
for (const m of ms) for (const d of m.deps) if (!ids.has(d)) fails.push(`${m.id}: depends on unknown ${d}`);
// 3. acyclic + waves (topological layers)
const wave = new Map(); const visiting = new Set();
const layer = (id) => {
  if (wave.has(id)) return wave.get(id);
  if (visiting.has(id)) { fails.push(`cycle through ${id}`); return 0; }
  visiting.add(id);
  const m = ids.get(id);
  const w = 1 + Math.max(0, ...m.deps.filter((d) => ids.has(d)).map(layer));
  visiting.delete(id); wave.set(id, w); return w;
};
ms.forEach((m) => layer(m.id));
// 4. a wave-1 milestone
if (!ms.some((m) => m.deps.length === 0)) fails.push("no milestone with depends_on: []");
// 7. each dep mentioned in expected_coordination
for (const m of ms) for (const d of m.deps)
  if (!new RegExp(`\\b${d}\\b`).test(m.coord)) fails.push(`${m.id}: expected_coordination does not mention ${d}`);

const byWave = {};
for (const m of ms) (byWave[wave.get(m.id)] ||= []).push(m.id);
console.log("waves:", JSON.stringify(byWave));
console.log("scope words:", ms.map((m) => `${m.id}=${m.words}`).join(" "));
console.log("out_of_scope:", ms.map((m) => `${m.id}=${m.oos}`).join(" "));
console.log("owns:"); for (const m of ms) console.log(`  ${m.id}: ${m.owns.join(", ")}`);
if (fails.length) { console.log("FAIL\n  " + fails.join("\n  ")); process.exit(1); }
console.log(`PASS - ${ms.length} milestones, sanity gate points 1-7 and parser lint clean`);
