// Stress test dell'impresa con il simulatore di Firebase (vedi tests/impresa_test.js per l'avvio):
// 2 anni di lavori di un'impresa con titolare, 2 amministrazione, 4 responsabili e 20 operai.
// Il titolare carica tutto; poi alcune persone entrano dal loro telefono e si controlla, scheda per scheda,
// che ognuno abbia sul telefono ESATTAMENTE quello che gli spetta (né meno né di più), i resoconti,
// i tempi, e cosa succede quando molti lavorano insieme.
// Uso: node tests/stress_test.js http://localhost:8805/
const { chromium, devices } = require('playwright');
const conferma = require('./conferma_email');
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, c ? (x ? '· ' + x : '') : (x || '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = Date.now().toString(36);
const T0 = Date.now(); const secs = t => ((Date.now() - t) / 1000).toFixed(1) + ' s';

// ---------- Impresa finta, 2 anni (sempre uguale: numeri casuali con seme) ----------
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = a => a[Math.floor(rnd() * a.length)];
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = iso(new Date());
const OPS = Array.from({ length: 20 }, (_, i) => 'op' + (i + 1));
const CAPI = ['capo1', 'capo2', 'capo3', 'capo4'];
const team = [
  { id: 'amm1', name: 'Giulia Ufficio', role: 'amministrazione', active: true }, { id: 'amm2', name: 'Paola Conti', role: 'amministrazione', active: true },
  ...CAPI.map((id, i) => ({ id, name: 'Capo ' + (i + 1), role: 'capocantiere', active: true })),
  ...OPS.map((id, i) => ({ id, name: 'Operaio ' + (i + 1), role: 'operaio', active: true, ...(id === 'op20' ? { p: { prezzi: 1 } } : {}) }))
];
const squads = CAPI.map((c, i) => OPS.slice(i * 5, i * 5 + 5)); // ogni responsabile ha 5 operai
const D = { jobs: [], materials: [], todo: [], bolle: [], quotes: [], fatture: [], moves: [] };
let n = 0; const id = p => p + (++n).toString(36);
// sempre 2 anni fino a oggi più un mese di lavori in programma (prima finiva al 31/12/2026 e a fine anno mancavano i lavori futuri)
const FROM = new Date(); FROM.setFullYear(FROM.getFullYear() - 2); FROM.setDate(FROM.getDate() + 30);
const UNTIL = new Date(); UNTIL.setDate(UNTIL.getDate() + 30);
for (let d = new Date(FROM); iso(d) <= iso(UNTIL); d.setDate(d.getDate() + 1)) {
  if (d.getDay() === 0 || d.getDay() === 6) continue;
  const day = iso(d), past = day < TODAY;
  CAPI.forEach((capo, ci) => {
    if (rnd() < 0.45) return;
    const crew = squads[ci].filter(() => rnd() < 0.45); if (rnd() < 0.08) crew.push(pick(OPS)); // a volte un operaio presta servizio a un'altra squadra
    const status = rnd() < 0.04 ? 'annullato' : past ? 'completato' : 'programmato';
    const amount = Math.round(200 + rnd() * 6000), paid = past && status !== 'annullato' && rnd() < 0.8;
    const j = { id: id('j'), title: pick(['Bagno', 'Caldaia', 'Impianto', 'Cucina', 'Perdita', 'Ristrutturazione']) + ' ' + n, client: 'Cliente ' + n, phone: '33' + Math.floor(rnd() * 1e8),
      address: 'Via ' + n + ', Padova', date: day, time: pad(7 + Math.floor(rnd() * 9)) + ':00', status, amount, paid, paidDate: paid ? day : '', payMethod: paid ? 'Bonifico' : '',
      minutes: past ? 60 * (1 + Math.floor(rnd() * 8)) : 0, boss: capo, crew: [...new Set(crew)], by: rnd() < 0.3 ? capo : 'titolare', notes: '' };
    if (rnd() < 0.05 && status !== 'annullato') { j.rate = [{ id: id('r'), kind: 'acconto', pct: 30, paid: past, paidDate: past ? day : '' }, { id: id('r'), kind: 'saldo', paid: false }]; j.paid = false; j.paidDate = ''; }
    D.jobs.push(j);
    for (let k = 0, m = 1 + Math.floor(rnd() * 3); k < m; k++) D.materials.push({ id: id('m'), name: pick(['Tubo', 'Raccordo', 'Valvola', 'Silicone', 'Piastrelle', 'Collante']), qty: 1 + Math.floor(rnd() * 20), unit: 'pz', unitCost: Math.round(rnd() * 5000) / 100, date: day, jobId: j.id, supplier: 'Grossista' });
    if (rnd() < 0.25) D.todo.push({ id: id('t'), text: 'Da prendere per ' + j.title, jobId: j.id, done: past });
    if (rnd() < 0.3) D.bolle.push({ id: id('b'), number: String(n), jobId: j.id, client: j.client, address: j.address, date: day, amount: Math.round(rnd() * 900), showAmount: rnd() < 0.5, by: capo });
  });
  if (rnd() < 0.35) D.materials.push({ id: id('m'), name: 'Scorta magazzino', qty: 10, unit: 'pz', unitCost: 2.5, date: day, jobId: '' });
  if (rnd() < 0.10) D.todo.push({ id: id('t'), text: 'Magazzino: guanti', jobId: '', done: past });
  if (rnd() < 0.35) D.quotes.push({ id: id('q'), number: String(n), title: 'Preventivo ' + n, client: 'Cliente ' + n, items: [{ desc: 'Lavori', qty: 1, price: 1000 + Math.round(rnd() * 9000) }], created: d.getTime(), status: 'inviato' });
  if (rnd() < 0.5) D.fatture.push({ id: id('f'), num: String(n), date: day, client: 'Cliente ' + n, lines: [{ desc: 'Lavori', qty: 1, price: 500 }], status: 'bozza' });
  if (rnd() < 0.6) D.moves.push({ id: id('v'), type: rnd() < 0.3 ? 'in' : 'out', amount: Math.round(rnd() * 80000) / 100, date: day, desc: 'Spesa ' + n });
}
const tot = Object.values(D).reduce((s, a) => s + a.length, 0);

// ---------- Cosa deve vedere ognuno (calcolato qui, senza l'app) ----------
const role = mid => team.find(m => m.id === mid).role;
const sees = (mid, j) => j.boss === mid || j.crew.includes(mid) || j.by === mid;
function expected(mid) {
  const r = role(mid), all = r === 'amministrazione', jobs = D.jobs.filter(j => all || sees(mid, j)), jid = new Set(jobs.map(j => j.id));
  const linked = x => x.jobId ? jid.has(x.jobId) : true;
  return {
    jobs: jobs.map(j => j.id).sort(),
    materials: D.materials.filter(linked).map(m => m.id).sort(),
    todo: D.todo.filter(linked).map(t => t.id).sort(),
    bolle: r === 'operaio' ? [] : D.bolle.filter(b => all || (b.jobId ? jid.has(b.jobId) : b.by === mid)).map(b => b.id).sort(),
    quotes: all ? D.quotes.length : 0, fatture: all ? D.fatture.length : 0, moves: all ? D.moves.length : 0,
    prices: all || mid === 'op20', clients: r !== 'operaio'
  };
}
// resoconto "Tutto" calcolato a mano
const sum = a => a.reduce((s, x) => s + x, 0);
const incomes = j => j.status === 'annullato' ? 0 : j.rate ? sum(j.rate.filter(r => r.paid).map(r => r.kind === 'acconto' ? Math.round(j.amount * r.pct) / 100 : 0)) : j.paid ? j.amount : 0;
const REP = (() => {
  const jr = D.jobs.filter(j => j.status !== 'annullato');
  const paidIn = sum(D.jobs.map(incomes)), otherIn = sum(D.moves.filter(v => v.type === 'in').map(v => v.amount));
  const matOut = sum(D.materials.map(m => m.qty * m.unitCost)), otherOut = sum(D.moves.filter(v => v.type === 'out').map(v => v.amount));
  return { inTot: paidIn + otherIn, outTot: matOut + otherOut, minutes: sum(jr.map(j => j.minutes)), count: jr.length };
})();
const near = (a, b) => Math.abs(a - b) < 0.05;

// codice di attivazione: nel simulatore lo crea la prova (nel progetto vero il proprietario dalla console)
const abilita = async (x = {}) => { const k = 'Att' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); const f = { nome: { stringValue: 'prova' } }; if (x.off) f.attiva = { booleanValue: false };
  const r = await fetch(`http://127.0.0.1:8085/v1/projects/demo-pro/databases/(default)/documents/abilitate?documentId=${k}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }) });
  if (!r.ok) throw new Error('abilita: ' + r.status); return k; };
(async () => {
  console.log(`Impresa finta: ${team.length + 1} persone, ${D.jobs.length} lavori, ${D.materials.length} materiali, ${D.todo.length} da ordinare, ${D.bolle.length} bolle, ${D.quotes.length} preventivi, ${D.fatture.length} fatture, ${D.moves.length} movimenti = ${tot} schede`);
  const b = await chromium.launch(); const errs = [];
  const phone = async name => {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(() => { try { localStorage.setItem('citpro.emu', '1'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    p.dialogs = []; p.on('dialog', d => { p.dialogs.push(d.message()); d.accept(); });
    return p;
  };
  const until = async (p, fn, arg, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await wait(400); } return false; };
  const login = async (p, email, isNew) => { await p.click('[data-w=email]'); await p.fill('.sy-email [name=email]', email); await p.fill('.sy-email [name=pw]', 'prova1234'); await p.click(isNew ? '.sy-email [data-new]' : '.sy-email [data-in]'); if (isNew) await conferma(p, email); };

  // ---------- Titolare: crea l'impresa e carica 2 anni
  const T = await phone('titolare');
  await T.goto(URL); await T.waitForTimeout(700); await T.click('#welcome [data-trade=idraulico]');
  await login(T, `tit.${run}@prova.it`, true);
  await T.waitForSelector('.ask [data-new]', { timeout: 40000 }); await T.fill('.ask [data-n]', 'Grandi Impianti srl'); await T.fill('.ask [data-k]', await abilita()); await T.click('.ask [data-new]');
  ok('titolare: impresa creata', await until(T, () => syncOn() && SY.st.owner && SY.waiting === 0));
  let t = Date.now();
  await T.evaluate(([D, team]) => { const tm = window.team(); bossMember().name = 'Bruno'; tm.members.push(...team); Object.keys(D).forEach(k => db[k].push(...D[k])); save(); syPush(); }, [D, team]);
  const loaded = await until(T, () => syncOn() && !SY.busy && syChanges().length === 0, null, 30 * 60e3);
  ok('titolare: 2 anni caricati nell\'impresa', loaded, '');
  console.log(`   tempo di caricamento di ${tot} schede: ${secs(t)}`);
  const local = await T.evaluate(() => ({ ls: (localStorage.getItem(KEY) || '').length, h: Object.keys(SY.st.h).length }));
  console.log(`   memoria sul telefono: ${(local.ls / 1e6).toFixed(1)} MB di dati, ${local.h} documenti online`);
  // tempi delle pagine con 2 anni di dati
  const pageTimes = async (p, tabs) => p.evaluate(tabs => { const out = {}; for (const tb of tabs) { const t = performance.now(); A.tab(tb); out[tb] = Math.round(performance.now() - t); } A.tab('agenda'); return out; }, tabs);
  const tt = await pageTimes(T, ['agenda', 'lavori', 'soldi', 'materiali', 'riepilogo', 'account']);
  console.log('   tempo per disegnare le pagine (titolare, ms):', JSON.stringify(tt));
  ok('titolare: ogni pagina si disegna in meno di 1 secondo', Object.values(tt).every(x => x < 1000), JSON.stringify(tt));
  const save1 = await T.evaluate(() => { const t = performance.now(); getJob(db.jobs[0].id).notes = 'x'; save(); return Math.round(performance.now() - t); });
  ok('titolare: salvare una modifica è veloce', save1 < 300, save1 + ' ms');
  const chk = await T.evaluate(() => { const t = performance.now(); const c = syChanges().length; return [Math.round(performance.now() - t), c]; });
  ok('titolare: il controllo "cosa è cambiato" è veloce', chk[0] < 500, chk[0] + ' ms');
  await until(T, () => !SY.busy && syChanges().length === 0, null, 30000);

  // resoconto del titolare
  const rep = await T.evaluate(() => { const s = stats('0000-00-00', '9999-12-31'); return { inTot: s.inTot, outTot: s.outTot, minutes: s.minutes, count: s.count }; });
  ok('titolare: resoconto "Tutto" giusto (entrate, uscite, ore, lavori)', near(rep.inTot, REP.inTot) && near(rep.outTot, REP.outTot) && rep.minutes === REP.minutes && rep.count === REP.count, JSON.stringify(rep) + ' atteso ' + JSON.stringify(REP));

  // ---------- Le persone entrano dal loro telefono
  const who = process.env.WHO ? process.env.WHO.split(',') : ['amm1', 'capo1', 'capo3', 'op1', 'op7', 'op20'];
  const P = {};
  for (const mid of who) {
    await T.evaluate(m => coInvite(m, 'none'), mid);
    await until(T, m => SY.invites.has(m), mid);
    const link = await T.evaluate(m => coInviteUrl(SY.st.cid, SY.invites.get(m).code), mid);
    const p = await phone(mid); await p.goto(link); await p.waitForTimeout(600);
    t = Date.now();
    await login(p, `${mid}.${run}@prova.it`, true);
    const okj = await until(p, m => syncOn() && SY.st.mid === m && SY.waiting === 0, mid, +(process.env.JOINMS || 5 * 60e3));
    ok(`${mid}: entrato e ha ricevuto i suoi dati`, okj, p.dialogs.join('|') + (okj ? '' : ' ' + await p.evaluate(() => JSON.stringify({ w: SY.waiting, err: SY.err, on: syncOn(), st: SY.st && { mid: SY.st.mid, role: SY.st.role, cid: SY.st.cid }, l: SY.listening, jobs: db.jobs.length })).catch(e => e.message)));
    console.log(`   ${mid}: tempo per ricevere i dati ${secs(t)}`);
    P[mid] = p;
  }
  // ---------- Ognuno vede quello che deve, né meno né di più
  for (const mid of who) {
    const p = P[mid], e = expected(mid);
    const g = await p.evaluate(() => ({
      jobs: db.jobs.map(j => j.id).sort(), materials: db.materials.map(m => m.id).sort(), todo: db.todo.map(x => x.id).sort(), bolle: db.bolle.map(x => x.id).sort(),
      quotes: db.quotes.length, fatture: db.fatture.length, moves: db.moves.length,
      priceLeak: db.jobs.filter(j => 'amount' in j || 'paid' in j || 'rate' in j).length + db.materials.filter(m => 'unitCost' in m).length + db.bolle.filter(x => 'amount' in x).length,
      clientLeak: db.jobs.filter(j => 'client' in j || 'phone' in j).length, addr: db.jobs.filter(j => j.address).length
    }));
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    ok(`${mid}: lavori giusti (${g.jobs.length} di ${D.jobs.length})`, same(g.jobs, e.jobs), `ha ${g.jobs.length}, atteso ${e.jobs.length}`);
    ok(`${mid}: materiali giusti (${g.materials.length})`, same(g.materials, e.materials), `ha ${g.materials.length}, atteso ${e.materials.length}`);
    ok(`${mid}: da ordinare giusti (${g.todo.length})`, same(g.todo, e.todo), `ha ${g.todo.length}, atteso ${e.todo.length}`);
    ok(`${mid}: bolle giuste (${g.bolle.length})`, same(g.bolle, e.bolle), `ha ${g.bolle.length}, atteso ${e.bolle.length}`);
    ok(`${mid}: preventivi, fatture, movimenti (${g.quotes}/${g.fatture}/${g.moves})`, g.quotes === e.quotes && g.fatture === e.fatture && g.moves === e.moves, JSON.stringify([g.quotes, g.fatture, g.moves]) + ' atteso ' + JSON.stringify([e.quotes, e.fatture, e.moves]));
    if (e.prices) ok(`${mid}: vede i prezzi`, g.priceLeak > 0);
    else ok(`${mid}: nessun prezzo sul telefono`, g.priceLeak === 0, g.priceLeak + ' schede con prezzi');
    if (e.clients) ok(`${mid}: vede i clienti`, g.clientLeak === g.jobs.length);
    else ok(`${mid}: nessun nome o telefono di cliente sul telefono, sì gli indirizzi`, g.clientLeak === 0 && g.addr === g.jobs.length, g.clientLeak + ' con cliente');
    const pt = await pageTimes(p, ['agenda', 'lavori', 'materiali', 'account']);
    ok(`${mid}: pagine veloci`, Object.values(pt).every(x => x < 1000), JSON.stringify(pt));
  }
  // resoconti dell'amministrazione = titolare
  const repA = await P.amm1.evaluate(() => { const s = stats('0000-00-00', '9999-12-31'); return { inTot: s.inTot, outTot: s.outTot, minutes: s.minutes, count: s.count }; });
  ok('amministrazione: resoconto uguale a quello del titolare', near(repA.inTot, REP.inTot) && near(repA.outTot, REP.outTot) && repA.minutes === REP.minutes && repA.count === REP.count, JSON.stringify(repA));
  const prof = await P.op1.evaluate(() => { A.tab('riepilogo'); return document.querySelector('#title').textContent + ' | ' + document.querySelector('#main').innerText.slice(0, 400); });
  ok('operaio: al posto del Riepilogo vede il suo Account, senza soldi', /^Account/.test(prof) && !/Entrate|Utile|€/.test(prof), prof.slice(0, 120));
  const capR = await P.capo1.evaluate(() => { A.tab('riepilogo'); return document.querySelector('#main').innerText; });
  ok('responsabile: niente resoconti di soldi', !/Utile|Entrate/.test(capR));

  // ---------- Tutti insieme: 6 persone segnano ore nello stesso momento
  const shared = D.jobs.find(j => j.date >= TODAY && j.status === 'programmato' && j.boss === 'capo1' && j.crew.includes('op1'));
  const shared2 = D.jobs.find(j => j.date >= TODAY && j.status === 'programmato' && j.crew.includes('op7'));
  t = Date.now();
  await Promise.all([
    P.op1.evaluate(jid => { for (let i = 0; i < 20; i++) { const j = getJob(jid); j.minutes = (j.minutes || 0) + 15; j.notes = 'op1 ' + i; } save(); syPush(); }, shared.id),
    P.capo1.evaluate(jid => { const j = getJob(jid); j.title = 'Cambiato dal capo'; save(); syPush(); }, shared.id),
    T.evaluate(jid => { const j = getJob(jid); j.amount = 9999; save(); syPush(); }, shared.id),
    P.op7.evaluate(jid => { const j = getJob(jid); j.minutes = 480; save(); syPush(); }, shared2.id),
    P.amm1.evaluate(jid => { A.togglePaid(jid); }, shared2.id),
    P.op20.evaluate(() => { db.todo.push({ id: 'tz1', text: 'Urgente: raccordi', jobId: '' }); save(); syPush(); })
  ]);
  const conv = await until(T, ([a, b2]) => { const j = getJob(a), k = getJob(b2); return j.minutes === 300 && j.notes === 'op1 19' && j.title === 'Cambiato dal capo' && j.amount === 9999 && k.minutes === 480 && k.paid === true && !!db.todo.find(x => x.id === 'tz1'); }, [shared.id, shared2.id], 60000);
  ok('INSIEME: il titolare riceve tutte le modifiche fatte nello stesso momento', conv, await T.evaluate(([a, b2]) => JSON.stringify([getJob(a), getJob(b2).paid, getJob(b2).minutes]), [shared.id, shared2.id]));
  if (!conv) for (const [nm, pg] of [['op1', P.op1], ['capo1', P.capo1]]) console.log('DBG', nm, await pg.evaluate(jid => JSON.stringify({ j: getJob(jid), denied: SY.denied, ch: syChanges().map(c => c[0]).slice(0, 5), err: SY.err, busy: SY.busy, w: SY.waiting }), shared.id));
  console.log(`   tempo perché tutto arrivi al titolare: ${secs(t)}`);
  ok('INSIEME: l\'operaio ha il titolo del capo e le sue ore, ma non il prezzo', await until(P.op1, jid => { const j = getJob(jid); return j.title === 'Cambiato dal capo' && j.minutes === 300 && !('amount' in j); }, shared.id, 60000));
  ok('INSIEME: il capo ha le ore dell\'operaio, senza prezzo', await until(P.capo1, jid => { const j = getJob(jid); return j.minutes === 300 && j.notes === 'op1 19' && !('amount' in j); }, shared.id, 60000));
  ok('INSIEME: l\'amministrazione vede il prezzo nuovo del titolare', await until(P.amm1, jid => getJob(jid).amount === 9999, shared.id, 60000));
  // tutti d'accordo alla fine (nessuna modifica rimasta indietro)
  const settled = await Promise.all(Object.values(P).concat([T]).map(p => until(p, () => !SY.busy && syChanges().length === 0, null, 60000)));
  ok('INSIEME: alla fine nessun telefono ha modifiche in sospeso', settled.every(Boolean));

  // ---------- Riapertura dell'app con 2 anni di dati
  if (process.env.DBG) console.log('DBG before', await T.evaluate(() => JSON.stringify({ since: SY.st.since, full: SY.st.full })));
  t = Date.now(); await T.reload(); const reo = await until(T, () => syncOn() && !!SY.user && !!SY.listening && SY.waiting === 0 && db.jobs.length > 1000, null, 5 * 60e3);
  ok('titolare: riapre l\'app e si risincronizza', reo, ''); console.log(`   riapertura e controllo con il server: ${secs(t)}`);
  await wait(3000);
  const left = await T.evaluate(() => syChanges().map(c => c[0]));
  ok('titolare: dopo la riapertura nessun invio inutile', left.length === 0, left.length + ' ' + left.slice(0, 5).join(' '));

  const gotT = await T.evaluate(() => SY.got || 0);
  if (process.env.DBG) console.log('DBG after', await T.evaluate(() => JSON.stringify({ got: SY.gotBy, since: SY.st.since })));
  ok('titolare: riaprendo l\'app arrivano solo le novità, non 2 anni di schede', gotT < 1500, gotT + ' schede lette dal database su 10.308 (si rileggono solo quelle dell\'ultimo istante)');

  // ---------- Operaio: riapre l'app; un lavoro da cui è stato tolto mentre il telefono era spento
  const op1Jobs = await P.op1.evaluate(() => db.jobs.length);
  const gone = D.jobs.find(j => j.date >= TODAY && j.status === 'programmato' && j.crew.includes('op1') && j.boss !== 'op1' && j.by !== 'op1' && j.id !== shared.id)
    || D.jobs.slice().reverse().find(j => j.crew.includes('op1') && j.boss !== 'op1' && j.by !== 'op1' && j.id !== shared.id); // i dati dipendono dal giorno della prova
  const ctx1 = P.op1.context(); await P.op1.close();
  await T.evaluate(jid => { const j = getJob(jid); j.crew = j.crew.filter(x => x !== 'op1'); save(); syPush(); }, gone.id);
  await until(T, () => !SY.busy && syChanges().length === 0, null, 30000);
  const o1 = await ctx1.newPage(); o1.on('pageerror', e => errs.push('op1: ' + e.message)); o1.on('dialog', d => d.accept());
  t = Date.now(); await o1.goto(URL);
  const o1ok = await until(o1, () => syncOn() && !!SY.user && !!SY.listening && SY.waiting === 0, null, 60000);
  const r1 = await o1.evaluate(() => [SY.got || 0, db.jobs.length]);
  ok('operaio: riapre l\'app e scarica solo il suo elenco', o1ok && r1[0] < 1200, `${r1[0]} schede lette su 10.308, ${secs(t)}`);
  ok('operaio: il lavoro da cui è stato tolto a telefono spento sparisce alla riapertura', await until(o1, jid => !getJob(jid), gone.id, 30000));
  ok('operaio: e tutti gli altri suoi lavori restano', await o1.evaluate(n => db.jobs.length === n - 1, op1Jobs));
  // tolto da un lavoro mentre l'app è aperta
  const gone2 = D.jobs.find(j => j.date >= TODAY && j.status === 'programmato' && j.crew.includes('op1') && j.boss !== 'op1' && j.by !== 'op1' && j.id !== shared.id && j.id !== gone.id)
    || D.jobs.slice().reverse().find(j => j.crew.includes('op1') && j.boss !== 'op1' && j.by !== 'op1' && j.id !== shared.id && j.id !== gone.id);
  await T.evaluate(jid => { const j = getJob(jid); j.crew = j.crew.filter(x => x !== 'op1'); save(); syPush(); }, gone2.id);
  ok('operaio: tolto da un lavoro con l\'app aperta, sparisce subito', await until(o1, jid => !getJob(jid), gone2.id, 30000));

  ok('nessun errore JS', !errs.length, errs.slice(0, 3).join(' | '));
  console.log(`\nDurata totale ${secs(T0)}\n${res.filter(Boolean).length} OK, ${res.filter(x => !x).length} KO`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
