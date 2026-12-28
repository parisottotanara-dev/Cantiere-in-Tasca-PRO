/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* ================= Cronologia: chi ha fatto cosa =================
   Il titolare vede le modifiche di tutti (Riepilogo → Cronologia delle modifiche, pagina S.page = 'hist').
   - A ogni salvataggio histScan() confronta le schede con com'erano (HIST.map) e scrive in db.log le differenze fatte SU
     QUESTO telefono. Le modifiche arrivate dagli altri non contano: sync.js chiama histScan() prima di applicarle e
     histMark() dopo.
   - db.log = [{ id, at, mid, who, act: 'new'|'edit'|'del'|'back', kind, rec, t: titolo, ch: [[voce, prima, dopo]], n: altre schede }].
     Senza account resta sul telefono. Con l'account è solo la posta in uscita: le righe vanno in companies/{cid}/log,
     dove si aggiungono e basta e le legge solo il titolare (firestore.rules), e poi spariscono da qui.
   - Più ritocchi alla stessa scheda di seguito diventano una riga sola. Si conserva per 30 giorni (deciso dal
     titolare il 28/12), come il cestino: ogni riga sparisce quando li compie, da sola (histPurge, una volta al giorno).
   - Un campo nuovo di una scheda: aggiungerlo in HIST_F (o in HIST_SKIP se non interessa a nessuno). */
const HIST_DAYS = 30, HIST_MAX = 1000, HIST_JOIN = 10 * 60000, HIST_WAIT = 15000, HIST_BULK = 15, HIST_PAGE = 100;
const HIST = { map: null, back: new Set(), items: null, last: null, more: false, busy: false, err: '', timer: null };
const HIST_ART = { jobs: 'il lavoro', quotes: 'il preventivo', todo: 'la nota da ordinare', bolle: 'la bolla', fatture: 'la fattura', materials: 'il materiale', moves: 'il movimento', manut: 'la manutenzione', dico: 'la dichiarazione', cons: 'la verifica della conservazione', team: 'la persona', role: 'il ruolo', biz: 'l\'intestazione dei documenti' };
const HIST_MANY = { jobs: ['lavoro', 'lavori'], quotes: ['preventivo', 'preventivi'], todo: ['nota da ordinare', 'note da ordinare'], bolle: ['bolla', 'bolle'], fatture: ['fattura', 'fatture'], materials: ['materiale', 'materiali'], moves: ['movimento', 'movimenti'], manut: ['manutenzione', 'manutenzioni'], dico: ['dichiarazione', 'dichiarazioni'], cons: ['verifica', 'verifiche'] };

