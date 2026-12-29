// Prova dell'account dell'impresa con il simulatore di Firebase (auth 9099, firestore 8085, progetto demo-pro):
// il titolare crea l'impresa e invita un operaio; l'operaio entra dal link e vede solo quello che deve.
// Avvio del simulatore: vedi in testa a tests/regole_test.js (serve anche l'emulatore di Authentication).
// Uso: node tests/impresa_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, c ? '' : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = Date.now().toString(36);
// codice di attivazione: nel simulatore lo crea la prova (nel progetto vero il proprietario dalla console)
const abilita = async (x = {}) => { const k = 'Att' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); const f = { nome: { stringValue: 'prova' } }; if (x.off) f.attiva = { booleanValue: false };
  const r = await fetch(`http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/abilitate?documentId=${k}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }) });
  if (!r.ok) throw new Error('abilita: ' + r.status); return k; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const phone = async name => {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(() => localStorage.setItem('citpro.emu', '1'));
    await ctx.route(/^https:\/\/wa\.me\//, r => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    p.on('dialog', d => { p.lastDialog = d.message(); d.accept(); });
    return p;
  };
  const until = async (p, fn, arg, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await wait(300); } return false; };
  const emailLogin = async (p, email, isNew) => {
    await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', email); await p.fill('.sy-email [name=pw]', 'prova1234');
    await p.click(isNew ? '.sy-email [data-new]' : '.sy-email [data-in]');
    if (isNew) await conferma(p, email);
  };

  // ---- Telefono del titolare (l'amico idraulico)
  const T = await phone('titolare');
  await T.goto(URL); await T.waitForTimeout(800);
  await T.click('#welcome [data-trade=idraulico]');
  ok('benvenuto: si entra con account', await T.locator('[data-w=email]').count() === 1);
  await emailLogin(T, `titolare.${run}@prova.it`, true);
  await T.waitForSelector('.ask [data-new]', { timeout: 40000 });
  await T.fill('.ask [data-n]', 'Idraulica Bianchi');
  await T.fill('.ask [data-k]', await abilita()); await T.click('.ask [data-new]');
  ok('titolare: impresa creata', await until(T, () => syncOn() && SY.st.owner && SY.waiting === 0));
  await T.evaluate(() => {
    const t = team(); bossMember().name = 'Bruno Bianchi';
    t.members.push({ id: 'op1', name: 'Fablore', role: 'operaio', active: true, phone: '333 1234567' }, { id: 'op2', name: 'Gianni', role: 'operaio', active: true });
    const d = today();
    db.jobs.push({ id: 'j1', title: 'Bagno Rossi', client: 'Mario Rossi', phone: '3331112222', address: 'Via Roma 1, Padova', date: d, time: '08:00', status: 'programmato', amount: 4800, paid: false, crew: ['op1'], by: 'titolare' },
      { id: 'j2', title: 'Caldaia Verdi', client: 'Anna Verdi', address: 'Via Po 5', date: d, time: '14:00', status: 'programmato', amount: 900, crew: ['op2'], by: 'titolare' });
    db.materials.push({ id: 'm1', name: 'Tubo multistrato', qty: 10, unit: 'm', unitCost: 3.5, date: d, jobId: 'j1' }, { id: 'm2', name: 'Caldaia 24kW', qty: 1, unit: 'pz', unitCost: 1500, date: d, jobId: 'j2' });
    db.moves.push({ id: 'mv1', type: 'in', amount: 1000, date: d, note: 'Acconto' });
    save(); render(); syPush();
  });
  ok('titolare: dati inviati', await until(T, () => !SY.busy && syChanges().length === 0 && SY.st.h['jobs_p/j1']));

  // invito dalla pagina della persona
  await T.click('.tab[data-id=home]'); await T.click('#acc'); await T.locator('[data-a=teamOpen]').first().click(); await T.click('[data-a=memberOpen][data-id=op1]');
  ok('pagina persona: pulsante Invita su WhatsApp', await T.locator('[data-a=coInviteWa]').count() === 1);
  const [wa] = await Promise.all([T.context().waitForEvent('page'), T.click('[data-a=coInviteWa]')]);
  await wa.waitForLoadState().catch(() => {}); const waUrl = wa.url(); await wa.close();
  ok('WhatsApp con numero e link', /wa\.me\/393331234567\?text=/.test(waUrl) && /invito%3D/.test(waUrl), waUrl.slice(0, 120));
  const link = decodeURIComponent(waUrl).match(/https?:\/\/\S+#invito=\S+/)[0];
  ok('invito salvato, scade in 24 ore', await until(T, () => { const i = SY.invites.get('op1'); return i && Math.abs(i.exp - Date.now() - 24 * 3600e3) < 120e3; }));
  ok('pagina persona: "Invito mandato"', /Invito mandato/.test(await T.locator('#main').innerText()));

  // ---- Telefono dell'operaio: apre il link
  const O = await phone('operaio');
  await O.goto(link); await O.waitForTimeout(800);
  ok('operaio: schermata invito', /Ti hanno invitato/.test(await O.locator('#welcome').innerText()));
  ok('link tolto dall\'indirizzo', !/invito/.test(O.url()));
  await emailLogin(O, `fablore.${run}@prova.it`, true);
  ok('operaio: entrato nell\'impresa', await until(O, () => syncOn() && !SY.st.owner && SY.st.mid === 'op1' && SY.waiting === 0 && db.jobs.length > 0, null, 20000), O.lastDialog);
  const v = await O.evaluate(() => ({ jobs: db.jobs.map(j => j.id), j1: db.jobs.find(j => j.id === 'j1'), mats: db.materials, moves: db.moves.length, role: me().role, boss: isBoss(), trade: db.settings.trade, team: team().members.length }));
  ok('operaio: vede solo il suo lavoro', v.jobs.join() === 'j1', v.jobs.join());
  ok('operaio: niente prezzi né cliente, sì indirizzo', v.j1 && v.j1.amount === undefined && v.j1.client === undefined && v.j1.phone === undefined && v.j1.address === 'Via Roma 1, Padova', JSON.stringify(v.j1));
  ok('operaio: materiale del suo lavoro senza prezzo', v.mats.length === 1 && v.mats[0].id === 'm1' && v.mats[0].unitCost === undefined, JSON.stringify(v.mats));
  ok('operaio: niente incassi', v.moves === 0);
  ok('operaio: è operaio, mestiere dell\'impresa', v.role === 'operaio' && !v.boss && v.trade === 'idraulico' && v.team === 3, JSON.stringify(v));
  await O.waitForTimeout(500);
  ok('operaio: niente banner "Anteprima"', !(await O.locator('.team-as').count()));
  const tabs = await O.evaluate(() => [...document.querySelectorAll('#tabs .tab')].filter(b => !b.hidden).map(b => b.dataset.id).join(','));
  ok('operaio: niente Contabilità', !tabs.includes('soldi'), tabs);
  ok('titolare: vede che è entrato', await until(T, () => SY.joined.has('op1') && !SY.invites.has('op1')));
  await T.waitForTimeout(300);
  ok('pagina persona: "È entrato"', /È entrato con il suo account/.test(await T.locator('#main').innerText()));

  // il server non gli dà i prezzi nemmeno chiedendoli direttamente
  const direct = await O.evaluate(async () => {
    const out = {};
    for (const [k, q] of [['prezzi', coCol('jobs_p')], ['clienti', coCol('jobs_c')], ['incassi', coCol('moves')], ['tutti i lavori', coCol('jobs')], ['lavoro di un altro', coDoc('jobs/j2')]]) {
      try { await q.get(); out[k] = 'letto'; } catch (e) { out[k] = e.code; }
    }
    try { await coDoc('jobs/j1').set({ j: '{}', ts: firebase.firestore.FieldValue.serverTimestamp(), del: true, crew: ['op1'], by: SY.st.by['jobs/j1'] }); out.elimina = 'scritto'; } catch (e) { out.elimina = e.code; }
    return out;
  });
  ok('server: prezzi, clienti, incassi e lavori altrui negati', Object.values(direct).every(x => x === 'permission-denied'), JSON.stringify(direct));

  // l'operaio segna le ore: arrivano al titolare, i prezzi restano
  await O.evaluate(() => { const j = getJob('j1'); j.minutes = 90; j.notes = 'Fatto lo scarico'; save(); syPush(); });
  ok('titolare: riceve le ore dell\'operaio', await until(T, () => { const j = getJob('j1'); return j.minutes === 90 && j.notes === 'Fatto lo scarico' && j.amount === 4800 && j.client === 'Mario Rossi'; }));
  // il titolare cambia il prezzo e la squadra
  await T.evaluate(() => { const j = getJob('j1'); j.amount = 5000; j.title = 'Bagno Rossi (completo)'; save(); syPush(); });
  ok('operaio: riceve il titolo nuovo, mai il prezzo', await until(O, () => { const j = getJob('j1'); return j && j.title === 'Bagno Rossi (completo)' && j.amount === undefined && j.minutes === 90; }));
  await T.evaluate(() => { getJob('j2').crew = ['op2', 'op1']; save(); syPush(); });
  ok('operaio: aggiunto alla squadra, vede il nuovo lavoro', await until(O, () => !!getJob('j2') && db.materials.length === 2));
  await T.evaluate(() => { getJob('j2').crew = ['op2']; save(); syPush(); });
  ok('operaio: tolto dalla squadra, il lavoro sparisce', await until(O, () => !getJob('j2') && db.materials.length === 1));

  // un invito si usa una volta sola
  const X = await phone('altro');
  await X.goto(link); await X.waitForTimeout(600);
  await emailLogin(X, `altro.${run}@prova.it`, true);
  await until(X, () => !!document.querySelector('.ask [data-new]') || (typeof syncOn === 'function' && syncOn()), null, 10000);
  ok('invito già usato: non entra', await X.evaluate(() => !syncOn()) && /già stato usato/.test(X.lastDialog || ''), X.lastDialog);
  // invito scaduto
  const cid = await T.evaluate(() => SY.st.cid);
  await T.evaluate(async () => { const code = 'Scaduto' + 'x'.repeat(20); await coDoc('invites/' + code).set({ mid: 'op2', name: 'Gianni', role: 'operaio', lv: coLv(member('op2')), exp: firebase.firestore.Timestamp.fromMillis(Date.now() - 60000) }); });
  const Y = await phone('scaduto');
  await Y.goto(URL + '#invito=' + cid + '.Scaduto' + 'x'.repeat(20)); await Y.waitForTimeout(600);
  await emailLogin(Y, `scaduto.${run}@prova.it`, true);
  await until(Y, () => !!Y, null, 4000); await Y.waitForTimeout(3000);
  ok('invito scaduto: non entra', await Y.evaluate(() => !syncOn()) && /scaduto/.test(Y.lastDialog || ''), Y.lastDialog);

  // il titolare toglie l'accesso: i dati spariscono dal telefono dell'operaio
  await T.evaluate(() => { member('op1').active = false; save(); syPush(); });
  ok('operaio: accesso tolto, dati tolti dal telefono', await until(O, () => !syncOn() && db.jobs.length === 0, null, 20000), O.lastDialog);
  ok('operaio: avvisato', /ha tolto il tuo accesso/.test(O.lastDialog || ''));

  ok('nessun errore JS', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
