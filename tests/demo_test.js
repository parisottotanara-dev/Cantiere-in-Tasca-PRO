/* Prova dell'impresa dimostrativa (#demo): node tests/demo_test.js http://localhost:8805/  (senza simulatore) */
const { chromium, devices } = require('playwright');
const URL0 = process.argv[2] || 'http://localhost:8805/', FOTO = process.env.FOTO;
let n = 0, ko = 0; const ok = (t, c, x = '') => { c ? n++ : ko++; console.log((c ? 'OK  ' : 'KO  ') + t, c ? '' : (typeof x === 'string' ? x : JSON.stringify(x))); };
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], locale: 'it-IT' }), errs = [], rete = [];
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (!r.url().startsWith(URL0) && !/^(data|blob):/.test(r.url())) rete.push(r.url()); });
  const main = () => p.locator('#main').innerText(), foto = async f => { if (FOTO) { await p.waitForTimeout(350); await p.screenshot({ path: `${FOTO}/demo-${f}.png` }); } };
  // 1) sul telefono ci sono già dati veri: devono restare identici
  await p.goto(URL0); await p.click('#welcome [data-trade=idraulico]'); await p.click('[data-w=trial]');
  await p.evaluate(() => { db.jobs.push({ id: 'vero', title: 'Lavoro vero', date: today(), status: 'programmato' }); save(); }); await p.waitForTimeout(400);
  const veri = () => p.evaluate(async () => { const idb2 = await new Promise(r => { const q = indexedDB.open('cantiere-pro', 1); q.onsuccess = () => r(q.result); }); const v = await new Promise(r => { const q = idb2.transaction('kv').objectStore('kv').get('data'); q.onsuccess = () => r(q.result); }); idb2.close(); return JSON.stringify([localStorage.getItem('citpro.data.v1'), localStorage.getItem('citpro.me'), v]); });
  const prima = await veri();
  // 2) il link apre l'impresa finta
  rete.length = 0; await p.evaluate(() => { location.hash = '#demo'; }); await p.waitForFunction(() => typeof DEMO !== 'undefined' && DEMO && document.querySelector('.trialbar')); await p.waitForTimeout(900);
  ok('il link apre la dimostrazione, senza benvenuto', /Dimostrazione/.test(await main()) && await p.locator('#welcome').count() === 0);
  ok('niente account né database', await p.evaluate(() => !syncConfigured() && !syncOn()));
  ok('nessun dato vero dentro', await p.evaluate(() => !getJob('vero') && biz().name === 'Azienda Prova S.R.L.'));
  await foto('home');
  const q = await p.evaluate(() => ({ ruoli: ['titolare', 'amministrazione', 'capocantiere', 'operaio'].map(r => team().members.filter(m => m.role === r).length), passati: db.jobs.filter(j => j.status === 'completato').length, incorso: db.jobs.filter(j => isMulti(j) && j.date < today() && j.end > today()).length, oggi: db.jobs.filter(j => jobOnDay(j, today()) && !isMulti(j)).length, futuri: db.jobs.filter(j => j.date > today()).length, bolle: db.bolle.length, prev: [...new Set(db.quotes.map(x => x.status))].length, fatt: db.fatture.length }));
  ok('squadra completa: 1 titolare, 1 amministrazione, 2 responsabili, 6 operai', q.ruoli.join() === '1,1,2,6', q); ok('lavori passati, in corso, di oggi e in programma', q.passati >= 15 && q.incorso === 2 && q.oggi >= 2 && q.futuri >= 5, q); ok('bolle, preventivi di ogni stato e fatture', q.bolle >= 15 && q.prev === 4 && q.fatt >= 15, q);
  const giusti = () => p.evaluate(() => {
    const e = [], ids = k => new Set(db[k].map(x => x.id)), J = ids('jobs'), M = new Set(team().members.map(m => m.id)), dup = (L, f) => { const v = L.map(f).filter(Boolean); if (new Set(v).size !== v.length) e.push('doppi ' + f); };
    for (const k of ['jobs', 'quotes', 'bolle', 'fatture', 'materials', 'todo', 'moves', 'manut', 'dico']) { dup(db[k], x => x.id); if (!recSafe(db[k])) e.push('non sicuro ' + k); if (/undefined|NaN|\[object/.test(JSON.stringify(db[k]))) e.push('vuoti ' + k); }
    dup(db.quotes, x => x.number); dup(db.bolle, x => x.number); dup(db.fatture.filter(f => f.num), x => x.date.slice(0, 4) + x.num);
    for (const k of ['materials', 'todo', 'bolle']) db[k].forEach(x => { if (x.jobId && !J.has(x.jobId)) e.push('lavoro mancante ' + x.id); });
    db.jobs.forEach(j => { for (const m of [j.boss, ...j.crew]) if (!M.has(m)) e.push('persona ' + m); jobIncomes(j).forEach(x => { if (x.date > today()) e.push('incasso futuro ' + j.id); }); Object.keys(j.days || {}).forEach(s => { if (s >= today()) e.push('ore future ' + j.id); }); });
    db.fatture.forEach(f => { const c = invCheck(f); if (c.err.length) e.push(f.id + ': ' + c.err.join()); if (f.date > today()) e.push('fattura futura'); });
    db.jobs.filter(hasRate).forEach(j => j.rate.forEach(r => { const f = r.invId && getInv(r.invId); if (f && Math.abs(invTotals(f).tot - rateAmt(j, r)) > 0.02) e.push('fattura diversa dalla rata ' + f.id); }));
    const h = {}; ['', '-1'].forEach((_, k) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); hoursRows(iso(d).slice(0, 7)).forEach(r => { const z = r.who + r.date; h[z] = (h[z] || 0) + r.min; }); }); if (Object.values(h).some(v => v > 600)) e.push('più di 10 ore in un giorno');
    return e;
  });
  let g = await giusti(); ok('dati coerenti: numeri, collegamenti, importi, ore, controlli fiscali', !g.length, g);
  const mesi = await p.evaluate(() => { const o = {}; for (let k = 0; k < 6; k++) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); const m = iso(d).slice(0, 7), f = (typeof flows === 'function' ? flows() : allFlows()).filter(x => x.date.startsWith(m)); o[m] = [sum(f.filter(x => x.type === 'in').map(x => x.amount)), sum(f.filter(x => x.type === 'out').map(x => x.amount))].map(Math.round); } return o; }).catch(e => e.message);
  console.log('     entrate e uscite per mese:', JSON.stringify(mesi));
  // 3) tutte le pagine si aprono
  const pagine = await p.evaluate(() => { const bad = [], prova = (t, f) => { try { f(); const h = document.querySelector('#main').innerText; if (/undefined|NaN|\[object/.test(h) || h.length < 40) bad.push(t); } catch (e) { bad.push(t + ' ' + e.message); } };
    for (const t of ['home', 'agenda', 'lavori', 'soldi', 'materiali', 'riepilogo', 'account']) prova(t, () => A.tab(t)); for (const m of ['lavori', 'preventivi', 'bolle', 'manut', 'dico']) prova(m, () => { S.tab = 'lavori'; Object.assign(S, NO_DETAIL); S.lavMode = m; render(); });
    db.jobs.forEach(j => prova(j.id, () => go({ jobId: j.id }))); db.quotes.forEach(x => prova(x.id, () => go({ quoteId: x.id }))); db.bolle.forEach(x => prova(x.id, () => go({ bollaId: x.id }))); db.fatture.forEach(x => prova(x.id, () => go({ invId: x.id }))); db.dico.forEach(x => prova(x.id, () => go({ dicoId: x.id }))); db.manut.forEach(x => prova(x.id, () => go({ manutId: x.id })));
    for (const x of ['team', 'hours', 'hist', 'trash', 'member:luca', 'acc:backup', 'acc:perm']) prova(x, () => go({ page: x })); Object.assign(S, NO_DETAIL); S.hist = []; A.tab('home'); return bad; });
  ok('tutte le pagine e tutte le schede si aprono', !pagine.length, pagine);
  if (FOTO) for (const [f, o] of [['cantiere', { jobId: 'j1' }], ['bolla', { bollaId: 'bs11' }], ['preventivo', { quoteId: 'q9' }], ['cronologia', { page: 'hist' }]]) { await p.evaluate(o => { Object.assign(S, NO_DETAIL); go(o); scrollTo(0, 0); }, o); await foto(f); }
  for (const t of ['agenda', 'lavori', 'soldi', 'riepilogo', 'account']) { await p.evaluate(t => { Object.assign(S, NO_DETAIL); S.hist = []; S.lavMode = 'lavori'; A.tab(t); scrollTo(0, 0); }, t); await foto(t); }
  await p.evaluate(() => { Object.assign(S, NO_DETAIL); go({ jobId: 'j1' }); }); ok('le foto di esempio si vedono', await p.waitForFunction(() => [...document.querySelectorAll('img[data-phimg]')].filter(i => i.src && i.naturalWidth).length >= 3).then(() => true, () => false));
  ok('PDF di preventivo, bolla e dichiarazione', await p.evaluate(async () => { const lib = await loadJsPdf(); const a = typeof quotePdf === 'function' ? quotePdf(getQuote('q1'), lib) : 1, d = await dicoPdfSafe(getDico('d1')); return !!a && !!d; }).catch(e => { console.log('    ', e.message); return false; }));
  // 4) si vede l'app come gli altri
  await p.evaluate(() => A.teamAs('luca')); await foto('operaio'); let t = await main(); ok('come operaio: anteprima, niente soldi', /Luca Moretti/.test(t) && !/€/.test(t), t);
  ok('come operaio: solo i suoi lavori', await p.evaluate(() => myJobs().length > 0 && myJobs().every(j => isMine(j, 'luca')) && myJobs().length < db.jobs.length)); ok('come operaio: niente manutenzioni in Agenda', await p.evaluate(() => { A.tab('agenda'); const t = document.querySelector('#main').innerText; A.tab('home'); return !/Manutenzioni da fissare/.test(t) && !/avvis/.test(document.querySelector('#main').innerText); })); await p.evaluate(() => A.teamAs('giulia')); ok('come amministrazione: vede la contabilità', /Contabilità/.test(await main())); await p.evaluate(() => A.teamAsBoss());
  // 5) si può provare: le modifiche valgono, poi si riparte da capo
  await p.evaluate(() => { db.jobs.push({ id: 'prova', title: 'Prova cliente', date: today(), status: 'programmato', crew: [] }); getJob('j1').title = 'Cambiato'; save(); render(); }); ok('modifiche durante la dimostrazione', await p.evaluate(() => getJob('prova') && getJob('j1').title === 'Cambiato'));
  await p.reload(); await p.waitForTimeout(500); ok('riaprendo si riparte da capo', await p.evaluate(() => DEMO && !getJob('prova') && getJob('j1').title !== 'Cambiato')); ok('i dati veri non sono mai stati toccati', await veri() === prima); ok('nessun collegamento a internet durante la dimostrazione', !rete.length, rete);
  await p.evaluate(() => A.tab('home')); await p.click('[data-a=demoExit]'); await p.waitForFunction(() => typeof DEMO !== 'undefined' && !DEMO && dbReady); ok('Esci: tornano i dati veri', await p.evaluate(() => !!getJob('vero') && db.jobs.length === 1 && !document.querySelector('[data-a=demoExit]')));
  // 5b) senza link: dal benvenuto, in tutti e due i passi, e dall'Account del proprietario dell'app
  { const c3 = await b.newContext({ ...devices['iPhone 13'], locale: 'it-IT' }), w = await c3.newPage(); w.setDefaultTimeout(8000); w.on('pageerror', e => errs.push(e.message));
    const inDemo = () => w.waitForSelector('[data-a=demoExit]').then(() => w.evaluate(() => DEMO && biz().name === DEMO_NAME && !document.querySelector('#welcome')));
    await w.goto(URL0); if (FOTO) await w.screenshot({ path: FOTO + '/demo-benvenuto1.png', fullPage: true }); await w.click('[data-w=demo]'); ok('dal benvenuto si apre la dimostrazione', await inDemo());
    await w.click('[data-a=demoExit]'); await w.click('#welcome [data-trade=idraulico]'); if (FOTO) await w.screenshot({ path: FOTO + '/demo-benvenuto2.png' }); await w.click('[data-w=demo]'); ok('anche dal passo "Come vuoi iniziare?"', await inDemo());
    await w.click('[data-a=demoExit]'); await w.click('[data-w=trial]'); ok('Esci riporta al benvenuto, poi si inizia', await w.evaluate(() => !DEMO && !db.jobs.length));
    await w.evaluate(() => A.tab('account')); ok('in Account gli altri non vedono il riquadro', await w.locator('[data-a=demoOpen]').count() === 0);
    await w.evaluate(() => { Object.defineProperty(SY, 'appOwner', { get: () => true, set() {} }); SY.st = Object.assign({}, SY.st, { uid: 'x', cid: 'x', email: '' }); render(); }); if (FOTO) await w.screenshot({ path: FOTO + '/demo-proprietario.png', fullPage: true }); await w.click('[data-a=demoOpen]'); ok('proprietario dell\'app: riquadro Dimostrazione', await inDemo()); await c3.close(); }
  // 6) le date funzionano in qualsiasi giorno
  for (const d of ['2027-01-01', '2027-02-28', '2027-03-28', '2027-08-15', '2027-10-31', '2028-02-29']) {
    const c2 = await b.newContext({ ...devices['iPhone 13'], locale: 'it-IT' }), x = p; const p2 = await c2.newPage(); await p2.clock.setFixedTime(new Date(d + 'T10:00:00')); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
    await p2.goto(URL0 + '#demo'); await p2.waitForTimeout(300); const r = await p2.evaluate(() => { const e = []; db.fatture.forEach(f => { const k = invCheck(f); if (k.err.length) e.push(f.id + ': ' + k.err.join()); }); db.jobs.forEach(j => jobIncomes(j).forEach(i => { if (i.date > today()) e.push('incasso futuro'); })); if (db.jobs.filter(j => j.date > today()).length < 5) e.push('pochi futuri'); return e; });
    ok('aperta il ' + d, !r.length && !e2.length, r.concat(e2)); await c2.close();
  }
  ok('nessun errore JS', !errs.length, errs); await b.close(); console.log(`${n} OK, ${ko} KO`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ERRORE', e.message); process.exit(1); });
