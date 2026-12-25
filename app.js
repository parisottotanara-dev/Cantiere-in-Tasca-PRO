/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* ================= Utility ================= */
// Versione dell'app: deve essere uguale al contenuto di version.txt (va aumentata a ogni aggiornamento)
const APP_VERSION = '23';
const KEY = 'citpro.data.v1';
/* ---------- Sicurezza ---------- */
// l'app non si lascia aprire dentro la pagina di un altro sito (per non farti toccare pulsanti nascosti)
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.innerHTML = ''; throw new Error('incorniciata'); } }
// i moduli non vengono mai "inviati" da nessuna parte: si salvano da soli
document.addEventListener('submit', e => e.preventDefault(), true);
/* Dati che arrivano da fuori (file di backup, sincronizzazione): gli identificativi finiscono dentro
   la pagina, quindi devono essere solo lettere, numeri, - e _; i file allegati che sono pagine web o programmi vengono lasciati fuori. */
const SAFE_ID = /^[A-Za-z0-9_-]{0,64}$/;
function recSafe(r, depth = 0) {
  if (depth > 12) return false;
  if (!r || typeof r !== 'object') return true;
  if (Array.isArray(r)) return r.every(x => recSafe(x, depth + 1));
  for (const [k, v] of Object.entries(r)) {
    if ((k === 'id' || k === 'ref' || k === 'replacedBy' || /^[a-z]+Id$/.test(k)) && v != null && typeof v !== 'object' && !SAFE_ID.test(String(v))) return false;
    if ((k === 'crew') && Array.isArray(v) && !v.every(x => SAFE_ID.test(String(x)))) return false;
    if ((k === 'boss' || k === 'by') && v != null && typeof v !== 'object' && !SAFE_ID.test(String(v))) return false;
    if ((k === 'hrs' || k === 'timers' || k === 'hd') && v && typeof v === 'object' && !Object.entries(v).every(([x, n]) => SAFE_ID.test(x) && (k === 'hd' ? !!n && typeof n === 'object' && Object.entries(n).every(([s, m]) => /^\d{4}-\d{2}-\d{2}$/.test(s) && typeof m === 'number') : typeof n === 'number'))) return false;
    if (k === 'jobIds' && Array.isArray(v) && !v.every(x => SAFE_ID.test(String(x)))) return false;
    if (k === 'days' && v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).every(x => /^\d{4}-\d{2}-\d{2}$/.test(x))) return false;
    if (v && typeof v === 'object' && !recSafe(v, depth + 1)) return false;
  }
  return true;
}
const attSafe = (k, v) => SAFE_ID.test(k) && typeof v === 'string' && /^data:([\w.+-]+\/[\w.+-]+)?(;[\w.+-]+=[^;,]*)*;base64,[A-Za-z0-9+/=]*$/.test(v)
  && !/^data:(text\/html|image\/svg|application\/xhtml|text\/xml|application\/xml|text\/javascript|application\/javascript)/i.test(v);
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const eur = n => EUR.format(n || 0);
const sum = a => a.reduce((x, y) => x + (+y || 0), 0);
/** Primo numero di telefono scritto nel campo ("333 1234567 / 02 7654321" → "3331234567"), con + se internazionale */
const telFirst = s => { const parts = String(s || '').split(/[\/,;|()]|\s(?:o|oppure|e|uff\.?|ufficio|casa|cell\.?)\s/i).map(x => x.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '')).filter(x => x.replace(/\D/g, '').length >= 6); return parts.find(x => /^(\+39|0039)?3/.test(x)) || parts[0] || ''; };
/** Numero per WhatsApp: prefisso internazionale senza + (Italia 39 se manca) */
const waNum = s => { const t = telFirst(s); if (!t) return ''; if (t.startsWith('+')) return t.slice(1); if (t.startsWith('00')) return t.slice(2); return t.startsWith('39') && t.length > 10 ? t : '39' + t; };
const pad = n => String(n).padStart(2, '0');
const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const MSHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

/** Legge numeri scritti all'italiana: "12,50", "1.234,5", "€ 3" */
function num(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).trim().replace(/\s|€/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
const numIn = n => (n || n === 0) && +n !== 0 ? String(Math.round(n * 100) / 100).replace('.', ',') : '';
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDate = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => s ? parseISO(s).toLocaleDateString('it-IT', o) : '';
/* Che dispositivo è: iPhone/iPad (anche iPad che si presenta come Mac), Android, o computer */
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const isStandalone = () => navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
const CAL_NAME = isIOS ? 'Calendario dell\'iPhone' : 'Calendario';
const fmtDateLong = s => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
function fmtMin(m) {
  m = Math.round(m || 0);
  const h = Math.floor(m / 60), mm = m % 60;
  if (!h) return `${mm} min`;
  return mm ? `${h} h ${pad(mm)}` : `${h} h`;
}
function toast(msg) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
}

