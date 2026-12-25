// Prove per Android e computer: tasto Indietro, Esc, installazione, calendario, testo copiabile
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, x || ''); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (opt, name) => {
    const ctx = await b.newContext(opt); const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto(URL); await p.waitForTimeout(800);
    await p.click('#welcome [data-trade=idraulico]'); await p.click('[data-w=trial]'); await p.waitForTimeout(300);
    await p.evaluate(() => {
      const d = new Date(); d.setDate(d.getDate() + 2); const ds = iso(d);
      db.jobs.push({ id: 'j1', created: Date.now(), date: ds, time: '09:30', title: 'Caldaia', client: 'Rossi', address: 'Via Roma 1', status: 'programmato', minutes: 0, amount: 0, paid: false });
      db.jobs.push({ id: 'j2', created: Date.now(), date: ds, time: '', title: 'Scarico', client: '', status: 'programmato', minutes: 0, amount: 0, paid: false });
      db.jobs.push({ id: 'j3', created: Date.now(), date: ds, time: '', title: 'Senza avvisi', reminders: [], status: 'programmato', minutes: 0, amount: 0, paid: false });
      save(); render();
    });
    await p.waitForTimeout(3000);
    return [ctx, p];
  };
  const layers = p => p.locator('.ask-wrap, .sheet-wrap').count();

  /* ---------- Android ---------- */
  let [ctx, p] = await start({ ...devices['Pixel 7'] }, 'android');
  await p.locator('#tabs [data-id=lavori]').tap(); await p.waitForTimeout(300); // un tocco: attiva il tasto Indietro
  await p.evaluate(() => A.openJob('j3')); await p.waitForTimeout(300);
  await p.evaluate(() => jobForm(getJob('j3'))); await p.waitForTimeout(300);
  ok('Android: finestra aperta', await layers(p) === 1);
  await p.goBack(); await p.waitForTimeout(400);
  ok('Indietro chiude la finestra', await layers(p) === 0);
  ok('...e resta nella pagina del lavoro', await p.evaluate(() => S.jobId === 'j3'));
  await p.goBack(); await p.waitForTimeout(400);
  ok('Indietro torna dal lavoro all\'elenco', await p.evaluate(() => !S.jobId && S.tab === 'lavori'));
  await p.goBack(); await p.waitForTimeout(400);
  ok('Indietro torna a Inizio', await p.evaluate(() => S.tab === 'home'));
  await p.goBack(); await p.waitForTimeout(300);
  ok('in Inizio avvisa "premi ancora"', (await p.locator('.toast').allTextContents()).join().includes('Premi ancora'));
  // conferma "Sei sicuro?" chiusa da Indietro = annulla
  await p.locator('#fab').tap(); await p.waitForTimeout(300);
  let r = p.evaluate(() => askConfirm('Prova', 'x')); await p.waitForTimeout(200);
  await p.goBack(); await p.waitForTimeout(300);
  ok('Indietro su "Sei sicuro?" = annulla', (await r) === false);
  await p.goBack(); await p.waitForTimeout(300);
  ok('...poi chiude il menu +', await layers(p) === 0);
  // calendario su Android: link di Google Calendar
  await p.locator('#fab').tap(); await p.waitForTimeout(200); await p.goBack(); await p.waitForTimeout(300);
  await p.evaluate(() => A.tab('agenda'));
  ok('banner calendario senza "iPhone"', !(await p.locator('.hint', { hasText: 'Calendario' }).first().textContent()).includes('iPhone'));
  await p.evaluate(() => A.calPendingAdd()); await p.waitForTimeout(300);
  const links = await p.locator('[data-gc]').evaluateAll(a => a.map(x => x.href));
  ok('2 impegni con link Google Calendar', links.length === 2 && links.every(h => h.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE')), links[0]);
  ok('orario giusto nel link', /dates=\d{8}T093000%2F\d{8}T103000/.test(links[0]) && links[0].includes('Via+Roma'), links[0]);
  ok('giornata intera nel link', /dates=\d{8}%2F\d{8}(&|$)/.test(links[1]), links[1]);
  await p.screenshot({ path: require('os').tmpdir() + '/android-cal.png' });
  await p.route('https://calendar.google.com/**', rt => rt.fulfill({ body: 'ok' }));
  const [pop] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-gc="0"]').tap()]); await pop.close();
  await p.waitForTimeout(200);
  ok('impegno segnato come aggiunto', await p.evaluate(() => calState(getJob('j1')) === 'ok'));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('[data-file]').tap()]);
  ok('file .ics scaricabile', /\.ics$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await p.locator('.ask-wrap [data-no]').tap(); await p.waitForTimeout(300);
  ok('nessun impegno ancora da aggiungere', await p.evaluate(() => !calPending().length));
  // installazione: il browser offre l'installazione
  await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window._prompted = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await p.waitForTimeout(300);
  ok('consiglio "Installa" su Android', await p.locator('[data-a=installApp]').isVisible());
  await p.locator('[data-a=installApp]').tap(); await p.waitForTimeout(300);
  ok('tasto Installa apre la richiesta del telefono', await p.evaluate(() => window._prompted === 1));
  ok('tocco lungo: testo non selezionabile sul telefono', await p.evaluate(() => getComputedStyle(document.querySelector('#title')).userSelect === 'none'));
  await ctx.close();

  /* ---------- Computer ---------- */
  [ctx, p] = await start({ viewport: { width: 1440, height: 900 } }, 'computer');
  await p.click('#fab'); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('Esc chiude il menu +', await layers(p) === 0);
  await p.evaluate(() => jobForm(getJob('j3'))); await p.waitForTimeout(300);
  await p.locator('.sheet-wrap input[name=title]').fill('Caldaia nuova'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('Esc chiude la scheda e salva', await layers(p) === 0 && await p.evaluate(() => getJob('j3').title === 'Caldaia nuova'));
  await p.evaluate(() => A.openJob('j3')); await p.waitForTimeout(300);
  await p.goBack(); await p.waitForTimeout(300);
  ok('Indietro del browser torna dalla pagina del lavoro', await p.evaluate(() => !S.jobId));
  ok('testo selezionabile col mouse', await p.evaluate(() => getComputedStyle(document.querySelector('#title')).userSelect !== 'none'));
  await p.evaluate(() => A.addToCal('j1')); await p.waitForTimeout(300);
  ok('computer: calendario con Google Calendar o file', await p.locator('[data-gc]').count() === 1 && await p.locator('[data-file]').count() === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await ctx.close();

  /* ---------- iPhone: come prima ---------- */
  [ctx, p] = await start({ ...devices['iPhone 13'] }, 'iphone');
  ok('iPhone: consiglio di installazione di Safari', await p.locator('.hint', { hasText: 'Aggiungi alla schermata Home' }).count() === 1);
  await p.evaluate(() => A.tab('agenda'));
  ok('iPhone: banner parla del Calendario dell\'iPhone', (await p.locator('.hint', { hasText: 'Calendario' }).first().textContent()).includes('iPhone'));
  await p.evaluate(() => { window._open = 0; window.addJobsToCal_t = 1; }); 
  ok('iPhone: niente elenco Google Calendar', await p.evaluate(() => { const o = window.openIcs; let called = 0; window.openIcs = () => { called = 1; }; try { addJobsToCal([getJob('j1')]); } finally { window.openIcs = o; } return called === 1 || !document.querySelector('[data-gc]'); }));
  await ctx.close();

  ok('nessun errore JS', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`);
  await b.close();
})();
