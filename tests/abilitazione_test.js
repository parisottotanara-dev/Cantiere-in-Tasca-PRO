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
  ok('sospesa: avviso in cima alla pagina', await until(() => !!document.querySelector('#main .co-off') && /sospesa dal creatore dell'app/.test(document.querySelector('#main .co-off').innerText), 20000));
  ok('sospesa: i dati restano sul telefono', await T.evaluate(() => !!getJob('jz') && syncOn()));
  // riabilitata
  await abilita(k, true);
  await T.reload(); await T.waitForTimeout(800);
  ok('riabilitata: torna a funzionare', await until(() => SY.status === 'ok' && SY.waiting === 0, 30000), await T.evaluate(() => SY.status + ' ' + SY.err));
  ok('riabilitata: l\'avviso sparisce', await until(() => !document.querySelector('#main .co-off'), 20000));
  // ---- Il proprietario dell'app crea il codice dall'app e lo manda su WhatsApp
  const P = await ctx.browser().newContext({ ...devices['iPhone 13'] }).then(async c2 => {
    await c2.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
    await c2.route(/^https:\/\/wa\.me\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
    const p = await c2.newPage(); p.on('pageerror', e => errs.push('P: ' + e.message)); p.on('dialog', d => d.accept()); return p;
  });
  await P.goto(URL); await P.waitForTimeout(800); await P.click('#welcome [data-trade=idraulico]');
  await P.click('[data-w=email]'); await P.fill('.sy-email [name=email]', `prop.${run}@prova.it`); await P.fill('.sy-email [name=pw]', 'prova1234'); await P.click('.sy-email [data-new]');
  await conferma(P, `prop.${run}@prova.it`);
  await P.waitForSelector('.ask [data-new]', { timeout: 40000 });
  await P.fill('.ask [data-n]', 'Mia impresa'); await P.fill('.ask [data-k]', await (async () => { const kk = 'Prop' + run + 'abcdefghijklmn'; await abilita(kk); return kk; })()); await P.click('.ask [data-new]');
  await P.waitForFunction(() => syncOn() && SY.waiting === 0, null, { timeout: 30000 });
  ok('chi non è proprietario non vede "Imprese clienti"', !(await P.evaluate(() => (render(), document.body.innerHTML.includes('admOpen')))));
  const puid = await P.evaluate(() => SY.user.uid);
  await fetch(`http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/proprietari?documentId=${puid}`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { nome: { stringValue: 'io' } } }) });
  await P.reload(); await P.waitForTimeout(1500);
  await P.click('.tab[data-id=home]'); await P.click('.hb-r');
  await P.waitForSelector('[data-a=admOpen]', { timeout: 20000 }).catch(() => {});
  ok('il proprietario vede "Imprese clienti e codici"', await P.locator('[data-a=admOpen]').count() === 1);
  await P.click('[data-a=admOpen]');
  await P.fill('.adm [data-n]', 'Edil Neri');
  const [wa] = await Promise.all([P.context().waitForEvent('page'), P.click('.adm [data-new]')]);
  await wa.waitForLoadState().catch(() => {}); const waText = decodeURIComponent(wa.url()); await wa.close();
  const lk = (waText.match(/https?:\/\/\S+#attiva=[A-Za-z0-9]+/) || [''])[0], code = lk.split('#attiva=')[1] || '';
  ok('WhatsApp con link e codice', /Edil Neri/.test(waText) && code.length >= 20, waText.slice(0, 200));
  await P.waitForTimeout(1500);
  ok('il codice compare nell\'elenco come attivo', /Edil Neri[\s\S]*attiva/.test(await P.locator('.adm [data-list]').innerText()));
  // ---- Il cliente apre il link: il codice è già scritto
  const c3 = await ctx.browser().newContext({ ...devices['iPhone 13'] }); await c3.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
  const N = await c3.newPage(); N.on('pageerror', e => errs.push('N: ' + e.message)); N.on('dialog', d => d.accept());
  await N.goto(lk); await N.waitForTimeout(800);
  ok('link tolto dall\'indirizzo', !/attiva=/.test(N.url()));
  await N.click('#welcome [data-trade=idraulico]');
  await N.click('[data-w=email]'); await N.fill('.sy-email [name=email]', `neri.${run}@prova.it`); await N.fill('.sy-email [name=pw]', 'prova1234'); await N.click('.sy-email [data-new]');
  await conferma(N, `neri.${run}@prova.it`);
  await N.waitForSelector('.ask [data-new]', { timeout: 40000 });
  ok('codice già scritto', await N.inputValue('.ask [data-k]') === code);
  await N.fill('.ask [data-n]', 'Edil Neri'); await N.click('.ask [data-new]');
  ok('il cliente apre la sua impresa', await N.waitForFunction(c => syncOn() && SY.st.owner && SY.st.cid === c, code, { timeout: 30000 }).then(() => true, () => false));
  // ---- Il proprietario la sospende dall'app
  await P.click('.adm [data-onoff]'); await P.waitForTimeout(300);
  await P.locator('.ask-wrap').last().locator('button', { hasText: 'Sospendi' }).click().catch(() => {});
  await P.waitForTimeout(1500);
  ok('sospesa dall\'app', /Edil Neri[\s\S]*sospesa/.test(await P.locator('.adm [data-list]').innerText()));
  await N.reload(); await N.waitForTimeout(800);
  ok('il cliente vede "non è abilitata"', await N.waitForFunction(() => SY.status === 'error' && /non è abilitata/.test(SY.err), null, { timeout: 30000 }).then(() => true, () => false));
  // ---- Il proprietario dell'app senza impresa: non gli serve il codice
  const c4 = await ctx.browser().newContext({ ...devices['iPhone 13'] }); await c4.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
  await c4.route(/^https:\/\/wa\.me\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  const Q = await c4.newPage(); Q.on('pageerror', e => errs.push('Q: ' + e.message)); Q.on('dialog', d => { Q.lastDialog = d.message(); d.accept(); });
  await Q.goto(URL); await Q.waitForTimeout(800); await Q.click('#welcome [data-trade=idraulico]');
  await Q.click('[data-w=email]'); await Q.fill('.sy-email [name=email]', `solo.${run}@prova.it`); await Q.fill('.sy-email [name=pw]', 'prova1234'); await Q.click('.sy-email [data-new]');
  await conferma(Q, `solo.${run}@prova.it`);
  await Q.waitForSelector('.ask [data-new]', { timeout: 40000 });
  const quid = await Q.evaluate(() => SY.user.uid);
  await fetch(`http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/proprietari?documentId=${quid}`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { nome: { stringValue: 'io' } } }) });
  await Q.reload(); await Q.waitForTimeout(800);
  if (await Q.locator('#welcome [data-trade=idraulico]').count()) await Q.click('#welcome [data-trade=idraulico]');
  await Q.waitForSelector('.ask [data-new]', { timeout: 40000 });
  ok('proprietario senza impresa: niente campo codice', await Q.locator('.ask [data-k]').count() === 0 && /a te il codice non serve/.test(await Q.locator('.ask').innerText()));
  ok('proprietario senza impresa: può aprire "Imprese clienti e codici"', await Q.locator('.ask [data-adm]').count() === 1);
  await Q.click('.ask [data-adm]'); await Q.waitForSelector('.adm [data-n]'); await Q.click('.adm [data-x]');
  await Q.fill('.ask [data-n]', 'Impresa del proprietario'); await Q.click('.ask [data-new]');
  ok('proprietario: impresa creata senza codice', await Q.waitForFunction(() => syncOn() && SY.st.owner && SY.waiting === 0, null, { timeout: 30000 }).then(() => true, () => false), Q.lastDialog);
  ok('nessun errore della pagina', !errs.length, errs.join(' | '));
  await b.close();
  const n = res.filter(x => !x).length;
  console.log(`\n${res.length - n} OK, ${n} KO`);
  process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
