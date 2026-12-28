// Termini e condizioni da accettare al primo accesso (v29). Serve il simulatore (vedi tests/impresa_test.js).
// Uso: node tests/termini_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x === undefined ? '' : JSON.stringify(x))); };
const wait = ms => new Promise(r => setTimeout(r, ms)), run = Date.now().toString(36);
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, FS = 'http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/';
(async () => {
  const b = await chromium.launch(), errs = [];
  const until = async (p, f, a, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(200); } return false; };
  const phone = async (n, url = URL) => { const c = await b.newContext({ ...devices['iPhone SE'] }); await c.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} }); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('dialog', d => { p.last = d.message(); d.accept(); }); await p.goto(url); await wait(600); if (await p.locator('#welcome [data-trade=idraulico]').count()) await p.click('#welcome [data-trade=idraulico]'); return p; };
  const login = async (p, n, nuovo) => { const e = `${n}.${run}@prova.it`; await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', e); await p.fill('.sy-email [name=pw]', 'prova1234'); await p.click(nuovo ? '.sy-email [data-new]' : '.sy-email [data-in]'); if (nuovo) await conferma(p, e, true); };
  const ricevuta = async uid => { const r = await fetch(FS + 'accettazioni/' + uid + '_2026-12-28', { headers: H }); return r.ok ? (await r.json()).fields : null; };
  const k = 'Ter' + run + 'abcdefghijklmnop'; await fetch(FS + 'abilitate?documentId=' + k, { method: 'POST', headers: H, body: JSON.stringify({ fields: { nome: { stringValue: 'Edil' } } }) });

  const T = await phone('titolare'); await login(T, 'tit', true); await T.waitForSelector('.sy-terms'); await wait(500);
  const tx = await T.locator('.sy-terms').innerText();
  ok('nuovo account: chiede i termini prima di tutto il resto', !(await T.locator('.ask [data-new]').count()));
  ok('dice che si paga la chiave, e che chi è invitato non paga', /la chiave, cioè il codice di attivazione/.test(tx) && /Non paghi niente/.test(tx), tx);
  ok('collegamenti ai testi completi', await T.locator('.sy-terms a[href="termini.html"]').count() === 1 && await T.locator('.sy-terms a[href="privacy.html"]').count() === 1);
  ok('casella vuota, pulsante spento', !(await T.isChecked('.sy-terms [data-c]')) && await T.isDisabled('.sy-terms [data-ok]'));
  ok('iPhone piccolo: niente esce, e la casella si vede senza scorrere', await T.evaluate(() => { const a = document.querySelector('.sy-terms .ask'), r = a.getBoundingClientRect(); return r.bottom <= innerHeight && a.scrollWidth <= a.clientWidth && document.querySelector('.sy-terms [data-c]').getBoundingClientRect().bottom <= r.bottom; }));
  if (process.env.FOTO) await T.screenshot({ path: process.env.FOTO + '/termini-se.png' });
  await T.mouse.click(4, 4); await T.keyboard.press('Escape').catch(() => {}); await wait(500); ok('chiudendola senza accettare non si entra', await T.evaluate(() => !syncOn() && !document.querySelector('.ask [data-new]')));
  if (await T.locator('.sy-terms').count()) await T.click('.sy-terms [data-no]'); await until(T, () => !SY.auth.currentUser);
  const tuid = await T.evaluate(() => SY.auth.currentUser); ok('"Non accetto": esce dall\'account', tuid === null && !!(await T.locator('[data-w=email]').count()));
  await login(T, 'tit', false); await T.waitForSelector('.sy-terms'); ok('rientrando li chiede di nuovo', true);
  await T.check('.sy-terms [data-c]'); ok('con la spunta il pulsante si accende', !(await T.isDisabled('.sy-terms [data-ok]'))); await T.click('.sy-terms [data-ok]');
  await T.waitForSelector('.ask [data-new]'); await wait(500); const ask = await T.locator('.ask').innerText(); ok('"Crea l\'impresa": spiega che il pagamento riguarda la chiave', /Il pagamento riguarda questa chiave/.test(ask) && /la tua chiave/.test(ask), ask);
  if (process.env.FOTO) await T.screenshot({ path: process.env.FOTO + '/chiave-se.png' });
  await T.fill('.ask [data-n]', 'Edil'); await T.fill('.ask [data-k]', k); await T.click('.ask [data-new]'); ok('impresa creata', await until(T, () => syncOn() && SY.st.owner && SY.waiting === 0));
  const uid = await T.evaluate(() => SY.user.uid); let r = null; for (let i = 0; i < 30 && !(r = await ricevuta(uid)); i++) await wait(200);
  ok('nel database resta chi, quale versione e quando', r && r.email.stringValue === `tit.${run}@prova.it` && r.versione.stringValue === '2026-12-28' && Math.abs(new Date(r.ts.timestampValue) - Date.now()) < 120000, r);
  await T.reload(); await until(T, () => syncOn() && SY.waiting === 0 && !!SY.listening); await wait(800); ok('riaprendo l\'app non li richiede', !(await T.locator('.sy-terms').count()));
  const T2 = await phone('titolare2'); await login(T2, 'tit', false); ok('da un altro telefono, già accettati: non li richiede', await until(T2, () => syncOn() && SY.waiting === 0) && !(await T2.locator('.sy-terms').count()));

  // ---- chi è invitato
  const h = await T.evaluate(async () => { team().members.push({ id: 'op1', name: 'Luca', role: 'operaio', active: true }); save(); await syPush(); const c = coCode(); await coDoc('invites/' + c).set({ mid: 'op1', name: 'Luca', role: 'operaio', lv: coLv(member('op1')), exp: firebase.firestore.Timestamp.fromMillis(Date.now() + 36e5) }); return '#invito=' + SY.st.cid + '.' + c; });
  const O = await phone('operaio', URL + h); await login(O, 'op', true); await O.waitForSelector('.sy-terms'); ok('invitato: li accetta anche lui, prima di entrare', await O.evaluate(() => !syncOn()));
  // il database ha ancora le regole di prima: si entra lo stesso e la ricevuta parte dopo
  await O.evaluate(() => { const R = SY.fs.doc('accettazioni/x').constructor.prototype, s = R.set; window._no = true; R.set = function (d, o) { return window._no && /^accettazioni\//.test(this.path) ? Promise.reject({ code: 'permission-denied' }) : s.call(this, d, o); }; });
  await O.check('.sy-terms [data-c]'); await O.click('.sy-terms [data-ok]'); ok('invitato: entra nell\'impresa', await until(O, () => syncOn() && SY.st.mid === 'op1' && SY.waiting === 0), O.last);
  const ou = await O.evaluate(() => SY.user.uid); ok('regole vecchie: nessun blocco, la ricevuta aspetta', !(await ricevuta(ou)) && await O.evaluate(() => JSON.parse(localStorage.getItem('citpro.termini')).sent === false));
  await O.reload(); r = null; for (let i = 0; i < 50 && !(r = await ricevuta(ou)); i++) await wait(200); ok('e parte alla prossima apertura', !!r);

  // ---- chi era già collegato prima della v29
  await T.evaluate(() => localStorage.removeItem('citpro.termini')); await T.reload(); await until(T, () => syncOn() && SY.waiting === 0 && !!SY.listening); await wait(800); ok('chi era già collegato non viene fermato', !(await T.locator('.sy-terms').count()));

  const P = await b.newPage(); await P.goto(URL + 'termini.html'); const te = await P.locator('.doc').innerText();
  ok('termini completi: chiave, durata, una sola impresa', /Il prezzo paga la chiave/.test(te) && /non compra l'App/.test(te) && /vale per una sola Impresa/.test(te) && /28 dicembre 2026/.test(te));
  ok('nessun errore JS', !errs.length, errs);
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('ERRORE', e); process.exit(1); });
