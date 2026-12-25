// Pagine legali: niente campi vuoti, collegamenti giusti. Uso: node tests/pagine_test.js http://localhost:8805/
const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2] || 'http://localhost:8805/'; let ok = 0, ko = 0;
  const t = (n, c) => { c ? ok++ : ko++; console.log((c ? 'OK  ' : 'KO  ') + n); };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const links = async () => p.$$eval('a', l => l.map(a => a.getAttribute('href')));
  await p.goto(base); await p.click('[data-trade]'); await p.waitForSelector('[data-w="trial"]');
  let l = await links(); t('benvenuto: collegamenti', l.includes('privacy.html') && l.includes('termini.html'));
  await p.click('a[href="termini.html"]'); await p.waitForSelector('.doc h1');
  t('termini: si aprono', /Termini e condizioni/.test(await p.textContent('h1')));
  t('termini: 17 punti e clausole da firmare', (await p.$$('h2')).length === 18);
  for (const f of ['termini.html', 'privacy.html']) {
    await p.goto(base + f); const x = await p.textContent('.doc');
    t(f + ': nessun campo vuoto', !/\[[^\]]+\]/.test(x));
    t(f + ': entra nello schermo', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    t(f + ': si scorre', await p.evaluate(() => { scrollTo(0, 500); return scrollY > 0; }));
  }
  await p.click('a[href="./"]'); await p.waitForSelector('#welcome'); t('torna all\'app', true);
  console.log(`${ok} OK, ${ko} KO`); await b.close(); process.exit(ko ? 1 : 0);
})();
