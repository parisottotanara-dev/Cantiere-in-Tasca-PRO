// Vecchio indirizzo github.io -> nuovo web.app (v22). Avvia: python3 -m http.server 8805, poi node tests/indirizzo_test.js
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, ko = 0; const chk = (c, m) => { c ? ok++ : ko++; console.log(c ? 'OK ' : 'KO ', m); };
  const mk = async () => { const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    await ctx.route(/parisottotanara-dev\.github\.io/, async r => { const u = new URL(r.request().url()); const res = await fetch('http://localhost:8805' + u.pathname.replace('/Cantiere-in-Tasca-PRO','')); r.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'text/html' }, body: Buffer.from(await res.arrayBuffer()) }); });
    await ctx.route(/cantiere-in-tasca-pro\.web\.app/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>NUOVO</h1>' }));
    await ctx.route(/googleapis|gstatic|google\.com/, r => r.abort());
    return ctx; };
  // 1. visitatore nuovo con link d'invito -> va al nuovo indirizzo con l'invito
  let ctx = await mk(), p = await ctx.newPage();
  await p.goto('https://parisottotanara-dev.github.io/Cantiere-in-Tasca-PRO/#invito=abc.def'); await p.waitForTimeout(4000);
  chk(p.url().startsWith('https://cantiere-in-tasca-pro.web.app/#invito=abc.def'), 'nuovo visitatore mandato al nuovo indirizzo con invito: ' + p.url());
  await ctx.close();
  // 2. chi ha dati solo sul telefono -> resta, vede avviso con backup
  ctx = await mk(); p = await ctx.newPage();
  await ctx.addInitScript(() => { if (location.hostname.includes('github.io') && !localStorage.getItem('citpro.data.v1')) { const d = { jobs: [{ id: 'j1', title: 'Bagno Rossi', created: Date.now() }], materials: [], moves: [], quotes: [], settings: { trade: 'idraulico', trialStart: Date.now() } }; localStorage.setItem('citpro.data.v1', JSON.stringify(d)); } });
  await p.goto('https://parisottotanara-dev.github.io/Cantiere-in-Tasca-PRO/'); await p.waitForTimeout(4000);
  const t = await p.locator('#main').innerText().catch(() => '');
  chk(p.url().includes('github.io'), 'con dati resta sul vecchio indirizzo');
  chk(/nuovo indirizzo/.test(t) && /Salva backup adesso/.test(t), 'avviso con backup visibile');
  chk(await p.evaluate(() => JSON.parse(localStorage.getItem('citpro.data.v1')).jobs.length === 1), 'dati intatti');
  await p.click('#main a[href="https://cantiere-in-tasca-pro.web.app/"]'); await p.waitForTimeout(1500);
  chk(p.url().startsWith('https://cantiere-in-tasca-pro.web.app'), 'pulsante apre il nuovo indirizzo');
  await ctx.close();
  // 3. sul nuovo indirizzo (localhost) nessun avviso
  ctx = await b.newContext({ ...devices['iPhone 13'] }); p = await ctx.newPage(); await p.goto('http://localhost:8805/'); await p.waitForTimeout(3000);
  chk(p.url().startsWith('http://localhost'), 'altrove nessun reindirizzamento');
  console.log(`${ok} OK, ${ko} KO`); await b.close();
})();
