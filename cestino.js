/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* ================= Cestino =================
   Quello che si elimina resta recuperabile per 30 giorni. Lo apre il titolare (Riepilogo → Backup e dati → Cestino).
   - Ogni eliminazione passa da withTrash(): le schede sparite finiscono in db.trash = [{ kind, id, at, rec }].
     rec._del = { at, by, grp, links }: chi e quando; grp = cose eliminate insieme (lavoro + materiali);
     links = schede che puntavano a quella eliminata, da ricollegare.
   - Con l'account il segnaposto "del" online conserva il contenuto (sync.js, coTrashJ): così il titolare recupera
     anche quello che ha eliminato un altro. La scheda esce da db.trash appena il segnaposto è arrivato online.
   - Dopo 30 giorni, o con "Svuota il cestino", il contenuto e le foto si cancellano davvero. */
const TRASH_DAYS = 30;
const TRASH_KINDS = ['jobs', 'quotes', 'todo', 'bolle', 'fatture', 'materials', 'moves', 'manut', 'dico', 'cons'];
const TRASH_REFS = [['bolle', 'jobId', 'jobs'], ['jobs', 'quoteId', 'quotes'], ['jobs', 'manutId', 'manut'], ['todo', 'matId', 'materials']];
const TRASH_NAME = { jobs: 'Lavoro', quotes: 'Preventivo', todo: 'Da ordinare', bolle: 'Bolla', fatture: 'Fattura', materials: 'Materiale', moves: 'Movimento', manut: 'Manutenzione', dico: 'Dichiarazione', cons: 'Verifica conservazione' };
const TRASH_MSG = `Resta nel cestino per ${TRASH_DAYS} giorni: il titolare lo può recuperare da Riepilogo.`;
const trashOld = at => Date.now() - (at || 0) > TRASH_DAYS * 864e5;

/** Esegue un'eliminazione e mette nel cestino le schede sparite */
function withTrash(fn, all) {
  const before = TRASH_KINDS.map(k => [k, (db[k] || []).slice()]);
  const refs = TRASH_REFS.flatMap(([k, f, to]) => (db[k] || []).filter(r => r[f]).map(r => ({ k, f, to, r, id: r[f] })));
  const keep = db.trash || [], log = db.log;
  fn();
  db.log = log; // "Cancella tutto" e il ripristino di un backup non toccano la cronologia
  const at = Date.now(), grp = uid(), by = me().name || '', out = [];
  for (const [kind, list] of before) {
    const now = new Set((db[kind] || []).map(r => r.id));
    for (const r of list) {
      if (!r.id || now.has(r.id)) continue;
      const links = refs.filter(x => x.to === kind && x.id === r.id && x.r[x.f] !== r.id).map(x => [x.k, x.r.id, x.f]);
      out.push({ kind, id: r.id, at, rec: Object.assign({}, r, { _del: Object.assign({ at, by, grp }, links.length ? { links } : {}, all ? { all: true } : {}) }) });
    }
  }
  const ids = new Set(out.map(x => x.kind + '/' + x.id));
  db.trash = keep.filter(x => !ids.has(x.kind + '/' + x.id)).concat(out);
}