/* ================= Dati ================= */
function normalize(d) {
  d = d || {};
  return {
    version: 1, savedAt: d.savedAt || 0,
    jobs: Array.isArray(d.jobs) ? d.jobs : [],
    quotes: Array.isArray(d.quotes) ? d.quotes : [],
    todo: Array.isArray(d.todo) ? d.todo : [],
    bolle: Array.isArray(d.bolle) ? d.bolle : [],
    fatture: Array.isArray(d.fatture) ? d.fatture : [],
    materials: Array.isArray(d.materials) ? d.materials : [],
    moves: Array.isArray(d.moves) ? d.moves : [],
    manut: Array.isArray(d.manut) ? d.manut : [],
    dico: Array.isArray(d.dico) ? d.dico : [],
    trash: Array.isArray(d.trash) ? d.trash : [], // cestino (cestino.js): resta su questo telefono, non si sincronizza
    settings: Object.assign({ lastBackup: null, hideInstall: false }, d.settings || {})
  };
}
function load() {
  try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return normalize(); }
}
/* Copia di sicurezza in IndexedDB (Safari a volte svuota localStorage) */
let idbConn = null;
function idb() {
  if (idbConn) return idbConn;
  idbConn = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no idb'));
    const r = indexedDB.open('cantiere-pro', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  idbConn.catch(() => { idbConn = null; });
  return idbConn;
}
async function idbGet(k) {
  const d = await idb();
  return new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
async function idbDel(k) {
  const d = await idb();
  return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
async function idbSet(k, v) {
  const d = await idb();
  return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
/* Salvataggio
   - L'archivio principale è IndexedDB (nessun limite pratico di spazio).
   - Finché i dati sono piccoli c'è anche una copia in localStorage (più veloce all'avvio);
     quando superano ~1,5 milioni di caratteri la copia viene tolta, perché su iPhone
     localStorage ha un limite di circa 5 MB e l'app non riuscirebbe più a salvare.
   - Mentre si scrive in un modulo si salva mezzo secondo dopo l'ultima lettera (saveSoon),
     e comunque subito alla chiusura del modulo o dell'app. */
const WHERE = 'citpro.where';
const LS_MAX = 1500000;
let saveFailed = false, dbReady = true, saveTimer = null, clientsCache = null;
function save() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!dbReady) return; // dati non ancora caricati: non sovrascrivere l'archivio con dati vuoti
  db.savedAt = Date.now();
  clientsCache = null; // la rubrica clienti si ricalcola alla prossima apertura
  const json = JSON.stringify(db);
  let lsOk = false;
  if (json.length < LS_MAX) {
    try { localStorage.setItem(KEY, json); localStorage.setItem(WHERE, 'ls'); lsOk = true; } catch (e) { lsOk = false; }
  }
  idbSet('data', json).then(() => {
    if (!lsOk) { try { localStorage.removeItem(KEY); localStorage.setItem(WHERE, 'idb'); } catch (e) {} }
    if (saveFailed) { saveFailed = false; render(); }
  }).catch(() => {
    if (!lsOk) { saveFailed = true; render(); alert('ATTENZIONE: il telefono non permette di salvare i dati. Apri l\'app dall\'icona sulla schermata Home e non da una finestra privata di Safari.'); }
  });
  if (typeof syncAfterSave === 'function') syncAfterSave(); // account: invia le modifiche agli altri dispositivi
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 500); }
function flushSave() { if (saveTimer) save(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
window.addEventListener('pagehide', flushSave);
function storageWorks() {
  try { localStorage.setItem('_t', '1'); const ok = localStorage.getItem('_t') === '1'; localStorage.removeItem('_t'); return ok; } catch (e) { return false; }
}
/* All'avvio: se la copia in IndexedDB è più recente (o localStorage è vuoto) la recupera */
async function recover() {
  try {
    const raw = await idbGet('data');
    if (!raw) { if (dbReady && (db.jobs.length || db.materials.length || db.moves.length)) idbSet('data', JSON.stringify(db)).catch(() => {}); return; }
    const d = normalize(JSON.parse(raw));
    const localEmpty = !db.jobs.length && !db.materials.length && !db.moves.length;
    if (document.querySelector('.sheet-wrap')) return;
    if ((d.savedAt || 0) > (db.savedAt || 0) || (localEmpty && (d.jobs.length || d.materials.length || d.moves.length))) {
      const wasReady = dbReady;
      db = d; dbReady = true;
      if (raw.length < LS_MAX) try { localStorage.setItem(KEY, raw); } catch (e) {}
      if (!document.querySelector('.sheet-wrap')) render();
      if (wasReady) toast('Dati recuperati');
    }
  } catch (e) {}
}
let db = load();
// Dati grandi tenuti solo in IndexedDB: si aspetta di averli letti prima di poter salvare
try { if (localStorage.getItem(WHERE) === 'idb' && !localStorage.getItem(KEY)) dbReady = false; } catch (e) {}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const getJob = id => db.jobs.find(j => j.id === id);
const getMat = id => db.materials.find(m => m.id === id);
const getMove = id => db.moves.find(m => m.id === id);
const matTotal = m => num(m.qty) * num(m.unitCost);
const jobMaterials = id => db.materials.filter(m => m.jobId === id);
const jobMatCost = id => sum(jobMaterials(id).map(matTotal));
/* ---------- Cantieri di più giorni ----------
   j.multi + j.end (fine prevista): il lavoro compare in agenda da lunedì a venerdì tra j.date e j.end,
   tolti i giorni in j.skip e aggiunti quelli in j.extra. Ore e note di ogni giornata in j.days[data] = { min, note }. */
const isMulti = j => !!(j && j.multi && j.end);
function jobDays(j) {
  if (!isMulti(j)) return [j.date];
  const out = new Set(), skip = new Set(j.skip || []), end = parseISO(j.end > j.date ? j.end : j.date);
  for (let d = parseISO(j.date), k = 0; d <= end && k < 800; d.setDate(d.getDate() + 1), k++) {
    const s = iso(d), wd = d.getDay(); if (wd >= 1 && wd <= 5 && !skip.has(s)) out.add(s);
  }
  (j.extra || []).forEach(s => { if (!skip.has(s)) out.add(s); });
  Object.entries(j.days || {}).forEach(([s, x]) => { if (!skip.has(s) && (dayRecMin(x) > 0 || x.note)) out.add(s); });
  return [...out].sort();
}
const jobOnDay = (j, s) => isMulti(j) ? jobDays(j).includes(s) : j.date === s;
/* ---------- Ore di ogni persona ----------
   Le ore di ognuno stanno per conto loro: j.hrs = { idPersona: minuti } (cantiere: j.days[data].hrs), il cronometro in
   j.timers = { idPersona: inizio }. Così due persone che segnano le ore insieme, anche senza rete, non si coprono: si sommano.
   j.minutes, j.days[data].min e j.timerStart sono quelli di prima della v23: contano nel totale come ore "senza nome". */
const hrsSum = h => sum(Object.values(h || {}));
const dayRecMin = d => d ? (+d.min || 0) + hrsSum(d.hrs) : 0;
const dayMin = (j, s) => dayRecMin((j.days || {})[s]);
const sinceMin = t => t > 0 ? Math.max(0, (Date.now() - t) / 60000) : 0;
/** Minuti dei cronometri accesi adesso (di tutti, o di una persona) */
const runMin = (j, mid) => mid ? sinceMin((j.timers || {})[mid]) : sinceMin(j.timerStart) + sum(Object.values(j.timers || {}).map(sinceMin));
const savedMin = j => isMulti(j) ? sum(Object.values(j.days || {}).map(dayRecMin)) : (+j.minutes || 0) + hrsSum(j.hrs);
const jobMinutes = j => savedMin(j) + runMin(j);
/** Quanto è durato il lavoro: se ci hanno lavorato in due nello stesso momento conta il più lungo, non la somma */
const jobSpan = j => isMulti(j) ? 0 : (+j.minutes || 0) + Math.max(0, ...Object.values(j.hrs || {}).map(x => +x || 0));
/** Dove si segnano le ore di oggi: il lavoro, o la giornata del cantiere. k = nome del campo con le ore senza nome */
function hrsBox(j, s, create) {
  if (!isMulti(j)) return [j, 'minutes'];
  if (create) { const d = (j.days = j.days || {}); d[s] = d[s] || { min: 0, note: '' }; return [d[s], 'min']; }
  return [(j.days || {})[s] || {}, 'min'];
}
/** Chi lavora da solo: anche le ore senza nome sono sue */
const soloTeam = () => activeMembers().length < 2;
const myMin = (j, s = today(), mid = me().id) => { const [b, k] = hrsBox(j, s); return (+(b.hrs || {})[mid] || 0) + (soloTeam() ? +b[k] || 0 : 0); };
/** Ore di una persona su un lavoro di un giorno, divise per giorno: { data: minuti }. j.hd dice in che giorno sono state
    fatte (serve per il totale del mese, ore.js); quelle senza giorno contano nel giorno del lavoro. La somma torna sempre con myMin. */
function hrsDays(j, mid = me().id) {
  const d = {}; let diff = myMin(j, undefined, mid);
  for (const [s, v] of Object.entries((j.hd || {})[mid] || {})) if (+v > 0) { d[s] = +v; diff -= +v; }
  if (diff > 0.01) { const s = j.date || today(); d[s] = (d[s] || 0) + diff; } else if (diff < -0.01) cutDays(d, -diff);
  return d;
}
/** Toglie minuti, partendo dal giorno s e poi dai più recenti */
function cutDays(d, m, s) {
  for (const k of Object.keys(d).sort((a, b) => (b === s) - (a === s) || b.localeCompare(a))) { const x = Math.min(m, d[k]); d[k] -= x; m -= x; if (d[k] < 0.01) delete d[k]; if (m < 0.01) return; }
}
/** s = giorno in cui sono state fatte. Se manca: oggi per i cantieri, il giorno del lavoro (mai nel futuro) per gli altri */
function setMyMin(j, v, s, mid = me().id) {
  if (!isMulti(j)) {
    const d = hrsDays(j, mid), diff = Math.max(0, v) - sum(Object.values(d)), day = s || (j.date && j.date < today() ? j.date : today());
    if (diff > 0) d[day] = (d[day] || 0) + diff; else cutDays(d, -diff, day);
    (j.hd = j.hd || {})[mid] = d;
  }
  const [b, k] = hrsBox(j, s || today(), true);
  if (soloTeam()) b[k] = 0;
  (b.hrs = b.hrs || {})[mid] = Math.max(0, v);
}
const addMyMin = (j, m, s, mid) => setMyMin(j, myMin(j, s, mid) + m, s, mid);
const timerOn = j => !!((j.timers || {})[me().id] || j.timerStart);
/** Ferma il cronometro di una persona e aggiunge il tempo alle sue ore */
function stopTimer(j, mid) {
  const t = (j.timers || {})[mid]; if (!t) return 0;
  const m = sinceMin(t); delete j.timers[mid]; addMyMin(j, m, iso(new Date(t)), mid); return m;
}
const personName = id => (member(id) || {}).name || 'Persona non più in squadra';
/** "Luca 1 h · Marco 2 h": chi ha fatto quanto (solo se ha senso mostrarlo) */
function hrsWho(j, s) {
  const tot = {}; let free = 0;
  for (const [b, k] of isMulti(j) ? (s ? [hrsBox(j, s)] : Object.values(j.days || {}).map(d => [d, 'min'])) : [[j, 'minutes']]) {
    free += +b[k] || 0; for (const [id, v] of Object.entries(b.hrs || {})) tot[id] = (tot[id] || 0) + (+v || 0);
  }
  const rows = Object.entries(tot).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([id, v]) => [personName(id), v]);
  if (free > 0 && !soloTeam()) rows.push(['Senza nome', free]);
  return rows.length > 1 || (rows.length && !soloTeam()) ? rows : [];
}
const hrsWhoHtml = (j, s) => hrsWho(j, s).map(([n, v]) => `<div class="kv"><span>${esc(n)}</span><span>${fmtMin(v)}</span></div>`).join('');
/** Aggiunge minuti a una giornata del cantiere */
function addDayMin(j, s, m) { const d = (j.days = j.days || {}); d[s] = d[s] || { min: 0, note: '' }; d[s].min = Math.max(0, (d[s].min || 0) + m); }
function addDayHrs(j, s, hrs) { for (const [id, v] of Object.entries(hrs || {})) if (+v) { const [b] = hrsBox(j, s, true); (b.hrs = b.hrs || {})[id] = (+b.hrs[id] || 0) + +v; } }

/* ---------- Pagamenti a rate (acconto, SAL, saldo) ----------
   j.rate = [{ id, kind: 'acconto'|'sal'|'saldo', pct, eur, due, paid, paidDate, payMethod, invId }]
   Il saldo è sempre l'ultima rata e vale quello che manca. */
const m2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const hasRate = j => !!(j && j.rate && j.rate.length);
function rateAmt(j, r) {
  if (r.kind === 'saldo') return Math.max(0, m2(num(j.amount) - sum(j.rate.filter(x => x !== r).map(x => rateAmt(j, x)))));
  return m2(r.pct != null && r.pct !== '' ? num(j.amount) * num(r.pct) / 100 : num(r.eur));
}
function rateName(j, r) {
  if (r.kind === 'acconto') return 'Acconto';
  if (r.kind === 'saldo') return 'Saldo';
  const sals = j.rate.filter(x => x.kind === 'sal'); return sals.length > 1 ? `SAL ${sals.indexOf(r) + 1}` : 'SAL';
}
/** Incassi del lavoro: uno solo, oppure uno per ogni rata incassata */
function jobIncomes(j) {
  if (j.status === 'annullato' || !(num(j.amount) > 0)) return [];
  if (hasRate(j)) return j.rate.filter(r => r.paid).map(r => ({ date: r.paidDate || j.date, amount: rateAmt(j, r), label: rateName(j, r), method: r.payMethod || '' }));
  return j.paid ? [{ date: j.paidDate || j.date, amount: num(j.amount), label: '', method: j.payMethod || '' }] : [];
}
const jobDue = j => j.status === 'annullato' ? 0 : Math.max(0, m2(num(j.amount) - sum(jobIncomes(j).map(x => x.amount))));
/** Con le rate, il lavoro è "pagato" quando sono incassate tutte */
function rateSyncPaid(j) {
  if (!hasRate(j)) return;
  j.paid = j.rate.every(r => r.paid);
  j.paidDate = j.paid ? j.rate.map(r => r.paidDate || '').sort().pop() : '';
}
const isUnpaid = j => jobDue(j) > 0.005;
const byDateTime = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'));
const STATUS = { programmato: ['Programmato', 'blue'], completato: ['Completato', 'green'], annullato: ['Annullato', ''] };

/** Tutti i movimenti di denaro: incassi dei lavori, acquisti materiali, entrate/uscite manuali */
function flows() {
  const out = [];
  db.jobs.forEach(j => jobIncomes(j).forEach(x =>
    out.push({ kind: 'job', type: 'in', date: x.date, amount: x.amount, label: (j.title || 'Lavoro') + (x.label ? ' · ' + x.label : ''), sub: (j.client ? j.client + ' · ' : '') + (x.method || 'Incasso lavoro'), ref: j.id })));
  db.materials.forEach(m => out.push({ kind: 'mat', type: 'out', date: m.date, amount: matTotal(m), label: m.name + (m.brand ? ' · ' + m.brand : ''), sub: 'Materiale' + (m.supplier ? ' · ' + m.supplier : ''), ref: m.id }));
  db.moves.forEach(v => out.push({ kind: 'move', type: v.type, date: v.date, amount: num(v.amount), label: v.desc || v.category || (v.type === 'in' ? 'Entrata' : 'Uscita'), sub: v.category || '', ref: v.id }));
  return out;
}

function stats(from, to) {
  const inR = d => d && d >= from && d <= to;
  const jobsR = db.jobs.filter(j => j.status !== 'annullato' && inR(j.date));
  const paidIn = sum(db.jobs.flatMap(jobIncomes).filter(x => inR(x.date)).map(x => x.amount));
  const otherIn = sum(db.moves.filter(v => v.type === 'in' && inR(v.date)).map(v => num(v.amount)));
  const matOut = sum(db.materials.filter(m => inR(m.date)).map(matTotal));
  const otherOut = sum(db.moves.filter(v => v.type === 'out' && inR(v.date)).map(v => num(v.amount)));
  const minutes = sum(jobsR.map(jobMinutes));
  const billed = sum(jobsR.map(j => num(j.amount)));
  return {
    paidIn, otherIn, inTot: paidIn + otherIn, matOut, otherOut, outTot: matOut + otherOut,
    net: paidIn + otherIn - matOut - otherOut,
    unpaid: sum(jobsR.map(jobDue)),
    minutes, billed, count: jobsR.length,
    done: jobsR.filter(j => j.status === 'completato').length,
    perHour: minutes > 0 ? billed / (minutes / 60) : 0, jobsR
  };
}

/* ================= Stato interfaccia ================= */
const N = new Date();
const S = {
  tab: 'agenda', jobId: null, quoteId: null, lavMode: 'lavori', qq: '', qf: 'tutti',
  cy: N.getFullYear(), cm: N.getMonth(), day: today(),
  filter: 'tutti', q: '',
  my: N.getFullYear(), mm: N.getMonth(),
  matMode: 'list', mq: '',
  period: 'mese', py: N.getFullYear(), pm: N.getMonth()
};

/* ================= Componenti ================= */
function jobItem(j, showDate = true) {
  const [lab, col] = STATUS[j.status] || STATUS.programmato;
  const part = !j.paid && hasRate(j) && j.rate.some(r => r.paid);
  const money = seePrices() && num(j.amount) > 0
    ? `<div class="r num ${j.paid ? 'in' : ''}">${eur(j.amount)}<small${!j.paid && j.status !== 'annullato' ? ' class="out"' : ''}>${j.paid ? 'Pagato' : (j.status === 'annullato' ? '' : part ? 'Resta ' + eur(jobDue(j)) : 'Non pagato')}</small></div>` : '';
  const multi = isMulti(j), dd = multi ? jobDays(j) : null, dn = multi && !showDate ? dd.indexOf(S.day) + 1 : 0;
  const when = multi ? (showDate ? `<div class="small">${esc(fmtDate(j.date, { day: 'numeric', month: 'short' }))}</div><div class="small">→ ${esc(fmtDate(j.end, { day: 'numeric', month: 'short' }))}</div>`
    : `<div class="small">Giorno</div>${dn ? dn + '/' + dd.length : '—'}`) : null;
  return `<div class="swipe${j.important ? ' imp' : ''}">
    ${can('lavori', 2) ? `<button class="sw-act sw-left" data-a="toggleImp" data-id="${j.id}" tabindex="-1">${ICON.star}<span>${j.important ? 'Non importante' : 'Importante'}</span></button>
    <button class="sw-act sw-right" data-a="delJob" data-id="${j.id}" tabindex="-1">${ICON.trash}<span>Elimina</span></button>` : ''}
    <button class="item sw-front" data-a="openJob" data-id="${j.id}">
    <div class="time">${when !== null ? when : `${showDate ? `<div class="small">${esc(fmtDate(j.date, { day: 'numeric', month: 'short' }))}</div>` : ''}${esc(j.time || (showDate ? '' : '—'))}`}</div>
    <div class="main"><div class="t">${j.important ? '<span class="star">★</span> ' : ''}${esc(j.title || 'Lavoro')}</div>
      <div class="s">${multi ? '<span class="chip">🏗️ Cantiere</span> ' : ''}${j.client && seeClient() ? esc(j.client) + ' · ' : ''}${!seeClient() && j.address ? esc(j.address) + ' · ' : ''}${j.bolla ? 'Bolla ' + esc(j.bolla) + ' · ' : ''}<span class="chip ${col}">${lab}</span>${j.timerStart ? ' <span class="chip amber">⏱ In corso</span>' : ''}</div></div>
    ${money}</button></div>`;
}
function flowItem(f) {
  return `<button class="item" data-a="openFlow" data-id="${f.kind}:${f.ref}">
    <div class="main"><div class="t">${esc(f.label)}</div><div class="s">${esc(fmtDate(f.date))}${f.sub ? ' · ' + esc(f.sub) : ''}</div></div>
    <div class="r num ${f.type === 'in' ? 'in' : 'out'}">${f.type === 'in' ? '+' : '−'}${eur(f.amount)}</div></button>`;
}
function matItem(m, showJob = true) {
  const j = m.jobId && getJob(m.jobId);
  return `<div class="swipe">${can('materiali', 2) ? `<button class="sw-act sw-right" data-a="delMat" data-id="${m.id}" tabindex="-1">${ICON.trash}<span>Elimina</span></button>` : ''}
    <button class="item sw-front${S.flash === m.id ? ' flash' : ''}" data-a="editMat" data-id="${m.id}">
    <div class="main"><div class="t">${esc(m.name)}${m.brand ? ` <span class="muted">· ${esc(m.brand)}</span>` : ''}</div>
      <div class="s">${esc(fmtDate(m.date))} · ${numIn(num(m.qty)) || 0} ${esc(m.unit || 'pz')}${seePrices() ? ' × ' + eur(m.unitCost) : ''}${showJob && j ? ' · ' + esc(j.title) : ''}</div></div>
    ${seePrices() ? `<div class="r num">${eur(matTotal(m))}</div>` : ''}</button></div>`;
}
function timerBanner() {
  return myJobs().filter(j => timerOn(j) && j.id !== S.jobId).map(j =>
    `<button class="timerbar" data-a="openJob" data-id="${j.id}"><span class="pulse"></span><span style="flex:1">${esc(j.title)}</span><span data-timer="${j.id}">${fmtMin(jobMinutes(j))}</span></button>`).join('');
}
const ICON = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3.5M8 7.5l4-4 4 4M5 11v8.5h14V11"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3.5V15M8 11l4 4 4-4M5 19.5h14"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>'
};
function monthNav(label, prev, next, todayAct) {
  return `<div class="mnav"><button data-a="${prev}" aria-label="Precedente">${ICON.left}</button>
    <strong>${label}</strong>
    <div style="display:flex">${todayAct ? `<button class="today" data-a="${todayAct}">Oggi</button>` : ''}<button data-a="${next}" aria-label="Successivo">${ICON.right}</button></div></div>`;
}

/* ================= Viste ================= */
function viewAgenda() {
  const y = S.cy, m = S.cm, t = today();
  const off = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const byDay = {};
  myJobs().forEach(j => { if (j.status !== 'annullato') jobDays(j).forEach(s => (byDay[s] = byDay[s] || []).push(j)); });
  const rd = typeof ratesDue === 'function' && can('conti') ? ratesDue().filter(x => seeJob(x.j)) : [];
  rd.forEach(x => (byDay[x.r.due] = byDay[x.r.due] || []).push(x));
  let cells = ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'].map(d => `<div class="wd">${d}</div>`).join('');
  for (let i = 0; i < off; i++) cells += '<div></div>';
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m + 1)}-${pad(d)}`, n = (byDay[k] || []).length;
    cells += `<button class="day ${k === S.day ? 'sel' : ''} ${k === t ? 'today' : ''}" data-a="pickDay" data-id="${k}">
      <span>${d}</span><i class="dots">${n ? '•'.repeat(Math.min(n, 3)) : ''}</i></button>`;
  }
  const dayJobs = myJobs().filter(j => jobOnDay(j, S.day)).sort(byDateTime);
  const dayRates = rd.filter(x => x.r.due === S.day);
  const upcoming = myJobs().filter(j => j.status === 'programmato' && j.date >= t && !jobOnDay(j, S.day)).sort(byDateTime).slice(0, 6);
  const hideBtn = '<button class="link small" data-a="hideInstall" style="font-size:14px">Ok, nascondi</button>';
  const installHint = isStandalone() || db.settings.hideInstall ? ''
    : isIOS ? `<div class="hint"><b>Installa l'app:</b> in Safari tocca <b>Condividi</b> (il quadrato con la freccia) e poi <b>"Aggiungi alla schermata Home"</b>. ${hideBtn}</div>`
    : installEv ? `<div class="hint"><b>Installa l'app</b> ${isAndroid ? 'sul telefono: avrai l\'icona sulla schermata Home' : 'sul computer: si apre in una finestra sua, come un programma'}.
        <button class="btn solid full" data-a="installApp" style="margin:8px 0 4px">${ICON.download} Installa</button>${hideBtn}</div>`
    : isAndroid ? `<div class="hint"><b>Installa l'app:</b> in Chrome tocca il menu <b>⋮</b> in alto a destra e poi <b>"Installa app"</b> (o "Aggiungi a schermata Home"). ${hideBtn}</div>` : '';
  // App vuota (appena installata o reinstallata): proposta di ripristino del backup
  const isEmpty = !db.jobs.length && !db.materials.length && !db.moves.length && !db.quotes.length;
  // Promemoria backup: se è passata più di una settimana
  const lbk = db.settings.lastBackup, bkDays = lbk ? Math.floor((Date.now() - lbk) / 864e5) : null;
  const synced = typeof syncOn === 'function' && syncOn(); // con l'account i dati sono già al sicuro online
  const backupHint = isBoss() && !isEmpty && (bkDays === null || bkDays >= 7) ? `<div class="hint" style="background:var(--amber-soft)">
    <b style="color:var(--amber)">${bkDays === null ? 'Non hai ancora fatto un backup.' : `Ultimo backup ${bkDays} giorni fa.`}</b>
    ${synced ? 'I dati sono online, ma una copia tua ti salva se qualcosa va storto: mettila su iCloud/File o mandatela via email.' : 'Se cancelli l\'app dal telefono i dati si perdono: salvane una copia (su iCloud/File o su WhatsApp).'}
    <button class="btn solid full" data-a="exportJson">Salva backup adesso</button></div>` : '';
  return {
    title: 'Agenda',
    html: `${typeof remindersBanner === 'function' ? remindersBanner() : ''}${typeof mnBanner === 'function' ? mnBanner() : ''}${typeof dicoBanner === 'function' ? dicoBanner() : ''}${typeof invDupBanner === 'function' ? invDupBanner() : ''}${backupHint}${installHint}
    <div class="card">${monthNav(`${MONTHS[m]} ${y}`, 'calPrev', 'calNext', 'calToday')}<div class="cal">${cells}</div></div>
    <div class="sec">${esc(fmtDateLong(S.day))}</div>
    <div class="list">${dayJobs.map(j => jobItem(j, false)).join('')}${dayRates.map(x => rateDueItem(x)).join('')}${dayJobs.length || dayRates.length ? '' : `<div class="empty">Nessun impegno.${can('lavori', 2) ? '<br><button class="btn full" data-a="newJob">+ Aggiungi impegno</button>' : ''}</div>`}</div>
    ${upcoming.length ? `<div class="sec">Prossimi impegni</div><div class="list">${upcoming.map(j => jobItem(j)).join('')}</div>` : ''}`
  };
}

