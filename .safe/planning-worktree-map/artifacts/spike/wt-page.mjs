#!/usr/bin/env node
// THROWAWAY prototype - one self-contained HTML page from the enriched scans.
// usage: wt-page.mjs <out.html> <rich1.json> [<rich2.json> ...]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const [out, ...inputs] = process.argv.slice(2);
const repos = inputs.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const df = execFileSync('df', ['-k', '/System/Volumes/Data'], { encoding: 'utf8' }).trim().split('\n').pop().split(/\s+/);
const data = {
  made: new Date().toISOString(),
  disk: { totalKb: Number(df[1]), freeKb: Number(df[3]) },
  rows: repos.flatMap((r) => r.worktrees.map((w) => ({ ...w, repo: r.label }))),
};

const html = `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mapa worktree</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..800&display=swap" rel="stylesheet">
<style>
:root {
  --paper: #f2f4f1; --card: #fbfcfa; --ink: #17212b; --soft: #5b6873; --line: #d3d9d4;
  --ratuj: #c2410c; --archiwum: #6d4fd6; --parkuj: #0f766e; --scalone: #4d6b12; --aktywne: #64748b;
  --hatch: #0f766e; --free: #ffffff;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #11161b; --card: #182028; --ink: #e7ecf0; --soft: #95a3af; --line: #2c3742;
    --ratuj: #fb8a4c; --archiwum: #a995f5; --parkuj: #3cc4b6; --scalone: #a3c95a; --aktywne: #8a99a8;
    --hatch: #3cc4b6; --free: #11161b;
  }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 15px/1.45 Archivo, system-ui, sans-serif; font-stretch: 94%; padding-bottom: 96px; }
.wrap { max-width: 1240px; margin: 0 auto; padding: 0 20px; }
h1 { font-stretch: 125%; font-weight: 800; font-size: clamp(2rem, 5vw, 3.5rem); line-height: 1; letter-spacing: -0.02em; margin: 36px 0 10px; }
.lede { max-width: 68ch; color: var(--soft); margin: 0 0 22px; font-size: 16px; }
.lede b { color: var(--ink); font-weight: 650; }

.disk { display: flex; height: 58px; border: 1.5px solid var(--ink); background: var(--free); }
.seg { position: relative; display: flex; min-width: 2px; overflow: hidden; border-right: 1.5px solid var(--paper); }
.seg:last-child { border-right: 0; }
.seg .keep { background: var(--ink); flex: 1 1 auto; }
.seg.other .keep { background: var(--soft); }
.seg.free .keep { background: transparent; }
.seg .gone { flex: 0 0 auto; background: repeating-linear-gradient(135deg, var(--hatch) 0 5px, transparent 5px 10px); }
.seg span { position: absolute; left: 8px; top: 6px; font-size: 12.5px; font-weight: 600; color: var(--paper); white-space: nowrap; pointer-events: none; }
.seg.free span { color: var(--ink); }
.legend { display: flex; flex-wrap: wrap; gap: 4px 26px; margin: 10px 0 0; padding: 0; list-style: none; color: var(--soft); font-size: 14px; }
.legend b { color: var(--ink); font-variant-numeric: tabular-nums; }

.bar { position: sticky; top: 0; z-index: 5; background: var(--paper); border-bottom: 1px solid var(--line); margin-top: 26px; }
.bar .wrap { display: flex; flex-wrap: wrap; gap: 8px 10px; align-items: center; padding-top: 10px; padding-bottom: 10px; }
button, select, input { font: inherit; color: inherit; }
.chip { border: 1px solid var(--line); background: transparent; border-radius: 999px; padding: 5px 12px; cursor: pointer; display: inline-flex; gap: 7px; align-items: center; }
.chip i { width: 9px; height: 9px; border-radius: 50%; background: var(--c, var(--soft)); display: inline-block; }
.chip small { color: var(--soft); font-variant-numeric: tabular-nums; }
.chip[aria-pressed="true"] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.chip[aria-pressed="true"] small { color: inherit; opacity: .75; }
select, input[type="search"] { border: 1px solid var(--line); background: var(--card); border-radius: 8px; padding: 6px 10px; }
input[type="search"] { flex: 1 1 180px; min-width: 150px; }
:focus-visible { outline: 2px solid var(--parkuj); outline-offset: 2px; }

.grp { margin: 30px 0 0; }
.grp > header { display: grid; grid-template-columns: 1fr auto; gap: 2px 16px; align-items: baseline; border-bottom: 1.5px solid var(--ink); padding-bottom: 6px; }
.grp h2 { margin: 0; font-size: 19px; font-weight: 700; font-stretch: 110%; }
.grp .sum { font-variant-numeric: tabular-nums; color: var(--soft); white-space: nowrap; }
.grp .ask { grid-column: 1 / -1; margin: 0; color: var(--soft); font-size: 14px; max-width: 110ch; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

.row { display: grid; grid-template-columns: 26px minmax(0, 1fr) 176px 56px 112px; gap: 0 14px; align-items: start; padding: 9px 0; border-bottom: 1px solid var(--line); }
.row .pick { padding-top: 3px; }
.row .pick input { width: 17px; height: 17px; accent-color: var(--parkuj); }
.row .what { min-width: 0; cursor: pointer; background: none; border: 0; padding: 0; text-align: left; display: block; width: 100%; }
.row .name { font-weight: 650; overflow-wrap: anywhere; }
.row .name em { font-style: normal; font-weight: 400; color: var(--soft); }
.row .about { color: var(--soft); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tag { display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 600; color: var(--c); }
.tag i { width: 9px; height: 9px; border-radius: 50%; background: var(--c); flex: none; }
.row .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.row .num small { display: block; color: var(--soft); font-size: 12px; white-space: normal; line-height: 1.25; }
.row select { padding: 3px 6px; font-size: 13px; margin-top: 4px; max-width: 100%; }
.v-ratuj { --c: var(--ratuj); } .v-archiwum { --c: var(--archiwum); } .v-parkuj { --c: var(--parkuj); } .v-scalone { --c: var(--scalone); } .v-aktywne, .v-brak { --c: var(--aktywne); }

.more { grid-column: 2 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px 28px; background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin: 10px 0 4px; }
.more h3 { margin: 0 0 4px; font-size: 13.5px; font-weight: 700; color: var(--soft); }
.more ul { margin: 0; padding-left: 18px; }
.more li { overflow-wrap: anywhere; }
.more p { margin: 0 0 4px; overflow-wrap: anywhere; }
code { font: 12.5px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; background: var(--paper); border: 1px solid var(--line); border-radius: 5px; padding: 1px 5px; overflow-wrap: anywhere; }
.copy { border: 1px solid var(--line); background: var(--paper); border-radius: 7px; padding: 3px 9px; font-size: 13px; cursor: pointer; margin: 4px 6px 0 0; }

.tray { position: fixed; left: 0; right: 0; bottom: 0; background: var(--ink); color: var(--paper); z-index: 6; }
.tray .wrap { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; padding-top: 11px; padding-bottom: 11px; }
.tray .tot { font-size: 17px; font-weight: 650; margin-right: auto; font-variant-numeric: tabular-nums; }
.tray button { border: 1px solid color-mix(in srgb, var(--paper) 45%, transparent); background: transparent; color: var(--paper); border-radius: 8px; padding: 7px 13px; cursor: pointer; }
.tray button.main { background: var(--paper); color: var(--ink); font-weight: 700; border-color: var(--paper); }
dialog { border: 1.5px solid var(--ink); border-radius: 12px; background: var(--card); color: var(--ink); width: min(760px, 92vw); padding: 18px; }
dialog textarea { width: 100%; height: 320px; font: 13px/1.45 ui-monospace, Menlo, monospace; background: var(--paper); color: var(--ink); border: 1px solid var(--line); border-radius: 8px; padding: 10px; }
.empty { padding: 40px 0; color: var(--soft); }
.note { color: var(--soft); font-size: 13.5px; margin: 34px 0 0; max-width: 90ch; }
@media (max-width: 760px) {
  .row { grid-template-columns: 26px minmax(0, 1fr) auto; }
  .row .state { grid-column: 2 / -1; grid-row: 2; margin-top: 4px; }
  .row .idle { display: none; }
  .more { grid-column: 1 / -1; }
}
</style>
</head>
<body>
<div class="wrap">
  <h1>Mapa worktree</h1>
  <p class="lede" id="lede"></p>
  <div class="disk" id="disk" role="img" aria-label="Zajętość dysku"></div>
  <ul class="legend" id="legend"></ul>
</div>
<div class="bar"><div class="wrap" id="bar"></div></div>
<main class="wrap" id="list"></main>
<div class="wrap"><p class="note">Zaparkowanie usuwa sam katalog. Gałąź i commity zostają w repo, więc katalog da się odtworzyć jednym poleceniem. Odchudzenie kasuje tylko to, co narzędzia odbudują same: node_modules, .terraform, buildy, logi, cache. Ta strona niczego nie usuwa, tylko składa plan do skopiowania. Rozmiary pochodzą z du, więc przy klonowanych node_modules realny zysk bywa mniejszy.</p></div>
<div class="tray"><div class="wrap">
  <span class="tot" id="tot"></span>
  <button id="pickRec">Zaznacz widoczne: zalecana akcja</button>
  <button id="pickSlim">Zaznacz widoczne: tylko odchudź</button>
  <button id="clear">Wyczyść</button>
  <button class="main" id="copyPlan">Kopiuj plan sprzątania</button>
</div></div>
<dialog id="dlg"><p id="dlgMsg"></p><textarea id="dlgTxt" readonly></textarea><p><button class="copy" id="dlgClose">Zamknij</button></p></dialog>
<script id="data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>
const D = JSON.parse(document.getElementById('data').textContent);
const GB = (kb) => (kb / 1048576).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// A session that opens with /clear says nothing about what it was for.
const told = (s) => (s && !new RegExp('^[/](clear|compact)( |$)').test(s) ? s : '');
const VERDICT = { ratuj: 'Zmiany bez commita', archiwum: 'Pliki poza gitem', parkuj: 'Do zaparkowania', scalone: 'Już scalone', aktywne: 'W użyciu', brak: 'Katalog zniknął' };
const ACTION = { ratuj: 'Migawka zmian, potem zaparkuj', archiwum: 'Zaparkuj, pliki spoza gita do archiwum', parkuj: 'Zaparkuj, gałąź zostaje', scalone: 'Usuń katalog, praca jest już scalona', slim: 'Tylko odchudź' };
const ORDER = ['ratuj', 'archiwum', 'parkuj', 'scalone', 'aktywne'];
const S = { repo: 'all', verdicts: new Set(), minIdle: 0, records: false, q: '', sort: 'size', sel: new Map(), open: new Set() };
const rows = D.rows;
rows.forEach((r, i) => { r.id = i; r.aboutText = about(r); r.group = groupOf(r); });

function about(r) {
  if (r.plan && r.plan.title) return 'Zapis biegu: ' + r.plan.title;
  if (r.pr) return r.pr.title;
  if (r.ownPrompt) return 'Sesja: ' + r.ownPrompt;
  if (r.prov && r.prov.paradevName) return 'Sesja: ' + r.prov.paradevName;
  return (r.subjects && r.subjects[0]) || r.lastSubject || '';
}
function groupOf(r) {
  const p = r.prov || {};
  if (p.parent) return { key: r.repo + '|p|' + p.parent, title: 'Zlecił: ' + p.parent, ask: told(p.parentPrompt) };
  if (p.how && p.how.indexOf('Paradev') >= 0) return { key: r.repo + '|paradev', title: 'Sesje otwarte przez Ciebie w Paradev', ask: 'Każdy wiersz to osobna sesja. Opis pod nazwą to pierwsze polecenie tej sesji.' };
  if (r.isMain) return { key: r.repo + '|main', title: 'Główny katalog repo', ask: '' };
  if (r.isRecord) return { key: r.repo + '|rec', title: 'Rekordy safe, zleceniodawca nieznany', ask: 'Zapis planowania biegów. Transkrypt z dnia założenia już nie istnieje, więc nie da się wskazać sesji, która je założyła.' };
  return { key: r.repo + '|unk', title: 'Zleceniodawca nieznany', ask: 'Transkrypt z dnia założenia już nie istnieje.' };
}
const reclaim = (r, a) => (a === 'slim' ? r.regenKb : r.kb);
function visible() {
  const q = S.q.trim().toLowerCase();
  return rows.filter((r) => (S.repo === 'all' || r.repo === S.repo)
    && (!S.verdicts.size || S.verdicts.has(r.verdict))
    && (r.idleDays ?? 0) >= S.minIdle
    && (!S.records || r.isRecord)
    && (!q || (r.name + ' ' + (r.branch || '') + ' ' + r.aboutText + ' ' + ((r.prov && r.prov.parent) || '')).toLowerCase().includes(q)));
}

function drawDisk() {
  const d = D.disk, repos = [...new Set(rows.map((r) => r.repo))];
  const per = repos.map((n) => ({ n, kb: rows.filter((r) => r.repo === n).reduce((a, r) => a + r.kb, 0), gone: [...S.sel].filter(([id]) => rows[id].repo === n).reduce((a, [id, act]) => a + reclaim(rows[id], act), 0) }));
  per.sort((a, b) => b.kb - a.kb);
  const wt = per.reduce((a, p) => a + p.kb, 0), other = Math.max(0, d.totalKb - d.freeKb - wt), gone = per.reduce((a, p) => a + p.gone, 0);
  const pct = (kb) => (100 * kb / d.totalKb).toFixed(3) + '%';
  document.getElementById('disk').innerHTML = per.map((p) =>
    '<div class="seg" style="width:' + pct(p.kb) + '" title="' + esc(p.n) + ': ' + GB(p.kb) + ' GB"><div class="keep"></div><div class="gone" style="width:' + (100 * p.gone / p.kb).toFixed(2) + '%"></div><span>' + esc(p.n) + '</span></div>').join('')
    + '<div class="seg other" style="width:' + pct(other) + '"><div class="keep"></div><span>reszta dysku</span></div>'
    + '<div class="seg free" style="width:' + pct(d.freeKb) + '"><div class="keep"></div></div>';
  document.getElementById('legend').innerHTML = per.map((p) => '<li>worktree ' + esc(p.n) + ' <b>' + GB(p.kb) + ' GB</b></li>').join('')
    + '<li>reszta dysku <b>' + GB(other) + ' GB</b></li><li>wolne teraz <b>' + GB(d.freeKb) + ' GB</b></li>'
    + '<li>zaznaczone do odzyskania <b>' + GB(gone) + ' GB</b></li><li>wolne po sprzątaniu <b>' + GB(d.freeKb + gone) + ' GB</b></li>';
  document.getElementById('tot').textContent = S.sel.size ? 'Zaznaczone: ' + S.sel.size + ' katalogów, ' + GB(gone) + ' GB' : 'Nic nie zaznaczono';
}

function drawBar() {
  const base = rows.filter((r) => S.repo === 'all' || r.repo === S.repo);
  const repos = ['all', ...new Set(rows.map((r) => r.repo))];
  let h = repos.map((n) => '<button class="chip" data-repo="' + esc(n) + '" aria-pressed="' + (S.repo === n) + '">' + (n === 'all' ? 'Wszystkie repo' : esc(n)) + '</button>').join('');
  h += ORDER.map((v) => { const x = base.filter((r) => r.verdict === v); return '<button class="chip v-' + v + '" data-v="' + v + '" aria-pressed="' + S.verdicts.has(v) + '"><i></i>' + VERDICT[v] + ' <small>' + x.length + ', ' + GB(x.reduce((a, r) => a + r.kb, 0)) + ' GB</small></button>'; }).join('');
  h += '<button class="chip" data-rec aria-pressed="' + S.records + '">Tylko rekordy safe</button>';
  h += '<select id="idle" aria-label="Bez ruchu">' + [[0, 'Każdy wiek'], [7, 'Bez ruchu ponad 7 dni'], [14, 'Bez ruchu ponad 14 dni'], [30, 'Bez ruchu ponad 30 dni'], [60, 'Bez ruchu ponad 60 dni']].map(([n, t]) => '<option value="' + n + '"' + (S.minIdle === n ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
  h += '<select id="sort" aria-label="Kolejność"><option value="size"' + (S.sort === 'size' ? ' selected' : '') + '>Największe najpierw</option><option value="idle"' + (S.sort === 'idle' ? ' selected' : '') + '>Najdłużej nieruszane najpierw</option></select>';
  h += '<input type="search" id="q" placeholder="Szukaj po nazwie, gałęzi, opisie" value="' + esc(S.q) + '">';
  document.getElementById('bar').innerHTML = h;
}

function details(r) {
  const p = r.prov || {}, li = (a) => a.map((x) => '<li>' + esc(x) + '</li>').join('');
  let a = '<div><h3>O czym to jest</h3>';
  if (r.plan) a += '<p>' + esc(r.plan.title || 'Zapis biegu') + '</p>' + (r.plan.next ? '<p>Następny krok w planie: ' + esc(r.plan.next) + '</p>' : '');
  if (r.pr) a += '<p>PR #' + r.pr.n + ' (' + ({ MERGED: 'scalony', OPEN: 'otwarty', CLOSED: 'zamknięty bez scalenia' }[r.pr.state]) + '): ' + esc(r.pr.title) + '</p>';
  if (r.ownPrompt) a += '<p>Pierwsze polecenie sesji: ' + esc(r.ownPrompt) + '</p>';
  if (r.subjects && r.subjects.length) a += '<h3>Ostatnie commity</h3><ul>' + li(r.subjects) + '</ul>';
  if (r.shortstat) a += '<p>' + esc(r.shortstat) + '</p>';
  if (r.dirs && r.dirs.length) a += '<p>Głównie w: ' + esc(r.dirs.map((d) => d.replace(/^[0-9.]+% /, '')).join(', ')) + '</p>';
  a += '</div><div><h3>Stan i ryzyko</h3><ul>' + li(r.why && r.why.length ? r.why : ['nic do zabezpieczenia']) + '</ul>';
  if (r.dirtyList && r.dirtyList.length) a += '<h3>Pliki bez commita</h3><ul>' + li(r.dirtyList) + '</ul>';
  if (r.ignoredKeptList && r.ignoredKeptList.length) a += '<h3>Poza gitem, nie do odbudowania</h3><ul>' + li(r.ignoredKeptList) + '</ul>';
  a += '</div><div><h3>Skąd się wziął</h3><p>Założony ' + esc(p.born || 'nie wiadomo kiedy') + '. ' + esc(p.how ? p.how[0].toUpperCase() + p.how.slice(1) + '.' : '') + '</p>';
  if (p.parent) a += '<p>Sesja ' + esc(p.session) + ' w ' + esc(p.parent) + (p.agent ? ', podagent ' + esc(p.agent) : '') + '</p>' + (told(p.parentPrompt) ? '<p>Tamta sesja zaczęła się od: ' + esc(p.parentPrompt) + '</p>' : '');
  a += '<p><code>' + esc(r.path) + '</code></p><p>Gałąź: <code>' + esc(r.branch || 'odłączony HEAD ' + r.head) + '</code></p>';
  a += '<button class="copy" data-copy="' + esc(r.path) + '">Kopiuj ścieżkę</button><button class="copy" data-copy="' + esc('Wejdź do worktree ' + r.path + ' (gałąź ' + (r.branch || r.head) + ') i powiedz mi w pięciu zdaniach: co tam zostało zrobione, co jest niedokończone i czy warto to dokończyć, scalić czy wyrzucić. Niczego nie zmieniaj.') + '">Kopiuj pytanie „co tam jest?”</button></div>';
  return '<div class="more">' + a + '</div>';
}

function drawList() {
  const vis = visible(), groups = new Map();
  for (const r of vis) { if (!groups.has(r.group.key)) groups.set(r.group.key, { g: r.group, repo: r.repo, items: [] }); groups.get(r.group.key).items.push(r); }
  const cmp = S.sort === 'size' ? (a, b) => b.kb - a.kb : (a, b) => (b.idleDays ?? 0) - (a.idleDays ?? 0);
  const gs = [...groups.values()].map((g) => ({ ...g, kb: g.items.reduce((a, r) => a + r.kb, 0), idle: Math.max(...g.items.map((r) => r.idleDays ?? 0)) }))
    .sort((a, b) => (S.sort === 'size' ? b.kb - a.kb : b.idle - a.idle));
  document.getElementById('list').innerHTML = gs.length ? gs.map((g) => '<section class="grp"><header><h2>' + esc(g.g.title) + (S.repo === 'all' ? ' <span style="font-weight:400;color:var(--soft)">' + esc(g.repo) + '</span>' : '') + '</h2><span class="sum">' + g.items.length + ' szt., ' + GB(g.kb) + ' GB</span>' + (g.g.ask ? '<p class="ask">' + esc(g.g.ask) + '</p>' : '') + '</header>'
    + g.items.sort(cmp).map((r) => {
      const act = S.sel.get(r.id), can = r.verdict !== 'aktywne' && r.verdict !== 'brak';
      return '<div class="row v-' + r.verdict + '"><div class="pick">' + (can ? '<input type="checkbox" data-id="' + r.id + '"' + (act ? ' checked' : '') + ' aria-label="Zaznacz ' + esc(r.name) + '">' : '') + '</div>'
        + '<button class="what" data-open="' + r.id + '" aria-expanded="' + S.open.has(r.id) + '"><span class="name">' + esc(r.name) + ' <em>' + esc(r.branch && r.branch !== r.name ? r.branch : '') + '</em></span><span class="about">' + esc(r.aboutText) + '</span></button>'
        + '<div class="state"><span class="tag"><i></i>' + VERDICT[r.verdict] + '</span>' + (act ? '<br><select data-act="' + r.id + '" aria-label="Akcja"><option value="park"' + (act === 'park' ? ' selected' : '') + '>' + ACTION[r.verdict] + '</option><option value="slim"' + (act === 'slim' ? ' selected' : '') + '>' + ACTION.slim + ' (' + GB(r.regenKb) + ' GB)</option></select>' : '') + '</div>'
        + '<div class="num idle">' + (r.idleDays ?? '?') + ' d</div><div class="num">' + GB(r.kb) + ' GB' + (r.regenKb > 52428 ? '<small>w tym ' + GB(r.regenKb) + ' do odbudowania</small>' : '') + '</div>'
        + (S.open.has(r.id) ? details(r) : '') + '</div>';
    }).join('') + '</section>').join('') : '<p class="empty">Żaden worktree nie pasuje do tych filtrów. Zdejmij filtr albo wyczyść wyszukiwanie.</p>';
}
function draw(all) { if (all) drawBar(); drawList(); drawDisk(); }

function planText() {
  const lines = ['Plan sprzątania z mapy worktree (' + D.made.slice(0, 10) + ')'];
  let total = 0;
  for (const repo of new Set(rows.map((r) => r.repo))) {
    const mine = [...S.sel].filter(([id]) => rows[id].repo === repo);
    if (!mine.length) continue;
    lines.push('', repo);
    const by = new Map();
    for (const [id, act] of mine) { const r = rows[id], k = act === 'slim' ? ACTION.slim : ACTION[r.verdict]; if (!by.has(k)) by.set(k, []); by.get(k).push(r); total += reclaim(r, act); }
    for (const [k, list] of by) lines.push('  ' + k + ' (' + list.length + '):', ...list.map((r) => '    ' + r.path));
  }
  lines.push('', 'Razem: ' + S.sel.size + ' katalogów, ' + GB(total) + ' GB');
  return lines.join('\\n');
}
async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); document.getElementById('dlgMsg').textContent = okMsg; }
  catch (e) { document.getElementById('dlgMsg').textContent = 'Przeglądarka nie pozwoliła skopiować. Zaznacz tekst poniżej i skopiuj ręcznie.'; }
  document.getElementById('dlgTxt').value = text; document.getElementById('dlg').showModal();
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.repo) { S.repo = t.dataset.repo; draw(true); }
  else if (t.dataset.v) { S.verdicts.has(t.dataset.v) ? S.verdicts.delete(t.dataset.v) : S.verdicts.add(t.dataset.v); draw(true); }
  else if ('rec' in t.dataset) { S.records = !S.records; draw(true); }
  else if (t.dataset.open) { const id = +t.dataset.open; S.open.has(id) ? S.open.delete(id) : S.open.add(id); drawList(); }
  else if (t.dataset.copy) copy(t.dataset.copy, 'Skopiowano.');
  else if (t.id === 'pickRec' || t.id === 'pickSlim') { for (const r of visible()) { if (r.verdict === 'aktywne' || r.verdict === 'brak') continue; if (t.id === 'pickSlim' && r.regenKb < 1024) continue; S.sel.set(r.id, t.id === 'pickSlim' ? 'slim' : 'park'); } draw(); }
  else if (t.id === 'clear') { S.sel.clear(); draw(); }
  else if (t.id === 'copyPlan') { S.sel.size ? copy(planText(), 'Plan skopiowany. Wklej go do rozmowy z Claude.') : copy('Nic nie zaznaczono.', 'Najpierw zaznacz worktree na liście.'); }
  else if (t.id === 'dlgClose') document.getElementById('dlg').close();
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.id) { const id = +t.dataset.id; t.checked ? S.sel.set(id, 'park') : S.sel.delete(id); draw(); }
  else if (t.dataset.act) { S.sel.set(+t.dataset.act, t.value); draw(); }
  else if (t.id === 'idle') { S.minIdle = +t.value; draw(); }
  else if (t.id === 'sort') { S.sort = t.value; draw(); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'q') { S.q = e.target.value; drawList(); } });

const idle = rows.filter((r) => r.verdict !== 'aktywne');
document.getElementById('lede').innerHTML = 'Na dysku leży <b>' + rows.length + ' worktree</b> i zajmują <b>' + GB(rows.reduce((a, r) => a + r.kb, 0)) + ' GB</b>. '
  + '<b>' + idle.length + '</b> z nich nikt nie ruszał od ponad trzech dni. Kliknij nazwę, żeby zobaczyć, o czym jest i kto go założył. Zaznacz te, które mają zniknąć, i skopiuj plan.';
draw(true);
</script>
</body>
</html>
`;
fs.writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB, ${data.rows.length} rows)`);
