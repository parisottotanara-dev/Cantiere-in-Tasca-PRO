// Prova della schermata Inizio (i 6 blocchi): conteggi, dove portano, ruoli, tasto Indietro, app vuota.
// Uso: python3 -m http.server 8805   e poi   node tests/home_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(700);
  await p.click('#welcome [data-trade=idraulico]'); await p.click('[data-w=trial]'); await p.waitForTimeout(200);
  const tiles = () => p.evaluate(() => [...document.querySelectorAll('.hb button')].map(x => x.innerText.replace(/\s+/g, ' ')));
  const title = () => p.locator('#title').innerText();
  const home = () => p.click('.tab[data-id=home]');
  const open = async n => { await home(); await p.locator('.hb button', { has: p.locator('b', { hasText: n }) }).click(); await p.waitForTimeout(80); };

  ok('si apre su Inizio con 6 blocchi', (await tiles()).length === 6 && await title() === 'Cantiere in Tasca', await tiles());
  ok('app vuota: niente numeri strani', !/NaN|undefined|null|\b0\b/.test((await tiles()).join()), await tiles());
  ok('avviso della prova gratuita su Inizio', /Prova gratuita/.test(await p.locator('#main').innerText()));
  ok('consiglio di installazione su Inizio', /Aggiungi alla schermata Home/.test(await p.locator('#main').innerText()));
  await p.evaluate(() => {
    const d = today(), old = '2026-01-10', t = team();
    t.members.push({ id: 'amm', name: 'Giulia', role: 'amministrazione', active: true }, { id: 'capo', name: 'Marco', role: 'capocantiere', active: true }, { id: 'op1', name: 'Luca', role: 'operaio', active: true });
    db.jobs.push({ id: 'j1', title: 'Bagno', client: 'Rossi', date: d, time: '08:00', status: 'programmato', amount: 4800, boss: 'capo', crew: ['op1'], minutes: 0 },
      { id: 'j2', title: 'Caldaia', client: 'Bianchi', date: d, time: '14:00', status: 'programmato', amount: 900, crew: [], minutes: 0 },
      { id: 'j3', title: 'Scarico', client: 'Verdi', date: old, time: '', status: 'completato', amount: 300, paid: true, paidDate: old, crew: [], minutes: 60 },
      { id: 'j4', title: 'Annullato', client: 'Neri', date: d, time: '', status: 'annullato', amount: 999, crew: [], minutes: 0 });
    db.quotes.push({ id: 'q1', number: '2026/1', title: 'Bagno nuovo', client: 'Conti', status: 'inviato', date: d, lines: [] }, { id: 'q2', number: '2026/2', title: 'Bozza', client: 'Conti', status: 'bozza', date: d, lines: [] });
    db.bolle.push({ id: 'b1', number: 1, client: 'Rossi', date: d, jobId: 'j1', lines: [] }, { id: 'b2', number: 2, client: 'Bianchi', date: d, jobId: 'j2', lines: [] });
    db.todo.push({ id: 't1', text: 'Sifone', qty: 1, jobId: 'j2' }, { id: 't2', text: 'Tubo', qty: 1, jobId: 'j1' }, { id: 't3', text: 'Preso', done: true });
    save(); render();
  });
  const T = await tiles();
  ok('Agenda: 2 lavori oggi (gli annullati no)', /2 lavori oggi/.test(T[0]), T);
  ok('Lavori: 2 da fare', T[1] === 'Lavori 2 da fare', T);
  ok('Preventivi: 1 in attesa (le bozze no)', T[2] === 'Preventivi 1 in attesa', T);
  ok('Bolle: 2 da firmare', T[3] === 'Bolle 2 da firmare', T);
  ok('Contabilità: 5.700 € da avere', T[4] === 'Contabilità 5.700 € da avere', T);
  ok('Materiali: 2 da ordinare', T[5] === 'Materiali 2 da ordinare', T);
  await p.evaluate(() => { db.manut.push({ id: 'm1', client: 'Rossi', what: 'Caldaia', next: today(), every: 12, active: true }); save(); render(); });
  ok('Agenda: gli avvisi si vedono anche da Inizio', /\d avvis[oi]/.test((await tiles())[0]), await tiles());

  await open('Agenda'); ok('blocco Agenda', await title() === 'Agenda' && /Manutenzioni da fissare/.test(await p.locator('#main').innerText()));
  await open('Preventivi'); ok('blocco Preventivi', await title() === 'Preventivi' && /Bagno nuovo/.test(await p.locator('#main').innerText()));
  await p.click('[data-a=openQuote][data-id=q1]'); await p.click('#back'); ok('dal preventivo si torna ai preventivi', await title() === 'Preventivi');
  await p.click('#fab'); ok('+ in Preventivi: nuovo preventivo', /preventivo/i.test(await p.locator('.sheet-wrap .sheet-head').innerText())); await p.click('.sheet-wrap .sheet-head [data-x]');
  await open('Bolle'); ok('blocco Bolle', await title() === 'Bolle di lavoro' && /Rossi/.test(await p.locator('#main').innerText()));
  await p.click('.tab[data-id=lavori]'); ok('Lavori in basso apre sempre i lavori', await title() === 'Lavori' && /Caldaia/.test(await p.locator('#list').innerText()));
  await p.click('[data-a=lavMode][data-id=manut]'); ok('Manutenzioni raggiungibili', /Caldaia/.test(await p.locator('#list, #main').first().innerText()));
  await p.click('[data-a=lavMode][data-id=dico]'); ok('Dichiarazioni raggiungibili', await p.evaluate(() => S.lavMode === 'dico'));
  await open('Lavori'); ok('blocco Lavori', await title() === 'Lavori' && await p.evaluate(() => S.lavMode === 'lavori'));
  await open('Contabilità'); ok('blocco Contabilità', await title() === 'Contabilità'); await p.click('[data-a=moneyMode][data-id=fatt]'); ok('Fatture raggiungibili', await p.locator('#iq').count() === 1);
  await open('Materiali'); ok('blocco Materiali', await title() === 'Materiali');
  await home(); await p.click('.hb-r'); ok('Riepilogo: numeri e ore, senza squadra e impostazioni', await title() === 'Riepilogo' && await p.locator('[data-a=hoursOpen]').count() === 1 && await p.locator('#main [data-a=teamOpen], #main [data-a=trashOpen], #main [data-a=bizForm], #main [data-a=wipe]').count() === 0);
  ok('Riepilogo: in basso resta acceso Inizio', await p.locator('.tab.on').innerText() === 'Inizio');
  await home(); await p.click('#fab'); await p.waitForTimeout(150); ok('+ in Inizio: cosa vuoi creare', /Cosa vuoi creare/.test(await p.locator('.ask-wrap').innerText()));
  await p.evaluate(() => closeTopLayer());

  const as = async id => { await p.evaluate(id => A.teamAs(id), id); await p.waitForTimeout(80); return (await tiles()).join('|'); };
  let t = await as('op1');
  ok('operaio: solo Agenda, Lavori e Materiali, e solo i suoi', /Agenda 1 lavoro oggi\|Lavori 1 da fare\|Materiali 1 da ordinare$/.test(t) && !/€/.test(t), t);
  ok('operaio: niente Riepilogo, solo Account', await p.locator('.hb-r').count() === 0 && await p.locator('#acc').isVisible());
  ok('operaio: blocco non permesso bloccato anche forzando', await p.evaluate(() => { const o = window.toast; window.toast = () => {}; const r = [2, 3, 4].every(i => permGuard('homeOpen', i)) && !permGuard('homeOpen', 1); window.toast = o; return r; }));
  t = await as('capo'); ok('responsabile: bolle sue, niente preventivi e contabilità', /Bolle 1 da firmare/.test(t) && !/Preventivi|Contabilità/.test(t), t);
  t = await as('amm'); ok('amministrazione: tutti i blocchi', t.split('|').length === 6 && /5\.700/.test(t), t);
  await p.evaluate(() => A.teamAsBoss());
  await p.evaluate(() => { db.settings.trialStart = Date.now() - 20 * 864e5; save(); A.tab('home'); });
  await open('Preventivi'); ok('prova finita: i blocchi si aprono lo stesso (solo guardare)', await title() === 'Preventivi' && await p.locator('.ask-wrap').count() === 0);
  await home(); await p.reload(); await p.waitForTimeout(700); ok('riaprendo l\'app: di nuovo Inizio con i numeri', /5\.700/.test((await tiles()).join()), await tiles());
  for (const [n, d] of [['iPhone SE', 320], ['iPhone 13', 390], ['Pixel 7', 412]]) {
    await p.setViewportSize({ width: d, height: 620 });
    ok(n + ': niente esce dallo schermo', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.hb button')].every(x => x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight)));
  }
  await p.setViewportSize({ width: 390, height: 664 }); await p.screenshot({ path: require('os').tmpdir() + '/home.png' });
  ok('nessun errore', !errs.length, errs);
  await b.close(); console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('ERRORE', e.message); process.exit(1); });