function jobsList() {
  const q = S.q.trim().toLowerCase();
  let list = myJobs();
  if (S.filter === 'programmati') list = list.filter(j => j.status === 'programmato');
  if (S.filter === 'completati') list = list.filter(j => j.status === 'completato');
  if (S.filter === 'incassare') list = list.filter(isUnpaid);
  if (S.filter === 'importanti') list = list.filter(j => j.important);
  if (q) list = list.filter(j => [j.title, seeClient() && j.client, j.address, j.notes, seeClient() && j.phone, j.bolla && 'bolla ' + j.bolla].join(' ').toLowerCase().includes(q));
  list.sort((a, b) => byDateTime(b, a));
  if (!list.length) return `<div class="list"><div class="empty">${db.jobs.length ? 'Nessun lavoro trovato.' : 'Nessun lavoro ancora.<br>Tocca + per aggiungerne uno.'}</div></div>`;
  // si mostrano solo i primi (i più recenti): gli altri con "Mostra altri"
  const total = list.length; list = list.slice(0, S.jobShow || PAGE);
  let html = q ? `<div class="muted small" style="margin:0 4px 6px">${total} risultat${total === 1 ? 'o' : 'i'}</div>` : '', cur = '';
  list.forEach(j => {
    const k = j.date.slice(0, 7);
    if (k !== cur) {
      if (cur) html += '</div>';
      const [y, m] = k.split('-');
      html += `<div class="sec">${MONTHS[+m - 1]} ${y}</div><div class="list">`; cur = k;
    }
    html += jobItem(j);
  });
  return html + '</div>' + moreBtn(total, list.length, 'moreJobs');
}
const PAGE = 60;
const moreBtn = (total, shown, act) => total > shown ? `<button class="btn full" data-a="${act}" style="margin-bottom:14px">Mostra altri (${Math.min(PAGE * 2, total - shown)} di ${total - shown})</button>` : '';
function viewLavori() {
  const unpaid = myJobs().filter(isUnpaid);
  const f = [['tutti', 'Tutti'], ['programmati', 'Programmati'], ['completati', 'Completati'], ...(can('conti') ? [['incassare', `Da incassare${unpaid.length ? ' (' + unpaid.length + ')' : ''}`]] : []), ['importanti', '★ Importanti']];
  if (S.filter === 'incassare' && !can('conti')) S.filter = 'tutti';
  const sw = `<div class="seg big-seg">${can('preventivi') ? `<button class="${S.lavMode === 'preventivi' ? 'on' : ''}" data-a="lavMode" data-id="preventivi">${ICON.doc} Preventivi</button>` : ''}
    <button class="${!['preventivi', 'bolle', 'manut', 'dico'].includes(S.lavMode) || (S.lavMode === 'dico' && !(typeof dicoOn === 'function' && dicoOn())) ? 'on' : ''}" data-a="lavMode" data-id="lavori">${ICON.calendar} Lavori</button>
    ${can('bolle') ? `<button class="${S.lavMode === 'bolle' ? 'on' : ''}" data-a="lavMode" data-id="bolle">📄 Bolle</button>` : ''}</div>
    ${typeof viewManut === 'function' && (can('manut') || (can('dico') && typeof dicoOn === 'function' && dicoOn())) ? `<div class="seg big-seg mn-seg">${can('manut') ? `<button class="${S.lavMode === 'manut' ? 'on' : ''}" data-a="lavMode" data-id="manut">🔁 ${typeof dicoOn === 'function' && dicoOn() ? 'Manutenzioni' : 'Manutenzioni periodiche'}${mnDue().length ? ` <span class="badge">${mnDue().length}</span>` : ''}</button>` : ''}${typeof dicoSegBtn === 'function' && can('dico') ? dicoSegBtn() : ''}</div>` : ''}`;
  if (S.lavMode === 'preventivi') return { title: 'Lavori', html: sw + viewQuotes() };
  if (S.lavMode === 'manut' && typeof viewManut === 'function') return { title: 'Lavori', html: sw + viewManut() };
  if (S.lavMode === 'dico' && typeof viewDicoList === 'function' && dicoOn()) return { title: 'Lavori', html: sw + viewDicoList() };
  if (S.lavMode === 'bolle') return { title: 'Lavori', html: sw + viewBolle() };
  return {
    title: 'Lavori',
    html: sw + `<input id="q" class="search" type="search" placeholder="${seeClient() ? 'Cerca cliente, lavoro, indirizzo, n. bolla…' : 'Cerca lavoro, indirizzo, n. bolla…'}" value="${esc(S.q)}">
      <div class="seg">${f.map(([k, l]) => `<button class="${S.filter === k ? 'on' : ''}" data-a="filter" data-id="${k}">${l}</button>`).join('')}</div>
      <div id="list">${jobsList()}</div>`
  };
}

function viewJob(j) {
  const mats = jobMaterials(j.id).sort((a, b) => a.date.localeCompare(b.date));
  const mc = sum(mats.map(matTotal)), mins = jobMinutes(j), amount = num(j.amount);
  const margin = amount - mc, perH = mins > 0 ? margin / (mins / 60) : 0;
  const [lab, col] = STATUS[j.status] || STATUS.programmato;
  return {
    title: 'Lavoro',
    html: `<div class="card jh">
      <h2>${esc(j.title || 'Lavoro')}</h2>
      <div class="muted">${isMulti(j) ? `Dal ${esc(fmtDate(j.date, { day: 'numeric', month: 'long' }))} al ${esc(fmtDate(j.end, { day: 'numeric', month: 'long', year: 'numeric' }))} · ${jobDays(j).length} giornate` : esc(fmtDateLong(j.date)) + (j.time ? ' · ore ' + esc(j.time) : '')}</div>
      ${j.bolla ? `<div style="margin-top:4px"><span class="chip">📄 Bolla n. ${esc(j.bolla)}</span></div>` : ''}
      <div style="margin-top:6px">${j.important ? '<span class="chip amber">★ Importante</span> ' : ''}<span class="chip ${col}">${lab}</span> ${!seePrices() ? '' : j.paid ? '<span class="chip green">Pagato</span>' : j.status !== 'annullato' && (j.status === 'completato' || amount > 0) ? '<span class="chip red">Non pagato</span>' : ''}</div>
      ${j.client && seeClient() ? `<div style="margin-top:10px;font-weight:600">${esc(j.client)}</div>` : ''}
      ${j.address ? `<div class="muted small"${seeClient() ? '' : ' style="margin-top:10px"'}>${esc(j.address)}</div>` : ''}
      ${crewNames(j).length ? `<div class="small" style="margin-top:8px">👷 ${esc(crewNames(j).join(', '))}</div>` : ''}
      <div class="actions">
        ${j.phone && seeClient() ? `<a class="btn" href="tel:${esc(telFirst(j.phone))}">${ICON.phone} Chiama</a>` : ''}
        ${j.address ? `<button class="btn" data-a="mapChoice" data-id="${j.id}">${ICON.map} Mappa</button>` : ''}
        ${can('lavori', 2) ? `<button class="btn" data-a="editJob" data-id="${j.id}">${ICON.edit} Modifica</button>` : ''}
        ${j.status === 'programmato' && j.date >= today() && calState(j) !== 'ok' ? `<button class="btn" data-a="addToCal" data-id="${j.id}">${ICON.calendar} ${calState(j) === 'changed' ? 'Aggiorna nel Calendario' : 'Aggiungi al Calendario'}</button>` : ''}
        ${typeof jobBolla === 'function' && can('bolle', 2) ? (isMulti(j) ? jobBolle(j).map(b => `<button class="btn" data-a="openBolla" data-id="${b.id}">📄 Bolla n. ${esc(b.number)}</button>`).join('') + `<button class="btn" data-a="newBollaForJob" data-id="${j.id}">📄 ${jobBolle(j).length ? 'Nuova bolla (SAL / fine)' : 'Crea bolla di lavoro'}</button>`
          : `<button class="btn" data-a="newBollaForJob" data-id="${j.id}">📄 ${jobBolla(j) ? 'Bolla n. ' + esc(jobBolla(j).number) : 'Crea bolla di lavoro'}</button>`) : ''}
        ${!can('manut') ? '' : typeof getManut === 'function' && j.manutId && getManut(j.manutId) ? `<button class="btn" data-a="openManut" data-id="${j.manutId}">🔁 Manutenzione periodica</button>`
          : typeof getManut === 'function' && j.status === 'completato' && can('manut', 2) ? `<button class="btn" data-a="mnFromJob" data-id="${j.id}">🔁 Da ripetere…</button>` : ''}
        ${typeof dicoJobBtn === 'function' && can('dico', 2) ? dicoJobBtn(j) : ''}
        ${j.quoteId && getQuote(j.quoteId) && can('preventivi') ? `<button class="btn" data-a="openQuote" data-id="${j.quoteId}">${ICON.doc} Preventivo ${esc(getQuote(j.quoteId).number)}</button>` : ''}
        ${j.status === 'programmato' && can('lavori', 2) ? `<button class="btn green" data-a="completeJob" data-id="${j.id}">${ICON.check} Completato</button>` : ''}
      </div>
      ${j.status === 'programmato' ? `<div class="muted small" style="margin-top:10px">🔔 ${jobRems(j).length ? jobRems(j).map(remLc).join(', ') : 'Nessun promemoria'}</div>
        ${jobRems(j).length && j.date >= today() ? `<div class="small" style="margin-top:4px;font-weight:600">${calLabel(j)}</div>` : ''}` : ''}</div>

    ${isMulti(j) && typeof daysCard === 'function' ? daysCard(j) : !can('lavori', 1) ? `<div class="card"><h3>Tempo impiegato</h3><div class="big">${fmtMin(mins)}</div>${hrsWhoHtml(j)}</div>` : `<div class="card"><h3>Tempo impiegato</h3>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div class="big" data-timer="${j.id}">${fmtMin(mins)}</div>
        <button class="btn ${timerOn(j) ? 'danger' : 'solid'}" data-a="timer" data-id="${j.id}">${timerOn(j) ? ICON.stop + ' Ferma' : ICON.play + ' Avvia'}</button>
      </div>
      ${hrsWhoHtml(j)}
      <div class="muted small" style="margin-top:6px">${timerOn(j) ? 'Cronometro in corso…' : 'Avvia il cronometro quando inizi, oppure scrivi tu il tempo qui sotto.'}${soloTeam() ? '' : ' Qui segni solo le <b>tue</b> ore: quelle degli altri si sommano da sole.'}</div>
      ${hrsInputs(j)}
      <div class="quick">
        <button class="btn" data-a="addTime" data-id="15">+15 min</button>
        <button class="btn" data-a="addTime" data-id="30">+30 min</button>
        <button class="btn" data-a="addTime" data-id="60">+1 h</button>
        <button class="btn danger" data-a="resetTime">Azzera</button></div>${hrsFixBtn(j)}</div>`}

    ${typeof photoSection === 'function' ? photoSection('job', j.id) : ''}
    ${typeof jobTodoSection === 'function' && j.status !== 'annullato' && can('materiali') ? jobTodoSection(j) : ''}
    <div class="sec">Materiali usati</div>
    <div class="list">${mats.map(m => matItem(m, false)).join('') || '<div class="empty">Nessun materiale.</div>'}
      ${can('lavori', 1) || can('materiali', 2) ? `<button class="item" data-a="newMat" data-id="${j.id}" style="color:var(--accent);font-weight:600;justify-content:center">+ Aggiungi materiale</button>` : ''}</div>

    ${!seePrices() ? '' : `<div class="card"><h3>Conti del lavoro</h3>
      <div class="kv"><span>Importo al cliente</span><span>${eur(amount)}</span></div>
      <div class="kv"><span>Costo materiali</span><span class="out">−${eur(mc)}</span></div>
      <div class="kv"><span>Guadagno</span><span class="${margin >= 0 ? 'in' : 'out'}">${eur(margin)}</span></div>
      <div class="kv"><span>Guadagno all'ora</span><span>${mins > 0 ? eur(perH) + '/h' : '—'}</span></div>
      ${hasRate(j) ? '' : `${j.paid ? `<div class="kv"><span>Pagato il</span><span>${esc(fmtDate(j.paidDate || j.date, { day: 'numeric', month: 'short', year: 'numeric' }))}${j.payMethod ? ' · ' + esc(j.payMethod) : ''}</span></div>` : ''}
      ${!can('conti', 2) ? '' : amount > 0 ? `<button class="btn full ${j.paid ? '' : 'green'}" data-a="togglePaid" data-id="${j.id}">${j.paid ? 'Segna come NON pagato' : ICON.check + ' Segna come pagato oggi'}</button>
        ${!j.paid && typeof ratesCard === 'function' ? `<button class="btn full" data-a="rateStart" data-id="${j.id}">Pagamento a rate (acconto e saldo)</button>` : ''}` : '<div class="muted small" style="margin-top:8px">Inserisci l\'importo in "Modifica".</div>'}`}
    </div>`}
    ${hasRate(j) && typeof ratesCard === 'function' && seePrices() && can('conti') ? ratesCard(j) : ''}
    ${j.notes ? `<div class="card"><h3>Note</h3><div style="white-space:pre-wrap">${esc(j.notes)}</div></div>` : ''}`
  };
}

