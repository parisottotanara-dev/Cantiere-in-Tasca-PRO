// Cronologia delle modifiche (cronologia.js): chi ha fatto cosa, anche senza rete, vista solo dal titolare.
// Serve il simulatore (vedi tests/impresa_test.js). Uso: node tests/cronologia_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x))); };
const wait = ms => new Promise(r => setTimeout(r, ms)), run = Date.now().toString(36);
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, FS = 'http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/';
(async () => {
  const b = await chromium.launch(), errs = [];
  const until = async (p, f, a, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(200); } return false; };
  const phone = async (n, emu = true) => {
    const c = await b.newContext({ ...devices['iPhone 13'] }); if (emu) await c.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} });
    const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (/cronologia/.test(m.text()) && m.type() === 'warning') errs.push(n + ': ' + m.text()); });
    p.on('dialog', d => { p.last = d.message(); d.accept(d.type() === 'prompt' ? 'CANCELLA' : undefined); }); return p;
  };
  const main = async p => (await p.locator('#main').innerText()).replace(/\s+/g, ' ');
  const yes = async p => { await p.locator('.ask [data-ok]').last().click(); await wait(250); };
  const log = p => p.evaluate(() => (db.log || []).map(e => [e.act, e.kind, e.t, e.ch, e.n, e.mid]));
  const old = p => p.evaluate(() => { (db.log || []).forEach(e => { e.at -= 11 * 60000; }); }); // come se fossero passati 11 minuti
  const chiudi = async p => { await p.locator('.sheet-head [data-x]').last().click(); await wait(500); await p.evaluate(() => document.querySelectorAll('.ask-wrap').forEach(x => x.remove())); };

  // ================= Da solo, senza account
  const S1 = await phone('solo', false); await S1.goto(URL); await S1.click('#welcome [data-trade=idraulico]'); await S1.click('[data-w=trial]'); await wait(300);
  ok('app nuova: cronologia vuota', !(await log(S1)).length, await log(S1));
  await S1.evaluate(() => jobForm(null, today())); await S1.fill('.sheet [name=title]', 'Bagno'); await wait(700); await S1.fill('.sheet [name=title]', 'Bagno Rossi'); await S1.fill('.sheet [name=amount]', '900'); await chiudi(S1);
  let l = await log(S1); ok('lavoro nuovo scritto poco alla volta: una riga sola, col titolo finale', l.length === 1 && l[0][0] === 'new' && l[0][2] === 'Bagno Rossi', l);
  await old(S1); await S1.evaluate(() => A.editJob(db.jobs[0].id)); await S1.fill('.sheet [name=amount]', '1'); await wait(700); await S1.fill('.sheet [name=amount]', '1200'); await S1.fill('.sheet [name=notes]', 'Chiavi dal vicino'); await chiudi(S1);
  l = await log(S1); const e1 = l[1] || []; ok('modifica: importo prima e dopo, senza i passaggi in mezzo', l.length === 2 && e1[0] === 'edit' && e1[3].some(c => c[0] === 'Importo' && /900,00/.test(c[1]) && /1\.?200,00/.test(c[2])) && e1[3].some(c => c[0] === 'Note' && c[2] === 'Chiavi dal vicino') && e1[3].length === 2, l);
  await old(S1); await S1.evaluate(() => A.editJob(db.jobs[0].id)); await S1.fill('.sheet [name=address]', 'Via A'); await wait(700); await S1.fill('.sheet [name=address]', ''); await chiudi(S1);
  ok('cambiato e rimesso com\'era: nessuna riga', (await log(S1)).length === 2, await log(S1));
  await S1.evaluate(() => jobForm(null, today())); await S1.fill('.sheet [name=title]', 'Sbaglio'); await wait(700); await S1.fill('.sheet [name=title]', ''); await wait(700); await chiudi(S1);
  ok('modulo aperto e svuotato: nessuna riga', (await log(S1)).length === 2 && await S1.evaluate(() => db.jobs.length === 1), await log(S1));
  await S1.evaluate(() => { A.timer(db.jobs[0].id); }); ok('cronometro avviato: nessuna riga', (await log(S1)).length === 2, await log(S1));
  await S1.evaluate(() => { db.jobs[0].timers.titolare = Date.now() - 45 * 60000; A.timer(db.jobs[0].id); }); l = await log(S1); ok('ore segnate: c\'è la riga', /Ore/.test(JSON.stringify(l[2])) && /45 min/.test(JSON.stringify(l[2])), l);
  await S1.evaluate(() => { db.materials.push({ id: 'm1', name: 'Tubo', qty: 2, unitCost: 5, date: today(), jobId: db.jobs[0].id }); db.bolle.push({ id: 'b1', number: '2026/8', client: 'Rossi', date: today(), jobId: db.jobs[0].id, lines: [] }); save(); });
  await old(S1); let n0 = (await log(S1)).length; await S1.evaluate(() => { A.delJob(db.jobs[0].id); }); await wait(300); await yes(S1);
  l = (await log(S1)).slice(n0); ok('eliminare un lavoro: una riga, con le schede collegate, e niente riga per la bolla scollegata', l.length === 1 && l[0][0] === 'del' && l[0][1] === 'jobs' && l[0][4] === 1, l);
  await S1.reload(); await wait(700); n0 = (await log(S1)).length; ok('chiudendo l\'app la cronologia resta, e riaprendola non nasce niente', n0 === 6, await log(S1));
  await S1.click('.tab[data-id=home]'); await S1.click('.hb-r'); await S1.click('[data-a=histOpen]'); await wait(300); let t = await main(S1);
  ok('pagina: chi, cosa e quando', /Titolare ha eliminato il lavoro Bagno Rossi/.test(t) && /insieme a 1 materiale/.test(t) && /Oggi/i.test(t) && /\d\d:\d\d/.test(t), t);
  await S1.locator('.hist', { hasText: 'ha eliminato il lavoro' }).click(); await wait(400); ok('dalla riga si va al cestino', await S1.evaluate(() => S.page === 'trash'));
  await S1.click('[data-a=trashBack]'); await wait(400); l = await log(S1); ok('recuperato dal cestino: è scritto', l[l.length - 1][0] === 'back' && l[l.length - 1][1] === 'jobs', l.slice(-2));
  ok('dopo 30 giorni la riga sparisce da sola, prima no', await S1.evaluate(() => { db.log.push({ id: 'v31', at: Date.now() - 31 * 864e5, mid: 'titolare', act: 'del', kind: 'jobs', rec: 'z', t: 'Vecchio' }, { id: 'v29', at: Date.now() - 29 * 864e5, mid: 'titolare', act: 'del', kind: 'jobs', rec: 'z', t: 'Recente' }); save(); return !db.log.some(e => e.id === 'v31') && db.log.some(e => e.id === 'v29'); }) && /30 giorni/.test(await S1.evaluate(() => viewHist().html)));
  await S1.evaluate(() => { team().members.push({ id: 'op', name: 'Luca', role: 'operaio', active: true }); save(); }); await old(S1); await S1.evaluate(() => { member('op').p = { prezzi: 1 }; save(); });
  l = await log(S1); ok('permessi di una persona: prima e dopo', /Prezzi, costi e guadagni/.test(JSON.stringify(l[l.length - 1])) && /Li vede/.test(JSON.stringify(l[l.length - 1])), l[l.length - 1]);
  await S1.evaluate(() => { A.teamAs('op'); }); ok('operaio: niente cronologia, nemmeno forzando', await S1.evaluate(() => { const o = window.toast; window.toast = () => {}; const r = permGuard('histOpen') && permGuard('histFilter'); S.page = 'hist'; render(); window.toast = o; return r && S.page === null; }));
  await S1.evaluate(() => { getJob(db.jobs[0].id).notes = 'In anteprima'; save(); }); l = await log(S1); ok('in "Vedi l\'app come…" le modifiche restano del titolare', l[l.length - 1][5] === 'titolare', l[l.length - 1]);
  await S1.evaluate(() => { A.tab('riepilogo'); }); ok('chi non è titolare è avvisato che la cronologia esiste', /cronologia delle modifiche/.test(await main(S1)));
  await S1.evaluate(() => { A.teamAsBoss(); }); n0 = (await log(S1)).length; await S1.evaluate(() => { A.wipe(); }); await wait(300); await yes(S1); await wait(300);
  l = await log(S1); ok('"Cancella tutto" non cancella la cronologia', l.length > n0 && l[l.length - 1][0] === 'del', [n0, l.slice(-2)]);
  ok('la cronologia non finisce nel backup', await S1.evaluate(() => A.exportJson.toString().includes('log: []')));

  // ================= Impresa: titolare, amministrazione, operaio
  const k = 'Cro' + run + 'abcdefghijklmnop'; { const r = await fetch(FS + 'abilitate?documentId=' + k, { method: 'POST', headers: H, body: JSON.stringify({ fields: { nome: { stringValue: 'Edil Prova' } } }) }); if (!r.ok) throw new Error('abilita'); }
  const login = async (p, n, nuovo = true) => { const e = `${n}.${run}@prova.it`; await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', e); await p.fill('.sy-email [name=pw]', 'prova1234'); await p.click(nuovo ? '.sy-email [data-new]' : '.sy-email [data-in]'); if (nuovo) await conferma(p, e); };
  const T = await phone('titolare'); await T.goto(URL); await T.click('#welcome [data-trade=idraulico]'); await login(T, 'tit'); await T.waitForSelector('.ask [data-new]', { timeout: 30000 });
  await T.fill('.ask [data-n]', 'Edil Prova'); await T.fill('.ask [data-k]', k); await T.click('.ask [data-new]'); ok('impresa creata', await until(T, () => syncOn() && SY.st.owner && SY.waiting === 0));
  await T.evaluate(() => {
    bossMember().name = 'Bruno'; team().members.push({ id: 'amm', name: 'Giulia', role: 'amministrazione', active: true }, { id: 'capo', name: 'Marco', role: 'capocantiere', active: true }, { id: 'op1', name: 'Luca', role: 'operaio', active: true });
    db.jobs.push({ id: 'j1', title: 'Bagno Verdi', client: 'Verdi', address: 'Via Po 1', date: today(), time: '08:00', status: 'programmato', amount: 1000, boss: 'capo', crew: ['op1'], by: 'titolare', minutes: 0 });
    db.bolle.push({ id: 'b1', number: '2026/1', client: 'Verdi', date: today(), jobId: 'j1', lines: [], by: 'titolare', amount: 100, showAmount: true }); save(); render();
  });
  const sync = async p => { await p.evaluate(() => { SY.lp = coLogPush(SY.st, true); return SY.lp; }); await p.evaluate(() => syPush()); await until(p, () => !SY.busy && SY.waiting === 0 && !syChanges().length); };
  await sync(T);
  const enter = async m => {
    const h = await T.evaluate(async m => { const c = coCode(); await coDoc('invites/' + c).set({ mid: m, name: member(m).name, role: member(m).role, lv: coLv(member(m)), exp: firebase.firestore.Timestamp.fromMillis(Date.now() + 36e5) }); return '#invito=' + SY.st.cid + '.' + c; }, m);
    const p = await phone(m); await p.goto(URL + h); await p.waitForSelector('[data-w=email]'); await login(p, m); ok(m + ': entrato', await until(p, () => syncOn() && SY.waiting === 0 && db.jobs.length === 1)); return p;
  };
  const [G, C, O] = await Promise.all(['amm', 'capo', 'op1'].map(enter));
  await wait(1500); ok('ricevere i dati dell\'impresa non crea righe a nome di chi li riceve', (await Promise.all([G, C, O].map(log))).every(x => !x.length), await Promise.all([G, C, O].map(log)));

  await C.evaluate(() => { A.delBolla('b1'); }); await wait(300); await yes(C); await sync(C);
  await O.context().setOffline(true); await O.evaluate(() => { A.openJob('j1'); addMyMin(getJob('j1'), 90); getJob('j1').notes = 'Manca il sifone'; save(); }); const ho = await log(O);
  await T.evaluate(() => { getJob('j1').title = 'Bagno Verdi completo'; save(); }); await sync(T);
  ok('operaio senza rete: la riga aspetta sul telefono', ho.length === 1 && ho[0][5] === 'op1', ho);
  await O.context().setOffline(false); await until(O, () => navigator.onLine); await sync(O); await until(O, () => getJob('j1').title === 'Bagno Verdi completo');
  ok('unione delle modifiche: l\'operaio non risulta aver cambiato il titolo', await O.evaluate(() => !(db.log || []).some(e => JSON.stringify(e).includes('completo'))) && await until(T, () => getJob('j1').notes === 'Manca il sifone'));
  await G.evaluate(() => { A.togglePaid('j1'); }); await sync(G); await until(T, () => getJob('j1').paid === true);
  ok('le righe partite spariscono dai telefoni', await until(O, () => !(db.log || []).length) && await until(C, () => !(db.log || []).length) && await until(G, () => !(db.log || []).length), await Promise.all([G, C, O].map(log)));

  await T.click('.tab[data-id=home]'); await T.click('.hb-r'); await T.click('[data-a=histOpen]'); await until(T, () => HIST.items && !HIST.busy); t = await main(T);
  ok('TITOLARE: Marco ha eliminato la bolla', /Marco ha eliminato la bolla N\. 2026\/1 · Verdi/.test(t), t);
  ok('TITOLARE: Luca ha segnato ore e note', /Luca ha modificato il lavoro/.test(t) && /Ore di Luca 1 h 30/.test(t) && /Manca il sifone/.test(t), t);
  ok('TITOLARE: Giulia ha segnato il pagamento', /Giulia ha modificato il lavoro Bagno Verdi completo · Verdi Pagato no → sì/.test(t), t);
  ok('TITOLARE: ci sono anche le sue', /Bruno ha modificato il lavoro/.test(t) && /Bruno ha creato il lavoro/.test(t), t);
  ok('nessuna riga doppia', await T.evaluate(() => { const x = [...(db.log || []), ...HIST.items].filter(e => e.act === 'del' && e.kind === 'bolle'); return x.length === 1; }));
  ok('ricevere le modifiche degli altri non le attribuisce al titolare', await T.evaluate(() => [...(db.log || []), ...HIST.items].filter(e => e.mid === 'titolare').every(e => !/sifone|Ore di Luca|Pagato/.test(JSON.stringify(e)))));
  if (process.env.FOTO) await T.screenshot({ path: process.env.FOTO + '/cronologia.png' });
  await T.click('[data-a=histFilter][data-id=del]'); await wait(200); t = await main(T); ok('filtro Eliminati', /Marco ha eliminato/.test(t) && !/ha modificato|ha creato/.test(t), t);
  await T.click('[data-a=histFilter][data-id=""]'); await T.selectOption('[data-histwho]', 'op1'); await wait(200); t = await main(T); ok('filtro per persona', /Luca ha modificato/.test(t) && !/Marco ha|Giulia ha|Bruno ha/.test(t), t);

  // ---- il database: solo il titolare legge, nessuno cambia o firma per altri
  const prova = (p, f, a) => p.evaluate(async ([s, a]) => { try { await (0, eval)('(' + s + ')')(a); return 'PASSATO'; } catch (e) { return e.code || e.message; } }, [f.toString(), a]);
  const riga = `(mid, x) => ({ j: JSON.stringify(Object.assign({ mid, id: 'x', at: Date.now(), who: 'X', act: 'del', kind: 'jobs', rec: 'j1', t: 'Falso' }, x)), ts: firebase.firestore.FieldValue.serverTimestamp(), del: false, crew: [], by: SY.st.uid })`;
  await Promise.all([G, O].map(p => p.evaluate(r => { window._r = (0, eval)(r); }, riga))); await T.evaluate(r => { window._r = (0, eval)(r); }, riga);
  ok('DB: amministrazione e operaio non la leggono', (await prova(G, () => coCol('log').get())) === 'permission-denied' && (await prova(O, () => coCol('log').get())) === 'permission-denied');
  ok('DB: nessuno scrive a nome di un altro', (await prova(O, () => coDoc('log/falso1').set(_r('capo')))) === 'permission-denied' && (await prova(O, () => coDoc('log/falso2').set(_r('titolare')))) === 'permission-denied');
  ok('DB: a proprio nome sì', (await prova(O, () => coDoc('log/vero1').set(_r('op1')))) === 'PASSATO');
  ok('DB: una riga scritta non si cambia e non si cancella, nemmeno dal titolare', (await prova(O, () => coDoc('log/vero1').set(_r('op1', { t: 'Altro' })))) === 'permission-denied' && (await prova(T, () => coDoc('log/vero1').delete())) === 'permission-denied' && (await prova(T, () => coDoc('log/vero1').set(_r('titolare')))) === 'permission-denied');
  await prova(O, () => coDoc('log/furbo').set(Object.assign(_r('op1'), { j: '{"mid":"op1","id":"furbo","at":' + Date.now() + ',"act":"del","kind":"jobs","rec":"j1","t":"<img src=x onerror=alert(1)>","mid":"capo","who":"Marco"}' })));
  await T.evaluate(() => A.histOpen()); await until(T, () => HIST.items && !HIST.busy); ok('nome scritto due volte nella riga: vale chi l\'ha scritta davvero, e niente codice nella pagina', await T.evaluate(() => HIST.items.find(e => e.id === 'furbo').mid === 'op1' && !document.querySelector('#main img')));

  // ---- dopo 30 giorni si cancella davvero dal database, anche se il titolare non apre mai la cronologia
  for (const [id, g] of [['vecchia', 40], ['giovane', 20]]) { const r = await fetch(FS + 'companies/' + k + '/log?documentId=' + id, { method: 'POST', headers: H, body: JSON.stringify({ fields: { j: { stringValue: JSON.stringify({ mid: 'op1', id, at: Date.now() - g * 864e5, who: 'Luca', act: 'del', kind: 'jobs', rec: 'j', t: 'Riga ' + id }) }, ts: { timestampValue: new Date(Date.now() - g * 864e5).toISOString() }, del: { booleanValue: false }, crew: { arrayValue: {} }, by: { stringValue: 'x' } } }) }); if (!r.ok) throw new Error('riga ' + r.status); }
  const cE = async id => (await fetch(FS + 'companies/' + k + '/log/' + id, { headers: H })).status === 200;
  await T.evaluate(() => { SY.st.logPurge = 0; S.page = null; A.tab('home'); return syPush(); }); for (let i = 0; i < 40 && await cE('vecchia'); i++) await wait(250);
  ok('DB: a 40 giorni è cancellata, a 20 no, le nuove restano', !(await cE('vecchia')) && await cE('giovane') && await cE('vero1'));
  await T.evaluate(() => A.histOpen()); await until(T, () => HIST.items && !HIST.busy); ok('pagina: la riga di 20 giorni c\'è, quella di 40 no', /Riga giovane/.test(await main(T)) && !/Riga vecchia/.test(await main(T)));

  // ---- regole del database ancora vecchie: il resto deve funzionare
  await O.evaluate(() => { const o = coDoc; window._denied = 0; SY.fs.batch = (f => function () { const b = f.call(SY.fs), s = b.set.bind(b), c = b.commit.bind(b); let bad = false; b.set = (r, d) => { if (/\/log\//.test(r.path)) bad = true; return s(r, d); }; b.commit = () => bad ? (window._denied++, Promise.reject({ code: 'permission-denied' })) : c(); return b; })(SY.fs.batch); });
  await O.evaluate(() => { const R = coDoc('log/x').constructor.prototype, s = R.set; R.set = function (d, o) { return /\/log\//.test(this.path) ? Promise.reject({ code: 'permission-denied' }) : s.call(this, d, o); }; getJob('j1').notes = 'Regole vecchie'; save(); });
  await sync(O); ok('regole non ancora aggiornate: le modifiche partono lo stesso, senza errori, e la riga aspetta', await until(T, () => getJob('j1').notes === 'Regole vecchie') && await O.evaluate(() => window._denied > 0 && HIST.off === true && SY.status === 'ok' && !SY.denied && db.log.length === 1), await O.evaluate(() => [window._denied, HIST.off, SY.status, SY.err, db.log]));

  // ---- esce subito dopo aver eliminato: la riga arriva lo stesso
  await C.evaluate(() => { db.jobs.push({ id: 'jx', title: 'Lavoro di Marco', date: today(), status: 'programmato', boss: 'capo', crew: [], by: 'capo', minutes: 0 }); save(); }); await sync(C);
  await C.evaluate(() => { A.delJob('jx'); }); await wait(250); await yes(C); await C.evaluate(() => { A.syLogout(); }); await C.waitForSelector('.ask [data-ok]', { timeout: 20000 }); await yes(C); await until(C, () => !syncOn());
  await T.evaluate(() => A.histOpen()); await until(T, () => HIST.items && !HIST.busy); ok('eliminato e uscito subito: il titolare lo vede', /Marco ha eliminato il lavoro Lavoro di Marco/.test(await main(T)), await main(T));
  ok('uscendo la cronologia sparisce dal telefono', await C.evaluate(() => !(db.log || []).length));
  // ---- rientra: nessuna riga finta
  await wait(400); if (await C.locator('#welcome [data-trade=idraulico]').count()) await C.click('#welcome [data-trade=idraulico]'); await login(C, 'capo', false); await until(C, () => syncOn() && SY.waiting === 0 && db.jobs.length === 1); await wait(1200);
  ok('rientrando nell\'account non nascono righe', !(await log(C)).length, await log(C));
  await T.reload(); await until(T, () => syncOn() && SY.waiting === 0 && !!SY.listening); await wait(1200); ok('riaprendo l\'app nemmeno al titolare', !(await log(T)).length, await log(T));

  ok('nessun errore JS', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('ERRORE', e); process.exit(1); });
