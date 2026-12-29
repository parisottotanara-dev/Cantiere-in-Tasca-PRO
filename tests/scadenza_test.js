// Scadenza della chiave e uso dell'impresa (v30). Serve il simulatore (vedi tests/impresa_test.js).
// Uso: node tests/scadenza_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x === undefined ? '' : JSON.stringify(x))); };
const wait = ms => new Promise(r => setTimeout(r, ms)), run = Date.now().toString(36) + 'sc', DAY = 864e5;
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, FS = 'http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/';
const k = 'Sca' + run + 'abcdefghijklmnop';
const chiave = async g => { const fields = { nome: { stringValue: 'Edil' }, attiva: { booleanValue: true } }; if (g !== null) fields.fine = { timestampValue: new Date(Date.now() + g * DAY).toISOString() }; const r = await fetch(FS + 'abilitate/' + k, { method: 'PATCH', headers: H, body: JSON.stringify({ fields }) }); if (!r.ok) throw new Error('chiave ' + r.status); };
const leggi = async p => { const r = await fetch(FS + p, { headers: H }); return r.ok ? (await r.json()).fields : null; };
(async () => {
  const b = await chromium.launch(), errs = [];
  const until = async (p, f, a, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(200); } return false; };
  const phone = async (n, url = URL) => { const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} }); const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('dialog', d => { p.last = d.message(); d.accept(); }); await p.goto(url); await wait(600); if (await p.locator('#welcome [data-trade=idraulico]').count()) await p.click('#welcome [data-trade=idraulico]'); return p; };
  const login = async (p, n) => { const e = `${n}.${run}@prova.it`; await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', e); await p.fill('.sy-email [name=pw]', 'prova1234'); await p.click('.sy-email [data-new]'); await conferma(p, e); };
  const nota = (p, id, t) => p.evaluate(([id, t]) => { const j = getJob(id); if (j) j.title = t; else db.jobs.push({ id, title: t, date: today(), status: 'programmato', crew: ['op1'] }); save(); syPush(); }, [id, t]);
  const online = async (id, t) => { for (let i = 0; i < 40; i++) { const d = await leggi(`companies/${k}/jobs/${id}`); if (d && JSON.parse(d.j.stringValue).title === t) return true; await wait(200); } return false; };
  const banner = p => p.evaluate(() => { render(); return [...document.querySelectorAll('#main .co-off, #main .lockbar')].map(x => x.innerText).join(' '); });

  await chiave(null);
  const T = await phone('titolare'); await login(T, 'tit'); await T.waitForSelector('.ask [data-new]'); await T.fill('.ask [data-n]', 'Edil'); await T.fill('.ask [data-k]', k); await T.click('.ask [data-new]');
  ok('impresa creata, chiave senza scadenza', await until(T, () => syncOn() && SY.waiting === 0)); ok('senza scadenza: nessun avviso', (await banner(T)) === '');
  await nota(T, 'j1', 'uno'); ok('si lavora', await online('j1', 'uno'));
  const h = await T.evaluate(async () => { team().members.push({ id: 'op1', name: 'Luca', role: 'operaio', active: true }); save(); await syPush(); const c = coCode(); await coDoc('invites/' + c).set({ mid: 'op1', name: 'Luca', role: 'operaio', lv: coLv(member('op1')), exp: firebase.firestore.Timestamp.fromMillis(Date.now() + 36e5) }); return '#invito=' + SY.st.cid + '.' + c; });
  const O = await phone('operaio', URL + h); await login(O, 'op'); ok('operaio entrato', await until(O, () => syncOn() && SY.waiting === 0 && !!getJob('j1')));
  let u; for (let i = 0; i < 60; i++) { u = await leggi('uso/' + k); if (u && u.persone && u.persone.integerValue === '2') break; await wait(250); }
  ok('uso: 2 persone, titolare e giorno, nient\'altro', u && u.persone.integerValue === '2' && u.email.stringValue === `tit.${run}@prova.it` && Date.now() - new Date(u.ultimo.timestampValue) < 12e4 && Object.keys(u).sort().join() === 'byte,email,foto,persone,titolare,ultimo' && u.foto.integerValue === '0', u);
  const b0 = +u.byte.integerValue; ok('spazio: senza foto conta solo le schede', b0 > 0 && b0 < 50000, b0);
  await T.evaluate(async () => { await idbSet('att:fotoprova1', 'data:image/jpeg;base64,' + 'A'.repeat(1500000)); getJob('j1').photos = [{ id: 'fotoprova1', tag: 'prima', note: '', pdf: true, at: Date.now() }]; save(); await syPush(); localStorage.removeItem('citpro.uso'); await syPush(); });
  for (let i = 0; i < 60; i++) { u = await leggi('uso/' + k); if (u.foto.integerValue === '1') break; await wait(250); }
  ok('spazio: una foto da 1,5 MB si aggiunge al totale', u.foto.integerValue === '1' && +u.byte.integerValue - b0 > 1500000 && +u.byte.integerValue - b0 < 1510000, u);
  ok('la foto arriva all\'operaio, che non cambia lo spazio', await until(O, () => (getJob('j1').photos || []).length === 1 && SY.st.att.fotoprova1 === 1) && await O.evaluate(async () => { localStorage.removeItem('citpro.uso'); SY.usoNo = false; await syPush(); return true; }) && (await leggi('uso/' + k)).foto.integerValue === '1');
  await T.evaluate(async () => { getJob('j1').photos = []; save(); await syDelAtt('fotoprova1'); await syPush(); localStorage.removeItem('citpro.uso'); await syPush(); });
  for (let i = 0; i < 60; i++) { u = await leggi('uso/' + k); if (u.foto.integerValue === '0') break; await wait(250); } ok('foto tolta: lo spazio scende', u.foto.integerValue === '0' && +u.byte.integerValue < 60000, u);

  await chiave(20); ok('scade tra 20 giorni: avviso al titolare, subito', await until(T, () => /La chiave scade (il |l')/.test(document.querySelector('#main').innerText)));
  await until(O, () => !!SY.st.fine); ok('l\'operaio non lo vede', (await banner(O)) === ''); await nota(T, 'j1', 'due'); ok('si lavora ancora', await online('j1', 'due'));
  await chiave(-5); ok('scaduta da 5 giorni: tolleranza, con la data limite', await until(T, () => /è scaduta (il |l')[\s\S]*Puoi lavorare fino al/.test(document.querySelector('#main').innerText))); await nota(O, 'j1', 'tre'); ok('nella tolleranza lavora anche l\'operaio', await online('j1', 'tre'));

  await T.evaluate(() => { SY.fs.disableNetwork(); }); await until(T, () => getJob('j1').title === 'tre', null, 3000); await T.evaluate(() => SY.fs.enableNetwork()); await until(T, () => getJob('j1').title === 'tre');
  await chiave(-20); for (const [p, n] of [[T, 'titolare'], [O, 'operaio']]) ok(n + ': sola lettura, con avviso', await until(p, () => licLocked() && isLocked() && /chiave dell'impresa è scaduta/.test(document.querySelector('#main').innerText)));
  if (process.env.FOTO) await T.screenshot({ path: process.env.FOTO + '/scaduta.png' });
  ok('i dati si vedono', await O.evaluate(() => !!getJob('j1')) && await T.evaluate(() => !!getJob('j1')));
  ok('i pulsanti che modificano sono fermi, quelli per guardare e copiare no', await T.evaluate(() => lockGuard('newJob') && lockGuard('importJson') && lockGuard('syRestorePre') && !lockGuard('openJob') && !lockGuard('exportJson') && !lockGuard('syLogout') && !document.querySelector('.ask-wrap')));
  await T.click('.tab[data-id=home]'); await T.click('#acc'); await T.click('#main [data-id=backup]'); ok('chiave scaduta: il backup si apre da Account', await T.evaluate(() => S.page === 'acc:backup' && !document.querySelector('.ask-wrap'))); await T.click('#back'); await T.click('#main .acc-t[data-id=link]'); ok('chiave scaduta: la pagina della chiave lo dice', /Scaduta (il |l')/.test(await T.locator('#main').innerText())); await T.evaluate(() => A.tab('home'));
  await nota(T, 'j1', 'quattro'); await wait(2500); ok('una modifica rimasta sul telefono non parte e non si perde', !(await online('j1', 'quattro')) && await T.evaluate(() => getJob('j1').title === 'quattro' && syChanges().length > 0));
  await T.reload(); await until(T, () => syncOn() && SY.waiting === 0); ok('riaprendo: ancora in sola lettura, la modifica c\'è', await until(T, () => licLocked() && getJob('j1').title === 'quattro'));
  await T.context().setOffline(true); ok('anche senza rete', await T.evaluate(() => licLocked())); await T.context().setOffline(false);

  await chiave(345); ok('rinnovata: si sblocca da sola', await until(T, () => !licLocked() && !/scadut/.test(document.querySelector('#main').innerText)) && await until(O, () => !licLocked()));
  ok('la modifica in attesa parte', await online('j1', 'quattro')); ok('e arriva all\'operaio', await until(O, () => getJob('j1').title === 'quattro'));
  await T.evaluate(() => { syLogout(); }); await T.locator('.ask button', { hasText: 'Esci dall\'account' }).click(); ok('uscita', await until(T, () => !syncOn() && !licLocked()));
  ok('nessun errore JS', !errs.length, errs);
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('ERRORE', e); process.exit(1); });
