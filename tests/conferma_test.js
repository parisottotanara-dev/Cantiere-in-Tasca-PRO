// Prova della conferma dell'email per gli account creati con email e password (simulatore: vedi tests/impresa_test.js).
// node tests/conferma_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = Date.now().toString(36), email = `nuovo.${run}@prova.it`;
const codes = async () => ((await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-pro/oobCodes')).json()).oobCodes || []).filter(x => x.requestType === 'VERIFY_EMAIL' && x.email === email).length;
(async () => {
  const b = await chromium.launch(); const errs = [];
  const phone = async () => {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(URL); await p.waitForTimeout(700); await p.click('#welcome [data-trade=idraulico]');
    return p;
  };
  const login = async (p, isNew) => {
    await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', email); await p.fill('.sy-email [name=pw]', 'prova1234');
    await p.click(isNew ? '.sy-email [data-new]' : '.sy-email [data-in]');
  };
  const P = await phone();
  await login(P, true);
  await P.waitForSelector('.sy-verify', { timeout: 30000 });
  ok('account nuovo: chiede di confermare l\'email', await P.isVisible('.sy-verify [data-ok]'));
  ok('mostra l\'indirizzo giusto', (await P.textContent('.sy-verify [data-em]')) === email);
  await wait(1500);
  ok('email di conferma mandata', (await codes()) === 1);
  ok('non entra nell\'impresa prima di confermare', !(await P.isVisible('.ask [data-new]')));
  await P.click('.sy-verify [data-ok]'); await wait(1500);
  ok('"Ho confermato" senza aver confermato: avvisa', /non risulta ancora confermata/.test(await P.textContent('.sy-verify [data-msg]')));
  await P.click('.sy-verify [data-again]'); await wait(1500);
  ok('"Mandami di nuovo l\'email" la rimanda', (await codes()) === 2 && /mandata di nuovo/.test(await P.textContent('.sy-verify [data-msg]')));
  await P.click('.sy-verify [data-out]'); await wait(1500);
  ok('"Esci" chiude e fa uscire', !(await P.isVisible('.sy-verify')) && !(await P.evaluate(() => SY.auth.currentUser)));
  // Su un altro telefono con lo stesso account non ancora confermato: chiede di nuovo
  const Q = await phone();
  await login(Q, false);
  await Q.waitForSelector('.sy-verify', { timeout: 30000 });
  ok('altro telefono, email non confermata: chiede la conferma', true);
  await conferma(Q, email);
  await Q.waitForSelector('.ask [data-new]', { timeout: 30000 });
  ok('dopo la conferma va avanti (crea impresa / invito)', true);
  // Password dimenticata
  const R = await phone();
  await R.click('[data-w=email]');
  await R.click('.sy-email [data-reset]');
  ok('password dimenticata senza email: dice di scriverla', /Scrivi qui sopra la tua email/.test(await R.textContent('.sy-email [data-err]')));
  await R.fill('.sy-email [name=email]', email); await R.click('.sy-email [data-reset]');
  await R.waitForFunction(() => /nuova password/.test(document.querySelector('.sy-email [data-err]').textContent), null, { timeout: 20000 });
  ok('password dimenticata: avvisa che è partita l\'email', true);
  let rc; for (let i = 0; i < 40 && !rc; i++) { const r = await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-pro/oobCodes')).json(); rc = ((r.oobCodes || []).filter(x => x.requestType === 'PASSWORD_RESET' && x.email === email).pop() || {}).oobCode; if (!rc) await wait(250); }
  ok('email per la nuova password mandata', !!rc);
  const rr = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: rc, newPassword: 'nuova5678' }) });
  ok('il link dell\'email cambia la password', rr.ok);
  await R.fill('.sy-email [name=pw]', 'prova1234'); await R.click('.sy-email [data-in]'); await wait(2500);
  ok('la vecchia password non vale più', /sbagliat/i.test(await R.textContent('.sy-email [data-err]')));
  await R.fill('.sy-email [name=pw]', 'nuova5678'); await R.click('.sy-email [data-in]');
  ok('entra con la nuova password', await R.waitForSelector('.ask [data-new]', { timeout: 30000 }).then(() => true, () => false));
  ok('nessun errore JS', errs.length === 0, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
