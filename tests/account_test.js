// Sezione Account (v33): che cosa vedono titolare e dipendenti, dove portano i riquadri, Riepilogo solo numeri.
// Uso: node tests/account_test.js http://localhost:8805/   (non serve il simulatore)
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8805/', FOTO = process.env.FOTO;
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x === undefined ? '' : JSON.stringify(x))); };
(async () => {
  const b = await chromium.launch(), errs = [], c = await b.newContext({ ...devices['iPhone 13'] }), p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.click('#welcome [data-trade=idraulico]'); await p.click('[data-w=trial]'); await p.waitForTimeout(300);
  const title = () => p.locator('#title').innerText(), main = async () => (await p.locator('#main').innerText()).replace(/\s+/g, ' '), acc = async () => { await p.click('.tab[data-id=home]'); await p.click('#acc'); };
  const foto = n => FOTO ? p.screenshot({ path: FOTO + '/conto-' + n + '.png', fullPage: true }) : null, wide = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.acc-t,.acc-ms button,.acc-hero')].every(x => x.scrollWidth <= x.clientWidth + 1));
  await acc(); let t = await main(); ok('app vuota: si apre, senza numeri strani, e propone il backup', await title() === 'Account' && /Aggiungi chi lavora con te/.test(t) && /Ripristina i miei dati/.test(t) && !/NaN|undefined|null/.test(t), t);
  ok('senza account: si può entrare da qui', await p.locator('[data-a=syGoogle]').count() === 1 && await p.locator('[data-a=syLogout]').count() === 0);
  await p.evaluate(() => { const d = today(), tm = team(); bossMember().name = 'Marco Rossi'; biz(); db.settings.biz = Object.assign(db.settings.biz || {}, { name: 'Rossi Impianti' });
    tm.members.push({ id: 'op1', name: 'Luca Bianchi', role: 'operaio', active: true, phone: '333 000 0000', email: 'luca@esempio.it' }, { id: 'op2', name: 'Paolo Verdi', role: 'operaio', active: true }, { id: 'amm', name: 'Giulia Neri', role: 'amministrazione', active: true }, { id: 'ex', name: 'Ivan Ex', role: 'operaio', active: false });
    const J = (id, x) => Object.assign({ id, title: 'Lavoro ' + id, client: 'Rossi', date: d, time: '', status: 'programmato', amount: 1000, crew: ['op1'], by: 'titolare', minutes: 0 }, x);
    db.jobs.push(J('a', { status: 'completato', paid: true, paidDate: d, hrs: { op1: 120 } }), J('b', { hrs: { op1: 90, op2: 60 } }), J('c'), J('v', { status: 'completato', date: '2025-01-10' }), J('z', { crew: ['op2'] })); save(); A.tab('home'); });
  ok('cerchio con le iniziali in Inizio', await p.locator('#acc').innerText() === 'MR'); await foto('inizio');
  await acc(); t = await main(); ok('titolare: nome, impresa e squadra con le ore', /Marco Rossi Titolare · Rossi Impianti/.test(t) && /Luca 3 h 30/.test(t) && /Paolo 1 h/.test(t) && /Giulia 0 h/.test(t), t); ok('chi è disattivato non è tra i cerchi', !/Ivan/.test(t)); await foto('titolare');
  ok('nelle altre pagine il cerchio non c\'è, e resta acceso Inizio', !(await p.locator('#acc').isVisible()) && await p.locator('.tab.on').innerText() === 'Inizio' && !(await p.locator('#fab').isVisible()));
  for (const [sel, tt] of [['.acc-t[data-a=teamOpen]', 'Squadra e permessi'], ['[data-a=histOpen]', /Cronologia/], ['[data-a=trashOpen]', /Cestino/], ['[data-id=backup]', 'Backup e dati'], ['[data-id=mestiere]', 'Mestiere'], ['.acc-ms [data-id=op1]', 'Luca Bianchi']]) {
    await p.click('#main ' + sel); const x = await title(); const giusto = tt instanceof RegExp ? tt.test(x) : x === tt; await p.click('#back'); ok('apre ' + tt + ' e torna in Account', giusto && await title() === 'Account', x);
  }
  for (const a of ['bizForm', 'notifForm', 'memberEdit', 'memberNew']) { await p.click('#main [data-a=' + a + ']'); ok('si apre il modulo: ' + a, await p.locator('.sheet-wrap').count() === 1); await p.evaluate(() => closeTopLayer()); await p.waitForTimeout(150); if (await p.locator('.ask-wrap [data-ok]').count()) await p.locator('.ask-wrap [data-ok]').click(); await p.evaluate(() => { document.querySelectorAll('.sheet-wrap,.ask-wrap').forEach(x => x.remove()); document.body.style.overflow = ''; A.tab('account'); }); }
  await p.click('#main [data-id=backup]'); t = await main(); ok('"Cancella tutti i dati" sta solo in Backup', /Cancella tutti i dati/.test(t) && await p.locator('[data-a=exportJson],[data-a=importJson],[data-a=exportCsv]').count() === 3); await p.click('#back'); ok('non nella pagina Account', !/Cancella tutti/.test(await main()));
  await p.click('#main [data-id=mestiere]'); ok('Mestiere: colori, manutenzioni e dichiarazioni', await p.locator('[data-a=tradePick]').count() === 1 && await p.locator('[data-mnlead]').count() === 1 && await p.locator('[data-dicoon]').count() === 1);
  await p.click('.tab[data-id=home]'); await p.click('.hb-r'); t = await main(); ok('Riepilogo: solo numeri', /Utile/.test(t) && /Pianificazione/i.test(t) && !/Backup|Intestazione|Squadra|mestiere|Versione/i.test(t), t); await foto('riepilogo'); await p.click('[data-a=period][data-id=confronto]'); ok('Riepilogo: anche il Confronto', !/Squadra/.test(await main()));
  // dipendente
  await p.evaluate(() => A.teamAs('op1')); await acc(); t = await main(); ok('dipendente: i suoi dati e i suoi numeri del mese', /Luca Bianchi Operaio/.test(t) && /333 000 0000 · luca@esempio.it/.test(t) && /Fatti 1 Da fare 2 Ore 3 h 30/.test(t), t); await foto('dipendente');
  ok('dipendente: niente soldi, squadra o impostazioni', !/€|Backup|Cestino|Intestazione|La squadra|Paolo|Modifica i miei/.test(t), t);
  await p.click('#main [data-id=perm]'); ok('dipendente: vede che cosa può fare', /Cosa puoi fare/i.test(await main())); await p.click('#back'); await p.click('[data-a=hoursWho]'); ok('dipendente: le sue ore', await title() === 'Le mie ore'); await p.click('#back');
  for (const x of ['acc:backup', 'acc:mestiere', 'team', 'trash']) { await p.evaluate(x => { S.page = x; render(); }, x); ok('dipendente: ' + x + ' chiusa anche forzando', await p.evaluate(() => S.page === null)); }
  await p.evaluate(() => A.tab('riepilogo')); ok('dipendente: dal Riepilogo finisce in Account', await title() === 'Account');
  await p.evaluate(() => { A.teamAsBoss(); A.teamAs('amm'); A.tab('home'); }); ok('ufficio: Riepilogo e Account separati', await p.locator('.hb-r').count() === 1 && await p.locator('#acc').isVisible()); await p.click('.hb-r'); t = await main(); ok('ufficio: Riepilogo con i numeri, senza dati personali', /Utile/.test(t) && !/Cosa puoi fare/i.test(t)); await p.evaluate(() => A.teamAsBoss()); ok('tornando al titolare si è nella scheda della persona', await title() === 'Giulia Neri');
  // squadra grande e nomi difficili
  await p.evaluate(() => { for (let i = 0; i < 20; i++) team().members.push({ id: 'n' + i, name: i % 2 ? '<b>Massimiliano</b> De Angelis' : 'Ω', role: 'operaio', active: true }); save(); A.tab('account'); }); ok('squadra di 23: sei cerchi e "Vedi tutti"', await p.locator('.acc-ms [data-a=memberOpen]').count() === 6 && /Vedi tutti \(23\)/.test(await main())); ok('i nomi non diventano codice', await p.locator('.acc-ms b b').count() === 0);
  for (const w of [320, 390, 768]) { await p.setViewportSize({ width: w, height: 740 }); ok('largo ' + w + ': niente esce dallo schermo', await wide()); }
  ok('nessun errore JS', !errs.length, errs);
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('ERRORE', e.message); process.exit(1); });
