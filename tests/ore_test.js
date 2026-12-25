// Ore del mese di ogni persona (ore.js). Non serve il simulatore: python3 -m http.server 8805, poi node tests/ore_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x === undefined ? '' : JSON.stringify(x))); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ ...devices['iPhone 13'], acceptDownloads: true, timezoneId: 'Europe/Rome' }), p = await c.newPage();
  await c.clock.install({ time: new Date('2026-12-16T18:00:00+01:00') });
  await c.addInitScript(() => { try { delete Navigator.prototype.canShare; } catch (e) {} });
  p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.click('#welcome [data-trade=idraulico]'); await p.click('#welcome [data-w=trial]'); await c.clock.runFor(1500);
  const main = async () => (await p.locator('#main').innerText()).replace(/\s+/g, ' ');
  await p.evaluate(() => {
    document.querySelectorAll('.ask-wrap').forEach(x => x.remove());
    team().members.push({ id: 'amm', name: 'Giulia', role: 'amministrazione', active: true }, { id: 'capo', name: 'Marco', role: 'capocantiere', active: true },
      { id: 'op1', name: 'Luca', role: 'operaio', active: true }, { id: 'op2', name: 'Paolo', role: 'operaio', active: true }, { id: 'ex', name: 'Ivan', role: 'operaio', active: false });
    const J = (id, x) => Object.assign({ id, title: 'Lavoro ' + id, address: 'Via ' + id, date: '2026-12-10', time: '', status: 'programmato', amount: 0, crew: ['op1', 'op2'], by: 'titolare', minutes: 0 }, x);
    db.jobs.push(
      J('nov', { title: 'Cantiere Verdi', multi: true, date: '2026-11-30', end: '2026-12-02', days: { '2026-11-30': { min: 0, hrs: { op1: 480 } }, '2026-12-01': { min: 60, hrs: { op1: 480, op2: 240 } }, '2026-12-02': { min: 0, hrs: { op1: 450, ex: 120 } } } }),
      J('uno', { title: 'Bagno Rossi', hrs: { op1: 60, op2: 120 } }),
      J('vecchio', { minutes: 90 }), J('altrui', { title: 'Lavoro segreto', crew: ['op2'], hrs: { op2: 30 } }), J('nuovo', { date: '2026-12-16' }), J('futuro', { date: '2027-01-08' }));
    save(); render(); A.tab('riepilogo');
  });

  // ---- pagina del titolare, dai pulsanti veri
  await p.click('[data-a=hoursOpen]'); let t = await main();
  ok('totale della squadra: 24 h 30... tutte le ore di dicembre', /Dicembre 2026/.test(t) && await p.evaluate(() => Math.round(sum(hoursRows('2026-12').map(r => r.min)))) === 480 + 240 + 60 + 450 + 120 + 60 + 120 + 90 + 30, t);
  ok('Luca: 8 + 7,5 + 1 = 16 h 30, 3 giorni, 2 lavori', /Luca 3 giorni · 2 lavori 16 h 30/.test(t), t);
  ok('Paolo: 4 + 2 + 0,5 = 6 h 30', /Paolo 2 giorni · 3 lavori 6 h 30/.test(t), t);
  ok('chi non ha segnato niente si vede a zero', /Marco Nessuna ora segnata 0 h/.test(t), t);
  ok('chi non è più attivo compare se ha lavorato', /Ivan 1 giorno · 1 lavoro 2 h/.test(t), t);
  ok('ore vecchie: "Senza nome", in fondo', /Senza nome 2 giorni · 2 lavori 2 h 30/.test(t) && t.indexOf('Senza nome 2') > t.indexOf('Marco Nessuna'), t);
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '/mese.png' });
  await p.click('[data-a=hoursWho][data-id=op1]'); t = await main();
  ok('dettaglio di Luca: giorno, cantiere, ore', /16 h 30/.test(t) && /1 dicembre · 8 h Cantiere Verdi/i.test(t) && /2 dicembre · 7 h 30/i.test(t) && /10 dicembre · 1 h Bagno Rossi/i.test(t) && !/Paolo/.test(t), t);
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '/persona.png' });
  await p.click('[data-a=hoursPrev]'); t = await main();
  ok('novembre: solo gli 8 h del 30', /Novembre 2026/.test(t) && /30 novembre · 8 h/i.test(t) && !/dicembre/i.test(t), t);
  await p.click('[data-a=hoursToday]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-a=hoursCsv]')]), csv = fs.readFileSync(await dl.path(), 'utf8');
  ok('file per Excel della persona', dl.suggestedFilename() === 'ore-2026-12.csv' && /Luca;02\/12\/2026;Cantiere Verdi;7,50/.test(csv) && !/Paolo/.test(csv) && csv.trim().split('\r\n').length === 4, csv);
  await p.locator('.item', { hasText: 'Bagno Rossi' }).click(); ok('dal giorno si apre il lavoro', await p.evaluate(() => S.jobId === 'uno'));
  await p.click('#back'); ok('Indietro torna alla persona', await p.evaluate(() => S.page === 'hours:op1'));
  await p.click('#back'); ok('Indietro torna all\'elenco', await p.evaluate(() => S.page === 'hours'));

  // ---- in che giorno contano le ore dei lavori di un giorno
  const as = id => p.evaluate(id => { setMe(id); S.hist = []; A.tab('agenda'); }, id);
  const luca = () => p.evaluate(() => hrsDays(getJob('uno'), 'op1'));
  await as('op1'); await p.evaluate(() => A.openJob('uno')); await p.click('[data-a=timer]'); await c.clock.fastForward(2 * 3600e3); await p.click('[data-a=timer]');
  let d = await luca(); ok('cronometro: conta nel giorno in cui gira (16), non in quello del lavoro (10)', Math.round(d['2026-12-16']) === 120 && d['2026-12-10'] === 60, d);
  await p.click('#tH'); await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace'); await p.keyboard.type('4'); await wait(100); d = await luca();
  ok('riscrivere il totale (3 → 4) non mescola i giorni', Math.round(d['2026-12-16']) === 120 && Math.round(d['2026-12-10']) === 120, d);
  await p.evaluate(() => document.activeElement.blur()); await p.click('[data-a=addTime][data-id="60"]'); d = await luca();
  ok('+1 h: conta nel giorno del lavoro', Math.round(d['2026-12-10']) === 180, d);
  await p.evaluate(() => { getJob('uno').date = '2027-02-01'; }); d = await luca(); ok('spostare il lavoro non sposta le ore già fatte', Math.round(d['2026-12-10']) === 180 && !d['2027-02-01'], d);
  await p.evaluate(() => { getJob('uno').date = '2026-12-10'; A.openJob('futuro'); }); await p.click('[data-a=addTime][data-id="60"]');
  ok('lavoro nel futuro: le ore contano oggi', await p.evaluate(() => Math.round(hrsDays(getJob('futuro'))['2026-12-16']) === 60));
  ok('giorni e totale coincidono sempre', await p.evaluate(() => db.jobs.filter(j => !isMulti(j)).every(j => Object.keys(j.hrs || {}).every(id => Math.abs(sum(Object.values(hrsDays(j, id))) - j.hrs[id]) < 0.02))));
  ok('totale cambiato da un altro telefono: i giorni si adeguano', await p.evaluate(() => { const j = { id: 'x', date: '2026-12-01', hrs: { op1: 100 }, hd: { op1: { '2026-12-01': 60, '2026-12-05': 90 } } }, a = hrsDays(j, 'op1'); j.hrs.op1 = 200; const b = hrsDays(j, 'op1'); return sum(Object.values(a)) === 100 && a['2026-12-01'] === 60 && b['2026-12-01'] === 110 && b['2026-12-05'] === 90; }));

  // ---- da un giorno a più giorni e ritorno
  await as('titolare'); const before = await p.evaluate(() => JSON.stringify(hoursRows('2026-12').filter(r => r.job.id === 'uno').map(r => [r.who, r.date, Math.round(r.min)]).sort()));
  const toggle = async v => { await p.evaluate(() => A.editJob('uno')); await p.evaluate(v => { const f = document.querySelector('.sheet form') || document.querySelector('.sheet'); const m = f.querySelector('[name=multi]'); m.checked = v; m.dispatchEvent(new Event('change', { bubbles: true })); const e = f.querySelector('[name=end]'); if (e && v) { e.value = '2026-12-18'; e.dispatchEvent(new Event('input', { bubbles: true })); } }, v); await p.locator('.sheet-head [data-x]').click(); await c.clock.runFor(1500); await p.evaluate(() => document.querySelectorAll('.ask-wrap').forEach(x => x.remove())); };
  const now = () => p.evaluate(() => [isMulti(getJob('uno')), JSON.stringify(hoursRows('2026-12').filter(r => r.job.id === 'uno').map(r => [r.who, r.date, Math.round(r.min)]).sort())]);
  await toggle(true); let x = await now(); ok('diventa di più giorni: ore e giorni uguali', x[0] && x[1] === before, [before, x]);
  await toggle(false); x = await now(); ok('torna di un giorno: ore e giorni uguali', !x[0] && x[1] === before, [before, x]);
  await toggle(true); x = await now(); ok('di nuovo più giorni: niente ore doppie', x[0] && x[1] === before, [before, x]);

  // ---- chi vede cosa
  await as('amm'); await p.evaluate(() => A.tab('riepilogo')); await p.click('[data-a=hoursOpen]'); t = await main(); ok('amministrazione: vede tutti', /Luca/.test(t) && /Paolo/.test(t), t);
  await as('op1'); await p.evaluate(() => A.tab('riepilogo')); ok('operaio: pulsante "Le mie ore"', /Le mie ore del mese/.test(await main())); await p.click('[data-a=hoursOpen]'); t = await main();
  ok('operaio: solo le sue', /Bagno Rossi/.test(t) && !/Paolo|Ivan|segreto|Senza nome/.test(t), t);
  await p.evaluate(() => A.hoursWho('op2')); t = await main(); ok('operaio: non apre quelle di un altro', !/segreto/.test(t) && await p.evaluate(() => hoursRows('2026-12').every(r => r.who === 'op1')), t);
  await as('capo'); await p.evaluate(() => A.hoursOpen()); t = await main(); ok('responsabile: solo le sue', /Nessuna ora/.test(t) && !/Luca/.test(t), t);
  await p.evaluate(() => A.openJob('uno')); await p.evaluate(() => { S.page = 'trash'; render(); }); ok('le altre pagine del titolare restano chiuse', await p.evaluate(() => S.page === null));

  // ---- chi lavora da solo, backup, dati manomessi
  await as('titolare'); ok('da solo: le ore vecchie sono sue', await p.evaluate(() => { const m = team().members, k = m.map(x => x.active); m.forEach(x => { if (x.role !== 'titolare') x.active = false; }); const r = hoursRows('2026-12').filter(r => r.job.id === 'vecchio'); m.forEach((x, i) => { x.active = k[i]; }); return r.length === 1 && r[0].who === 'titolare' && r[0].min === 90; }));
  ok('backup: ore per giorno accettate, manomesse rifiutate', await p.evaluate(() => recSafe(JSON.parse(JSON.stringify(db.jobs))) && !recSafe({ hd: { 'a"b': { '2026-12-01': 1 } } }) && !recSafe({ hd: { op1: { '<img>': 1 } } }) && !recSafe({ hd: { op1: { '2026-12-01': '<b>' } } }) && !recSafe({ hd: { op1: null } })));
  ok('nessun errore JS', !errs.length, errs);
  console.log(`${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close();
})().catch(e => { console.log('KO  interrotta', e.message.slice(0, 500)); process.exit(1); });
