// Prova dell'abilitazione delle imprese (codice di attivazione e sospensione), con il simulatore di Firebase
// (auth 9099, firestore 8085, progetto demo-pro: vedi tests/impresa_test.js).
// Uso: node tests/abilitazione_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = Date.now().toString(36);
const FS = 'http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/abilitate';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const abilita = async (k, attiva = true) => {
  const r = await fetch(`${FS}/${k}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { nome: { stringValue: 'prova' }, attiva: { booleanValue: attiva } } }) });
  if (!r.ok) throw new Error('abilita: ' + r.status);
};
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
  const T = await ctx.newPage(); T.on('pageerror', e => errs.push(e.message));
  T.on('dialog', d => { T.lastDialog = d.message(); d.accept(); });
  const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await T.evaluate(fn).catch(() => false)) return true; await wait(300); } return false; };
  const dialog = async (ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms && !T.lastDialog) await wait(200); return T.lastDialog || ''; };
  const login = async (isNew) => {
    await T.click('[data-w=email]'); await T.fill('.sy-email [name=email]', `tit.${run}@prova.it`); await T.fill('.sy-email [name=pw]', 'prova1234');
    await T.click(isNew ? '.sy-email [data-new]' : '.sy-email [data-in]');
    if (isNew) await conferma(T, `tit.${run}@prova.it`);
    await T.waitForSelector('.ask [data-new]', { timeout: 40000 });
  };
  await T.goto(URL); await T.waitForTimeout(800);
  await T.click('#welcome [data-trade=idraulico]');
  await login(true);
  ok('c\'è il campo "Codice di attivazione"', await T.locator('.ask [data-k]').count() === 1);
  await T.fill('.ask [data-n]', 'Idraulica Prova'); await T.click('.ask [data-new]');
  ok('senza codice: chiede il codice', /codice di attivazione/.test(await T.locator('.ask [data-err]').innerText()) && await T.locator('.ask').count() === 1);
  await T.fill('.ask [data-k]', 'Inventato' + run + 'xxxxxxxx'); T.lastDialog = ''; await T.click('.ask [data-new]');
  ok('codice inventato: rifiutato', /codice di attivazione non è giusto/.test(await dialog()) && await T.evaluate(() => !syncOn()), T.lastDialog);
  const sosp = 'Sospesa' + run + 'abcdefgh'; await abilita(sosp, false);
  await T.goto(URL); await T.waitForTimeout(800);
  if (await T.locator('#welcome [data-trade=idraulico]').count()) await T.click('#welcome [data-trade=idraulico]');
  await login(false);
  await T.fill('.ask [data-n]', 'Idraulica Prova'); await T.fill('.ask [data-k]', sosp); T.lastDialog = ''; await T.click('.ask [data-new]');
  ok('codice di un\'impresa sospesa: rifiutato', /non è giusto/.test(await dialog()) && await T.evaluate(() => !syncOn()), T.lastDialog);
  const k = 'Buono' + run + 'abcdefghij'; await abilita(k);
  await T.goto(URL); await T.waitForTimeout(800);
  if (await T.locator('#welcome [data-trade=idraulico]').count()) await T.click('#welcome [data-trade=idraulico]');
  await login(false);
  await T.fill('.ask [data-n]', 'Idraulica Prova'); await T.fill('.ask [data-k]', '  ' + k + ' '); await T.click('.ask [data-new]');
  ok('codice giusto: impresa creata con quel codice', await until(() => syncOn() && SY.st.owner && SY.waiting === 0, 20000) && await T.evaluate(c => SY.st.cid === c, k));
  await T.evaluate(() => { db.jobs.push({ id: 'jz', title: 'Lavoro prova', date: today(), status: 'programmato', amount: 100 }); save(); syPush(); });
  ok('dati inviati', await until(() => !SY.busy && syChanges().length === 0 && !!SY.st.h['jobs/jz']));
  const again = await T.evaluate(async c => { try { await SY.fs.doc('companies/' + c).set({ name: 'X', owner: SY.user.uid, created: firebase.firestore.FieldValue.serverTimestamp() }); return 'scritto'; } catch (e) { return e.code; } }, k);
  ok('lo stesso codice non apre una seconda impresa', again === 'permission-denied', again);
  // il proprietario dell'app sospende l'impresa
  await abilita(k, false);
  await T.reload(); await T.waitForTimeout(800);
  ok('sospesa: avviso chiaro', await until(() => SY.status === 'error' && /non è abilitata/.test(SY.err), 30000), await T.evaluate(() => SY.status + ' ' + SY.err));
  ok('sospesa: i dati restano sul telefono', await T.evaluate(() => !!getJob('jz') && syncOn()));
  // riabilitata
  await abilita(k, true);
  await T.reload(); await T.waitForTimeout(800);
  ok('riabilitata: torna a funzionare', await until(() => SY.status === 'ok' && SY.waiting === 0, 30000), await T.evaluate(() => SY.status + ' ' + SY.err));
  ok('nessun errore della pagina', !errs.length, errs.join(' | '));
  await b.close();
  const n = res.filter(x => !x).length;
  console.log(`\n${res.length - n} OK, ${n} KO`);
  process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