function viewSoldi() {
  const msw = can('conti') && can('fatture') ? `<div class="seg big-seg"><button class="${S.moneyMode !== 'fatt' ? 'on' : ''}" data-a="moneyMode" data-id="mov">€ Movimenti</button>
    <button class="${S.moneyMode === 'fatt' ? 'on' : ''}" data-a="moneyMode" data-id="fatt">🧾 Fatture</button></div>` : '';
  if (S.moneyMode === 'fatt' && typeof viewFatture === 'function') return { title: 'Contabilità', html: msw + viewFatture() };
  const vs = viewSoldiMov(); vs.html = msw + vs.html; return vs;
}
function viewSoldiMov() {
  const from = `${S.my}-${pad(S.mm + 1)}-01`, to = `${S.my}-${pad(S.mm + 1)}-31`;
  const f = flows().filter(x => x.date >= from && x.date <= to).sort((a, b) => b.date.localeCompare(a.date));
  const inn = sum(f.filter(x => x.type === 'in').map(x => x.amount)), out = sum(f.filter(x => x.type === 'out').map(x => x.amount));
  const unpaid = db.jobs.filter(isUnpaid).sort(byDateTime);
  return {
    title: 'Contabilità',
    html: `${monthNav(`${MONTHS[S.mm]} ${S.my}`, 'mPrev', 'mNext', 'mToday')}
    <div class="grid3">
      <div class="stat"><div class="l">Entrate</div><div class="v in">${eur(inn)}</div></div>
      <div class="stat"><div class="l">Uscite</div><div class="v out">${eur(out)}</div></div>
      <div class="stat"><div class="l">Saldo</div><div class="v ${inn - out >= 0 ? '' : 'out'}">${eur(inn - out)}</div></div>
    </div>
    ${typeof ratesLate === 'function' && ratesLate().length ? `<div class="sec">Rate da incassare ad oggi · ${eur(sum(ratesLate().map(x => x.amt)))}</div><div class="list">${ratesLate().map(x => rateDueItem(x, true)).join('')}</div>` : ''}
    ${unpaid.length ? `<div class="sec">Da incassare · ${eur(sum(unpaid.map(jobDue)))}</div><div class="list">${unpaid.slice(0, 10).map(j => jobItem(j)).join('')}</div>
      ${unpaid.length > 10 ? `<button class="btn full" data-a="allUnpaid" style="margin-bottom:14px">Vedi tutti i ${unpaid.length} da incassare</button>` : ''}` : ''}
    <div class="sec">Movimenti del mese</div>
    <div class="list">${f.map(flowItem).join('') || '<div class="empty">Nessun movimento in questo mese.<br>Tocca + per aggiungere un\'entrata o una spesa.</div>'}</div>
    <p class="muted small" style="margin:0 4px">Gli incassi dei lavori pagati e i materiali comprati compaiono qui da soli. Con + aggiungi i costi generali (gasolio, attrezzi, furgone…) o altre entrate.</p>`
  };
}

function matList() {
  const q = S.mq.trim().toLowerCase();
  let list = can('vede') ? db.materials.slice() : db.materials.filter(m => m.jobId && seeJob(getJob(m.jobId)));
  if (q) list = list.filter(m => [m.name, m.brand, m.supplier, m.notes, (getJob(m.jobId) || {}).title].join(' ').toLowerCase().includes(q));
  if (!list.length) return `<div class="list"><div class="empty">${db.materials.length ? 'Nessun materiale trovato.' : 'Nessun materiale ancora.<br>Aggiungili da un lavoro o con +.'}</div></div>`;
  if (S.matMode === 'group') {
    const g = {};
    list.forEach(m => {
      const k = (m.name || '').trim().toLowerCase() + '|' + (m.brand || '').trim().toLowerCase();
      (g[k] = g[k] || { name: m.name, brand: m.brand, unit: m.unit, items: [] }).items.push(m);
    });
    const rows = Object.values(g).map(x => {
      x.items.sort((a, b) => b.date.localeCompare(a.date));
      const prices = x.items.map(i => num(i.unitCost));
      return { ...x, qty: sum(x.items.map(i => num(i.qty))), tot: sum(x.items.map(matTotal)), last: prices[0], min: Math.min(...prices), max: Math.max(...prices) };
    }).sort((a, b) => b.tot - a.tot);
    return `<div class="list">${rows.map(r => `<button class="item" data-a="searchMat" data-id="${esc(r.name)}">
      <div class="main"><div class="t">${esc(r.name)}${r.brand ? ` <span class="muted">· ${esc(r.brand)}</span>` : ''}</div>
      <div class="s">${numIn(r.qty) || 0} ${esc(r.unit || 'pz')} in ${r.items.length} volt${r.items.length === 1 ? 'a' : 'e'}${seePrices() ? ` · ultimo ${eur(r.last)}${r.min !== r.max ? ` (min ${eur(r.min)} – max ${eur(r.max)})` : ''}` : ''}</div></div>
      ${seePrices() ? `<div class="r num">${eur(r.tot)}</div>` : ''}</button>`).join('')}</div>`;
  }
  list.sort((a, b) => b.date.localeCompare(a.date));
  const monthTot = {}; list.forEach(x => { const k = x.date.slice(0, 7); monthTot[k] = (monthTot[k] || 0) + matTotal(x); });
  const total = list.length; list = list.slice(0, S.matShow || PAGE);
  let html = q ? `<div class="muted small" style="margin:0 4px 6px">${total} risultat${total === 1 ? 'o' : 'i'}</div>` : '', cur = '';
  list.forEach(m => {
    const k = m.date.slice(0, 7);
    if (k !== cur) {
      if (cur) html += '</div>';
      const [y, mo] = k.split('-');
      const tot = monthTot[k];
      html += `<div class="sec">${MONTHS[+mo - 1]} ${y}${seePrices() ? ' · ' + eur(tot) : ''}</div><div class="list">`; cur = k;
    }
    html += matItem(m);
  });
  return html + '</div>' + moreBtn(total, list.length, 'moreMats');
}
function viewMateriali() {
  return {
    title: 'Materiali',
    html: `<input id="mq" class="search" type="search" placeholder="Cerca articolo, marca, fornitore…" value="${esc(S.mq)}">
    <div class="seg">${can('materiali', 2) || can('lavori', 1) ? `<button class="${S.matMode === 'list' ? 'on' : ''}" data-a="matMode" data-id="list">Cronologia</button>
      <button class="${S.matMode === 'group' ? 'on' : ''}" data-a="matMode" data-id="group">Per articolo</button>` : ''}
      ${can('materiali') ? `<button class="${S.matMode === 'todo' ? 'on' : ''}" data-a="matMode" data-id="todo">📝 Da ordinare${db.todo.filter(t => !t.done).length ? ' (' + db.todo.filter(t => !t.done).length + ')' : ''}</button>` : ''}</div>
    <div id="list">${S.matMode === 'todo' && can('materiali') ? todoList() : matList()}</div>`
  };
}

function periodRange() {
  if (S.period === 'mese') return [`${S.py}-${pad(S.pm + 1)}-01`, `${S.py}-${pad(S.pm + 1)}-31`, `${MONTHS[S.pm]} ${S.py}`];
  if (S.period === 'anno') return [`${S.py}-01-01`, `${S.py}-12-31`, `Anno ${S.py}`];
  return ['0000-00-00', '9999-12-31', 'Da sempre'];
}
const PERIODS = [['mese', 'Mese'], ['anno', 'Anno'], ['tutto', 'Tutto'], ['confronto', 'Confronto']];
function viewRiepilogo() {
  if (!isBoss() && !can('conti')) return viewProfile();
  if (S.period === 'confronto') return { title: 'Riepilogo', html: `${isBoss() ? teamCard() : ''}<div class="seg">${PERIODS.map(([k, l]) => `<button class="${S.period === k ? 'on' : ''}" data-a="period" data-id="${k}">${l}</button>`).join('')}</div>${viewCompare()}` };
  const [from, to, label] = periodRange();
  const s = stats(from, to);
  // Classifiche
  const cl = {};
  s.jobsR.forEach(j => { const k = (j.client || 'Senza nome').trim(); cl[k] = (cl[k] || 0) + num(j.amount); });
  const topClients = Object.entries(cl).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const mt = {};
  db.materials.filter(m => m.date >= from && m.date <= to).forEach(m => { const k = m.name + (m.brand ? ' · ' + m.brand : ''); mt[k] = (mt[k] || 0) + matTotal(m); });
  const topMats = Object.entries(mt).sort((a, b) => b[1] - a[1]).slice(0, 5);
  let yearTable = '';
  if (S.period === 'anno') {
    const rows = MONTHS.map((_, i) => { const st = stats(`${S.py}-${pad(i + 1)}-01`, `${S.py}-${pad(i + 1)}-31`); return [i, st]; });
    yearTable = `<div class="card"><h3>Mese per mese</h3><table><tr><th>Mese</th><th>Entrate</th><th>Uscite</th><th>Utile</th><th>Ore</th></tr>
      ${rows.map(([i, st]) => `<tr><td>${MSHORT[i]}</td><td class="in">${st.inTot ? eur(st.inTot) : '–'}</td><td class="out">${st.outTot ? eur(st.outTot) : '–'}</td><td>${st.inTot || st.outTot ? eur(st.net) : '–'}</td><td>${st.minutes ? Math.round(st.minutes / 6) / 10 : '–'}</td></tr>`).join('')}
    </table></div>`;
  }
  const lb = db.settings.lastBackup;
  const daysSince = lb ? Math.floor((Date.now() - lb) / 864e5) : null;
  const nav = S.period === 'tutto' ? `<div class="mnav"><strong>${label}</strong></div>` : monthNav(label, 'pPrev', 'pNext', 'pToday');
  return {
    title: 'Riepilogo',
    html: `${isBoss() ? teamCard() : ''}<div class="seg">${PERIODS.map(([k, l]) => `<button class="${S.period === k ? 'on' : ''}" data-a="period" data-id="${k}">${l}</button>`).join('')}</div>
    ${nav}
    <div class="grid2">
      <div class="stat wide"><div class="l">Utile (entrate − uscite)</div><div class="v ${s.net >= 0 ? 'in' : 'out'}" style="font-size:30px">${eur(s.net)}</div></div>
      <div class="stat"><div class="l">Entrate</div><div class="v in">${eur(s.inTot)}</div></div>
      <div class="stat"><div class="l">Uscite</div><div class="v out">${eur(s.outTot)}</div></div>
      <div class="stat"><div class="l">Ore di lavoro</div><div class="v">${fmtMin(s.minutes)}</div></div>
      <div class="stat"><div class="l">Da incassare</div><div class="v" style="color:var(--amber)">${eur(s.unpaid)}</div></div>
    </div>
    ${hoursBtn()}
    <div class="card"><h3>Dettaglio</h3>
      <div class="kv"><span>Incassi da lavori</span><span class="in">${eur(s.paidIn)}</span></div>
      <div class="kv"><span>Altre entrate</span><span class="in">${eur(s.otherIn)}</span></div>
      <div class="kv"><span>Costi materiali</span><span class="out">${eur(s.matOut)}</span></div>
      <div class="kv"><span>Costi generali</span><span class="out">${eur(s.otherOut)}</span></div>
      <div class="kv"><span>Lavori (completati)</span><span>${s.count} (${s.done})</span></div>
      <div class="kv"><span>Fatturato medio all'ora</span><span>${s.minutes ? eur(s.perHour) + '/h' : '—'}</span></div>
    </div>
    ${yearTable}
    ${topClients.length ? `<div class="card"><h3>Clienti principali</h3>${topClients.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span>${eur(v)}</span></div>`).join('')}</div>` : ''}
    ${topMats.length ? `<div class="card"><h3>Materiali che costano di più</h3>${topMats.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span>${eur(v)}</span></div>`).join('')}</div>` : ''}

    <div class="sec">Pianificazione e promemoria</div>
    <div class="card">
      <div class="quick" style="grid-template-columns:1fr 1fr;margin:0">
        <button class="btn" data-a="openRecap" data-id="week">Prossima settimana</button>
        <button class="btn" data-a="openRecap" data-id="month">Prossimo mese</button></div>
      <button class="btn full" data-a="notifForm">🔔 Promemoria e pianificazione: impostazioni</button></div>
    ${!isBoss() ? profileCard() + (typeof syncCard === 'function' ? syncCard() : '') : `
    <div class="sec">Preventivi</div>
    <div class="card"><div class="small muted">${biz().name ? 'Intestazione: <b style="color:var(--text)">' + esc(biz().name) + '</b>' : 'Inserisci il tuo nome, P.IVA e contatti: compariranno in alto in ogni preventivo.'}</div>
      <button class="btn full" data-a="bizForm">Intestazione documenti</button></div>
    ${typeof tradeCard === 'function' ? tradeCard() : ''}
    ${typeof mnLeadCard === 'function' ? mnLeadCard() : ''}
    ${typeof dicoCard === 'function' ? dicoCard() : ''}
    ${typeof syncCard === 'function' ? syncCard() : ''}
    <div class="sec">Backup e dati</div>
    <div class="card">
      ${typeof syncOn === 'function' && syncOn() ? `<div class="small muted">${daysSince === null ? 'Non hai ancora fatto un backup su file.' : daysSince === 0 ? 'Ultimo backup: oggi.' : `Ultimo backup: ${daysSince} giorn${daysSince === 1 ? 'o' : 'i'} fa.`}
        I dati sono anche nel tuo account; un backup su file ogni tanto resta comunque una sicurezza in più.</div>`
      : `<div class="small ${daysSince === null || daysSince > 14 ? 'out' : 'muted'}">${daysSince === null ? 'Non hai ancora fatto un backup.' : daysSince === 0 ? 'Ultimo backup: oggi.' : `Ultimo backup: ${daysSince} giorn${daysSince === 1 ? 'o' : 'i'} fa.`}
        I dati stanno solo su questo telefono: fai un backup ogni tanto (salvalo in File/iCloud o mandalo via WhatsApp/email).</div>`}
      <button class="btn solid full" data-a="exportJson">Salva backup</button>
      <button class="btn full" data-a="importJson">Ripristina da backup</button>
      <button class="btn full" data-a="exportCsv">Esporta movimenti per Excel (CSV)</button>
      <button class="btn full" data-a="trashOpen">🗑 Cestino (ultimi ${TRASH_DAYS} giorni)</button>
      <button class="btn danger full" data-a="wipe">Cancella tutti i dati</button>
    </div>`}
    <p class="muted small" style="text-align:center">Cantiere in Tasca PRO · ${db.jobs.length} lavori · ${db.materials.length} materiali · ${db.moves.length} movimenti · ${db.quotes.length} preventivi<br>Versione ${APP_VERSION} · © 2026 parisottotanara-dev</p>
    ${isBoss() && !db.jobs.length && !db.materials.length && !db.moves.length && !db.quotes.length ? `<div class="hint"><b>Hai già usato l'app su questo telefono?</b> Se l'avevi cancellata e rimessa, i dati si recuperano dal file di backup.
      <button class="btn solid full" data-a="importJson">Ripristina i miei dati da un backup</button></div>` : ''}`
  };
}
const VIEWS = { agenda: viewAgenda, lavori: viewLavori, soldi: viewSoldi, materiali: viewMateriali, riepilogo: viewRiepilogo };