/* ---------- Come si legge ogni campo ---------- */
const hTx = v => v == null ? '' : String(v).trim();
const hEur = v => num(v) ? eur(num(v)) : '';
const hYes = v => v ? 'sì' : 'no';
const hDay = v => v ? fmtD(v) : '';
const hJob = id => id ? ((getJob(id) || {}).title || 'un altro lavoro') : '';
const hSig = s => s ? [s.name || 'fatta', s.at ? new Date(s.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(', ') : '';
const hCount = v => v && v.length ? String(v.length) : '';
const hLines = l => (l || []).filter(x => hTx(x.desc)).map(x => `${x.desc} (${numIn(num(x.qty)) || 1} ${x.unit || 'pz'})`).join(', ');
const hTry = f => { try { return f(); } catch (e) { return ''; } };
/** [voce, funzione che dà il testo da mostrare, campi usati] */
const hF = (label, k, f = hTx) => [label, r => f(r[k]), [k]];
const HIST_F = {
  jobs: [hF('Titolo', 'title'), hF('Cliente', 'client'), hF('Telefono', 'phone'), hF('Indirizzo', 'address'), hF('Data', 'date', hDay), hF('Ora', 'time'), hF('Più giorni', 'multi', hYes), hF('Fine prevista', 'end', hDay),
    hF('Stato', 'status', v => (STATUS[v] || [hTx(v)])[0]), hF('Importo', 'amount', hEur), hF('Pagato', 'paid', hYes), hF('Tipo di pagamento', 'payMethod'), hF('Responsabile', 'boss', v => v ? personName(v) : ''),
    hF('Squadra', 'crew', v => (v || []).map(personName).sort().join(', ')), hF('Importante', 'important', hYes), hF('N. bolla', 'bolla'), hF('Note', 'notes'), hF('Foto', 'photos', hCount),
    ['Pagamenti a rate', r => hasRate(r) ? r.rate.map(x => `${rateName(r, x)} ${eur(rateAmt(r, x))}${x.paid ? ' incassato' : x.due ? ' per il ' + fmtD(x.due) : ''}`).join(', ') : '', ['rate']]],
  quotes: [hF('Numero', 'number'), hF('Oggetto', 'title'), hF('Cliente', 'client'), hF('Telefono', 'phone'), hF('Email', 'email'), hF('Indirizzo', 'address'), hF('Data', 'date', hDay), hF('Stato', 'status', v => (QSTATUS[v] || QSTATUS.bozza)[0]),
    hF('Descrizione', 'description'), hF('Voci', 'lines', hLines), ['Totale', r => hEur(quoteTotals(r).tot), ['lines', 'discount', 'iva', 'ritenuta']], hF('Sconto', 'discount', hEur), hF('Note', 'notes')],
  bolle: [hF('Numero', 'number'), hF('Cliente', 'client'), hF('Telefono', 'phone'), hF('Email', 'email'), hF('Indirizzo', 'address'), hF('Data', 'date', hDay), hF('Dal', 'from', hDay), hF('Ora inizio', 'start'), hF('Ora fine', 'end'), hF('Tecnico', 'tech'), hF('Tipo', 'tipo'), hF('Esito', 'esito'),
    hF('Richiesta', 'richiesta'), hF('Lavori eseguiti', 'eseguiti'), hF('Materiali', 'lines', hLines), hF('Note', 'notes'), hF('Importo', 'amount', hEur), hF('Importo mostrato', 'showAmount', hYes), hF('Pagamento', 'pay'), hF('Lavoro collegato', 'jobId', hJob),
    hF('Firma del cliente', 'sigClient', hSig), hF('Firma del tecnico', 'sigTech', hSig), hF('Foto', 'photos', hCount)],
  fatture: [hF('Numero', 'num'), hF('Data', 'date', hDay), hF('Stato', 'status', v => (INV_STATI[v] || INV_STATI.bozza)[0]), ['Cliente', r => invClientName(r), ['clTipo', 'clRagione', 'clNome', 'clCognome']], ['Totale', r => hEur(invTotals(r).tot), ['lines', 'bollo']], hF('Causale', 'causale'), hF('Allegati', 'att', hCount)],
  materials: [hF('Articolo', 'name'), hF('Marca', 'brand'), ['Quantità', r => `${numIn(num(r.qty)) || 0} ${r.unit || 'pz'}`, ['qty', 'unit']], hF('Prezzo per unità', 'unitCost', hEur), hF('Data', 'date', hDay), hF('Fornitore', 'supplier'), hF('Per il lavoro', 'jobId', hJob), hF('Note', 'notes')],
  moves: [hF('Tipo', 'type', v => v === 'in' ? 'Entrata' : 'Uscita'), hF('Importo', 'amount', hEur), hF('Categoria', 'category'), hF('Descrizione', 'desc'), hF('Data', 'date', hDay)],
  todo: [hF('Cosa serve', 'text'), ['Quantità', r => num(r.qty) ? `${numIn(num(r.qty))} ${r.unit || 'pz'}` : '', ['qty', 'unit']], hF('Marca', 'brand'), hF('Per il lavoro', 'jobId', hJob), hF('Note', 'notes'), hF('Acquistato', 'done', hYes)],
  manut: [hF('Cliente', 'client'), hF('Telefono', 'phone'), hF('Indirizzo', 'address'), hF('Cosa fare', 'what'), hF('Ogni quanti mesi', 'months'), hF('Prossima scadenza', 'next', hDay), hF('Impianto', 'impianto'), hF('Matricola', 'matricola'), hF('Note', 'notes'), hF('Attiva', 'active', v => hYes(v !== false)), hF('Cliente contattato', 'contacted', v => hYes(v))],
  dico: [hF('Numero', 'num'), hF('Data', 'date', hDay), hF('Stato', 'status', v => v === 'emessa' ? 'Emessa' : 'Bozza'), hF('Committente', 'committente')],
  cons: [],
  team: [hF('Nome', 'name'), hF('Telefono', 'phone'), hF('Email', 'email'), hF('Ruolo', 'role', v => roleName(v)), hF('Attivo', 'active', v => hYes(v !== false))],
  role: [hF('Nome', 'name')],
  biz: [hF('Nome', 'name'), hF('Ragione sociale', 'ragione'), hF('Partita IVA', 'piva'), hF('Codice fiscale', 'cf'), hF('Indirizzo', 'address'), hF('Telefono', 'phone'), hF('Email', 'email'), hF('IBAN', 'iban'), hF('Firme dei tecnici', 'techSigs', hCount)]
};
/** Campi tecnici, o già raccontati da un'altra voce: da soli non fanno una riga */
const HIST_SKIP = new Set('id created by calSig calSeq reminders ord mnDone manutId quoteId rateId invId bollaId timers timerStart hrs hd days minutes paidDate log dirty genAt prog snap jobIds snoozed doneAt matId fromQuote nameCheck arr arrBase ivaDef conservata issuedAt replacedBy replaces _del refs skip extra unit p'.split(' '));

/** Minuti di ogni persona su un lavoro (tutte le giornate); '-' = senza nome */
function histHours(r) {
  const t = {}, add = (b, k) => { if (+b[k]) t['-'] = (t['-'] || 0) + +b[k]; for (const [id, v] of Object.entries(b.hrs || {})) if (+v) t[id] = (t[id] || 0) + +v; };
  if (isMulti(r)) Object.values(r.days || {}).forEach(d => add(d, 'min')); else add(r, 'minutes');
  return t;
}
const hCut = s => s.length > 140 ? s.slice(0, 139) + '…' : s;
/** Differenze leggibili tra com'era (a) e com'è (b). gone = schede eliminate o recuperate nello stesso momento */
function histDiff(kind, a, b, gone) {
  const ch = [], used = new Set(), put = (l, x, y) => { if (x !== y) ch.push([l, hCut(x), hCut(y)]); };
  for (const [l, f, ks] of HIST_F[kind] || []) {
    ks.forEach(k => used.add(k));
    if (ks[0] === 'jobId' && gone && ((!b.jobId && gone.has(a.jobId)) || (!a.jobId && gone.has(b.jobId)))) continue; // lavoro eliminato o recuperato: lo dice già la sua riga
    if (ks.every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]))) continue;
    put(l, hTry(() => f(a)), hTry(() => f(b)));
  }
  if (kind === 'jobs') {
    const x = histHours(a), y = histHours(b);
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) { const p = Math.round(x[id] || 0), q = Math.round(y[id] || 0); if (p !== q) ch.push([id === '-' ? 'Ore' : 'Ore di ' + personName(id), p ? fmtMin(p) : '', q ? fmtMin(q) : '']); }
    const nt = r => Object.entries(r.days || {}).filter(d => hTx(d[1].note)).sort().map(([s, d]) => `${fmtD(s)} ${d.note}`).join(', ');
    put('Note delle giornate', nt(a), nt(b));
  }
  if (kind === 'team' || kind === 'role') for (const ar of PERM_AREAS) {
    const l = r => { const v = (r.p || {})[ar.k]; return v == null || v === '' ? (kind === 'team' ? 'come il ruolo' : ar.l[0]) : ar.l[+v] || ''; };
    put(ar.t, l(a), l(b));
  }
  else if (kind !== 'biz' && !ch.length && [...new Set([...Object.keys(a), ...Object.keys(b)])].some(k => !used.has(k) && !HIST_SKIP.has(k) && hTx(a[k] && JSON.stringify(a[k])) !== hTx(b[k] && JSON.stringify(b[k])))) ch.push(['Altri dati', '', 'modificati']);
  return ch;
}
function histTitle(kind, r) {
  return hCut(String(hTry(() => kind === 'team' ? r.name : kind === 'role' ? r.name : kind === 'biz' ? '' : kind === 'cons' ? 'fattura ' + invLabel(getInv(r.inv) || {}) + (r.on ? ': messa' : ': tolta')
    : kind === 'moves' ? [r.type === 'in' ? 'Entrata' : 'Uscita', r.desc || r.category, hEur(r.amount)].filter(Boolean).join(' · ') : trashTitle({ kind, rec: r })) || ''));
}

