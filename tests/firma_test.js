// Firma col dito: girando il telefono (verticale -> orizzontale) il tratto deve restare sotto il dito (v21).
// Uso: node tests/firma_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8805/'; let ko = 0;
(async () => {
  const b = await chromium.launch(); const res = [];
  for (const mode of ['gira-dopo', 'gira-prima']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: mode === 'gira-prima' ? { width: 844, height: 390 } : { width: 390, height: 664 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(700);
    await p.click('#welcome [data-trade]'); await p.click('[data-w=trial]'); await p.waitForTimeout(300);
    await p.evaluate(() => { window._r = sigPad('Firma del cliente', true, 'Mario'); });
    await p.waitForTimeout(300);
    if (mode === 'gira-dopo') { await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(400); }
    const r = await p.evaluate(() => { const c = document.querySelector('.sig-area canvas').getBoundingClientRect(); return { x: c.x, y: c.y, w: c.width, h: c.height }; });
    // dito al centro: deve comparire inchiostro proprio sotto il dito
    const cx = r.x + r.w * 0.3, cy = r.y + r.h / 2;
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 40, cy, { steps: 8 }); await p.mouse.up();
    const ink = await p.evaluate(([fx, fy]) => { const c = document.querySelector('.sig-area canvas'); const R = c.getBoundingClientRect(); const sx = c.width / R.width, sy = c.height / R.height; const d = c.getContext('2d').getImageData(Math.round((fx - R.x) * sx) - 2, Math.round((fy - R.y) * sy) - 2, 5, 5).data; let a = 0; for (let i = 3; i < d.length; i += 4) a = Math.max(a, d[i]); return a; }, [cx + 20, cy]);
    
    // conferma: la firma salvata deve avere il tratto nella stessa posizione relativa (30% -> ~35% di 600)
    await p.click('.sig-wrap [data-ok]'); const v = await p.evaluate(() => window._r.then(x => x.v));
    const first = v.split('|')[1].split(' ')[0].split(',').map(Number); const W = +v.split(',')[0];
    if (ink <= 100 || Math.abs(first[0] / W * 100 - 30) > 2 || errs.length) ko++;
    console.log(mode, 'inchiostro sotto il dito:', ink > 100 ? 'SI' : 'NO', '| salvata x%', Math.round(first[0] / W * 100), '(atteso 30) errori', errs.length);
    await ctx.close();
  }
  await b.close(); console.log(`${2 - ko} OK, ${ko} KO`);
})();
