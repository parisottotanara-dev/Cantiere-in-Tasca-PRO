/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* =====================================================================
   DA ORDINARE: note dei materiali che serviranno per lavori futuri
   - si scrivono in Materiali → Da ordinare (o dalla scheda del lavoro)
   - si spuntano quando sono stati presi
   - una volta presi si può registrare la spesa con un tocco (diventa un materiale del lavoro)
   ===================================================================== */
const getTodo = id => db.todo.find(t => t.id === id);
const todoOpen = () => db.todo.filter(t => !t.done);
// ordine scelto dall'utente (trascinando); se non l'ha mai cambiato, in ordine di inserimento
const todoKey = t => t.ord != null ? t.ord : (t.created || 0);
const byTodoOrd = (a, b) => todoKey(a) - todoKey(b);

function todoItem(t, showJob = true) {
  const j = t.jobId && getJob(t.jobId);
  const det = [t.qty && `${numIn(num(t.qty))} ${t.unit || 'pz'}`, t.brand, t.notes].filter(Boolean).map(esc).join(' · ');
  return `<div class="swipe"><button class="sw-act sw-right" data-a="delTodo" data-id="${t.id}" tabindex="-1">${ICON.trash}<span>Elimina</span></button>
    <button class="sw-act sw-right sw-dup" data-a="dupTodo" data-id="${t.id}" tabindex="-1">${ICON.copy}<span>Duplica</span></button>
    <div class="item todo sw-front ${t.done ? 'done' : ''}${S.flash === t.id ? ' flash' : ''}">
    <button class="tick" data-a="todoTick" data-id="${t.id}" aria-label="${t.done ? 'Segna come da ordinare' : 'Segna come acquistato'}">${t.done ? ICON.check : ''}</button>
    <button class="main" data-a="todoEdit" data-id="${t.id}" style="text-align:left">
      <div class="t">${esc(t.text)}</div>
      ${det || (showJob && j) ? `<div class="s">${det}${det && showJob && j ? ' · ' : ''}${showJob && j ? '🔧 ' + esc(j.title || 'Lavoro') + ' · ' + esc(fmtDate(j.date, { day: 'numeric', month: 'short' })) : ''}</div>` : ''}
    </button>
    ${t.done && !t.matId ? `<button class="btn small-btn" data-a="todoBuy" data-id="${t.id}">Registra spesa</button>` : ''}
    ${t.matId ? '<span class="chip green">Spesa registrata</span>' : ''}
  </div></div>`;
}
function quickAdd(jobId) {
  return `<div class="quickadd"><input id="tdq" ${jobId ? `data-job="${jobId}"` : ''} placeholder="Cosa ti serve?" enterkeyhint="done" autocomplete="off">
    <button class="btn solid" data-a="todoQuick" data-id="${jobId || ''}">Aggiungi</button></div>`;
}
/** Elenco in Materiali → Da comprare, diviso per lavoro */
/** Le note da ordinare che questa persona può vedere */
const todoSeen = () => can('vede') ? db.todo.slice() : db.todo.filter(t => !t.jobId || seeJob(getJob(t.jobId)));
function todoList() {
  const q = (S.mq || '').trim().toLowerCase();
  let list = todoSeen();
  if (q) list = list.filter(t => [t.text, t.brand, t.notes, (getJob(t.jobId) || {}).title].join(' ').toLowerCase().includes(q));
  const open = list.filter(t => !t.done).sort(byTodoOrd), done = list.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const groups = new Map();
  open.forEach(t => { const k = getJob(t.jobId) ? t.jobId : ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
  const keys = [...groups.keys()].sort((a, b) => !a ? 1 : !b ? -1 : byDateTime(getJob(a), getJob(b)));
  let html = quickAdd('');
  if (open.length > 1 && can('materiali', 1)) html += `<div class="reo-hint">Tieni premuto un materiale e trascinalo per cambiare l'ordine</div>`;
  if (!open.length) html += `<div class="list"><div class="empty">${db.todo.length ? 'Niente da ordinare. 👍' : 'Segna qui il materiale da ordinare per i prossimi lavori.<br>Puoi collegarlo a un lavoro.'}</div></div>`;
  keys.forEach(k => {
    const j = k && getJob(k);
    html += `<div class="sec">${j ? `🔧 <button class="link" data-a="openJob" data-id="${j.id}" style="font-size:inherit;font-weight:inherit;letter-spacing:inherit;text-transform:inherit">${esc(j.title || 'Lavoro')}${j.client ? ' · ' + esc(j.client) : ''}</button> · ${esc(fmtDate(j.date, { day: 'numeric', month: 'short' }))}` : 'Senza lavoro'}</div>
      <div class="list">${groups.get(k).map(t => todoItem(t, false)).join('')}</div>`;
  });
  if (done.length) html += `<div class="sec">Acquistati</div><div class="list">${done.slice(0, 30).map(t => todoItem(t)).join('')}</div>
    <button class="btn full" data-a="todoClear" style="background:var(--line);color:var(--text)">Togli dall'elenco quelli acquistati</button>`;
  return html;
}
/** Sezione nella scheda del lavoro */
function jobTodoSection(j) {
  const list = db.todo.filter(t => t.jobId === j.id).sort((a, b) => (a.done - b.done) || byTodoOrd(a, b));
  return `<div class="sec">Da ordinare per questo lavoro${list.filter(t => !t.done).length ? ' (' + list.filter(t => !t.done).length + ')' : ''}</div>
    ${quickAdd(j.id)}
    ${list.length ? `<div class="list">${list.map(t => todoItem(t, false)).join('')}</div>` : ''}`;
}

function todoForm(t, jobId) {
  const isNew = !t;
  t = t || { id: uid(), created: Date.now(), text: '', qty: '', unit: 'pz', brand: '', jobId: jobId || '', notes: '', done: false };
  const jobs = myJobs().filter(x => x.status === 'programmato' && x.date >= today()).sort(byDateTime);
  if (t.jobId && !jobs.find(x => x.id === t.jobId) && getJob(t.jobId)) jobs.unshift(getJob(t.jobId));
  const body = `
    <label>Cosa serve<input name="text" list="dlN" placeholder="${ex('mat')}" value="${esc(t.text)}"></label>${datalist('dlN', db.materials.map(x => x.name).concat(db.todo.map(x => x.text)))}
    <div class="row"><label>Quantità<input name="qty" inputmode="decimal" placeholder="—" value="${numIn(num(t.qty))}"></label>
      <label>Unità<select name="unit">${tradeUnits(['pz', 'm', 'kg', 'l', 'conf', 'rotolo', 'set'], t.unit).map(u => opt(u, t.unit || 'pz')).join('')}</select></label></div>
    <label>Marca (facoltativa)<input name="brand" list="dlB" value="${esc(t.brand)}"></label>${datalist('dlB', db.materials.map(x => x.brand))}
    <label>Per il lavoro<select name="jobId">${opt('', t.jobId || '', '— Nessuno —')}${jobs.map(x => opt(x.id, t.jobId, `${fmtDate(x.date, { day: 'numeric', month: 'short' })} · ${x.title || 'Lavoro'}${x.client ? ' · ' + x.client : ''}`)).join('')}</select></label>
    <label>Note<textarea name="notes" placeholder="Misure, codice, dove ordinarlo…">${esc(t.notes)}</textarea></label>
    <label class="check"><input type="checkbox" name="done" ${t.done ? 'checked' : ''}> Acquistato</label>`;
  return openSheet(isNew ? 'Da ordinare' : 'Modifica nota', body, {
    isNew,
    apply: d => Object.assign(t, { text: d.text.trim(), qty: num(d.qty) || '', unit: d.unit, brand: d.brand.trim(), jobId: d.jobId, notes: d.notes.trim(), done: !!d.done, doneAt: d.done ? (t.doneAt || Date.now()) : 0 }),
    empty: () => !(t.text || t.notes || t.brand),
    add: () => db.todo.push(t),
    remove: () => { db.todo = db.todo.filter(x => x !== t); },
    delTitle: 'Eliminare questa nota?', delMsg: () => `"${t.text || 'Nota'}" verrà tolta dall'elenco.`
  });
}

Object.assign(A, {
  todoQuick: jobId => {
    const inp = $('#tdq'), v = inp ? inp.value.trim() : '';
    if (!v) { inp && inp.focus(); return; }
    db.todo.push({ id: uid(), created: Date.now(), text: v, qty: '', unit: 'pz', brand: '', jobId: jobId || '', notes: '', done: false });
    save(); render();
    const n = $('#tdq'); if (n) n.focus(); // pronto per scriverne un altro
    toast('Aggiunto: ' + v);
  },
  todoTick: id => {
    const t = getTodo(id); if (!t) return;
    t.done = !t.done; t.doneAt = t.done ? Date.now() : 0; save(); render();
    if (t.done && !t.matId) toast('Acquistato! Tocca "Registra spesa" per segnare quanto l\'hai pagato');
  },
  todoEdit: id => todoForm(getTodo(id)),
  dupTodo: id => {
    const t = getTodo(id); if (!t) return;
    closeSwipe();
    const c = JSON.parse(JSON.stringify(t));
    Object.assign(c, { id: uid(), created: Date.now(), done: false, doneAt: 0, matId: '', ord: todoKey(t) + 0.001 }); // la copia è sempre "da prendere", subito sotto
    db.todo.splice(db.todo.indexOf(t) + 1, 0, c); // subito dopo l'originale: compare sotto
    save(); S.flash = c.id; render(); S.flash = null;
    toast('Duplicato: tocca la copia per modificarla');
  },
  delTodo: async id => {
    const t = getTodo(id); if (!t) return;
    closeSwipe();
    if (!(await askConfirm('Eliminare questa nota?', `"${t.text || 'Nota'}" verrà tolta dall'elenco Da ordinare. ${TRASH_MSG}`))) return;
    withTrash(() => { db.todo = db.todo.filter(x => x !== t); }); save(); render(); toast('Nota eliminata');
  },
  todoBuy: id => {
    const t = getTodo(id); if (!t) return;
    const before = new Set(db.materials.map(m => m.id));
    const f = matForm(null, getJob(t.jobId) ? t.jobId : '');
    f.name.value = t.text; f.brand.value = t.brand || ''; if (num(t.qty)) f.qty.value = numIn(num(t.qty)); f.unit.value = t.unit || 'pz';
    if (t.notes) f.notes.value = t.notes;
    // stesso articolo già comprato: propone l'ultimo prezzo
    f.name.dispatchEvent(new Event('change', { bubbles: true }));
    const obs = setInterval(() => { // quando il materiale viene salvato lo collega alla nota
      const m = db.materials.find(x => !before.has(x.id));
      if (m) { t.matId = m.id; save(); clearInterval(obs); }
      if (!document.querySelector('.sheet-wrap')) { clearInterval(obs); render(); }
    }, 300);
    f.unitCost.focus();
  },
  todoClear: async () => {
    if (!(await askConfirm('Togliere quelli acquistati?', 'Le note dei materiali acquistati verranno tolte dall\'elenco. Le spese registrate restano.', 'Togli', 'Annulla'))) return;
    withTrash(() => { db.todo = db.todo.filter(t => !t.done); }); save(); render();
  }
});
document.addEventListener('keydown', e => { if (e.target.id === 'tdq' && e.key === 'Enter') { e.preventDefault(); A.todoQuick(e.target.dataset.job || ''); } });

/* ===== Riordino: tieni premuto un materiale da ordinare e trascinalo su o giù =====
   L'ordine si salva nel campo "ord" di ogni nota (così resta anche sincronizzato tra telefoni). */
let reo = null;
const reoRows = list => [...list.children].filter(r => r.classList.contains('swipe') && r.querySelector('.item.todo:not(.done)'));
document.addEventListener('pointerdown', e => {
  const front = e.target.closest('.item.todo');
  if (!front || front.classList.contains('done') || e.button > 0 || reo) return;
  if (!can('materiali', 1)) return;
  const row = front.parentElement, list = row.parentElement;
  if (reoRows(list).length < 2) return;
  const p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, row, list, on: false, y: e.clientY };
  p.timer = setTimeout(() => {
    if (reo !== p) return;
    if (typeof drag !== 'undefined' && drag && drag.active) { reo = null; return; } // sta già scorrendo di lato
    drag = null; // niente scorrimento laterale (Elimina/Duplica) mentre si sposta
    closeSwipe();
    p.on = true; p.start = p.y0; p.scroller = row.closest('main');
    row.classList.add('reo-lift'); document.body.classList.add('reo-on');
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) {}
    reoLoop();
  }, 380);
  reo = p;
});
document.addEventListener('pointermove', e => {
  const p = reo; if (!p || e.pointerId !== p.id) return;
  if (!p.on) { if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) { clearTimeout(p.timer); reo = null; } return; }
  e.preventDefault();
  p.y = e.clientY; reoMove();
});
function reoMove() {
  const p = reo; if (!p || !p.on) return;
  p.row.style.transform = `translateY(${p.y - p.start}px)`;
  const r = p.row.getBoundingClientRect(), mid = r.top + r.height / 2, rows = reoRows(p.list), i = rows.indexOf(p.row);
  const next = rows[i + 1], prev = rows[i - 1];
  if (next) { const n = next.getBoundingClientRect(); if (mid > n.top + n.height / 2) { p.list.insertBefore(next, p.row); p.start += n.height; return reoMove(); } }
  if (prev) { const n = prev.getBoundingClientRect(); if (mid < n.top + n.height / 2) { p.list.insertBefore(p.row, prev); p.start -= n.height; return reoMove(); } }
}
// vicino al bordo alto/basso fa scorrere la pagina da solo
function reoLoop() {
  const p = reo; if (!p || !p.on) return;
  const sc = p.scroller;
  if (sc) {
    const b = sc.getBoundingClientRect(), edge = 70;
    let v = 0;
    if (p.y < b.top + edge) v = -Math.ceil((b.top + edge - p.y) / 6);
    else if (p.y > b.bottom - edge) v = Math.ceil((p.y - (b.bottom - edge)) / 6);
    if (v) { const before = sc.scrollTop; sc.scrollTop += v; const d = sc.scrollTop - before; if (d) { p.start -= d; reoMove(); } }
  }
  requestAnimationFrame(reoLoop);
}
function reoEnd(e) {
  const p = reo; if (!p || (e && e.pointerId !== p.id)) return;
  clearTimeout(p.timer); reo = null;
  if (!p.on) return;
  swipeBlockUntil = Date.now() + 400; // il dito che si alza non deve aprire la nota
  p.row.classList.remove('reo-lift'); p.row.style.transform = ''; document.body.classList.remove('reo-on');
  const items = reoRows(p.list).map(r => getTodo(r.querySelector('.tick').dataset.id)).filter(Boolean);
  const keys = items.map(todoKey).sort((a, b) => a - b);
  for (let i = 1; i < keys.length; i++) if (keys[i] <= keys[i - 1]) keys[i] = keys[i - 1] + 0.001;
  let changed = false;
  items.forEach((t, i) => { if (todoKey(t) !== keys[i] || t.ord == null) { t.ord = keys[i]; changed = true; } });
  if (changed) save();
  render();
}
document.addEventListener('pointerup', reoEnd);
document.addEventListener('pointercancel', reoEnd);
// mentre si trascina la pagina non deve scorrere col dito, e niente menu del tocco lungo
document.addEventListener('touchmove', e => { if (reo && reo.on) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (reo || e.target.closest('.item.todo')) e.preventDefault(); });