/* Dal 20/12/2026 (v19) l'app sta su cantiere-in-tasca-pro.web.app: lì l'accesso con Google funziona anche
   dall'icona dell'iPhone. Il vecchio indirizzo github.io manda al nuovo chi non ha ancora dati; chi ne ha vede
   un avviso (i dati del telefono restano legati all'indirizzo: senza account vanno portati con il backup). */
const NEW_HOME = 'https://cantiere-in-tasca-pro.web.app/';
const onOldHome = () => location.hostname === 'parisottotanara-dev.github.io';
let movedAway = false;
function moveBanner() {
  if (!onOldHome() || !dbReady) return '';
  const synced = typeof syncOn === 'function' && syncOn();
  const empty = !db.jobs.length && !db.materials.length && !db.moves.length && !db.quotes.length;
  if (empty && !synced) { if (!movedAway) { movedAway = true; location.replace(NEW_HOME + location.hash); } return ''; }
  const sending = typeof SY !== 'undefined' && SY.status === 'sending';
  return `<div class="hint" style="background:var(--amber-soft)"><b style="color:var(--amber)">L'app ha un nuovo indirizzo</b><br>
    ${synced ? (sending ? 'Aspetta che le modifiche siano inviate (con campo), poi ' : 'I tuoi dati sono nell\'account: ')
      + 'apri il nuovo indirizzo, entra con lo stesso account e mettilo sulla schermata Home al posto di questa icona.'
      : 'I tuoi dati sono solo su questo telefono: prima salva un backup, poi apri il nuovo indirizzo e tocca <b>"Ho un file di backup da ripristinare"</b>. Poi mettilo sulla schermata Home al posto di questa icona.'}
    ${synced ? '' : '<button class="btn full" data-a="exportJson" style="margin-top:8px">Salva backup adesso</button>'}
    <a class="btn solid full" href="${NEW_HOME}" style="margin-top:8px">Apri il nuovo indirizzo</a></div>`;
}
function render() {
  openSwipe = null; drag = null;
  if (typeof applyTheme === 'function') applyTheme();
  if (typeof welcomeCheck === 'function') welcomeCheck();
  permFix();
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.id === S.tab));
  let v;
  if (S.invId && typeof getInv === 'function' && !getInv(S.invId)) S.invId = null;
  if (S.bollaId && typeof getBolla === 'function' && !getBolla(S.bollaId)) S.bollaId = null;
  if (S.manutId && typeof getManut === 'function' && !getManut(S.manutId)) S.manutId = null;
  if (S.dicoId && typeof getDico === 'function' && !getDico(S.dicoId)) S.dicoId = null;
  if (typeof mnSync === 'function') mnSync();
  if (S.page) {
    v = viewTeamPage(S.page);
  } else if (S.dicoId) {
    v = viewDico(getDico(S.dicoId));
  } else if (S.manutId) {
    v = viewManutOne(getManut(S.manutId));
  } else if (S.invId) {
    v = viewInv(getInv(S.invId));
  } else if (S.bollaId) {
    v = viewBolla(getBolla(S.bollaId));
  } else if (S.recap) {
    v = viewRecap(S.recap);
  } else if (S.quoteId) {
    const q = getQuote(S.quoteId);
    if (!q) { S.quoteId = null; return render(); }
    v = viewQuote(q);
  } else if (S.jobId) {
    const j = getJob(S.jobId);
    if (!j) { S.jobId = null; return render(); }
    v = viewJob(j);
  } else v = VIEWS[S.tab]();
  $('#title').textContent = v.title;
  $('#back').hidden = !S.page && !S.jobId && !S.quoteId && !S.recap && !S.bollaId && !S.invId && !S.manutId && !S.dicoId;
  const warn = (saveFailed || !storageWorks())
    ? `<div class="hint" style="background:var(--red-soft)"><b style="color:var(--red)">I dati non vengono salvati.</b> Probabilmente stai usando una finestra privata di Safari. Apri il link in una finestra normale di Safari, poi Condividi → "Aggiungi alla schermata Home" e usa sempre l'icona.</div>` : '';
  const isMain = !S.page && !S.jobId && !S.quoteId && !S.recap && !S.bollaId && !S.invId && !S.manutId && !S.dicoId;
  $('#main').innerHTML = warn + moveBanner() + (typeof offBanner === 'function' ? offBanner() : '') + teamBanner() + (typeof trialBanner === 'function' ? trialBanner(isMain) : '') + timerBanner() + v.html;
  $('#fab').hidden = !isMain || S.tab === 'riepilogo' || !fabAllowed();
  if (typeof phHydrate === 'function') phHydrate();
}
/** Immagini e file tenuti a parte di una scheda (fattura, lavoro, bolla, dichiarazione) */
function recAttIds(r) {
  const ids = [];
  for (const a of [...(r.att || []), ...(r.photos || []), ...(r.schema || []), r.progettoAtt, r.snap && r.snap.dcTimbro, r.snap && r.snap.dcVisura]) if (a && a.id) ids.push(a.id);
  return ids;
}
/** Tutte le immagini tenute a parte: allegati delle fatture, foto di lavori e bolle, schemi, timbro e visura */
function allAttIds() {
  const ids = [];
  for (const c of ['fatture', 'jobs', 'bolle', 'dico']) for (const r of db[c] || []) ids.push(...recAttIds(r));
  for (const x of db.trash || []) ids.push(...recAttIds(x.rec || {})); // nel cestino: le foto servono ancora
  const B = db.settings.biz || {};
  for (const a of [B.dcTimbro, B.dcVisura]) if (a && a.id) ids.push(a.id);
  return [...new Set(ids)];
}

/* ================= Rubrica clienti =================
   I clienti si salvano da soli: ogni nome usato in un lavoro o preventivo finisce in rubrica
   con gli ultimi telefono, indirizzo ed email inseriti. */
function getClients() {
  if (clientsCache) return clientsCache;
  const m = new Map();
  [...db.jobs, ...db.quotes].map(x => ({ x, t: x.created || 0 })).sort((a, b) => a.t - b.t).forEach(({ x, t }) => {
    const name = (x.client || '').trim(); if (!name) return;
    const k = name.toLowerCase(), c = m.get(k) || { name, count: 0 };
    c.name = name; c.count++; c.last = t;
    ['phone', 'address', 'email'].forEach(f => { if (x[f]) c[f] = x[f]; });
    m.set(k, c);
  });
  return (clientsCache = [...m.values()].sort((a, b) => b.last - a.last));
}
/** Tendina sotto il campo Cliente: scegliendo un nome compila tutti i suoi dati */
function clientPicker(f, self) {
  const inp = f.client; if (!inp) return;
  const wrap = inp.closest('.ac-wrap');
  const box = document.createElement('div'); box.className = 'ac'; box.hidden = true; wrap.appendChild(box);
  inp.setAttribute('autocomplete', 'off');
  let items = [];
  const show = () => {
    const s = inp.value.trim().toLowerCase();
    items = getClients().filter(c => c.name.toLowerCase() !== (self.client || '').trim().toLowerCase() || s)
      .filter(c => !s || c.name.toLowerCase().includes(s)).slice(0, 8);
    if (items.length === 1 && items[0].name.toLowerCase() === s) items = [];
    box.innerHTML = items.map((c, i) => `<button type="button" class="ac-it" data-i="${i}"><b>${esc(c.name)}</b>
      <span>${[c.phone, c.address].filter(Boolean).map(esc).join(' · ') || 'nessun altro dato'}</span></button>`).join('');
    box.hidden = !items.length;
  };
  inp.addEventListener('input', show);
  inp.addEventListener('focus', show);
  inp.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 200));
  // pointerdown: scegliere prima che la tastiera si chiuda
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest('.ac-it'); if (!b) return;
    e.preventDefault();
    const c = items[+b.dataset.i]; if (!c) return;
    inp.value = c.name;
    ['phone', 'address', 'email'].forEach(k => { if (f[k] && c[k]) f[k].value = c[k]; });
    box.hidden = true; inp.blur();
    f.dispatchEvent(new Event('change'));
    toast('Dati di ' + c.name + ' inseriti');
  });
}

