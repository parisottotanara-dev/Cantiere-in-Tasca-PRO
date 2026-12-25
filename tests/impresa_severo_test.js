// Prova severa dell'account dell'impresa con il simulatore di Firebase (vedi tests/impresa_test.js per l'avvio).
// Titolare, amministrazione, responsabile di cantiere e operaio su telefoni diversi: cosa vede ognuno, cosa può
// fare, cosa il database rifiuta, senza rete, modifiche insieme, permessi cambiati, secondo telefono, inviti.
// Uso: node tests/impresa_severo_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = Date.now().toString(36);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
// codice di attivazione: nel simulatore lo crea la prova (nel progetto vero il proprietario dalla console)
const abilita = async (x = {}) => { const k = 'Att' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); const f = { nome: { stringValue: 'prova' } }; if (x.off) f.attiva = { booleanValue: false };
  const r = await fetch(`http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/abilitate?documentId=${k}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }) });
  if (!r.ok) throw new Error('abilita: ' + r.status); return k; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const phone = async name => {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} });
    await ctx.route(/^https:\/\/wa\.me\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    p.dialogs = []; p.on('dialog', d => { p.dialogs.push(d.message()); d.accept(); });
    p.nm = name; return p;
  };
  const until = async (p, fn, arg, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await wait(300); } return false; };
  const synced = p => until(p, () => syncOn() && SY.waiting === 0 && !SY.busy && syChanges().length === 0, null, 20000);
  const login = async (p, email, isNew) => {
    await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', email); await p.fill('.sy-email [name=pw]', 'prova1234');
    await p.click(isNew ? '.sy-email [data-new]' : '.sy-email [data-in]');
    if (isNew) await conferma(p, email);
  };
  const invite = async (T, mid) => {
    await T.evaluate(m => coInvite(m, 'none'), mid);
    await until(T, m => SY.invites.has(m), mid);
    return T.evaluate(m => coInviteUrl(SY.st.cid, SY.invites.get(m).code), mid);
  };
  const join = async (name, mid, T) => {
    const link = await invite(T, mid);
    const p = await phone(name); await p.goto(link); await p.waitForTimeout(700);
    await login(p, `${name}.${run}@prova.it`, true);
    const okj = await until(p, m => syncOn() && SY.st.mid === m && SY.waiting === 0, mid, 25000);
    return [p, okj];
  };
  const tryDirect = (p, ops) => p.evaluate(async ops => {
    const out = {};
    for (const [k, path, kind, data] of ops) {
      try {
        if (kind === 'get') await coDoc(path).get();
        else if (kind === 'list') await coCol(path).get();
        else if (kind === 'set') await coDoc(path).set(Object.assign({ ts: firebase.firestore.FieldValue.serverTimestamp() }, data));
        else if (kind === 'raw') await SY.fs.doc(path).get();
        out[k] = 'PASSATO';
      } catch (e) { out[k] = e.code; }
    }
    return out;
  }, ops);
  const allDenied = o => Object.values(o).every(x => x === 'permission-denied');

  // ======== Titolare
  const T = await phone('titolare');
  await T.goto(URL); await T.waitForTimeout(700);
  await T.click('#welcome [data-trade=idraulico]');
  await login(T, `titolare.${run}@prova.it`, true);
  await T.waitForSelector('.ask [data-new]', { timeout: 40000 });
  await T.fill('.ask [data-n]', 'Idraulica Bianchi'); await T.fill('.ask [data-k]', await abilita()); await T.click('.ask [data-new]');
  ok('T: impresa creata', await until(T, () => syncOn() && SY.st.owner && SY.waiting === 0));
  await T.evaluate(() => {
    const t = team(); bossMember().name = 'Bruno';
    t.members.push({ id: 'amm', name: 'Giulia Ufficio', role: 'amministrazione', active: true },
      { id: 'capo', name: 'Marco Capo', role: 'capocantiere', active: true },
      { id: 'op1', name: 'Fablore', role: 'operaio', active: true, phone: '3331234567' },
      { id: 'op2', name: 'Gianni', role: 'operaio', active: true });
    const d = today();
    db.jobs.push({ id: 'j1', title: 'Bagno Rossi', client: 'Mario Rossi', phone: '333111', address: 'Via Roma 1', date: d, time: '08:00', status: 'programmato', amount: 4800, paid: false, boss: 'capo', crew: ['op1'], by: 'titolare' },
      { id: 'j2', title: 'Caldaia Verdi', client: 'Anna Verdi', address: 'Via Po 5', date: d, status: 'programmato', amount: 900, crew: ['op2'], by: 'titolare' },
      { id: 'j3', title: 'Preventivo Neri', client: 'Neri', address: 'Via Neri', date: d, status: 'programmato', amount: 300, by: 'titolare' });
    db.materials.push({ id: 'm1', name: 'Tubo', qty: 10, unit: 'm', unitCost: 3.5, date: d, jobId: 'j1' }, { id: 'm2', name: 'Caldaia', qty: 1, unit: 'pz', unitCost: 1500, date: d, jobId: 'j2' }, { id: 'm3', name: 'Scorta raccordi', qty: 50, unit: 'pz', unitCost: 0.8, date: d, jobId: '' });
    db.todo.push({ id: 't1', text: 'Silicone', jobId: 'j1' }, { id: 't2', text: 'Guanti', jobId: '' });
    db.bolle.push({ id: 'b1', number: '1', jobId: 'j1', client: 'Mario Rossi', amount: 200, showAmount: true, date: d });
    db.quotes.push({ id: 'q1', number: '1', title: 'Bagno', client: 'Mario Rossi', items: [{ desc: 'Lavoro', qty: 1, price: 4800 }], created: Date.now() });
    db.moves.push({ id: 'mv1', type: 'in', amount: 1000, date: d, note: 'Acconto Rossi' });
    save(); syPush();
  });
  ok('T: tutto inviato', await synced(T));

  // ======== Amministrazione
  const [AM, amOk] = await join('giulia', 'amm', T);
  ok('AMM: entrata', amOk, AM.dialogs.join('|'));
  let v = await AM.evaluate(() => ({ jobs: db.jobs.map(j => j.id).sort().join(), j1: getJob('j1'), q: db.quotes.length, mv: db.moves.length, mats: db.materials.length, todo: db.todo.length, bolle: db.bolle.length, tabs: [...document.querySelectorAll('#tabs .tab')].filter(b => !b.hidden).map(b => b.dataset.id).join() }));
  ok('AMM: vede tutti i lavori', v.jobs === 'j1,j2,j3', v.jobs);
  ok('AMM: vede prezzi e clienti', v.j1.amount === 4800 && v.j1.client === 'Mario Rossi');
  ok('AMM: vede preventivi, incassi, materiali, da ordinare, bolle', v.q === 1 && v.mv === 1 && v.mats === 3 && v.todo === 2 && v.bolle === 1, JSON.stringify(v));
  ok('AMM: ha la Contabilità', v.tabs.includes('soldi'));
  await AM.evaluate(() => { A.togglePaid('j1'); });
  ok('AMM: segna pagato, arriva al titolare', await until(T, () => getJob('j1').paid === true));
  ok('AMM: non può cambiare il titolo del lavoro (app)', await AM.evaluate(() => permGuard('editJob', 'j1')));
  v = await tryDirect(AM, [['scrive lavoro', 'jobs/j1', 'set', { j: '{"id":"j1"}', del: false, crew: ['capo', 'op1', 'titolare'], by: 'x' }], ['elenco persone', 'members', 'list'], ['elenco inviti', 'invites', 'list'], ['impostazioni', 'settings/main', 'set', { j: '{}', del: false, crew: ['*'], by: 'x' }]]);
  ok('AMM: il database rifiuta lavori, persone, inviti, impostazioni', allDenied(v), JSON.stringify(v));

  // ======== Responsabile di cantiere
  const [CA, caOk] = await join('marco', 'capo', T);
  ok('CAPO: entrato', caOk, CA.dialogs.join('|'));
  v = await CA.evaluate(() => ({ jobs: db.jobs.map(j => j.id).sort().join(), j1: getJob('j1'), q: db.quotes.length, mv: db.moves.length, mats: db.materials.map(m => m.id).sort().join(), m1: db.materials.find(m => m.id === 'm1'), b1: db.bolle[0], todo: db.todo.map(t => t.id).sort().join() }));
  ok('CAPO: vede solo il suo cantiere', v.jobs === 'j1', v.jobs);
  ok('CAPO: vede il cliente ma non il prezzo', v.j1.client === 'Mario Rossi' && v.j1.amount === undefined && v.j1.paid === undefined, JSON.stringify(v.j1));
  ok('CAPO: niente preventivi né incassi', v.q === 0 && v.mv === 0);
  ok('CAPO: materiali del suo lavoro + scorta, senza prezzi', v.mats === 'm1,m3' && v.m1.unitCost === undefined, v.mats);
  ok('CAPO: bolla del suo lavoro senza importo', v.b1 && v.b1.id === 'b1' && v.b1.amount === undefined && v.b1.showAmount === undefined, JSON.stringify(v.b1));
  ok('CAPO: da ordinare del suo lavoro + generali', v.todo === 't1,t2', v.todo);
  await CA.evaluate(() => { const j = { id: 'j4', title: 'Cantiere nuovo del capo', client: 'Bianchi', address: 'Via Capo', date: today(), status: 'programmato', crew: ['op1'] }; crewDefaults(j); db.jobs.push(j); save(); syPush(); });
  ok('CAPO: crea un lavoro, arriva al titolare con il cliente', await until(T, () => { const j = getJob('j4'); return j && j.client === 'Bianchi' && j.boss === 'capo'; }));
  v = await tryDirect(CA, [['prezzi', 'jobs_p', 'list'], ['prezzo j1', 'jobs_p/j1', 'get'], ['preventivi', 'quotes', 'list'], ['incassi', 'moves', 'list'], ['lavoro altrui', 'jobs/j2', 'get'], ['prezzo materiale', 'materials_p/m1', 'get']]);
  ok('CAPO: il database rifiuta prezzi, preventivi, incassi, lavori altrui', allDenied(v), JSON.stringify(v));

  // ======== Operaio
  const [O, oOk] = await join('fablore', 'op1', T);
  ok('OP: entrato', oOk, O.dialogs.join('|'));
  v = await O.evaluate(() => ({ jobs: db.jobs.map(j => j.id).sort().join(), j1: getJob('j1'), mats: db.materials.map(m => m.id).sort().join(), todo: db.todo.map(t => t.id).sort().join(), bolle: db.bolle.length, q: db.quotes.length }));
  ok('OP: vede j1 e il lavoro nuovo del capo (è in squadra)', v.jobs === 'j1,j4', v.jobs);
  ok('OP: niente cliente né prezzo, sì indirizzo', v.j1.client === undefined && v.j1.amount === undefined && v.j1.address === 'Via Roma 1');
  ok('OP: niente bolle né preventivi', v.bolle === 0 && v.q === 0);
  ok('OP: materiali e da ordinare del suo lavoro', v.mats === 'm1,m3' && v.todo === 't1,t2', JSON.stringify(v));
  // foto e richiesta materiale
  await O.evaluate(async png => { await idbSet('att:ph1', png); const j = getJob('j1'); (j.photos = j.photos || []).push({ id: 'ph1', tag: 'durante', note: '', pdf: true, at: Date.now() }); db.todo.push({ id: 't3', text: 'Teflon', jobId: 'j1' }); save(); syPush(); }, PNG);
  ok('OP: la foto arriva al titolare', await until(T, async () => { const j = getJob('j1'); return j.photos && j.photos.length === 1 && !!(await idbGet('att:ph1')); }, null, 20000));
  ok('OP: la richiesta di materiale arriva a titolare e capo', await until(T, () => !!db.todo.find(t => t.id === 't3')) && await until(CA, () => !!db.todo.find(t => t.id === 't3')));
  ok('OP: non può eliminare il lavoro (app)', await O.evaluate(() => permGuard('delJob', 'j1')));

  // ======== Senza rete e modifiche insieme
  await O.context().setOffline(true);
  await O.evaluate(() => { const j = getJob('j1'); j.notes = 'Scarico fatto (senza rete)'; j.minutes = 120; save(); });
  await T.evaluate(() => { const j = getJob('j1'); j.title = 'Bagno Rossi completo'; j.amount = 5200; save(); syPush(); });
  await synced(T);
  await O.waitForTimeout(1500);
  ok('OFFLINE: la modifica resta sul telefono dell\'operaio', await O.evaluate(() => getJob('j1').notes === 'Scarico fatto (senza rete)'));
  await O.context().setOffline(false);
  await O.evaluate(() => window.dispatchEvent(new Event('online')));
  ok('INSIEME: il titolare ha le note dell\'operaio E il suo titolo e prezzo', await until(T, () => { const j = getJob('j1'); return j.notes === 'Scarico fatto (senza rete)' && j.minutes === 120 && j.title === 'Bagno Rossi completo' && j.amount === 5200; }, null, 30000), await T.evaluate(() => JSON.stringify(getJob('j1'))));
  ok('INSIEME: l\'operaio ha il titolo nuovo e le sue note, mai il prezzo', await until(O, () => { const j = getJob('j1'); return j.title === 'Bagno Rossi completo' && j.notes === 'Scarico fatto (senza rete)' && j.amount === undefined; }, null, 20000), await O.evaluate(() => JSON.stringify(getJob('j1'))));
  // app riaperta senza rete
  await until(O, () => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, 10000) || (await O.reload(), await O.waitForTimeout(1500));
  await O.context().setOffline(true);
  await O.reload(); await O.waitForTimeout(1500);
  ok('OFFLINE: riaperta senza rete, i lavori ci sono ancora', await until(O, () => syncOn() && !!getJob('j1') && !document.getElementById('welcome'), null, 8000), await O.evaluate(() => JSON.stringify({ sw: !!navigator.serviceWorker.controller, t: typeof db, n: typeof db === 'object' ? db.jobs.length : -1, on: typeof syncOn === 'function' && syncOn(), w: !!document.getElementById('welcome'), st: typeof SY === 'object' && !!SY.st })).catch(e => e.message));
  if (!(await O.evaluate(() => typeof getJob === 'function' && !!getJob('j1')).catch(() => false))) { console.log('stop:', O.dialogs.join('|')); process.exit(1); }
  await O.evaluate(() => { getJob('j1').minutes = 150; save(); });
  await O.context().setOffline(false);
  ok('OFFLINE: le ore segnate senza rete arrivano quando torna la rete', await until(T, () => getJob('j1').minutes === 150, null, 40000));

  // ======== Permessi cambiati dal titolare
  await T.evaluate(() => { const m = member('op1'); m.p = { prezzi: 1 }; save(); syPush(); });
  ok('PERMESSI: eccezione "vede i prezzi" → l\'operaio riceve il prezzo', await until(O, () => getJob('j1') && getJob('j1').amount === 5200, null, 30000));
  await T.evaluate(() => { delete member('op1').p; save(); syPush(); });
  ok('PERMESSI: eccezione tolta → il prezzo sparisce dal telefono', await until(O, () => getJob('j1') && getJob('j1').amount === undefined, null, 30000));
  v = await tryDirect(O, [['prezzo j1', 'jobs_p/j1', 'get']]);
  ok('PERMESSI: e il database torna a rifiutarlo', allDenied(v), JSON.stringify(v));
  await T.evaluate(() => { member('op1').role = 'capocantiere'; save(); syPush(); });
  ok('RUOLO: l\'operaio diventa responsabile, vede i clienti e può creare lavori', await until(O, () => SY.st.role === 'capocantiere' && getJob('j1').client === 'Mario Rossi' && can('lavori', 2), null, 30000));
  await T.evaluate(() => { member('op1').role = 'operaio'; save(); syPush(); });
  ok('RUOLO: torna operaio, il cliente sparisce', await until(O, () => SY.st.role === 'operaio' && getJob('j1').client === undefined, null, 30000));

  // ======== Squadra del lavoro ed eliminazione
  await T.evaluate(() => { getJob('j4').crew = []; save(); syPush(); });
  ok('SQUADRA: tolto dal lavoro del capo, sparisce dall\'operaio', await until(O, () => !getJob('j4'), null, 20000));
  ok('SQUADRA: il capo (responsabile) lo vede ancora', await CA.evaluate(() => !!getJob('j4')));
  await T.evaluate(() => { db.jobs = db.jobs.filter(j => j.id !== 'j3'); save(); syPush(); });
  ok('ELIMINA: lavoro eliminato dal titolare sparisce dall\'amministrazione', await until(AM, () => !getJob('j3'), null, 20000));

  // ======== Secondo telefono del titolare e nuovo telefono dell'operaio
  const T2 = await phone('titolare2');
  await T2.goto(URL); await T2.waitForTimeout(700); await T2.click('#welcome [data-trade=idraulico]');
  await login(T2, `titolare.${run}@prova.it`, false);
  ok('T2: il titolare entra da un altro telefono e ritrova tutto', await until(T2, () => syncOn() && SY.st.owner && SY.waiting === 0 && !!getJob('j1') && getJob('j1').amount === 5200 && team().members.length === 5, null, 30000), T2.dialogs.join('|'));
  const O2 = await phone('fablore2');
  await O2.goto(URL); await O2.waitForTimeout(700); await O2.click('#welcome [data-trade=idraulico]');
  await login(O2, `fablore.${run}@prova.it`, false);
  ok('O2: l\'operaio rientra da un altro telefono (o dall\'app sulla Home) senza invito', await until(O2, () => syncOn() && SY.st.mid === 'op1' && SY.waiting === 0 && !!getJob('j1') && getJob('j1').amount === undefined, null, 30000), O2.dialogs.join('|'));
  await O2.evaluate(() => { getJob('j1').notes = 'Dal secondo telefono'; save(); syPush(); });
  ok('O2: la modifica arriva al primo telefono dell\'operaio', await until(O, () => getJob('j1').notes === 'Dal secondo telefono', null, 20000));

  // ======== Sicurezza: tentativi diretti dell'operaio
  const otherCid = await (async () => { const Z = await phone('altraimpresa'); await Z.goto(URL); await Z.waitForTimeout(600); await Z.click('#welcome [data-trade=idraulico]'); await login(Z, `z.${run}@prova.it`, true); await Z.waitForSelector('.ask [data-new]', { timeout: 40000 }); await Z.fill('.ask [data-n]', 'Altra'); await Z.fill('.ask [data-k]', await abilita()); await Z.click('.ask [data-new]'); await until(Z, () => syncOn()); await Z.evaluate(() => { db.jobs.push({ id: 'zz', title: 'Segreto', amount: 1 }); save(); syPush(); }); await wait(2500); return Z.evaluate(() => SY.st.cid); })();
  const myUid = await O.evaluate(() => SY.st.uid);
  v = await O.evaluate(async ([oc, uid]) => {
    const out = {}, TS = firebase.firestore.FieldValue.serverTimestamp(), cid = SY.st.cid;
    const t = async (k, f) => { try { await f(); out[k] = 'PASSATO'; } catch (e) { out[k] = e.code; } };
    await t('si alza i permessi', () => SY.fs.doc(`companies/${cid}/members/${uid}`).update({ lv: { prezzi: 1, vede: 1 } }));
    await t('si fa titolare', () => SY.fs.doc(`companies/${cid}`).update({ owner: uid }));
    await t('crea un invito', () => SY.fs.doc(`companies/${cid}/invites/${'A'.repeat(30)}`).set({ mid: 'x', name: 'x', role: 'titolare', lv: {}, exp: firebase.firestore.Timestamp.fromMillis(Date.now() + 3600e3) }));
    await t('cambia la squadra del lavoro', async () => { const d = (await SY.fs.doc(`companies/${cid}/jobs/j1`).get()).data(); await SY.fs.doc(`companies/${cid}/jobs/j1`).set(Object.assign({}, d, { crew: ['op1', 'op2'], ts: TS })); });
    await t('legge un\'altra impresa', () => SY.fs.collection(`companies/${oc}/jobs`).get());
    await t('entra in un\'altra impresa', () => SY.fs.doc(`companies/${oc}/members/${uid}`).set({ uid, mid: 'x', name: 'x', email: '', role: 'operaio', lv: {}, active: true, code: '' }));
    await t('scrive fuori dalle imprese', () => SY.fs.doc(`users/${uid}/items/x`).set({ a: 1 }));
    await t('legge tutte le persone', () => SY.fs.collectionGroup('members').get());
    return out;
  }, [otherCid, myUid]);
  ok('SICUREZZA: il database rifiuta tutti i trucchi dell\'operaio', allDenied(v), JSON.stringify(v));

  // ======== Inviti: ritirato, rifatto, persona tolta e reinvitata
  const lk = await invite(T, 'op2');
  await T.evaluate(() => coUninvite('op2')); await until(T, () => !SY.invites.has('op2'));
  const G = await phone('gianni'); await G.goto(lk); await G.waitForTimeout(600); await login(G, `gianni.${run}@prova.it`, true);
  await until(G, () => !!document.querySelector('.ask [data-new]'), null, 30000).catch(() => {}); await G.waitForTimeout(500);
  ok('INVITO: ritirato dal titolare non funziona più', await G.evaluate(() => !syncOn()) && G.dialogs.some(d => /non è più valido/.test(d)), G.dialogs.join('|'));
  const lk1 = await invite(T, 'op2'); const lk2 = await invite(T, 'op2');
  ok('INVITO: rifatto, il vecchio codice è cancellato', lk1 !== lk2 && await T.evaluate(() => SY.invites.size === 1));
  // persona tolta dalla squadra: perde l'accesso; poi può essere reinvitata come persona nuova
  await T.evaluate(() => { team().members = team().members.filter(m => m.id !== 'op1'); save(); syPush(); });
  ok('TOLTO: l\'operaio tolto dalla squadra perde l\'accesso su tutti e due i telefoni', await until(O, () => !syncOn() && !db.jobs.length, null, 30000) && await until(O2, () => !syncOn() && !db.jobs.length, null, 30000));
  await T.evaluate(() => { team().members.push({ id: 'op9', name: 'Fablore di nuovo', role: 'operaio', active: true }); getJob('j1').crew = ['op9']; save(); syPush(); });
  await synced(T);
  const lk9 = await invite(T, 'op9');
  await O.goto('about:blank'); await O.goto(lk9); await O.waitForTimeout(800);
  await login(O, `fablore.${run}@prova.it`, false);
  ok('TOLTO: reinvitato, rientra come persona nuova e vede di nuovo j1', await until(O, () => syncOn() && SY.st.mid === 'op9' && SY.waiting === 0 && !!getJob('j1'), null, 30000), O.dialogs.slice(-2).join('|'));

  // ======== Uscita e rientro
  // l'operaio esce dal suo account con il pulsante (non serve il permesso del titolare)
  await O.click('.tab[data-id=home]'); await O.click('.hb-r'); await O.waitForTimeout(300);
  await O.click('[data-a=syLogout]'); await O.waitForTimeout(400);
  await O.locator('.ask-wrap').last().locator('button', { hasText: 'Esci' }).first().click(); await O.waitForTimeout(1200);
  ok('ESCI: uscendo i dati dell\'impresa spariscono dal telefono', await O.evaluate(() => !syncOn() && db.jobs.length === 0));

  ok('nessun errore JS', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
