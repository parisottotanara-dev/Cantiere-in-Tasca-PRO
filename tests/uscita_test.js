// Prova "esci e rientra": il titolare (e l'operaio) mettono dei lavori, escono dall'account e rientrano
// con lo stesso account: i lavori devono tornare tutti. Serve il simulatore (vedi tests/impresa_test.js).
// Uso: node tests/uscita_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = Date.now().toString(36);
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const abilita = async () => { const k = 'Usc' + run + Math.random().toString(36).slice(2, 12) + 'abcdefgh';
  const r = await fetch(`http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/abilitate?documentId=${k}`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { nome: { stringValue: 'prova' } } }) });
  if (!r.ok) throw new Error('abilita ' + r.status); return k; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
  const T = await ctx.newPage(); T.on('pageerror', e => errs.push(e.message)); T.on('dialog', d => { T.last = d.message(); d.accept(); });
  const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await T.evaluate(fn).catch(() => false)) return true; await wait(300); } return false; };
  const email = `usc.${run}@prova.it`;
  const loginForm = async isNew => {
    await T.waitForSelector('[data-w=email]', { timeout: 20000 });
    await T.click('[data-w=email]'); await T.fill('.sy-email [name=email]', email); await T.fill('.sy-email [name=pw]', 'prova1234');
    await T.click(isNew ? '.sy-email [data-new]' : '.sy-email [data-in]');
  };
  const state = () => T.evaluate(() => JSON.stringify({ on: syncOn(), st: SY.status, err: SY.err, jobs: db.jobs.map(j => j.title), w: SY.waiting, ask: !!document.querySelector('.ask-wrap'), main: document.querySelector('#main') ? document.querySelector('#main').innerText.slice(0, 80) : '' }));
  const logout = async () => {
    await T.click('.tab[data-id=home]'); await T.click('#acc'); await T.waitForTimeout(400);
    await T.click('[data-a=syLogout]'); await T.waitForTimeout(400);
    await T.locator('.ask-wrap').last().locator('button', { hasText: 'Esci' }).first().click(); await T.waitForTimeout(1500);
  };
  const relogin = async () => {
    await T.waitForTimeout(400);
    if (await T.locator('#welcome [data-trade=idraulico]').count()) await T.click('#welcome [data-trade=idraulico]');
    await loginForm(false);
  };

  await T.goto(URL); await T.waitForTimeout(800);
  await T.click('#welcome [data-trade=idraulico]');
  await loginForm(true); await conferma(T, email);
  await T.waitForSelector('.ask [data-new]', { timeout: 40000 });
  await T.fill('.ask [data-n]', 'Impresa Uscita'); await T.fill('.ask [data-k]', await abilita()); await T.click('.ask [data-new]');
  ok('titolare: impresa creata', await until(() => syncOn() && SY.st.owner && SY.waiting === 0));
  // 1) lavori messi e sincronizzati, poi esce e rientra
  await T.evaluate(() => { db.jobs.push({ id: 'u1', title: 'Lavoro uno', date: today(), status: 'programmato' }, { id: 'u2', title: 'Lavoro due', date: today(), status: 'programmato' }); save(); render(); });
  await wait(6000);
  await logout();
  ok('uscito: niente lavori sul telefono', await T.evaluate(() => !syncOn() && db.jobs.length === 0), await state());
  await relogin();
  ok('rientrato: tornano i 2 lavori', await until(() => syncOn() && db.jobs.length === 2, 30000), (T.last || '') + ' ' + await state());
  // 2) lavoro messo e uscita subito (prima dell'invio automatico)
  await T.evaluate(() => { db.jobs.push({ id: 'u3', title: 'Lavoro tre', date: today(), status: 'programmato' }); save(); render(); });
  await logout();
  await relogin();
  ok('uscita subito dopo un lavoro nuovo: rientrando ci sono tutti e 3', await until(() => syncOn() && db.jobs.length === 3, 30000), (T.last || '') + ' ' + await state());
  // 3) secondo giro di esci/rientra
  await logout(); await relogin();
  ok('secondo giro: ancora 3 lavori', await until(() => syncOn() && db.jobs.length === 3, 30000), (T.last || '') + ' ' + await state());
  // 3b) la ricerca generale dell'impresa non funziona (come senza l'indice del database): la ritrova lo stesso
  await logout();
  await T.evaluate(() => { SY.fs.collectionGroup = () => ({ where: () => ({ get: () => Promise.reject({ code: 'failed-precondition' }) }) }); });
  await relogin();
  ok('senza ricerca generale: ritrova la sua impresa e i 3 lavori (niente "Crea l\'impresa")', await until(() => syncOn() && db.jobs.length === 3, 30000) && !(await T.locator('.ask [data-new]').count()), (T.last || '') + ' ' + await state());
  // 3c) esce mentre un invio lento è ancora in corso: lo aspetta, senza dire che manca la rete
  await T.evaluate(() => { window.attVera = window.syPushAtt; window.syPushAtt = async () => { await new Promise(r => setTimeout(r, 2000)); return attVera(); }; db.jobs.push({ id: 'u4', title: 'Lavoro quattro', date: today(), status: 'programmato' }); save(); syPush(); db.jobs.push({ id: 'u5', title: 'Lavoro cinque', date: today(), status: 'programmato' }); save(); syLogout(); });
  await T.waitForSelector('.ask-wrap [data-ok]', { timeout: 20000 }); const avviso = await T.locator('.ask-wrap').last().innerText();
  ok('uscita durante un invio lento: aspetta, niente falso "manca la rete"', /I dati restano al sicuro/.test(avviso) && !/ATTENZIONE/.test(avviso), avviso);
  await T.evaluate(() => { window.syPushAtt = attVera; }); await T.locator('.ask-wrap').last().locator('[data-ok]').click(); await T.waitForTimeout(1500); await relogin();
  ok('e rientrando ci sono tutti e 5', await until(() => syncOn() && db.jobs.length === 5, 30000), await state());
  // 4) chiude l'app e la riapre senza uscire
  await T.reload(); await T.waitForTimeout(3000);
  ok('app riaperta: ancora 5 lavori', await until(() => syncOn() && db.jobs.length === 5, 20000), await state());
  // 5) telefono nuovo (nessuna impresa ricordata) e ricerca generale che non funziona: avvisa, niente "Crea l'impresa"
  const c2 = await b.newContext({ ...devices['iPhone 13'] }); await c2.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
  const N = await c2.newPage(); N.on('pageerror', e => errs.push('N: ' + e.message)); N.on('dialog', d => { N.last = d.message(); d.accept(); });
  await N.goto(URL); await N.waitForTimeout(800); await N.click('#welcome [data-trade=idraulico]');
  await N.evaluate(async () => { await syInit(); SY.fs.collectionGroup = () => ({ where: () => ({ get: () => Promise.reject({ code: 'failed-precondition', message: 'index' }) }) }); });
  await N.click('[data-w=email]'); await N.fill('.sy-email [name=email]', email); await N.fill('.sy-email [name=pw]', 'prova1234'); await N.click('.sy-email [data-in]');
  const t0 = Date.now(); while (Date.now() - t0 < 20000 && !N.last) await wait(300);
  ok('telefono nuovo senza ricerca: avviso chiaro e niente "Crea l\'impresa"', /Non riesco a cercare la tua impresa/.test(N.last || '') && !(await N.locator('.ask [data-new]').count()), N.last);
  ok('nessun errore della pagina', !errs.length, errs.join(' | '));
  await b.close();
  const n = res.filter(x => !x).length; console.log(`\n${res.length - n} OK, ${n} KO`); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