/* ---------- Pagina ---------- */
const CEST = { items: null, err: '', busy: false };
const trashTitle = x => {
  const r = x.rec, c = r.client || r.committente || '';
  const t = { jobs: r.title, quotes: `N. ${r.number || '—'}${r.title ? ' · ' + r.title : ''}`, todo: r.text, bolle: 'N. ' + (r.number || '—'), fatture: r.num ? 'N. ' + invLabel(r) : 'Bozza', materials: r.name, moves: r.note || r.desc || r.cat, manut: r.what, dico: r.num ? 'N. ' + dicoLabel(r) : 'Bozza' }[x.kind] || TRASH_NAME[x.kind];
  const who = x.kind === 'fatture' ? invClientName(r) : c;
  return t + (who ? ' · ' + who : '');
};
/** Le cose eliminate insieme stanno in una riga sola */
function trashGroups() {
  const m = new Map();
  for (const x of CEST.items || []) { const d = x.rec._del || {}, k = d.grp || x.kind + '/' + x.id; if (!m.has(k)) m.set(k, { k, at: d.at || x.at, by: d.by || '', all: !!d.all, items: [] }); m.get(k).items.push(x); }
  for (const g of m.values()) g.items.sort((a, b) => TRASH_KINDS.indexOf(a.kind) - TRASH_KINDS.indexOf(b.kind));
  return [...m.values()].sort((a, b) => b.at - a.at);
}
async function trashLoad() {
  CEST.err = '';
  const loc = (db.trash || []).filter(x => !trashOld(x.at)), seen = new Set(loc.map(x => x.kind + '/' + x.id));
  let on = [];
  if (typeof syncOn === 'function' && syncOn()) {
    try { on = await coTrashList(); } catch (e) { CEST.err = 'Non riesco a leggere il cestino dell\'impresa: controlla la rete e riapri questa pagina.'; }
  }
  const old = on.filter(x => trashOld(x.at)); if (old.length) trashPurge(old).catch(() => {});
  CEST.items = loc.concat(on.filter(x => !seen.has(x.kind + '/' + x.id) && !trashOld(x.at)));
  if (S.page === 'trash' && !document.querySelector('.sheet-wrap, .ask-wrap')) render();
}
function viewTrash() {
  const gs = trashGroups(), when = t => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const row = g => {
    const a = g.items[0], n = g.items.length - 1, left = Math.max(1, TRASH_DAYS - Math.floor((Date.now() - g.at) / 864e5));
    return `<div class="card"><div class="muted small">${g.all ? 'Eliminati insieme' : esc(TRASH_NAME[a.kind])}</div>
      <b>${g.all ? `${n + 1} sched${n ? 'e' : 'a'}` : esc(trashTitle(a))}</b>${n && !g.all ? `<div class="small">con ${n === 1 ? 'un\'altra scheda collegata' : `altre ${n} schede collegate`}</div>` : ''}
      <div class="muted small">Eliminato il ${esc(when(g.at))}${g.by ? ' da ' + esc(g.by) : ''} · ancora ${left} giorn${left === 1 ? 'o' : 'i'}</div>
      <button class="btn solid full" data-a="trashBack" data-id="${esc(g.k)}" style="margin-top:8px">Recupera</button></div>`;
  };
  return {
    title: 'Cestino',
    html: `<div class="hint">Qui trovi quello che è stato eliminato negli ultimi <b>${TRASH_DAYS} giorni</b>, da te o dalla squadra. Poi si cancella per sempre.</div>
    ${CEST.err ? `<div class="hint" style="background:var(--red-soft)">${esc(CEST.err)}</div>` : ''}
    ${!CEST.items ? '<div class="empty">Carico…</div>' : gs.map(row).join('') || '<div class="empty">Il cestino è vuoto.</div>'}
    ${gs.length ? '<button class="btn danger full" data-a="trashEmpty">Svuota il cestino</button>' : ''}`
  };
}
function trashRestore(items) {
  let n = 0;
  if (typeof histBack === 'function') histBack(items);
  for (const x of items) {
    if ((db[x.kind] || []).some(r => r.id === x.id)) continue;
    const r = Object.assign({}, x.rec), d = r._del || {}; delete r._del;
    for (const [k, id, f] of d.links || []) {
      const o = (db[k] || []).find(y => y.id === id); if (!o || o[f]) continue;
      o[f] = r.id;
      if (k === 'bolle' && o.photos && r.photos) { const has = new Set(r.photos.map(p => p.id)); o.photos = o.photos.filter(p => !has.has(p.id)); } // le foto erano passate alla bolla
    }
    if (x.kind === 'dico' && r.replaces) { const o = db.dico.find(y => y.id === r.replaces.id); if (o && !o.replacedBy) o.replacedBy = r.id; }
    if (x.by && typeof coRestoreMeta === 'function') coRestoreMeta(x);
    (db[x.kind] = db[x.kind] || []).push(r); n++;
  }
  const ids = new Set(items.map(x => x.kind + '/' + x.id));
  db.trash = (db.trash || []).filter(x => !ids.has(x.kind + '/' + x.id));
  CEST.items = (CEST.items || []).filter(x => !ids.has(x.kind + '/' + x.id));
  save();
  if (typeof syPullMissingAtt === 'function') syPullMissingAtt();
  return n;
}
/** Cancella davvero: contenuto online e foto non più usate */
async function trashPurge(items) {
  const ids = new Set(items.map(x => x.kind + '/' + x.id));
  if (typeof syncOn === 'function' && syncOn()) await coTrashPurge(items);
  db.trash = (db.trash || []).filter(x => !ids.has(x.kind + '/' + x.id));
  CEST.items = (CEST.items || []).filter(x => !ids.has(x.kind + '/' + x.id));
  const used = new Set([...allAttIds(), ...(CEST.items || []).flatMap(x => recAttIds(x.rec))]);
  phDropData([...new Set(items.flatMap(x => recAttIds(x.rec)))].filter(a => !used.has(a)));
  save();
}
/** All'avvio: via dal telefono le cose nel cestino da più di 30 giorni */
function trashExpire() {
  const old = dbReady ? (db.trash || []).filter(x => trashOld(x.at)) : [];
  if (old.length && !(typeof syncOn === 'function' && syncOn())) trashPurge(old).catch(() => {});
}
setTimeout(trashExpire, 6000);

Object.assign(A, {
  trashOpen: () => { CEST.items = null; go({ page: 'trash' }); trashLoad(); },
  trashBack: async k => {
    const g = trashGroups().find(x => x.k === k); if (!g || CEST.busy) return;
    CEST.busy = true;
    try {
      const items = typeof syncOn === 'function' && syncOn() ? await coTrashFull(g.items) : g.items;
      const n = trashRestore(items); render(); toast(n === 1 ? 'Recuperato ✓' : `Recuperate ${n} schede ✓`);
    } catch (e) { alert('Non sono riuscito a recuperarlo: serve la rete. Riprova tra poco.'); }
    CEST.busy = false;
  },
  trashEmpty: async () => {
    const items = (CEST.items || []).slice(); if (!items.length || CEST.busy) return;
    if (!(await askConfirm('Svuotare il cestino?', `${items.length} sched${items.length === 1 ? 'a verrà cancellata' : 'e verranno cancellate'} per sempre, con le foto. Non si potranno più recuperare.`, 'Svuota', 'Annulla'))) return;
    CEST.busy = true;
    try { await trashPurge(items); toast('Cestino svuotato'); } catch (e) { alert('Non sono riuscito a svuotarlo tutto: serve la rete. Riprova tra poco.'); }
    CEST.busy = false; trashLoad();
  }
});
