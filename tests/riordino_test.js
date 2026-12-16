// Prova del riordino dei materiali da ordinare: tieni premuto e trascina (tocco vero, come sul telefono)
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, x || ''); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(800);
  await p.click('#welcome [data-trade=idraulico]'); await p.click('[data-w=trial]'); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const n = Date.now();
    ['Tubo', 'Raccordi', 'Silicone', 'Valvola', 'Rubinetto', 'Teflon', 'Guarnizioni', 'Collari', 'Viti', 'Tasselli', 'Colla', 'Nastro'].forEach((x, i) => db.todo.push({ id: 't' + i, created: n + i, text: x, qty: '', unit: 'pz', jobId: '', notes: '', done: false }));
    S.tab = 'materiali'; S.matMode = 'todo'; save(); render();
  });
  await p.waitForTimeout(300);
  const order = () => p.evaluate(() => [...document.querySelectorAll('.item.todo:not(.done) .t')].map(e => e.textContent).join(','));
  ok('ordine iniziale = inserimento', (await order()).startsWith('Tubo,Raccordi,Silicone'));
  ok('suggerimento visibile', await p.locator('.reo-hint').isVisible());
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const box = async name => p.locator('.item.todo', { hasText: name }).first().boundingBox();
  const dragTo = async (from, to, hold = 600) => {
    const a = await box(from), c = await box(to);
    const x = a.x + a.width / 2, y = a.y + a.height / 2, ty = c.y + c.height / 2 + (c.y > a.y ? 8 : -8);
    await touch('touchStart', x, y); await p.waitForTimeout(hold);
    for (let i = 1; i <= 12; i++) { await touch('touchMove', x, y + (ty - y) * i / 12); await p.waitForTimeout(30); }
    await p.waitForTimeout(100); await touch('touchEnd'); await p.waitForTimeout(500);
  };
  await p.waitForTimeout(3500); // aspetta che sparisca l'avviso in basso
  await dragTo('Valvola', 'Tubo');
  ok('Valvola spostata in cima', (await order()).startsWith('Valvola,Tubo,Raccordi'), await order());
  ok('non si è aperta la scheda', !(await p.locator('.sheet-wrap').count()));
  await dragTo('Tubo', 'Rubinetto');
  ok('Tubo spostato giù dopo Rubinetto', (await order()).startsWith('Valvola,Raccordi,Silicone,Rubinetto,Tubo'), await order());
  // un tocco veloce che scorre NON sposta niente
  const before = await order();
  const a = await box('Teflon'); await touch('touchStart', a.x + 50, a.y + 20);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', a.x + 50, a.y + 20 - i * 25); await p.waitForTimeout(16); }
  await touch('touchEnd'); await p.waitForTimeout(800);
  ok('scorrere col dito non sposta', (await order()) === before);
  // l'ordine resta dopo il riavvio
  await p.reload(); await p.waitForTimeout(800);
  await p.evaluate(() => { S.tab = 'materiali'; S.matMode = 'todo'; render(); }); await p.waitForTimeout(300);
  ok('ordine salvato dopo riavvio', (await order()) === before, await order());
  // anche il tocco normale apre ancora la nota
  await p.locator('.item.todo .main', { hasText: 'Silicone' }).tap(); await p.waitForTimeout(400);
  ok('tocco breve apre la nota', await p.locator('.sheet-wrap').count() > 0);
  await p.screenshot({ path: require('os').tmpdir() + '/riordino.png' });
  ok('nessun errore JS', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`);
  await b.close();
})();
