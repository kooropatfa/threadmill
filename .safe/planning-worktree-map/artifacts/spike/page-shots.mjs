import { createRequire } from 'node:module';
const require = createRequire('/Users/m/projects/familyhub/package.json');
const { chromium } = require('playwright');
const [file, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
await p.goto('file://' + file); await p.waitForSelector('.row');
await p.screenshot({ path: `${out}/1-calosc.png` });
// who commissioned + what it is about: a run whose parent session is known
await p.fill('#q', 'kp2'); await p.waitForTimeout(150);
await p.click('.row .what');
await p.evaluate(() => document.querySelector('.bar').scrollIntoView());
await p.screenshot({ path: `${out}/2-kto-zlecil-i-o-czym.png` });
// old safe records, with a selection building the plan
await p.fill('#q', ''); await p.click('[data-repo="familyhub"]'); await p.click('[data-rec]'); await p.selectOption('#idle', '30');
await p.click('#pickRec'); await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/3-stare-rekordy-safe-zaznaczone.png` });
await p.close();
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await m.goto('file://' + file); await m.waitForSelector('.row');
await m.screenshot({ path: `${out}/4-telefon.png` });
await b.close(); console.log('shots written');