/* ---------- Registrazione ---------- */
/** Tutto quello che si tiene d'occhio: 'tipo/id' → scheda. Squadra, ruoli e intestazione li cambia solo il titolare */
function histAll() {
  const m = new Map();
  for (const k of TRASH_KINDS) for (const r of db[k] || []) if (r && r.id) m.set(k + '/' + r.id, r);
  if (!(typeof coMid === 'function' && coMid())) {
    const t = db.settings.team || {};
    (t.members || []).forEach(r => m.set('team/' + r.id, r)); (t.roles || []).forEach(r => m.set('role/' + r.id, r));
    m.set('biz/main', db.settings.biz || {});
  }
  return m;
}
/** Da qui in poi conta com'è adesso (avvio, uscita dall'account, dati ricaricati) */
function histReset() { if (!dbReady) return; HIST.map = new Map(); histAll().forEach((r, k) => HIST.map.set(k, JSON.stringify(r))); }
/** Una scheda arrivata o cambiata da un altro telefono: non è una modifica di qui */
function histMark(kind, id) {
  if (!HIST.map) return;
  if (kind === 'settings') { for (const k of [...HIST.map.keys()]) if (/^(team|role|biz)\//.test(k)) HIST.map.delete(k); histAll().forEach((r, k) => { if (/^(team|role|biz)\//.test(k)) HIST.map.set(k, JSON.stringify(r)); }); return; }
  const r = (db[kind] || []).find(x => x.id === id);
  if (r) HIST.map.set(kind + '/' + id, JSON.stringify(r)); else HIST.map.delete(kind + '/' + id);
}
/** Come histMark, per tante schede insieme (arrivi dall'impresa) */
function histMarkAll(kind, ids) {
  if (!HIST.map) return;
  const m = new Map((db[kind] || []).map(r => [r.id, r]));
  for (const id of ids) { const r = m.get(id); if (r) HIST.map.set(kind + '/' + id, JSON.stringify(r)); else HIST.map.delete(kind + '/' + id); }
}
const histBack = items => items.forEach(x => HIST.back.add(x.kind + '/' + x.id));
/** Chi sta davvero usando l'app: con "Vedi l'app come…" resta il titolare */
const histMe = () => typeof coMid === 'function' && coMid() ? me() : bossMember();
function histPush(e) {
  const m = histMe(), L = db.log = db.log || [];
  L.push(Object.assign({ id: uid(), at: Date.now(), mid: m.id, who: m.name || '' }, e));
  if (L.length > HIST_MAX) L.splice(0, L.length - HIST_MAX);
}
const histOut = new Set(); // righe che stanno partendo proprio adesso: non si toccano più
const histOpen = (kind, rec) => { const mid = histMe().id; return (db.log || []).filter(e => e.kind === kind && e.rec === rec && e.mid === mid && !e.n && Date.now() - e.at < HIST_JOIN && !histOut.has(e.id)).pop(); };
const histMix = list => Object.entries(list.reduce((o, x) => { o[x.kind] = (o[x.kind] || 0) + 1; return o; }, {})).map(([k, n]) => `${n} ${(HIST_MANY[k] || ['scheda', 'schede'])[n === 1 ? 0 : 1]}`).join(', ');
function histScan() {
  if (!dbReady) return;
  if (!HIST.map) return histReset();
  const now = histAll(), add = [], del = [], edit = [], split = k => { const i = k.indexOf('/'); return { kind: k.slice(0, i), rec: k.slice(i + 1) }; };
  now.forEach((r, k) => {
    const j = JSON.stringify(r), o = HIST.map.get(k); if (o === j) return;
    HIST.map.set(k, j); const x = Object.assign(split(k), { r });
    if (o === undefined) add.push(x); else edit.push(Object.assign(x, { o: JSON.parse(o) }));
  });
  for (const [k, o] of [...HIST.map]) if (!now.has(k)) { HIST.map.delete(k); if (k !== 'biz/main') del.push(Object.assign(split(k), { r: JSON.parse(o) })); }
  if (!add.length && !del.length && !edit.length) return;
  const gone = new Set(del.map(x => x.rec)), trash = new Set((db.trash || []).map(x => x.kind + '/' + x.id));
  // eliminate (o recuperate) insieme: una riga sola, con scritto che cosa c'era
  const group = (act, list) => { if (!list.length) return; list.sort((a, b) => TRASH_KINDS.indexOf(a.kind) - TRASH_KINDS.indexOf(b.kind)); const a = list[0], rest = list.slice(1);
    histPush(Object.assign({ act, kind: a.kind, rec: a.rec, t: histTitle(a.kind, a.r) }, list.length > HIST_BULK ? { kind: 'all', rec: '', t: histMix(list), n: list.length } : rest.length ? { n: rest.length, mix: histMix(rest) } : {})); };
  group('del', del.filter(x => {
    if (trash.has(x.kind + '/' + x.rec) || x.kind === 'team' || x.kind === 'role') return true;
    const p = histOpen(x.kind, x.rec); // modulo aperto e lasciato vuoto: come se non fosse mai nata
    if (p && p.act === 'new') { db.log = db.log.filter(e => e !== p); return false; }
    return true;
  }));
  const back = add.filter(x => HIST.back.has(x.kind + '/' + x.rec)); back.forEach(x => HIST.back.delete(x.kind + '/' + x.rec)); group('back', back); back.forEach(x => gone.add(x.rec));
  const fresh = add.filter(x => !back.includes(x) && !(x.kind === 'team' && x.r.role === BOSS) && !(x.kind === 'role' && ROLE_DEFAULTS[x.rec]) && x.kind !== 'biz');
  if (fresh.length > HIST_BULK) histPush({ act: 'new', kind: 'all', rec: '', t: histMix(fresh), n: fresh.length });
  else fresh.forEach(x => histPush({ act: 'new', kind: x.kind, rec: x.rec, t: histTitle(x.kind, x.r) }));
  const eds = edit.filter(x => !(x.kind === 'team' && x.r.role === BOSS && x.o.name === 'Titolare')).map(x => Object.assign(x, { ch: histDiff(x.kind, x.o, x.r, gone) })).filter(x => x.ch.length);
  if (eds.length > HIST_BULK) return histPush({ act: 'edit', kind: 'all', rec: '', t: histMix(eds), n: eds.length });
  for (const x of eds) {
    const p = histOpen(x.kind, x.rec), t = histTitle(x.kind, x.r);
    if (p && p.act === 'new') { p.t = t; p.at = Date.now(); continue; } // la sta ancora compilando
    if (p && p.act === 'edit') {
      for (const [l, a, b] of x.ch) { const c = p.ch.find(y => y[0] === l); if (c) c[2] = b; else p.ch.push([l, a, b]); }
      p.ch = p.ch.filter(c => c[1] !== c[2]); p.t = t; p.at = Date.now();
      if (!p.ch.length) db.log = db.log.filter(e => e !== p); // rimesso com'era
      continue;
    }
    histPush({ act: 'edit', kind: x.kind, rec: x.rec, t, ch: x.ch });
  }
}
const histOld = e => Date.now() - e.at > HIST_DAYS * 864e5;
/** Chiamata da save(), prima di scrivere sul telefono */
function histSave() {
  if ((db.log || []).some(histOld)) db.log = db.log.filter(e => !histOld(e));
  try { histScan(); } catch (e) { try { console.warn('cronologia', e); } catch (x) {} } // la cronologia non deve mai impedire di salvare
  if ((db.log || []).length && typeof syncOn === 'function' && syncOn() && !HIST.timer) HIST.timer = setTimeout(() => { HIST.timer = null; if (histReady().length) sySchedule(0); else if ((db.log || []).length) histSave(); }, HIST_WAIT + 1000);
}
/** Righe da mandare: subito le eliminazioni; le modifiche quando la persona ha finito di scrivere */
const histReady = force => (db.log || []).filter(e => force || e.act === 'del' || e.act === 'back' || (Date.now() - e.at >= HIST_WAIT && !document.querySelector('.sheet-wrap')));
/** Testo della riga per il database: mid sempre per primo, così le regole controllano che sia davvero chi scrive */
const histJson = e => { const o = { mid: e.mid }; for (const k of ['id', 'at', 'who', 'act', 'kind', 'rec', 't', 'ch', 'n', 'mix']) if (e[k] !== undefined) o[k] = e[k]; return JSON.stringify(o); };
async function coLogPush(st, force) {
  if (HIST.off) return;
  const TS = () => firebase.firestore.FieldValue.serverTimestamp(), mid = histMe().id;
  const doc = e => ({ j: histJson(Object.assign({}, e, { mid })), ts: TS(), del: false, crew: [], by: st.uid });
  const list = histReady(force); if (!list.length) return;
  const sent = new Set(); list.forEach(e => histOut.add(e.id));
  try {
    for (let i = 0; i < list.length; i += 100) {
      const part = list.slice(i, i + 100), b = SY.fs.batch(); part.forEach(e => b.set(coDoc('log/' + e.id), doc(e)));
      try { await coTimeout(b.commit(), 60000); part.forEach(e => sent.add(e.id)); }
      catch (x) {
        if (!/permission/.test((x && x.code) || '')) throw x;
        let ok = 0; // una riga rifiutata non blocca le altre
        for (const e of part) try { await coTimeout(coDoc('log/' + e.id).set(doc(e))); sent.add(e.id); ok++; } catch (y) { if (!/permission/.test((y && y.code) || '')) throw y; if (!ok) break; sent.add(e.id); }
        if (!ok) { HIST.off = true; break; } // regole del database di prima della v26: le righe aspettano qui, il resto dell'app funziona
      }
    }
  } finally {
    list.forEach(e => histOut.delete(e.id));
    if (sent.size && SY.st === st) { db.log = (db.log || []).filter(e => !sent.has(e.id)); save(); }
  }
}

/* ---------- Pagina del titolare ---------- */
function histRead(d) {
  const x = d.data(), m = /^\{"mid":"([A-Za-z0-9_-]{1,64})",/.exec(x.j || ''); if (!m) return null;
  let e; try { e = JSON.parse(x.j); } catch (y) { return null; }
  if (!e || !recSafe(e) || !['new', 'edit', 'del', 'back'].includes(e.act)) return null;
  const ts = x.ts && x.ts.toMillis ? x.ts.toMillis() : Date.now(), at = +e.at > 0 ? Math.min(+e.at, ts) : ts;
  return Object.assign(e, { id: d.id, mid: m[1], at, ts, ch: Array.isArray(e.ch) ? e.ch.filter(Array.isArray) : [] });
}
async function histLoad(more) {
  if (HIST.busy) return; HIST.busy = true; HIST.err = '';
  const on = typeof syncOn === 'function' && syncOn();
  if (!more) { HIST.last = null; HIST.more = false; if (!on) HIST.items = []; }
  if (on) try {
    if (!more && SY.user) { HIST.off = false; await Promise.race([coLogPush(SY.st, true), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); }
    let got = more ? HIST.items || [] : [], n = 0;
    do { // con un filtro si va avanti da soli finché non c'è qualcosa da mostrare
      let q = coCol('log').orderBy('ts', 'desc').limit(HIST_PAGE); if (HIST.last) q = q.startAfter(HIST.last);
      const s = await coTimeout(q.get({ source: 'server' }));
      got = got.concat(s.docs.map(histRead).filter(Boolean)); HIST.more = s.size === HIST_PAGE; if (s.size) HIST.last = s.docs[s.size - 1];
    } while (HIST.more && ++n < 5 && got.filter(histShow).length < 20);
    HIST.items = got;
  } catch (e) {
    HIST.items = HIST.items || [];
    HIST.err = /permission/.test((e && e.code) || '') ? 'La cronologia della squadra non è ancora attiva: vanno aggiornate le regole del database (GUIDA-ACCOUNT.md, passo 3).' : 'Non riesco a leggere la cronologia dell\'impresa: controlla la rete e riapri questa pagina.';
  }
  HIST.busy = false;
  if (S.page === 'hist' && !document.querySelector('.sheet-wrap, .ask-wrap')) render();
}
/** Una volta al giorno, dal telefono del titolare: via davvero dal database le righe di più di 30 giorni (il database lascia
    togliere solo quelle). Un'ora di margine, perché l'orologio del telefono può andare un po' avanti */
async function histPurge(st) {
  if (!st.owner || Date.now() - (st.logPurge || 0) < 864e5) return;
  const old = firebase.firestore.Timestamp.fromMillis(Date.now() - HIST_DAYS * 864e5 - 36e5);
  for (let i = 0; i < 10; i++) {
    const s = await coTimeout(coCol('log').where('ts', '<', old).limit(400).get({ source: 'server' }));
    if (SY.st !== st) return;
    if (s.size) { const b = SY.fs.batch(); s.docs.forEach(d => b.delete(d.ref)); await coTimeout(b.commit(), 60000); }
    if (s.size < 400) { st.logPurge = Date.now(); sySaveState(); return; }
  }
}
const histShow = e => (!S.hw || e.mid === S.hw) && (!S.hf || e.act === S.hf);
const HIST_ACT = { new: ['ha creato', '+', 'green'], edit: ['ha modificato', '✎', 'blue'], del: ['ha eliminato', '✕', 'red'], back: ['ha recuperato', '↩', 'amber'] };
const histName = e => (member(e.mid) || {}).name || e.who || 'Persona non più in squadra';
const HIST_GO = { jobs: ['openJob', getJob], quotes: ['openQuote', id => getQuote(id)], bolle: ['openBolla', id => getBolla(id)], fatture: ['openInv', id => getInv(id)], materials: ['editMat', getMat], manut: ['openManut', id => getManut(id)], dico: ['openDico', id => getDico(id)], todo: ['todoEdit', id => getTodo(id)], team: ['memberOpen', id => member(id)], role: ['roleOpen', id => roleOf(id)] };
function histRow(e) {
  const [verb, ico, col] = HIST_ACT[e.act], go = HIST_GO[e.kind], inTrash = e.act === 'del' && !trashOld(e.at) && !['team', 'role'].includes(e.kind);
  const link = inTrash ? ['trashOpen', ''] : go && e.rec && e.act !== 'del' && go[1](e.rec) ? [go[0], e.rec] : null;
  const what = e.kind === 'all' ? `${e.n} schede insieme` : HIST_ART[e.kind] || 'una scheda';
  const late = e.ts && e.ts - e.at > 36e5 ? `<div class="muted small">Fatta senza rete: arrivata il ${esc(new Date(e.ts).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div>` : '';
  const ch = (e.ch || []).map(c => `<div class="hist-c"><span>${esc(c[0])}</span> ${c[1] ? `<s>${esc(c[1])}</s> → ` : ''}<b>${c[2] ? esc(c[2]) : 'tolto'}</b></div>`).join('');
  return `<${link ? `button data-a="${link[0]}" data-id="${esc(link[1])}"` : 'div'} class="item hist"><span class="hist-i ${col}">${ico}</span>
    <div class="main"><div><b>${esc(histName(e))}</b> ${e.act === 'new' && e.kind === 'team' ? 'ha aggiunto alla squadra' : verb + ' ' + what}</div>${e.t ? `<div class="hist-t">${esc(e.t)}</div>` : ''}${e.mix ? `<div class="muted small">insieme a ${esc(e.mix)}</div>` : ''}${ch}${inTrash ? '<div class="small" style="color:var(--accent)">Si può recuperare dal Cestino →</div>' : ''}${late}</div>
    <div class="hist-h">${esc(new Date(e.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }))}</div></${link ? 'button' : 'div'}>`;
}
function viewHist() {
  const all = [...(db.log || []), ...(HIST.items || [])], seen = new Set(), list = all.filter(e => !seen.has(e.id) && seen.add(e.id) && !histOld(e) && histShow(e)).sort((a, b) => b.at - a.at);
  const days = new Map(); for (const e of list) { const d = iso(new Date(e.at)); if (!days.has(d)) days.set(d, []); days.get(d).push(e); }
  const F = [['', 'Tutto'], ['del', 'Eliminati'], ['edit', 'Modificati'], ['new', 'Creati']];
  return {
    title: 'Cronologia',
    html: `<div class="hint">Chi ha fatto cosa, e quando. La vedi <b>solo tu</b> e nessuno la può cambiare, nemmeno tu. Ogni modifica resta qui per <b>${HIST_DAYS} giorni</b>, poi si cancella per sempre.</div>
    <label style="margin:0 0 10px"><select data-histwho aria-label="Di chi">${opt('', S.hw || '', 'Tutta la squadra')}${team().members.map(m => opt(m.id, S.hw || '', m.name)).join('')}</select></label>
    <div class="seg">${F.map(([k, l]) => `<button class="${(S.hf || '') === k ? 'on' : ''}" data-a="histFilter" data-id="${k}">${l}</button>`).join('')}</div>
    ${HIST.err ? `<div class="hint" style="background:var(--red-soft)">${esc(HIST.err)}</div>` : ''}
    ${!HIST.items ? '<div class="empty">Carico…</div>' : [...days].map(([d, es]) => `<div class="sec">${d === today() ? 'Oggi' : esc(fmtDateLong(d))}</div><div class="list">${es.map(histRow).join('')}</div>`).join('') || `<div class="list"><div class="empty">${S.hw || S.hf ? 'Niente con questo filtro.' : 'Ancora niente: da ora in poi le modifiche compaiono qui.'}</div></div>`}
    ${HIST.more ? '<button class="btn full" data-a="histMore">Mostra le precedenti</button>' : ''}`
  };
}
const histBtn = () => isBoss() ? '<button class="btn full" data-a="histOpen" style="margin:0 0 14px">🕘 Cronologia delle modifiche</button>' : '';
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-histwho]') && isBoss()) { S.hw = e.target.value; histAgain(); } });
/** Cambiato filtro: se tra le righe già scaricate c'è poco, ne cerca altre */
function histAgain() { render(); if (HIST.more && (HIST.items || []).filter(histShow).length < 20) histLoad(true); }

Object.assign(A, {
  histOpen: () => { S.hw = S.hf = ''; HIST.items = null; go({ page: 'hist' }); histLoad(); },
  histFilter: k => { S.hf = k; histAgain(); },
  histMore: () => histLoad(true)
});
if (dbReady) histReset();