/* ================= Moduli (fogli) ================= */
/* Richiesta di conferma ben visibile (al posto della finestrella di sistema) */
function askConfirm(title, text, okLabel = 'Elimina', noLabel = 'Annulla, non eliminare', soft) {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'ask-wrap';
    el.innerHTML = `<div class="ask" role="alertdialog" aria-label="${esc(title)}">
      <div class="ask-icon${soft ? ' q' : ''}">${soft ? '?' : '!'}</div><h2>${esc(title)}</h2><p>${esc(text)}</p>
      <button type="button" class="btn ${soft ? 'solid' : 'danger'} full" data-ok>${esc(okLabel)}</button>
      <button type="button" class="btn full" data-no>${esc(noLabel)}</button></div>`;
    document.body.appendChild(el);
    const done = v => { el.remove(); resolve(v); };
    el.querySelector('[data-ok]').onclick = () => done(true);
    el.querySelector('[data-no]').onclick = () => done(false);
    el.addEventListener('click', e => { if (e.target === el) done(false); });
  });
}
/* Moduli con salvataggio automatico: ogni modifica viene salvata subito, senza tasto "Salva". */
function readForm(form) {
  const v = {};
  [...form.elements].forEach(x => {
    if (!x.name) return;
    if (x.type === 'checkbox') v[x.name] = x.checked;
    else if (x.type === 'radio') { if (x.checked) v[x.name] = x.value; }
    else v[x.name] = x.value;
  });
  return v;
}
function openSheet(title, body, cfg) {
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}">
    <div class="sheet-head"><span class="saved" data-saved></span><strong>${esc(title)}</strong>
      <button type="button" class="link bold" data-x>Fine</button></div>
    <form class="sheet-body" autocomplete="off">${body}
      <p class="muted small" style="text-align:center;margin:4px 0 0">Le modifiche si salvano da sole.</p>
      <button type="button" class="btn solid full" data-x>Fine</button>
      ${cfg.noDelete ? '' : '<button type="button" class="btn danger full" data-del>Elimina</button>'}</form></div>`;
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  const form = el.querySelector('form');
  const lbl = el.querySelector('[data-saved]');
  let inserted = !cfg.isNew;
  const sync = () => {
    cfg.apply(readForm(form));
    const empty = cfg.empty();
    if (!inserted && !empty) { cfg.add(); inserted = true; }
    else if (inserted && cfg.isNew && empty) { cfg.remove(); inserted = false; }
    if (inserted || cfg.isNew) saveSoon();
    lbl.textContent = inserted ? 'Salvato ✓' : '';
  };
  const close = () => {
    sync(); save();
    el.remove(); document.body.style.overflow = '';
    if (inserted && cfg.after) cfg.after();
    render();
  };
  el.querySelectorAll('[data-x]').forEach(b => b.onclick = close);
  el.addEventListener('click', e => { if (e.target === el) close(); });
  if (!cfg.noDelete) el.querySelector('[data-del]').onclick = async () => {
    if (!inserted) { el.remove(); document.body.style.overflow = ''; render(); return; }
    if (await askConfirm(cfg.delTitle || 'Sei sicuro di voler eliminare?', (typeof cfg.delMsg === 'function' ? cfg.delMsg() : cfg.delMsg) || 'Non si potrà più recuperare.')) {
      withTrash(() => cfg.remove()); save();
      el.remove(); document.body.style.overflow = ''; render(); toast('Eliminato');
    }
  };
  if (cfg.init) cfg.init(form);
  // ascoltati dopo init: così i completamenti automatici (cliente, articolo) vengono salvati anche loro
  form.addEventListener('input', sync);
  form.addEventListener('change', sync);
  return form;
}
const uniq = arr => [...new Set(arr.map(x => (x || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
const datalist = (id, arr) => `<datalist id="${id}">${uniq(arr).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
const opt = (v, cur, l = v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;

function jobForm(j, presetDate, fromQuote) {
  const isNew = !j;
  j = j || { id: uid(), created: Date.now(), date: presetDate || today(), time: '', status: 'programmato', minutes: 0, amount: 0, paid: false };
  if (isNew) crewDefaults(j);
  const mins = Math.round(savedMin(j)), hrsOthers = !isMulti(j) && hrsWho(j).length > 0 && !(Object.keys(j.hrs || {}).every(id => id === me().id) && !(+j.minutes));
  const avail = !can('preventivi') ? [] : db.quotes.filter(q => { const x = quoteJob(q); return !x || x === j; }).sort((a, b) => (b.created || 0) - (a.created || 0));
  const qSel = avail.length ? `<label>Da un preventivo <span class="muted">(facoltativo)</span><select name="quoteId">${opt('', j.quoteId || '', '— Nessuno —')}${avail.map(q => opt(q.id, j.quoteId || '', `N. ${q.number} · ${q.title || 'Preventivo'}${q.client ? ' · ' + q.client : ''} · ${eur(quoteTotals(q).tot)}`)).join('')}</select></label>` : '';
  const body = `${qSel}
    <label>Lavoro da fare<input name="title" placeholder="${ex('job')}" value="${esc(j.title)}"></label>
    <label>N. bolla di lavoro<input name="bolla" placeholder="Es. 0452" value="${esc(j.bolla)}" autocomplete="off"></label>
    <div${seeClient() ? '' : ' hidden'}><label class="ac-wrap">Cliente<input name="client" placeholder="Nome e cognome" value="${esc(j.client)}"></label>
    <div class="row"><label>Telefono<input name="phone" type="tel" value="${esc(j.phone)}"></label></div></div>
    <label>Indirizzo<input name="address" placeholder="Via, numero, città" value="${esc(j.address)}"></label>
    ${crewField(j)}
    <label class="check"><input type="checkbox" name="multi" ${j.multi ? 'checked' : ''}> Lavoro di più giorni (cantiere)</label><div style="height:12px"></div>
    <div class="row"><label><span class="j-d1">${j.multi ? 'Inizio' : 'Data'}</span><input type="date" name="date" value="${esc(j.date)}"></label>
      <label class="j-one">Ora<input type="time" name="time" value="${esc(j.time)}"></label>
      <label class="j-multi">Fine prevista<input type="date" name="end" value="${esc(j.end || '')}"></label></div>
    <p class="muted small j-multi" style="margin:-6px 0 12px">In agenda compare da lunedì a venerdì. Nel lavoro puoi togliere giorni (pioggia, fermo) o aggiungerne (un sabato) e segnare le ore di ogni giornata.</p>
    <label>Stato<select name="status">${opt('programmato', j.status, 'Programmato')}${opt('completato', j.status, 'Completato')}${opt('annullato', j.status, 'Annullato')}</select></label>
    ${hrsOthers ? `<div class="j-one hint">Ore impiegate: <b>${fmtMin(mins)}</b> (${esc(hrsWho(j).map(([n, v]) => n + ' ' + fmtMin(v)).join(', '))}). Si cambiano dalla pagina del lavoro.</div>` : ''}
    <div class="row j-one"${hrsOthers ? ' style="display:none"' : ''}><label>Ore impiegate<input name="h" inputmode="numeric" placeholder="0" value="${Math.floor(mins / 60) || ''}"></label>
      <label>Minuti<input name="mi" inputmode="numeric" placeholder="0" value="${mins % 60 || ''}"></label></div>
    <div class="j-money"${seePrices() ? '' : ' hidden'}><label>Importo al cliente (€)<input name="amount" inputmode="decimal" placeholder="0,00" value="${numIn(j.amount)}"></label>
    <div class="j-pay"${can('conti', 2) ? '' : ' hidden'}><label class="check"><input type="checkbox" name="paid" ${j.paid ? 'checked' : ''}> Già pagato</label><div style="height:12px"></div>
    <div class="row"><label>Data pagamento<input type="date" name="paidDate" value="${esc(j.paidDate || '')}"></label>
      <label>Pagamento<select name="payMethod">${opt('', j.payMethod || '', '—')}${['Contanti', 'Bonifico', 'POS / Carta', 'Assegno', 'Altro'].map(x => opt(x, j.payMethod)).join('')}</select></label></div></div></div>
    <label>Note<textarea name="notes" placeholder="Dettagli, codici, misure…">${esc(j.notes)}</textarea></label>
    ${remField(j)}`;
  return openSheet(isNew ? 'Nuovo lavoro' : 'Modifica lavoro', body, {
    isNew,
    apply: d => { const wasMulti = isMulti(j), date = d.date || j.date || today(); Object.assign(j, {
      title: d.title.trim(), bolla: (d.bolla || '').trim(), client: d.client.trim(), phone: d.phone.trim(), address: d.address.trim(),
      date, time: d.multi ? '' : d.time, status: d.status,
      multi: !!d.multi, end: d.multi ? (d.end && d.end > date ? d.end : date) : '',
      amount: Math.abs(num(d.amount)), paid: !!d.paid, paidDate: d.paid ? (d.paidDate || today()) : '', payMethod: d.payMethod, notes: d.notes.trim(),
      quoteId: d.quoteId !== undefined ? d.quoteId : (j.quoteId || ''),
      reminders: readRems(d)
    }); crewApply(j, d);
      if (!j.multi && !wasMulti && !hrsOthers) { const v = Math.max(0, num(d.h) * 60 + num(d.mi)); if (v !== Math.round(savedMin(j))) { const x = myMin(j) + v - savedMin(j); if (x < 0) j.minutes = Math.max(0, (+j.minutes || 0) + x); setMyMin(j, x); } }
      if (j.multi && !wasMulti) { // il tempo già segnato (oltre a quello delle giornate) va nel primo giorno
        const D = Object.values(j.days || {}), more = (j.minutes || 0) - sum(D.map(x => x.min || 0)); if (more > 0) addDayMin(j, j.date, more); j.minutes = 0;
        const add = []; // le ore di ognuno vanno nel giorno in cui sono state fatte, senza ripetere quelle già nelle giornate
        for (const id of Object.keys(j.hrs || {})) {
          const d = hrsDays(Object.assign({}, j, { multi: false }), id); let had = sum(D.map(x => (x.hrs || {})[id]));
          for (const s of Object.keys(d)) { const x = Math.min(d[s], +(((j.days || {})[s] || {}).hrs || {})[id] || 0); d[s] -= x; had -= x; }
          if (had > 0) cutDays(d, had);
          add.push([id, d]);
        }
        add.forEach(([id, d]) => Object.entries(d).forEach(([s, v]) => addDayHrs(j, s, { [id]: v }))); j.hrs = {}; j.hd = {}; }
      if (!j.multi && wasMulti) { const D = Object.values(j.days || {}), h = {}; j.hd = {};
        Object.entries(j.days || {}).forEach(([s, x]) => Object.entries(x.hrs || {}).forEach(([id, v]) => { if (+v) (j.hd[id] = j.hd[id] || {})[s] = +v; }));
        j.minutes = sum(D.map(x => x.min || 0)); D.forEach(x => Object.entries(x.hrs || {}).forEach(([id, v]) => { h[id] = (h[id] || 0) + (+v || 0); })); j.hrs = h; }
    },
    empty: () => !(j.title || j.client || j.phone || j.address || j.notes || j.amount || jobMinutes(j)),
    add: () => db.jobs.push(j),
    after: () => {
      S.day = j.date; const dd = parseISO(j.date); S.cy = dd.getFullYear(); S.cm = dd.getMonth();
      const q = j.quoteId && getQuote(j.quoteId); if (q && q.status !== 'accettato') { q.status = 'accettato'; save(); }
      const n = addQuoteMaterials(j); if (n) { save(); toast(`Aggiunt${n === 1 ? 'o 1 materiale' : 'i ' + n + ' materiali'} dal preventivo (spese)`); }
      if (typeof offerCal === 'function') offerCal(j);
    },
    remove: () => { db.materials = db.materials.filter(m => m.jobId !== j.id); db.todo = (db.todo || []).filter(t => t.jobId !== j.id); (db.bolle || []).forEach(b => { if (b.jobId === j.id) b.jobId = ''; }); db.jobs = db.jobs.filter(x => x !== j); if (S.jobId === j.id) S.jobId = null; },
    delTitle: 'Eliminare questo lavoro?',
    delMsg: () => `"${j.title || 'Lavoro'}"${j.client ? ' di ' + j.client : ''} verrà eliminato insieme ai materiali e alle note da ordinare collegati. ${TRASH_MSG}`,
    init: f => {
      // Scegliendo un preventivo, il lavoro si compila con i suoi dati
      const fillFromQuote = () => {
        const q = f.quoteId && getQuote(f.quoteId.value); if (!q) return;
        f.title.value = q.title || f.title.value; f.client.value = q.client || f.client.value;
        f.phone.value = q.phone || f.phone.value; f.address.value = q.address || f.address.value;
        f.amount.value = numIn(quoteTotals(q).tot); // lordo: l'eventuale ritenuta è un anticipo di tasse, non un costo
        const voci = (q.lines || []).filter(l => l.desc).map(l => `- ${l.desc}${num(l.qty) !== 1 ? ' (' + numIn(num(l.qty)) + ' ' + (l.unit || '') + ')' : ''}`).join('\n');
        f.notes.value = [`Da preventivo N. ${q.number}`, q.description, voci].filter(Boolean).join('\n\n');
      };
      if (f.quoteId) f.quoteId.addEventListener('change', fillFromQuote);
      if (fromQuote && f.quoteId) setTimeout(() => { f.quoteId.value = fromQuote; fillFromQuote(); f.dispatchEvent(new Event('change')); }, 0);
      clientPicker(f, j);
      initRemField(f, j);
      // Se scegli un cliente già noto, compila telefono e indirizzo
      f.client.addEventListener('change', () => {
        const prev = db.jobs.filter(x => x !== j && x.client && x.client.trim().toLowerCase() === f.client.value.trim().toLowerCase()).sort(byDateTime).pop();
        if (prev) { if (!f.phone.value) f.phone.value = prev.phone || ''; if (!f.address.value) f.address.value = prev.address || ''; }
      });
      f.paid.addEventListener('change', () => { if (f.paid.checked && !f.paidDate.value) f.paidDate.value = today(); });
      // più giorni: inizio + fine prevista, niente ora e niente ore totali (si segnano giornata per giornata)
      const ms = () => { const m = f.multi.checked; f.querySelectorAll('.j-one').forEach(x => x.hidden = m); f.querySelectorAll('.j-multi').forEach(x => x.hidden = !m); f.querySelector('.j-d1').textContent = m ? 'Inizio' : 'Data';
        if (m && !f.end.value) { const e = parseISO(f.date.value || today()); e.setDate(e.getDate() + 4); f.end.value = iso(e); } };
      f.multi.addEventListener('change', () => { if (!f.multi.checked) { const t = Math.round(jobMinutes(j)); f.h.value = Math.floor(t / 60) || ''; f.mi.value = t % 60 || ''; } ms(); }); ms();
      // con le rate il "già pagato" si segna rata per rata
      if (hasRate(j)) { f.paid.closest('label').hidden = true; f.paidDate.closest('.row').hidden = true; }
    }
  });
}

function matForm(m, jobId) {
  const isNew = !m;
  const job = jobId && getJob(jobId);
  m = m || { id: uid(), date: job ? job.date : today(), qty: 1, unit: 'pz', jobId: jobId || '' };
  const jobs = myJobs().filter(x => x.status !== 'annullato').sort((a, b) => byDateTime(b, a)).slice(0, 150);
  if (m.jobId && !jobs.find(x => x.id === m.jobId) && getJob(m.jobId)) jobs.unshift(getJob(m.jobId));
  const units = tradeUnits(['pz', 'm', 'kg', 'l', 'conf', 'rotolo', 'set'], m.unit);
  const body = `
    <label>Articolo<input name="name" list="dlN" placeholder="${ex('mat')}" value="${esc(m.name)}"></label>${datalist('dlN', db.materials.map(x => x.name).concat(tradeItems()))}
    <label>Marca<input name="brand" list="dlB" placeholder="${ex('brand')}" value="${esc(m.brand)}"></label>${datalist('dlB', db.materials.map(x => x.brand))}
    <div class="row"><label>Quantità<input name="qty" inputmode="decimal" value="${numIn(m.qty) || '1'}"></label>
      <label>Unità<select name="unit">${units.map(u => opt(u, m.unit)).join('')}</select></label></div>
    <div${seePrices() ? '' : ' hidden'}><label>Prezzo per unità (€)<input name="unitCost" inputmode="decimal" placeholder="0,00" value="${numIn(m.unitCost)}"></label>
    <div class="totbox"><span>Totale</span><span id="mTot">${eur(matTotal(m))}</span></div></div>
    <label>Data<input type="date" name="date" value="${esc(m.date)}"></label>
    <label>Fornitore / negozio<input name="supplier" list="dlS" value="${esc(m.supplier)}"></label>${datalist('dlS', db.materials.map(x => x.supplier))}
    <label>Per il lavoro<select name="jobId">${opt('', m.jobId || '', '— Nessuno (scorta / magazzino) —')}${jobs.map(x => opt(x.id, m.jobId, `${fmtDate(x.date, { day: 'numeric', month: 'short' })} · ${x.title || 'Lavoro'}${x.client ? ' · ' + x.client : ''}`)).join('')}</select></label>
    <label>Note<textarea name="notes">${esc(m.notes)}</textarea></label>`;
  return openSheet(isNew ? 'Nuovo materiale' : 'Modifica materiale', body, {
    isNew, noDelete: !isNew && !can('materiali', 2),
    apply: d => Object.assign(m, { name: d.name.trim(), brand: d.brand.trim(), qty: Math.abs(num(d.qty)) || 1, unit: d.unit, unitCost: Math.abs(num(d.unitCost)), date: d.date || m.date || today(), supplier: d.supplier.trim(), jobId: d.jobId, notes: d.notes.trim() }),
    empty: () => !(m.name || m.brand || m.unitCost || m.supplier || m.notes),
    add: () => db.materials.push(m),
    remove: () => { db.materials = db.materials.filter(x => x !== m); },
    delTitle: 'Eliminare questo materiale?',
    delMsg: () => `"${m.name || 'Materiale'}"${m.brand ? ' (' + m.brand + ')' : ''} verrà eliminato. ${TRASH_MSG}`,
    init: f => {
      const upd = () => { $('#mTot').textContent = eur(num(f.qty.value) * num(f.unitCost.value)); };
      f.qty.addEventListener('input', upd); f.unitCost.addEventListener('input', upd);
      // Se l'articolo è già stato comprato, propone marca, unità e ultimo prezzo
      f.name.addEventListener('change', () => {
        const prev = db.materials.filter(x => x !== m && (x.name || '').trim().toLowerCase() === f.name.value.trim().toLowerCase()).sort((a, b) => a.date.localeCompare(b.date)).pop();
        if (prev) {
          if (!f.brand.value) f.brand.value = prev.brand || '';
          if (!f.unitCost.value) f.unitCost.value = numIn(prev.unitCost);
          if (!f.supplier.value) f.supplier.value = prev.supplier || '';
          f.unit.value = prev.unit || 'pz'; upd();
        }
      });
    }
  });
}

function moveForm(v) {
  const isNew = !v;
  v = v || { id: uid(), type: 'out', date: today() };
  const cats = ['Carburante', 'Furgone / manutenzione', 'Attrezzatura', 'Assicurazione', 'Tasse e contributi', 'Commercialista', 'Telefono', 'Pranzo / trasferta', 'Altro', 'Lavoro extra', 'Rimborso'];
  const body = `
    <div class="radio"><label><input type="radio" name="type" value="in" ${v.type === 'in' ? 'checked' : ''}><span class="r-in">+ Entrata</span></label>
      <label><input type="radio" name="type" value="out" ${v.type !== 'in' ? 'checked' : ''}><span class="r-out">− Uscita</span></label></div>
    <label>Importo (€)<input name="amount" inputmode="decimal" placeholder="0,00" value="${numIn(v.amount)}"></label>
    <label>Categoria<input name="category" list="dlCat" placeholder="Es. Carburante" value="${esc(v.category)}"></label>${datalist('dlCat', cats.concat(db.moves.map(x => x.category)))}
    <label>Descrizione<input name="desc" placeholder="Es. Pieno furgone" value="${esc(v.desc)}"></label>
    <label>Data<input type="date" name="date" value="${esc(v.date)}"></label>`;
  return openSheet(isNew ? 'Nuovo movimento' : 'Modifica movimento', body, {
    isNew,
    apply: d => Object.assign(v, { type: d.type || 'out', amount: Math.abs(num(d.amount)), category: d.category.trim(), desc: d.desc.trim(), date: d.date || v.date || today() }),
    empty: () => !(v.amount || v.category || v.desc),
    add: () => db.moves.push(v),
    remove: () => { db.moves = db.moves.filter(x => x !== v); },
    delTitle: 'Eliminare questo movimento?',
    delMsg: () => `${v.type === 'in' ? 'Entrata' : 'Uscita'} di ${eur(v.amount)}${v.desc ? ' – ' + v.desc : ''} verrà eliminata. ${TRASH_MSG}`,
    after: () => { const dd = parseISO(v.date); S.my = dd.getFullYear(); S.mm = dd.getMonth(); }
  });
}

/* ================= Backup ================= */
async function shareFile(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return true;
    }
  } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return true;
}
const stamp = () => today();
function csvCell(v) { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

/* ================= Azioni ================= */
/** Torna in cima al contenuto (scorre solo il riquadro centrale, non la pagina) */
function toTop() { const m = $('#main'); if (m) m.scrollTop = 0; }
/* Navigazione tra le pagine di dettaglio (lavoro, preventivo, bolla, fattura, pianificazione):
   "Indietro" torna alla pagina da cui si è arrivati. */
const NO_DETAIL = { page: null, jobId: null, quoteId: null, bollaId: null, invId: null, recap: null, manutId: null, dicoId: null };
const curDetail = () => ({ page: S.page || null, jobId: S.jobId || null, quoteId: S.quoteId || null, bollaId: S.bollaId || null, invId: S.invId || null, recap: S.recap || null, manutId: S.manutId || null, dicoId: S.dicoId || null });
function go(st, noRender) {
  const cur = curDetail();
  if (Object.values(cur).some(Boolean) && JSON.stringify(cur) !== JSON.stringify(Object.assign({}, NO_DETAIL, st))) { S.hist = (S.hist || []).concat([cur]).slice(-20); }
  Object.assign(S, NO_DETAIL, st);
  if (!noRender) { render(); toTop(); }
}
const shiftMonth = (y, m, d) => { const t = new Date(y, m + d, 1); return [t.getFullYear(), t.getMonth()]; };
const A = {
  tab: id => { S.jobShow = S.matShow = S.qShow = S.bShow = 0; S.tab = id; S.hist = []; Object.assign(S, NO_DETAIL); render(); toTop(); },
  back: () => { Object.assign(S, NO_DETAIL, (S.hist || []).pop() || {}); render(); },
  openJob: id => go({ jobId: id }),
  fab: () => {
    if (S.tab === 'lavori' && S.lavMode === 'preventivi') quoteForm();
    else if (S.tab === 'lavori' && S.lavMode === 'bolle') bollaForm();
    else if (S.tab === 'lavori' && S.lavMode === 'manut') mnForm();
    else if (S.tab === 'lavori' && S.lavMode === 'dico' && typeof dicoOn === 'function' && dicoOn()) A.dicoNew();
    else if (S.tab === 'agenda' || S.tab === 'lavori') chooseCreate();
    else if (S.tab === 'soldi') S.moneyMode === 'fatt' ? invForm() : moveForm();
    else if (S.tab === 'materiali') S.matMode === 'todo' ? todoForm() : matForm();
  },
  newJob: () => jobForm(null, S.day),
  editJob: id => jobForm(getJob(id)),
  completeJob: id => { const j = getJob(id); j.status = 'completato'; if (j.timerStart) A.timer(id, true); Object.keys(j.timers || {}).forEach(mid => stopTimer(j, mid)); save(); render(); toast('Lavoro completato'); if (typeof mnAskRepeat === 'function') setTimeout(() => mnAskRepeat(j), 400); },
  timer: (id, silent) => {
    const j = getJob(id);
    if (timerOn(j)) {
      if (j.timerStart) addMyMin(j, sinceMin(j.timerStart), iso(new Date(j.timerStart))); // cronometro avviato prima della v23
      const m = stopTimer(j, me().id);
      j.timerStart = null; if (silent !== true) toast('Tempo salvato: ' + fmtMin(myMin(j) || m));
    }
    else (j.timers = j.timers || {})[me().id] = Date.now();
    save(); render();
  },
  togglePaid: id => {
    const j = getJob(id); if (hasRate(j)) return;
    j.paid = !j.paid;
    j.paidDate = j.paid ? today() : '';
    save(); render(); if (j.paid) toast('Segnato come pagato');
  },
  newMat: id => matForm(null, id),
  editMat: id => matForm(getMat(id)),
  searchMat: name => { S.mq = name; S.matMode = 'list'; render(); },
  openFlow: id => {
    const [k, ref] = id.split(':');
    if (k === 'job') A.openJob(ref); else if (k === 'mat') matForm(getMat(ref)); else moveForm(getMove(ref));
  },
  pickDay: id => { S.day = id; render(); },
  calPrev: () => { [S.cy, S.cm] = shiftMonth(S.cy, S.cm, -1); render(); },
  calNext: () => { [S.cy, S.cm] = shiftMonth(S.cy, S.cm, 1); render(); },
  calToday: () => { const n = new Date(); S.cy = n.getFullYear(); S.cm = n.getMonth(); S.day = today(); render(); },
  mPrev: () => { [S.my, S.mm] = shiftMonth(S.my, S.mm, -1); render(); },
  mNext: () => { [S.my, S.mm] = shiftMonth(S.my, S.mm, 1); render(); },
  mToday: () => { const n = new Date(); S.my = n.getFullYear(); S.mm = n.getMonth(); render(); },
  pPrev: () => { if (S.period === 'anno') S.py--; else[S.py, S.pm] = shiftMonth(S.py, S.pm, -1); render(); },
  pNext: () => { if (S.period === 'anno') S.py++; else[S.py, S.pm] = shiftMonth(S.py, S.pm, 1); render(); },
  pToday: () => { const n = new Date(); S.py = n.getFullYear(); S.pm = n.getMonth(); render(); },
  period: id => { S.period = id; render(); },
  filter: id => { S.filter = id; S.jobShow = 0; render(); },
  matMode: id => { S.matMode = id; S.matShow = 0; render(); },
  moreJobs: () => { S.jobShow = (S.jobShow || PAGE) + PAGE * 2; $('#list').innerHTML = jobsList(); },
  moreMats: () => { S.matShow = (S.matShow || PAGE) + PAGE * 2; $('#list').innerHTML = matList(); },
  moreQuotes: () => { S.qShow = (S.qShow || PAGE) + PAGE * 2; $('#list').innerHTML = quotesList(); },
  allUnpaid: () => { S.tab = 'lavori'; S.lavMode = 'lavori'; S.filter = 'incassare'; S.jobShow = 0; render(); toTop(); },
  mapChoice: id => {
    const j = getJob(id); if (!j || !j.address) return;
    const a = encodeURIComponent(j.address);
    const el = document.createElement('div');
    el.className = 'ask-wrap';
    el.innerHTML = `<div class="ask" role="dialog" aria-label="Apri indirizzo">
      <h2>Come vuoi arrivarci?</h2><p>${esc(j.address)}</p>
      <a class="btn solid full" href="https://www.google.com/maps/dir/?api=1&destination=${a}" target="_blank" rel="noopener">Google Maps</a>
      <a class="btn full" href="https://maps.apple.com/?daddr=${a}" target="_blank" rel="noopener">Mappe di Apple</a>
      <a class="btn full" href="https://waze.com/ul?q=${a}&navigate=yes" target="_blank" rel="noopener">Waze</a>
      <button type="button" class="btn full" data-no style="background:var(--line);color:var(--text)">Annulla</button></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('a,[data-no]')) setTimeout(() => el.remove(), 50); });
  },
  addTime: n => {
    const j = getJob(S.jobId); if (!j) return;
    addMyMin(j, +n); save(); render();
    toast('Aggiunti ' + fmtMin(+n) + (isMulti(j) ? ' a oggi · oggi ' + fmtMin(dayMin(j, today())) : ' · totale ' + fmtMin(jobMinutes(j))));
  },
  resetTime: async () => {
    const j = getJob(S.jobId); if (!j) return;
    if (isMulti(j)) {
      if (!(await askConfirm('Azzerare il tempo di oggi?', `Le ${soloTeam() ? '' : 'tue '}ore di oggi (${fmtMin(myMin(j) + runMin(j, me().id))}) torneranno a zero. Le altre giornate${soloTeam() ? '' : ' e le ore degli altri'} restano.`, 'Azzera', 'Annulla'))) return;
      clearMine(j); return;
    }
    if (!(await askConfirm('Azzerare il tempo?', `${soloTeam() ? 'Il tempo di questo lavoro' : 'Il tuo tempo su questo lavoro'} (${fmtMin(myMin(j) + runMin(j, me().id))}) tornerà a zero.${soloTeam() ? '' : ' Le ore degli altri restano.'}`, 'Azzera', 'Annulla'))) return;
    clearMine(j);
  },
  toggleImp: id => {
    const j = getJob(id); if (!j) return;
    j.important = !j.important; save(); render();
    toast(j.important ? '★ Segnato come importante' : 'Tolto da importanti');
  },
  dupMat: id => {
    const m = getMat(id); if (!m) return;
    closeSwipe();
    const c = JSON.parse(JSON.stringify(m)); c.id = uid(); delete c.fromQuote;
    db.materials.splice(db.materials.indexOf(m) + 1, 0, c); // subito dopo l'originale: compare sotto
    save(); S.flash = c.id; render(); S.flash = null;
    toast('Duplicato: tocca la copia per modificarla');
  },
  delMat: async id => {
    const m = getMat(id); if (!m) return;
    closeSwipe();
    if (!(await askConfirm('Eliminare questo materiale?', `"${m.name || 'Materiale'}"${m.brand ? ' (' + m.brand + ')' : ''} · ${eur(matTotal(m))}. La spesa verrà tolta anche da Contabilità e Riepilogo. ${TRASH_MSG}`))) return;
    withTrash(() => { db.materials = db.materials.filter(x => x !== m); (db.todo || []).forEach(t => { if (t.matId === id) t.matId = ''; }); });
    save(); render(); toast('Materiale eliminato');
  },
  delJob: async id => {
    const j = getJob(id); if (!j) return;
    closeSwipe();
    if (!(await askConfirm('Eliminare questo lavoro?', `"${j.title || 'Lavoro'}"${j.client ? ' di ' + j.client : ''} verrà eliminato insieme ai materiali e alle note da ordinare collegati. ${TRASH_MSG}`))) return;
    withTrash(() => {
    // le foto restano alla bolla del lavoro, se c'è; altrimenti restano nel cestino con il lavoro
    const bk = (db.bolle || []).find(b => b.jobId === id);
    if (bk && j.photos && j.photos.length) bk.photos = (bk.photos || []).concat(j.photos);
    db.materials = db.materials.filter(m => m.jobId !== id); db.todo = (db.todo || []).filter(t => t.jobId !== id); (db.bolle || []).forEach(b => { if (b.jobId === id) b.jobId = ''; }); db.jobs = db.jobs.filter(x => x !== j);
    });
    save(); render(); toast('Lavoro eliminato');
  },
  hideInstall: () => { db.settings.hideInstall = true; save(); render(); },
  installApp: async () => {
    const ev = installEv; if (!ev) return;
    installEv = null;
    try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') toast('App installata'); } catch (e) {}
    render();
  },
  exportJson: async () => {
    const att = {};
    for (const id of allAttIds()) { try { const d = await idbGet('att:' + id); if (d) att[id] = d; } catch (e) {} }
    const ok = await shareFile(`backup-cantiere-${stamp()}.json`, JSON.stringify(Object.assign({}, db, { attData: att })), 'application/json');
    if (ok) { db.settings.lastBackup = Date.now(); save(); render(); }
  },
  importJson: () => $('#importFile').click(),
  exportCsv: () => {
    const rows = [['Data', 'Tipo', 'Descrizione', 'Dettaglio', 'Importo']];
    flows().sort((a, b) => a.date.localeCompare(b.date)).forEach(f =>
      rows.push([f.date, f.type === 'in' ? 'Entrata' : 'Uscita', f.label, f.sub, (f.type === 'in' ? '' : '-') + f.amount.toFixed(2).replace('.', ',')]));
    shareFile(`movimenti-${stamp()}.csv`, '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n'), 'text/csv');
  },
  wipe: async () => {
    const acc = typeof syncOn === 'function' && syncOn() ? ' Sei collegato all\'account: verranno eliminati anche dall\'account e da tutti gli altri dispositivi.' : '';
    if (!(await askConfirm('Cancellare TUTTI i dati?', 'Verranno eliminati tutti i lavori, i materiali e i movimenti.' + acc + ` Restano nel cestino per ${TRASH_DAYS} giorni: per cancellarli subito svuota anche il cestino.`, 'Cancella tutto'))) return;
    if (prompt('Per confermare scrivi CANCELLA') !== 'CANCELLA') return;
    // con l'account restano la squadra e l'intestazione: senza la squadra tutti perderebbero l'accesso
    const keepW = typeof syncOn === 'function' && syncOn() ? db.settings : { trade: db.settings.trade, trialStart: db.settings.trialStart };
    withTrash(() => { db = normalize(); Object.assign(db.settings, keepW); }, true); save(); render(); toast('Dati cancellati');
  }
};

document.addEventListener('click', e => {
  if (Date.now() < swipeBlockUntil && !e.target.closest('.sw-act')) { e.preventDefault(); e.stopPropagation(); return; }
  // Con una riga aperta, un tocco altrove la richiude e basta
  if (openSwipe && !e.target.closest('.sw-act')) { e.preventDefault(); closeSwipe(); return; }
  const t = e.target.closest('[data-a]');
  if (!t || t.closest('.sheet-wrap')) return;
  const fn = A[t.dataset.a];
  if (fn && typeof lockGuard === 'function' && lockGuard(t.dataset.a)) { e.preventDefault(); return; }
  if (fn && permGuard(t.dataset.a, t.dataset.id)) { e.preventDefault(); return; } // permessi della squadra (team.js)
  if (fn) { e.preventDefault(); fn(t.dataset.id, t); }
});
/* ===== Tastiera: su iPhone le barre fisse a volte restano "a metà schermo" dopo aver scritto ===== */
const isField = el => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !['checkbox', 'radio', 'file', 'button'].includes(el.type);
let kbTimer = null;
document.addEventListener('focusin', e => { if (isField(e.target)) { clearTimeout(kbTimer); document.body.classList.add('kb'); } });
document.addEventListener('focusout', () => {
  clearTimeout(kbTimer);
  kbTimer = setTimeout(() => {
    if (isField(document.activeElement)) return;
    document.body.classList.remove('kb');
    window.scrollTo(0, 0); // la tastiera dell'iPhone può spostare tutta la pagina: la rimette a posto
  }, 120);
});
// La pagina intera non deve mai scorrere (scorre solo il contenuto in mezzo)
window.addEventListener('scroll', () => { if (!isField(document.activeElement) && (window.scrollY || window.scrollX)) window.scrollTo(0, 0); }, { passive: true });

/* ===== Scorrimento delle righe dei lavori (come su iPhone) =====
   verso sinistra → Elimina, verso destra → Importante. Poi si tocca il pulsante comparso. */
const SW = 92;
const rightW = row => SW * Math.max(1, row.querySelectorAll('.sw-right').length); // es. Duplica + Elimina = 2 pulsanti
let openSwipe = null, swipeBlockUntil = 0, drag = null;
function setX(front, x, anim) { front.style.transition = anim ? 'transform .22s ease' : 'none'; front.style.transform = x ? `translateX(${x}px)` : ''; }
function closeSwipe() { if (openSwipe) { setX(openSwipe, 0, true); openSwipe.parentElement.classList.remove('open-l', 'open-r'); openSwipe = null; } }
document.addEventListener('pointerdown', e => {
  const front = e.target.closest('.sw-front');
  if (!front || e.button > 0) return;
  if (openSwipe && openSwipe !== front) closeSwipe();
  const start = openSwipe === front ? (front.parentElement.classList.contains('open-l') ? SW : -rightW(front.parentElement)) : 0;
  drag = { front, x0: e.clientX, y0: e.clientY, start, dx: 0, active: false, id: e.pointerId };
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (!drag.active) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // sta scorrendo la pagina
    if (Math.abs(dx) < 10) return;
    drag.active = true;
  }
  let x = drag.start + dx;
  const rowEl = drag.front.parentElement;
  if (!rowEl.querySelector('.sw-left')) x = Math.min(0, x);   // niente azione a sinistra (es. materiali)
  if (!rowEl.querySelector('.sw-right')) x = Math.max(0, x);
  const lim = x < 0 ? rightW(rowEl) : SW;
  if (Math.abs(x) > lim) x = Math.sign(x) * (lim + (Math.abs(x) - lim) * 0.3); // un po' di resistenza
  drag.dx = x;
  const row = drag.front.parentElement;
  row.classList.toggle('open-l', x > 0); row.classList.toggle('open-r', x < 0);
  setX(drag.front, x, false);
});
function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const d = drag; drag = null;
  if (!d.active) return;
  swipeBlockUntil = Date.now() + 350;
  const row = d.front.parentElement;
  if (d.dx > SW / 2) { setX(d.front, SW, true); row.classList.add('open-l'); row.classList.remove('open-r'); openSwipe = d.front; }
  else if (d.dx < -SW / 2) { setX(d.front, -rightW(row), true); row.classList.add('open-r'); row.classList.remove('open-l'); openSwipe = d.front; }
  else { setX(d.front, 0, true); row.classList.remove('open-l', 'open-r'); if (openSwipe === d.front) openSwipe = null; }
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
document.addEventListener('scroll', () => closeSwipe(), { passive: true, capture: true }); // anche lo scorrimento del contenuto

// Aggiorna i conti quando ha finito di scrivere il tempo (non mentre passa da Ore a Minuti)
document.addEventListener('change', e => {
  if (e.target.id === 'tH' || e.target.id === 'tM')
    setTimeout(() => { const a = document.activeElement; if (!a || (a.id !== 'tH' && a.id !== 'tM')) render(); }, 150);
});
let searchTimer = null;
document.addEventListener('input', e => {
  // ricerca: aggiorna l'elenco quando smette di scrivere (non a ogni lettera)
  const later = fn => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { const l = $('#list'); if (l) l.innerHTML = fn(); }, 300); };
  if (e.target.id === 'q') { S.q = e.target.value; S.jobShow = 0; later(jobsList); }
  if (e.target.id === 'iq') { S.iq = e.target.value; S.iShow = 0; later(invList); }
  if (e.target.id === 'bq') { S.bq = e.target.value; S.bShow = 0; later(bolleList); }
  if (e.target.id === 'qq') { S.qq = e.target.value; S.qShow = 0; later(quotesList); }
  if (e.target.id === 'mq') { S.mq = e.target.value; S.matShow = 0; later(() => S.matMode === 'todo' ? todoList() : matList()); }
  if ((e.target.id === 'tH' || e.target.id === 'tM') && S.jobId) {
    // Tempo scritto a mano: diventa il totale (se il cronometro gira, riparte da qui)
    const j = getJob(S.jobId); if (!j) return;
    const v = Math.max(0, num($('#tH').value) * 60 + num($('#tM').value));
    if (!isMulti(j) && hdSnap && hdSnap.id === j.id) { // mentre si cancella e si riscrive il numero si passa da zero: si riparte dai giorni di prima
      if (soloTeam()) j.minutes = 0;
      (j.hrs = j.hrs || {})[me().id] = sum(Object.values(hdSnap.d)); (j.hd = j.hd || {})[me().id] = Object.assign({}, hdSnap.d);
    }
    setMyMin(j, v); // solo le proprie ore
    if ((j.timers || {})[me().id]) j.timers[me().id] = Date.now();
    if (soloTeam() && j.timerStart) j.timerStart = Date.now();
    save();
    document.querySelectorAll(`[data-timer="${j.id}"]`).forEach(el => { el.textContent = fmtMin(jobMinutes(j)); });
  }
});
let hdSnap = null;
document.addEventListener('focusin', e => {
  const j = (e.target.id === 'tH' || e.target.id === 'tM') && S.jobId && getJob(S.jobId);
  if (j) hdSnap = isMulti(j) ? null : { id: j.id, d: hrsDays(j) };
});
$('#importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!d || !Array.isArray(d.jobs)) throw new Error('formato');
    const colls = ['jobs', 'quotes', 'todo', 'bolle', 'fatture', 'materials', 'moves', 'manut', 'dico', 'trash'];
    if (!colls.every(c => d[c] == null || (Array.isArray(d[c]) && recSafe(d[c]))) || !recSafe(d.settings || {})) {
      alert('Questo file di backup è stato modificato o è rovinato: per sicurezza non lo ripristino.'); return;
    }
    if (!confirm(`Ripristinare il backup? (${d.jobs.length} lavori, ${(d.materials || []).length} materiali). I dati attuali verranno sostituiti (quelli che non sono nel backup restano nel cestino)${typeof syncOn === 'function' && syncOn() ? ', anche nell\'account e sugli altri dispositivi' : ''}.`)) return;
    for (const [k, v] of Object.entries(d.attData || {})) { if (!attSafe(k, v)) continue; try { await idbSet('att:' + k, v); } catch (e) {} } // le pagine web non entrano
    const teamR = typeof syncOn === 'function' && syncOn() ? db.settings.team : null; // la squadra di adesso: chi è entrato dopo il backup non deve perdere l'accesso
    const keepR = { trade: db.settings.trade, trialStart: db.settings.trialStart, hideInstall: db.settings.hideInstall };
    withTrash(() => { db = normalize(d); }, true); // quello che non c'è nel backup resta nel cestino
    if (teamR) db.settings.team = teamR;
    if (keepR.trade) db.settings.trade = keepR.trade;
    db.settings.trialStart = keepR.trialStart; db.settings.hideInstall = keepR.hideInstall;
    save(); render(); toast('Backup ripristinato');
  } catch (err) { alert('File non valido: scegli un file di backup creato da questa app.'); }
});
// Aggiorna i cronometri a schermo
setInterval(() => {
  document.querySelectorAll('[data-timer]').forEach(el => { const j = getJob(el.dataset.timer); if (j) el.textContent = fmtMin(jobMinutes(j)); });
}, 10000);
// Se l'app torna in primo piano in un altro giorno, aggiorna
/* Cambio di giorno: se l'app è rimasta aperta (anche in sottofondo) oltre la mezzanotte,
   sposta su "oggi" il giorno evidenziato e i mesi mostrati che erano su quello corrente. */
let lastToday = today();
function checkNewDay() {
  const t = today();
  if (t === lastToday) return false;
  const old = parseISO(lastToday), n = new Date();
  if (S.day === lastToday) S.day = t;
  if (S.cy === old.getFullYear() && S.cm === old.getMonth()) { S.cy = n.getFullYear(); S.cm = n.getMonth(); }
  if (S.my === old.getFullYear() && S.mm === old.getMonth()) { S.my = n.getFullYear(); S.mm = n.getMonth(); }
  if (S.py === old.getFullYear() && (S.period === 'anno' || S.pm === old.getMonth())) { S.py = n.getFullYear(); if (S.period !== 'anno') S.pm = n.getMonth(); }
  lastToday = t;
  return true;
}
function refreshIfNeeded(force) {
  if (document.hidden || document.querySelector('.sheet-wrap, .ask-wrap')) return;
  if (checkNewDay() || force) render();
}
document.addEventListener('visibilitychange', () => refreshIfNeeded(true));
window.addEventListener('focus', () => refreshIfNeeded(false));
window.addEventListener('pageshow', () => refreshIfNeeded(false));
setInterval(() => refreshIfNeeded(false), 60000);

/* Niente zoom: su iPhone Safari a volte ignora l'impostazione della pagina, quindi blocca anche
   il gesto con due dita. Con lo zoom le barre fisse (quella in basso) finivano a metà schermo. */
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
/* Installazione su Android e computer (Chrome, Edge): il browser avvisa quando l'app si può installare */
let installEv = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; if (S.tab === 'agenda' && !document.querySelector('.sheet-wrap, .ask-wrap')) render(); });
window.addEventListener('appinstalled', () => { installEv = null; });

/* ===== Tasto "Indietro" (Android, browser del computer) =====
   Chiude la finestra aperta, poi torna alla pagina precedente, poi all'Agenda.
   Solo alla fine l'app si chiude (con un avviso "premi ancora"). */
function closeTopLayer() {
  const layers = [...document.querySelectorAll('.ask-wrap, .sheet-wrap, .sig-wrap, .dc-pad, .ph-view')];
  const el = layers[layers.length - 1]; if (!el) return false;
  const btn = el.querySelector('[data-no], [data-k=""], [data-r=""], [data-x], [data-p="x"], [data-v="x"]');
  if (btn) btn.click(); else el.click(); // tocco fuori dalla finestra
  return true;
}
function backStep() {
  if (document.getElementById('welcome')) return false;
  if (closeTopLayer()) return true;
  const b = document.getElementById('back');
  if (b && !b.hidden) { A.back(); return true; }
  if (S.tab !== 'agenda') { A.tab('agenda'); return true; }
  return false;
}
let backArmed = false;
// una "pagina finta" nella cronologia, aggiunta dopo un tocco (Chrome ignora quelle aggiunte senza tocco)
function armBack() {
  if (backArmed) return;
  backArmed = true;
  try { history.pushState({ citBack: 1 }, ''); } catch (e) {}
}
document.addEventListener('click', armBack, true);
document.addEventListener('keydown', armBack, true);
window.addEventListener('popstate', () => {
  backArmed = false;
  if (backStep()) armBack();
  else toast(isAndroid ? 'Premi ancora Indietro per uscire' : 'Premi ancora Indietro per uscire dall\'app');
});
// Computer: Esc chiude la finestra aperta
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (closeTopLayer()) e.preventDefault();
});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
/* Aggiornamento automatico: se l'app viene ripresa dal multitasking l'iPhone non la ricarica,
   quindi controlla se online c'è una versione nuova e, se c'è, si ricarica da sola (i dati restano). */
let lastUpdCheck = 0;
async function checkUpdate(force) {
  if (!navigator.onLine || (!force && Date.now() - lastUpdCheck < 60000)) return;
  lastUpdCheck = Date.now();
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.text()).trim();
    if (v && v !== APP_VERSION) {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update().catch(() => {});
      const go = () => { if (document.querySelector('.sheet-wrap, .ask-wrap:not([data-upd-ok])')) return setTimeout(go, 3000); location.reload(); }; // la finestra di benvenuto non blocca l'aggiornamento
      toast('Aggiornamento dell\'app…'); setTimeout(go, 800);
    }
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
setInterval(() => { if (!document.hidden) checkUpdate(); }, 30 * 60000);
setTimeout(() => checkUpdate(true), 3000);
if (dbReady) { render(); recover(); }
else { $('#main').innerHTML = '<div class="empty">Caricamento dei dati…</div>'; recover().finally(() => { dbReady = true; render(); }); }
