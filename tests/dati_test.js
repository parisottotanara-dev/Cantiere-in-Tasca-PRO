// Prova della v23 con più telefoni: ore di ognuno, cestino, numeri di fattura doppi, cambio del titolare.
// Serve il simulatore (vedi tests/impresa_test.js). Uso: node tests/dati_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms)), run = Date.now().toString(36);
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, FS = 'http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/';
const crea = async (col, id, f) => { const r = await fetch(`${FS}${col}?documentId=${id}`, { method: 'POST', headers: H, body: JSON.stringify({ fields: f }) }); if (!r.ok) throw new Error(col + ' ' + r.status); };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
(async () => {
  const b = await chromium.launch(), errs = [];
  const until = async (p, f, a, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(200); } return false; };
  const phone = async n => {
    const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} });
    await c.route(/^https:\/\/wa\.me\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
    const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('dialog', d => { p.last = d.message(); d.accept(); }); return p;
  };
  const login = async (p, n) => { const e = `${n}.${run}@prova.it`; await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', e); await p.fill('.sy-email [name=pw]', 'prova1234'); await p.click('.sy-email [data-new]'); await conferma(p, e); };
  const sync = async (...ps) => { for (const p of ps) { await p.evaluate(() => syPush()); await until(p, () => !SY.busy && SY.waiting === 0 && !syChanges().length); } };
  const off = async (v, ...ps) => { for (const p of ps) await p.context().setOffline(v); };
  const main = p => p.locator('#main').innerText();
  const yes = async p => { await p.locator('.ask [data-ok]').click(); await wait(300); };

  // ---- impresa con amministrazione, responsabile, due operai
  const k = 'Dat' + run + 'abcdefghijklmnop'; await crea('abilitate', k, { nome: { stringValue: 'Edil Prova' } });
  const T = await phone('titolare'); await T.goto(URL); await T.click('#welcome [data-trade=idraulico]'); await login(T, 'tit');
  await T.waitForSelector('.ask [data-new]', { timeout: 30000 }); await T.fill('.ask [data-n]', 'Edil Prova'); await T.fill('.ask [data-k]', k); await T.click('.ask [data-new]');
  ok('impresa creata', await until(T, () => syncOn() && SY.st.owner && SY.waiting === 0));
  await T.evaluate(async png => {
    team().members.push({ id: 'amm', name: 'Giulia', role: 'amministrazione', active: true }, { id: 'capo', name: 'Marco', role: 'capocantiere', active: true }, { id: 'op1', name: 'Luca', role: 'operaio', active: true }, { id: 'op2', name: 'Paolo', role: 'operaio', active: true });
    const J = (id, x) => Object.assign({ id, title: 'Lavoro ' + id, client: 'Rossi', phone: '333', date: today(), time: '08:00', status: 'programmato', amount: 1000, boss: 'capo', crew: ['op1', 'op2'], by: 'titolare', minutes: 0 }, x);
    await idbSet('att:foto1', png);
    db.jobs.push(J('j1'), J('j2', { photos: [{ id: 'foto1', tag: 'prima', at: 1 }], paid: true, paidDate: today() }), J('j3', { minutes: 30 }), J('c1', { multi: true, end: today(), time: '' }));
    db.materials.push({ id: 'm2', name: 'Tubo', qty: 2, unitCost: 5, date: today(), jobId: 'j2' });
    db.bolle.push({ id: 'b2', number: '2026/1', client: 'Rossi', date: today(), jobId: 'j2', lines: [], by: 'titolare' });
    save(); render();
  }, PNG); await sync(T);
  const enter = async m => {
    const h = await T.evaluate(async m => { const c = coCode(); await coDoc('invites/' + c).set({ mid: m, name: member(m).name, role: member(m).role, lv: coLv(member(m)), exp: firebase.firestore.Timestamp.fromMillis(Date.now() + 36e5) }); return '#invito=' + SY.st.cid + '.' + c; }, m);
    const p = await phone(m); await p.goto(URL + h); await p.waitForSelector('[data-w=email]'); await login(p, m);
    ok(m + ': entrato', await until(p, () => syncOn() && SY.waiting === 0 && db.jobs.length === 4)); return p;
  };
  const [G, C, O1, O2] = await Promise.all(['amm', 'capo', 'op1', 'op2'].map(enter));

  // ---- ore: tutti senza rete, dai campi e dai pulsanti veri
  await off(true, C, O1, O2);
  for (const [p, h] of [[O1, 1], [O2, 2]]) { await p.evaluate(() => A.openJob('j1')); await p.fill('#tH', String(h)); await wait(100); }
  await C.evaluate(() => A.openJob('c1')); await C.click('[data-a=addTime][data-id="60"]');
  await O1.evaluate(() => A.openJob('c1')); await O1.click('[data-a=addTime][data-id="240"]');
  await O1.evaluate(() => A.openJob('j3')); await O1.click('[data-a=addTime][data-id="30"]');
  await O2.evaluate(() => { A.openJob('j3'); A.timer('j3'); getJob('j3').timers.op2 = Date.now() - 45 * 60000; save(); render(); });
  ok('cronometro: chi l\'ha acceso vede Ferma', await O2.locator('[data-a=timer].danger').count() === 1);
  await off(false, C, O1, O2); await sync(C, O1, O2);
  ok('ORE: 1 ora + 2 ore senza rete = 3 ore dal titolare', await until(T, () => jobMinutes(getJob('j1')) === 180), await T.evaluate(() => JSON.stringify(getJob('j1').hrs)));
  ok('ORE: anche sui telefoni degli operai', await until(O1, () => jobMinutes(getJob('j1')) === 180) && await until(O2, () => jobMinutes(getJob('j1')) === 180));
  ok('ORE cantiere: 1 + 4 nello stesso giorno = 5', await until(T, () => dayMin(getJob('c1'), today()) === 300));
  ok('ORE vecchie (30 min) + 30 + cronometro 45 = 105', await until(T, () => Math.round(jobMinutes(getJob('j3'))) === 105), await T.evaluate(() => JSON.stringify([getJob('j3').minutes, getJob('j3').hrs, getJob('j3').timers])));
  ok('il cronometro di un altro non risulta acceso a me', await O1.evaluate(() => !timerOn(getJob('j3'))));
  await T.evaluate(() => A.completeJob('j3')); await wait(600); await T.evaluate(() => { document.querySelectorAll('.ask-wrap').forEach(x => x.remove()); });
  ok('completato: ferma anche i cronometri degli altri', await T.evaluate(() => runMin(getJob('j3')) === 0 && Math.round(getJob('j3').hrs.op2) === 45));
  await T.evaluate(() => A.openJob('j1')); const tj = await main(T);
  ok('titolare: vede chi ha fatto quanto', /Luca\s+1 h/.test(tj) && /Paolo\s+2 h/.test(tj) && /3 h/.test(tj), tj.slice(0, 400));
  if (process.env.FOTO) { await T.locator('[data-a=timer]').scrollIntoViewIfNeeded(); await T.screenshot({ path: process.env.FOTO + '/ore.png' }); }
  await T.click('[data-a=hrsFix]'); await T.fill('[name=h_op2]', '4'); await T.locator('.sheet-head [data-x]').click(); await sync(T);
  ok('titolare corregge le ore di Paolo: 1 + 4 = 5', await until(O2, () => jobMinutes(getJob('j1')) === 300));
  await T.evaluate(() => A.editJob('j1')); await T.fill('.sheet [name=notes]', 'nota'); await T.locator('.sheet-head [data-x]').click(); await wait(1200); await T.evaluate(() => document.querySelectorAll('.ask-wrap').forEach(x => x.remove())); // "Vuoi gli avvisi?"
  ok('modificare il lavoro non tocca le ore', await T.evaluate(() => jobMinutes(getJob('j1')) === 300));
  await O1.evaluate(() => A.openJob('j1')); await O1.click('[data-a=resetTime]'); await yes(O1); await sync(O1);
  ok('operaio azzera solo le sue', await until(T, () => jobMinutes(getJob('j1')) === 240));
  const mese = p => p.evaluate(() => { const r = {}; hoursRows(today().slice(0, 7)).forEach(x => { r[x.who] = Math.round((r[x.who] || 0) + x.min); }); return r; }), mT = await mese(T), mG = await mese(G), m1 = await mese(O1);
  ok('ORE DEL MESE: Luca 4 h + 30 min, Paolo 4 h + 45 min, Marco 1 h, anche in amministrazione', mT.op1 === 270 && mT.op2 === 285 && mT.capo === 60 && mT['-'] === 30 && await until(G, x => { const r = {}; hoursRows(today().slice(0, 7)).forEach(y => { r[y.who] = Math.round((r[y.who] || 0) + y.min); }); return JSON.stringify(r) === x || Object.keys(JSON.parse(x)).every(k => r[k] === JSON.parse(x)[k]); }, JSON.stringify(mT)), JSON.stringify([mT, mG]));
  ok('ORE DEL MESE: l\'operaio vede solo le sue', m1.op1 === 270 && Object.keys(m1).length === 1, JSON.stringify(m1));
  ok('operaio: non corregge le ore degli altri', await O1.evaluate(() => permGuard('hrsFix', 'j1')) && !(await O1.locator('[data-a=hrsFix]').count()));

  // ---- cestino: elimina il responsabile (che non vede i prezzi), recupera il titolare
  await C.evaluate(() => { A.delJob('j2'); }); await wait(300);
  ok('conferma: parla del cestino', /cestino per 30 giorni/.test(await C.locator('.ask').innerText())); await yes(C); await sync(C);
  ok('eliminato: sparisce dal titolare', await until(T, () => !getJob('j2') && !getMat('m2') && db.bolle[0].jobId === ''));
  ok('eliminato: sparisce dall\'operaio', await until(O1, () => !getJob('j2')));
  ok('cestino solo per il titolare', await C.evaluate(() => permGuard('trashOpen')));
  await T.evaluate(() => { for (const k of ['att:foto1', 'th:foto1']) idbDel(k); });
  await T.click('.tab[data-id=home]'); await T.click('.hb-r'); await T.click('[data-a=trashOpen]'); await until(T, () => CEST.items && CEST.items.length === 2);
  const tr = await main(T);
  ok('cestino: lavoro, chi l\'ha eliminato e materiale collegato', /Lavoro j2/.test(tr) && /da Marco/.test(tr) && /un'altra scheda collegata/.test(tr), tr);
  if (process.env.FOTO) await T.screenshot({ path: process.env.FOTO + '/cestino.png' });
  await T.click('[data-a=trashBack]'); await until(T, () => !!getJob('j2')); await sync(T);
  ok('recuperato: importo, pagamento, cliente, squadra, materiale con prezzo, bolla ricollegata', await T.evaluate(() => { const j = getJob('j2'), m = getMat('m2'); return j.amount === 1000 && j.paid && j.client === 'Rossi' && j.crew.length === 2 && !j._del && m && m.unitCost === 5 && db.bolle[0].jobId === 'j2'; }), await T.evaluate(() => JSON.stringify([getJob('j2'), getMat('m2'), db.bolle])));
  ok('recuperata anche la foto', await until(T, async () => !!(await idbGet('att:foto1'))) && await T.evaluate(() => getJob('j2').photos.length === 1 && !(db.bolle[0].photos || []).length));
  ok('recuperato: torna a responsabile e operai', await until(C, () => !!getJob('j2') && getJob('j2').amount === undefined) && await until(O1, () => !!getJob('j2')));
  // operaio senza rete modifica mentre viene eliminato; poi svuota
  await T.evaluate(() => { A.delBolla('b2'); }); await wait(300); await yes(T); await T.evaluate(() => { A.delJob('j2'); }); await wait(300); await yes(T); await sync(T);
  await T.evaluate(() => A.trashOpen()); await until(T, () => CEST.items && CEST.items.length === 3); await T.click('[data-a=trashEmpty]'); await wait(200); await yes(T);
  ok('svuotato: il contenuto non è più online, nemmeno prezzi e foto', await until(T, async () => { const g = async p => { const d = await coDoc(p).get({ source: 'server' }); return d.exists ? d.data().j : ''; }; return !(await g('jobs/j2')) && !(await g('jobs_p/j2')) && !(await g('jobs_c/j2')) && !(await coDoc('att/foto1_0').get({ source: 'server' })).exists && CEST.items && !CEST.items.length; }));
  // più di 30 giorni
  await T.evaluate(async () => { const TS = firebase.firestore.FieldValue.serverTimestamp(); await coDoc('moves/vecchio').set({ j: JSON.stringify({ id: 'vecchio', _del: { at: Date.now() - 31 * 864e5 } }), ts: TS, del: true, crew: ['*'], by: SY.st.uid }); });
  await T.evaluate(() => A.trashOpen());
  ok('dopo 30 giorni non si vede più e si cancella', await until(T, async () => CEST.items && !CEST.items.length && !(await coDoc('moves/vecchio').get({ source: 'server' })).data().j));
  // cancella tutto e recupera
  await T.evaluate(() => { window.prompt = () => 'CANCELLA'; A.wipe(); }); await wait(300); await yes(T); await until(T, () => !db.jobs.length); await sync(T);
  ok('cancella tutto: spariscono a tutti', await until(G, () => !db.jobs.length));
  await T.evaluate(() => A.trashOpen()); await until(T, () => CEST.items && CEST.items.length >= 4); await T.locator('[data-a=trashBack]').first().click(); await until(T, () => db.jobs.length === 3); await sync(T);
  ok('cancella tutto: si recupera in un colpo', await until(G, () => db.jobs.length === 3 && getJob('j1').amount === 1000 && jobMinutes(getJob('j1')) === 240), JSON.stringify(await Promise.all([T, G].map(p => p.evaluate(() => [SY.status, SY.err, SY.waiting, SY.busy, syChanges().map(x => x[0]), db.jobs, CEST.items && CEST.items.length, CEST.err])))) + T.last);

  // ---- fatture doppie
  await T.evaluate(() => { team().members.length < 2 && 0; }); await off(true, T, G);
  const inv = (p, id) => p.evaluate(id => { const f = newInvoice({ id, date: today(), status: 'generata', clTipo: 'privato', clNome: 'Cliente ' + id }); f.num = String(nextInvNum(invYear(f), f)); db.fatture.push(f); save(); return f.num; }, id);
  ok('senza rete prendono lo stesso numero', await inv(T, 'fa') === '1' && await inv(G, 'fb') === '1');
  await off(false, T, G); await sync(T, G); await until(T, () => db.fatture.length === 2); await until(G, () => db.fatture.length === 2);
  for (const [n, p] of [['titolare', T], ['amministrazione', G]]) {
    await p.click('.tab[data-id=agenda]'); ok(n + ': avviso in agenda', /Fatture con lo stesso numero: 1\//.test(await main(p)));
    await p.click('[data-a=invDupShow]'); ok(n + ': segnate nell\'elenco', await p.locator('.chip.red', { hasText: 'Numero doppio' }).count() === 2);
  }
  if (process.env.FOTO) await T.screenshot({ path: process.env.FOTO + '/fatture.png' });
  await G.evaluate(() => A.openInv('fb')); ok('dentro la fattura: dice cosa fare', /metti il n\. 2/.test(await main(G)));
  await G.evaluate(() => { getInv('fb').num = '2'; save(); }); await sync(G);
  ok('corretta: l\'avviso sparisce', await until(T, () => !invDupBanner()));
  // fattura emessa
  await G.evaluate(() => { const f = getInv('fb'); f.status = 'commercialista'; save(); }); await sync(G);
  await G.evaluate(() => { A.invIssued('fb'); }); await wait(300); await yes(G); await sync(G);
  ok('amministrazione: la segna emessa', await until(T, () => getInv('fb').status === 'emessa' && getInv('fb').log.some(l => /Emessa/.test(l.t))));
  const dir = await G.evaluate(async () => { try { await coDoc('fatture/fb').set({ j: '{"id":"fb"}', ts: firebase.firestore.FieldValue.serverTimestamp(), del: false, crew: ['*'], by: SY.st.by['fatture/fb'] }); return 'scritto'; } catch (e) { return e.code; } });
  ok('emessa: il database rifiuta l\'amministrazione', dir === 'permission-denied', dir);
  await G.evaluate(() => A.openInv('fb')); await G.click('[data-a=invCons]'); const dom = await G.locator('.ask').innerText();
  ok('conservazione: chiede conferma con il nome', /Giulia/.test(dom), dom); await yes(G); await sync(G);
  ok('conservazione: l\'amministrazione la spunta anche se emessa, il titolare la vede', await until(T, () => invConsOk(getInv('fb')) && invConsLog(getInv('fb')).length === 1));
  await T.evaluate(() => A.openInv('fb')); ok('conservazione: c\'è scritto chi e quando', /Spunta messa da Giulia/.test(await main(T)) && await T.locator('[data-a=invCons]').isChecked());
  await T.click('[data-a=invCons]'); await T.locator('.ask [data-no]').click(); await wait(300); ok('conservazione: annullando non cambia niente', await T.evaluate(() => invConsLog(getInv('fb')).length === 1) && await T.locator('[data-a=invCons]').isChecked());
  await T.click('[data-a=invCons]'); await yes(T); await sync(T); await G.evaluate(() => A.openInv('fb'));
  ok('conservazione: tolta dal titolare, restano scritti tutti e due', await until(G, () => !invConsOk(getInv('fb')) && /Spunta tolta da/.test(document.querySelector('#main').innerText) && /Spunta messa da Giulia/.test(document.querySelector('#main').innerText)));
  if (process.env.FOTO) { await G.locator('.cons-log').scrollIntoViewIfNeeded(); await G.locator('.card', { has: G.locator('.cons-log') }).screenshot({ path: process.env.FOTO + '/conservazione.png' }); }
  ok('conservazione: la fattura emessa non è stata toccata', await G.evaluate(() => !syChanges().length && SY.status !== 'error' && getInv('fb').status === 'emessa'));
  await G.evaluate(() => { getInv('fb').causale = 'cambiata'; save(); syPush(); }); await wait(1500);
  ok('emessa: niente invii bloccati né errori', await G.evaluate(() => SY.status !== 'error' && !syChanges().length));

  // ---- niente promemoria del backup in agenda (deciso dal titolare il 25/12)
  await T.click('.tab[data-id=agenda]'); ok('agenda: nessun promemoria del backup', !/backup/i.test(await main(T)));

  // ---- cambio del titolare: solo il proprietario dell'app
  const P = await phone('proprietario'); await P.goto(URL); await P.click('#welcome [data-trade=idraulico]'); await login(P, 'prop'); await P.waitForSelector('.ask [data-new]', { timeout: 30000 });
  await crea('proprietari', await P.evaluate(() => SY.user.uid), { nome: { stringValue: 'p' } }); await P.reload(); await P.waitForTimeout(1500);
  await until(P, () => !!document.querySelector('[data-adm]')); await P.click('[data-adm]'); await P.waitForSelector(`[data-pass="${k}"]`); await P.click(`[data-pass="${k}"]`); await wait(200);
  ok('proprietario: avvisato di controllare chi è', /telefona al titolare/.test(await P.locator('.ask').last().innerText()));
  await P.locator('.ask [data-ok]').last().click(); await P.waitForSelector('.ask h2:has-text("Link pronto")');
  const [wa] = await Promise.all([P.context().waitForEvent('page'), P.locator('.ask [data-ok]').last().click()]); await wa.waitForLoadState().catch(() => {});
  const link = decodeURIComponent(wa.url()).match(/#titolare=[A-Za-z0-9]+/)[0]; await wa.close();
  ok('proprietario: vede il cambio in attesa', /in attesa/.test(await P.locator('.adm').innerText()));
  // Giulia (già collegata) prima annulla, poi accetta
  await G.goto('about:blank'); await G.goto(URL + link); await G.waitForSelector('.ask [data-no]', { timeout: 30000 }); await G.click('.ask [data-no]');
  ok('se annulla resta com\'era', await until(G, () => syncOn() && !SY.st.owner && SY.waiting === 0 && db.jobs.length === 3));
  await G.goto('about:blank'); await G.goto(URL + link); await G.waitForSelector('.ask [data-ok]', { timeout: 30000 }); await G.click('.ask [data-ok]');
  ok('nuovo titolare: vede tutto', await until(G, () => syncOn() && SY.st.owner && SY.waiting === 0 && db.jobs.length === 3 && isBoss() && getJob('j1').amount === 1000), G.last);
  ok('nuovo titolare: nome giusto in squadra, vecchia scheda disattivata', await until(G, () => bossMember().name === 'Giulia' && member('amm').active === false));
  ok('vecchio titolare: fuori, avvisato', await until(T, () => !syncOn() && !db.jobs.length) && /titolarità/.test(T.last || ''), T.last);
  await sync(G); await G.evaluate(() => { getJob('j1').title = 'Nuova gestione'; save(); }); await sync(G);
  ok('la squadra continua a lavorare', await until(O1, () => getJob('j1').title === 'Nuova gestione'));
  await P.locator('.adm [data-x]').click(); await P.click('[data-adm]'); await until(P, () => /Titolare cambiato/.test(document.querySelector('.adm').innerText));
  ok('proprietario: vede chi è il nuovo titolare', new RegExp('Titolare cambiato il .*amm\\.' + run).test(await P.locator('.adm').innerText()), await P.locator('.adm').innerText());
  if (process.env.FOTO) await P.screenshot({ path: process.env.FOTO + '/titolare.png' });
  const X = await phone('furbo'); await X.goto(URL + link); await X.waitForSelector('[data-w=email]'); await login(X, 'furbo'); await until(X, () => !SY.linking && !SY.user, null, 15000);
  ok('link già usato: non vale più', /già stato usato/.test(X.last || ''), X.last);

  // ---- senza account: cestino sul telefono
  const S = await phone('solo'); await S.goto(URL); await S.click('#welcome [data-trade=idraulico]'); await S.click('[data-w=trial]');
  await S.evaluate(() => { db.jobs.push({ id: 's1', title: 'Solo', date: today(), status: 'programmato', minutes: 60, amount: 10 }); save(); A.openJob('s1'); });
  ok('da solo: ore come prima (60 già scritte)', await S.inputValue('#tH') === '1'); await S.click('[data-a=addTime][data-id="60"]');
  ok('da solo: 1 + 1 = 2, senza elenco di persone', await S.evaluate(() => jobMinutes(getJob('s1')) === 120 && !hrsWho(getJob('s1')).length));
  await S.evaluate(() => A.editJob('s1')); await S.fill('.sheet [name=h]', '3'); await S.locator('.sheet-head [data-x]').click(); await wait(1200);
  ok('da solo: ore dal modulo', await S.evaluate(() => jobMinutes(getJob('s1')) === 180));
  await S.evaluate(() => { document.querySelectorAll('.ask-wrap').forEach(x => x.remove()); A.delJob('s1'); }); await wait(200); await yes(S); await S.reload(); await wait(600);
  await S.click('.tab[data-id=home]'); await S.click('.hb-r'); await S.click('[data-a=trashOpen]'); await S.click('[data-a=trashBack]');
  ok('da solo: recuperato anche dopo aver chiuso l\'app', await until(S, () => getJob('s1') && jobMinutes(getJob('s1')) === 180 && !db.trash.length));

  ok('nessun errore JS', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
