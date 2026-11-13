import { createRequire } from 'node:module';
const require = createRequire('/Users/m/projects/familyhub/package.json');
const { chromium } = require('playwright');
const [file, shot] = process.argv.slice(2);
const b = await chromium.launch();
const errs = [];
for (const [w, h, tag] of [[1440, 1000, 'desktop'], [390, 844, 'mobile']]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + file);
  await p.waitForSelector('.row');
  const m = await p.evaluate(() => ({ rows: document.querySelectorAll('.row').length, groups: document.querySelectorAll('.grp').length, overflowX: document.documentElement.scrollWidth - innerWidth, font: getComputedStyle(document.body).fontFamily.split(',')[0], legend: [...document.querySelectorAll('#legend li')].map((x) => x.textContent).join(' | ') }));
  if (tag === 'desktop') {
    await p.click('[data-v="scalone"]'); await p.click('#pickRec');
    m.afterPick = await p.evaluate(() => document.getElementById('tot').textContent);
    await p.click('[data-v="scalone"]'); await p.click('#clear');
    await p.click('[data-repo="familyhub"]'); await p.selectOption('#idle', '30'); await p.click('[data-rec]');
    m.oldRecords = await p.evaluate(() => document.querySelectorAll('.row').length);
    await p.click('.row .what'); m.detailOpen = await p.evaluate(() => !!document.querySelector('.more'));
  }
  await p.screenshot({ path: `${shot}-${tag}.png`, fullPage: false });
  console.log(tag, JSON.stringify(m));
  await p.close();
}
console.log('errors:', errs.length ? errs : 'none');
await b.close();
