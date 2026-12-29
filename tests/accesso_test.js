// Schermata di caricamento dell'accesso con Google (v32). Serve il simulatore (vedi tests/impresa_test.js).
// Uso: node tests/accesso_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8805/', run = Date.now().toString(36) + 'ac', FOTO = process.env.FOTO;
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x === undefined ? '' : JSON.stringify(x))); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FS = 'http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/', k = 'Acc' + run + 'abcdefghijklmnop', mail = 'tit.' + run + '@prova.it';
(async () => {
  await fetch(FS + 'abilitate/' + k, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { nome: { stringValue: 'Edil' }, attiva: { booleanValue: true } } }) });
  const b = await chromium.launch(), errs = [], c = await b.newContext({ ...devices['iPhone 13'] });
  await c.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { p.last = d.message(); d.accept(); });
  const until = async (f, a, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(60); } return false; };
  const txt = t => until(x => { const e = document.querySelector('.sy-wait:not(.via)'); return !!e && e.innerText.includes(x); }, t), via = ms => until(() => !document.querySelector('.sy-wait'), null, ms);
  const foto = n => FOTO ? wait(350).then(() => p.screenshot({ path: FOTO + '/acc-' + n + '.png' })) : null;
  const lento = () => p.evaluate(() => { const f = window.coFind; window.coFind = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return f(...a); }; });
  const apri = async () => { const [w] = await Promise.all([c.waitForEvent('page'), p.click('[data-w=google]')]); await w.waitForLoadState(); return w; };
  const scegli = async (w, nuovo) => { if (nuovo) { await w.click('#add-account-button'); await w.fill('#email-input', mail); await w.click('#sign-in'); } else await w.locator('.js-reuse-account', { hasText: mail }).click(); };

  await p.goto(URL); await p.click('#welcome [data-trade=idraulico]'); await p.waitForSelector('[data-w=google] .g-ico'); await until(() => !!SY.auth); await foto('0'); ok('logo di Google sul pulsante', true);
  let w = await apri(); ok('finestra di Google aperta: lo dice, e si può chiudere', await txt('Scegli il tuo account') && await p.isVisible('.sy-wait button')); await foto('1');
  await p.click('.sy-wait button'); ok('Chiudi: si torna al benvenuto', await via() && await p.isVisible('[data-w=google]')); await w.close(); await wait(300);
  w = await apri(); await txt('Scegli il tuo account'); await w.close(); ok('finestra di Google chiusa senza scegliere: la schermata sparisce da sola', await via(20000) && !p.last, p.last);

  await lento(); w = await apri(); await scegli(w, true); await p.waitForSelector('.sy-terms [data-c]'); ok('i termini si vedono, senza la schermata sopra', await via(2000));
  await p.check('.sy-terms [data-c]'); await p.click('.sy-terms [data-ok]'); ok('dopo i termini: cerco la tua impresa', await txt('Cerco la tua impresa')); await foto('2');
  await p.waitForSelector('.ask [data-new]'); ok('la domanda "crea l\'impresa" è libera', await via(2000)); await p.fill('.ask [data-n]', 'Edil'); await p.fill('.ask [data-k]', k);
  await p.evaluate(() => { window.visti = []; new MutationObserver(() => { const e = document.querySelector('.sy-wait:not(.via) p'); if (e && visti[visti.length - 1] !== e.textContent) visti.push(e.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  await p.click('.ask [data-new]'); ok('impresa creata', await until(() => syncOn() && SY.waiting === 0)); ok('poi si apre l\'app', await via(3000));
  let v = await p.evaluate(() => visti); ok('intanto: preparo l\'impresa, carico i dati', v.includes('Preparo la tua impresa') && v.includes('Carico i dati dell\'impresa'), v);
  await p.evaluate(async () => { db.jobs.push({ id: 'g1', title: 'Bagno Rossi', date: today(), status: 'programmato' }); save(); await syPush(); });

  const esci = async () => { await p.evaluate(() => { syLogout(); }); await p.locator('.ask button', { hasText: 'Esci dall\'account' }).click(); await until(() => !syncOn() && !SY.user); };
  await esci(); ok('uscita: nessuna schermata di caricamento', !(await p.locator('.sy-wait').count())); await p.click('#welcome [data-trade=idraulico]');
  w = await apri(); await scegli(w); ok('rientro: cerco la tua impresa', await txt('Cerco la tua impresa')); ok('rientrato, il lavoro c\'è', await until(() => syncOn() && !!getJob('g1')) && await via(12000));

  // dati lenti ad arrivare: la schermata resta al terzo passo, ma non oltre 10 secondi
  await esci(); await p.click('#welcome [data-trade=idraulico]'); await p.evaluate(() => { window.vera = window.syListen; window.syListen = () => { SY.waiting = 3; }; });
  w = await apri(); await scegli(w); ok('dati in arrivo: lo dice', await txt('Carico i dati')); await foto('3'); const t = Date.now(); ok('dati lentissimi: dopo 10 secondi si entra lo stesso', await via(14000) && Date.now() - t > 6000 && await p.evaluate(() => syncOn())); await p.evaluate(() => { window.syListen = vera; syListen(); });

  // ritorno dalla pagina di Google (icona sulla schermata Home)
  await p.evaluate(async () => { localStorage.setItem('citpro.entro', Date.now()); SY.st = null; await sySaveState(true); }); await p.goto(URL, { waitUntil: 'commit' });
  ok('ritorno da Google: si vede subito che sta entrando', await until(() => !!document.querySelector('.sy-wait'), null, 4000)); ok('ed entra', await until(() => syncOn() && SY.waiting === 0) && await via(12000));
  await esci(); await p.evaluate(() => localStorage.setItem('citpro.entro', Date.now())); await p.reload(); ok('tornato senza scegliere: la schermata sparisce', await via(8000) && await p.isVisible('#welcome') && await p.evaluate(() => !localStorage.getItem('citpro.entro')));
  // errore durante l'accesso
  await p.click('#welcome [data-trade=idraulico]'); await until(() => !!SY.auth); await p.evaluate(() => { window.coFind = async () => { throw { code: 'unavailable' }; }; }); w = await apri(); await scegli(w); ok('errore: lo dice e si torna al benvenuto', await until(() => !SY.user && !SY.linking && !!document.querySelector('#welcome')) && await via(3000) && /Non sono riuscito/.test(p.last || ''), p.last);
  ok('nessun errore JS', !errs.length, errs);
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('ERRORE', e.message); process.exit(1); });
