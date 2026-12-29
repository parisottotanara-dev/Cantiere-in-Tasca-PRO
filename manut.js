/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* =====================================================================
   MANUTENZIONI PERIODICHE
   - Nascono da un lavoro completato ("Da ripetere ogni…") o si aggiungono a mano.
   - db.manut = [{ id, client, phone, address, what, months, next, impianto, matricola, notes,
       active, contacted, jobIds, created }]
   - Avviso in Agenda quando mancano meno di N giorni (Account → Mestiere, 30 di base).
   - "Fissa appuntamento" crea il lavoro (j.manutId); quando quel lavoro è completato la
     scadenza passa da sola al giro successivo.
   ===================================================================== */
const getManut = id => (db.manut || []).find(m => m.id === id);
const MN_EVERY = [[6, 'Ogni 6 mesi'], [12, 'Ogni anno'], [24, 'Ogni 2 anni']];
const mnEveryLabel = n => (MN_EVERY.find(x => x[0] === +n) || [0, `Ogni ${n} mesi`])[1];
const mnLead = () => +db.settings.mnLead || 30;
function addMonths(s, n) {
  const d = parseISO(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + +n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
}
const daysTo = s => Math.round((parseISO(s) - parseISO(today())) / 864e5);
/** Appuntamento già fissato (lavoro programmato collegato) */
const mnBooked = m => db.jobs.filter(j => j.manutId === m.id && j.status === 'programmato').sort(byDateTime)[0];
/** Manutenzioni da fissare: attive, in scadenza entro l'anticipo, senza appuntamento */
const mnDue = () => !can('manut', 1) ? [] : (db.manut || []).filter(m => m.active !== false && m.next && daysTo(m.next) <= mnLead() && !mnBooked(m)).sort((a, b) => a.next.localeCompare(b.next));
function mnWhen(m) {
  const g = daysTo(m.next);
  if (g < 0) return `<b class="out">scaduta da ${-g === 1 ? '1 giorno' : -g + ' giorni'}</b>`;
  if (g === 0) return '<b class="out">scade oggi</b>';
  return g <= mnLead() ? `<b style="color:var(--amber)">tra ${g === 1 ? '1 giorno' : g + ' giorni'}</b>` : `il ${esc(fmtDate(m.next, { day: 'numeric', month: 'short', year: 'numeric' }))}`;
}

/* ---------- Lavori finiti: la scadenza passa al giro successivo ---------- */
function mnSync() {
  let ch = false;
  for (const j of db.jobs) {
    if (!j.manutId || j.mnDone || j.status !== 'completato') continue;
    const m = getManut(j.manutId); j.mnDone = true; ch = true;
    if (!m) continue;
    const base = isMulti(j) ? (jobDays(j).pop() || j.date) : j.date;
    if (!m.next || base >= addMonths(m.next, -Math.max(1, Math.floor(m.months / 2)))) m.next = addMonths(base, m.months);
    m.jobIds = [...new Set((m.jobIds || []).concat(j.id))]; m.contacted = null; m.snoozed = null;
  }
  if (ch) saveSoon();
}

/* ---------- Elenco (Lavori → Manutenzioni periodiche) ---------- */
function mnItem(m) {
  const bk = mnBooked(m);
  return `<button class="item" data-a="openManut" data-id="${m.id}">
    <div class="main"><div class="t">${esc(m.client || 'Cliente')}</div>
      <div class="s" style="white-space:normal">${esc(m.what || 'Manutenzione')}${m.impianto ? ' · ' + esc(m.impianto) : ''}<br>
      ${m.active === false ? '<span class="chip">Non la vuole più</span>' : bk ? `<span class="chip green">Fissata il ${esc(fmtDate(bk.date, { day: 'numeric', month: 'short' }))}</span>` : 'Prossima ' + mnWhen(m)}</div></div>
    <div class="r small muted">${esc(mnEveryLabel(m.months))}</div></button>`;
}
function viewManut() {
  const q = (S.mnq || '').trim().toLowerCase(), all = (db.manut || []).filter(m => !q || [m.client, m.what, m.impianto, m.matricola, m.address, m.notes].join(' ').toLowerCase().includes(q));
  const due = new Set(mnDue()), act = all.filter(m => m.active !== false), off = all.filter(m => m.active === false);
  const first = act.filter(m => due.has(m)), rest = act.filter(m => !due.has(m)).sort((a, b) => (a.next || '').localeCompare(b.next || ''));
  if (!(db.manut || []).length) return `<div class="list"><div class="empty">Nessuna manutenzione periodica.<br>Quando completi un lavoro da ripetere (revisione, pulizia, controllo) tocca "Da ripetere…", oppure aggiungila con +.</div></div>`;
  return `<input id="mnq" class="search" type="search" placeholder="Cerca cliente, impianto, matricola…" value="${esc(S.mnq || '')}">
    ${first.length ? `<div class="sec">Da fissare (${first.length})</div><div class="list">${first.map(mnItem).join('')}</div>` : ''}
    ${rest.length ? `<div class="sec">Prossime</div><div class="list">${rest.map(mnItem).join('')}</div>` : ''}
    ${!first.length && !rest.length && !off.length ? '<div class="list"><div class="empty">Nessuna manutenzione trovata.</div></div>' : ''}
    ${off.length ? (S.mnOff ? `<div class="sec">Non la vogliono più (${off.length})</div><div class="list">${off.map(mnItem).join('')}</div>`
      : `<button class="btn full" data-a="mnShowOff" style="margin-bottom:14px">Mostra quelle che non vogliono più (${off.length})</button>`) : ''}
    <p class="muted small" style="margin:0 4px">Avviso in Agenda ${mnLead()} giorni prima della scadenza (si cambia in Account → Mestiere).</p>`;
}

/* ---------- Avviso in Agenda ---------- */
function mnBanner() {
  const d = mnDue(); if (!d.length) return '';
  return `<div class="remind mn-remind"><div class="remind-h">🔁 Manutenzioni da fissare (${d.length})</div>
    ${d.slice(0, 3).map(m => `<div class="remind-it"><button class="link" data-a="openManut" data-id="${m.id}"><b>${esc(m.client || 'Cliente')}</b> · ${esc(m.what || 'Manutenzione')} — ${mnWhen(m)}</button></div>`).join('')}
    ${d.length > 3 ? `<button class="link small" data-a="mnAll">Vedi tutte →</button>` : ''}</div>`;
}

/* ---------- Pagina della manutenzione ---------- */
function viewManutOne(m) {
  const bk = mnBooked(m), off = m.active === false;
  const hist = db.jobs.filter(j => j.manutId === m.id || (m.jobIds || []).includes(j.id)).sort((a, b) => byDateTime(b, a));
  const tel = telFirst(m.phone);
  return {
    title: 'Manutenzione',
    html: `<div class="card jh">
      <div class="muted small">🔁 ${esc(mnEveryLabel(m.months))}</div>
      <h2 style="margin-top:4px">${esc(m.what || 'Manutenzione')}</h2>
      <div style="margin-top:6px;font-weight:600">${esc(m.client || 'Cliente')}</div>
      ${m.address ? `<div class="muted small">${esc(m.address)}</div>` : ''}
      <div style="margin-top:10px">${off ? '<span class="chip">Non la vuole più</span>' : bk ? `<span class="chip green">Appuntamento il ${esc(fmtDateLong(bk.date))}${bk.time ? ' ore ' + esc(bk.time) : ''}</span>` : `Prossima: <b>${esc(fmtDate(m.next, { day: 'numeric', month: 'long', year: 'numeric' }))}</b> · ${mnWhen(m)}`}</div>
      ${m.contacted && !bk ? `<div class="muted small" style="margin-top:4px">Cliente contattato il ${esc(new Date(m.contacted).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}</div>` : ''}
      ${m.snoozed && !bk ? `<div class="muted small" style="margin-top:2px">Rimandata il ${esc(new Date(m.snoozed).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}</div>` : ''}
      <div class="actions">
        ${tel ? `<a class="btn" href="tel:${esc(tel)}" data-a="mnCall" data-id="${m.id}">${ICON.phone} Chiama</a>
          <button class="btn" data-a="mnWa" data-id="${m.id}">💬 WhatsApp</button>` : ''}
        ${off ? `<button class="btn solid" data-a="mnOn" data-id="${m.id}">Riattiva</button>`
        : bk ? `<button class="btn solid" data-a="openJob" data-id="${bk.id}">${ICON.calendar} Apri l'appuntamento</button>`
        : `<button class="btn solid" data-a="mnBook" data-id="${m.id}">${ICON.calendar} Fissa appuntamento</button>
          <button class="btn" data-a="mnSnooze" data-id="${m.id}">Rimanda di 1 mese</button>`}
        <button class="btn" data-a="mnEdit" data-id="${m.id}">${ICON.edit} Modifica</button>
      </div>
      ${!off ? `<button class="btn full" data-a="mnOff" data-id="${m.id}" style="margin-top:10px">Non la vuole più</button>` : ''}
    </div>
    ${m.impianto || m.matricola || m.notes ? `<div class="card"><h3>Impianto</h3>
      ${m.impianto ? `<div class="kv"><span>Impianto / apparecchio</span><span>${esc(m.impianto)}</span></div>` : ''}
      ${m.matricola ? `<div class="kv"><span>Matricola</span><span>${esc(m.matricola)}</span></div>` : ''}
      ${m.notes ? `<div style="white-space:pre-wrap;margin-top:8px">${esc(m.notes)}</div>` : ''}</div>` : ''}
    <div class="sec">Interventi fatti (${hist.filter(j => j.status === 'completato').length})</div>
    <div class="list">${hist.map(j => jobItem(j)).join('') || '<div class="empty">Ancora nessun intervento.</div>'}</div>`
  };
}

/* ---------- Modulo ---------- */
function mnForm(m, fromJob, base) {
  const isNew = !m || !!fromJob;
  m = m || { id: uid(), created: Date.now(), client: '', phone: '', address: '', what: '', months: 12, next: addMonths(today(), 12), active: true, jobIds: [] };
  const custom = !MN_EVERY.some(x => x[0] === +m.months);
  const body = `
    <label class="ac-wrap">Cliente<input name="client" placeholder="Nome e cognome / ditta" value="${esc(m.client)}"></label>
    <label>Telefono<input name="phone" type="tel" value="${esc(m.phone)}"></label>
    <label>Indirizzo<input name="address" placeholder="Via, numero, città" value="${esc(m.address)}"></label>
    <label>Cosa fare<input name="what" placeholder="Es. Revisione annuale" value="${esc(m.what)}"></label>
    <div class="row"><label>Ogni quanto<select name="every">${MN_EVERY.map(([v, l]) => opt(String(v), custom ? 'x' : String(m.months), l)).join('')}${opt('x', custom ? 'x' : '', 'Altro (mesi)')}</select></label>
      <label class="mn-mesi">Mesi<input name="months" inputmode="numeric" value="${esc(m.months)}"></label></div>
    <label>Prossima scadenza<input type="date" name="next" value="${esc(m.next)}"></label>
    <div class="sec" style="margin:18px 0 8px">Impianto (facoltativo)</div>
    <label>Impianto / apparecchio<input name="impianto" placeholder="Es. marca e modello" value="${esc(m.impianto)}"></label>
    <label>Matricola<input name="matricola" value="${esc(m.matricola)}"></label>
    <label>Note<textarea name="notes" placeholder="Es. codice cliente, accesso, cose da ricordare">${esc(m.notes)}</textarea></label>`;
  return openSheet(isNew ? 'Nuova manutenzione' : 'Modifica manutenzione', body, {
    isNew,
    apply: d => {
      const months = d.every === 'x' ? Math.max(1, parseInt(d.months, 10) || 12) : +d.every;
      Object.assign(m, { client: d.client.trim(), phone: d.phone.trim(), address: d.address.trim(), what: d.what.trim(), months,
        next: d.next || m.next, impianto: d.impianto.trim(), matricola: d.matricola.trim(), notes: d.notes.trim() });
    },
    empty: () => !(m.client || m.what || m.phone || m.impianto),
    add: () => { (db.manut = db.manut || []).push(m); if (fromJob) { fromJob.manutId = m.id; fromJob.mnDone = true; } },
    remove: () => { db.manut = db.manut.filter(x => x !== m); db.jobs.forEach(j => { if (j.manutId === m.id) delete j.manutId; }); if (S.manutId === m.id) S.manutId = null; },
    after: () => { if (isNew && !fromJob) go({ manutId: m.id }, true); if (isNew && fromJob) toast(`Manutenzione creata: prossima ${fmtDate(m.next, { day: 'numeric', month: 'long', year: 'numeric' })}`); },
    delTitle: 'Eliminare la manutenzione?', delMsg: () => 'I lavori già fatti restano. Se vuoi solo metterla da parte usa "Non la vuole più".',
    init: f => {
      clientPicker(f, m);
      f.client.addEventListener('change', () => {
        const prev = db.jobs.filter(x => x.client && x.client.trim().toLowerCase() === f.client.value.trim().toLowerCase()).sort(byDateTime).pop();
        if (prev) { if (!f.phone.value) f.phone.value = prev.phone || ''; if (!f.address.value) f.address.value = prev.address || ''; }
      });
      const ev = e => {
        f.querySelector('.mn-mesi').hidden = f.every.value !== 'x';
        if (e && e.target === f.every && base && f.every.value !== 'x') f.next.value = addMonths(base, +f.every.value);
        if (e && e.target === f.months && base) f.next.value = addMonths(base, Math.max(1, parseInt(f.months.value, 10) || 12));
      };
      f.addEventListener('change', ev); f.months.addEventListener('input', ev); ev();
      if (fromJob) setTimeout(() => f.dispatchEvent(new Event('change')), 0); // salvata subito con i dati del lavoro
    }
  });
}
/** Da un lavoro: nuova manutenzione già compilata (scadenza dall'ultimo giorno del lavoro) */
function mnFromJob(j, months) {
  const base = isMulti(j) ? (jobDays(j).pop() || j.date) : j.date;
  return mnForm({ id: uid(), created: Date.now(), client: j.client || '', phone: j.phone || '', address: j.address || '', what: j.title || '',
    months: months || 12, next: addMonths(base, months || 12), active: true, jobIds: [j.id] }, j, base);
}
/** Dopo "Completato": il lavoro va ripetuto? */
function mnAskRepeat(j) {
  if (!j || j.manutId || document.querySelector('.ask-wrap, .sheet-wrap')) return;
  const el = document.createElement('div'); el.className = 'ask-wrap';
  el.innerHTML = `<div class="ask" role="dialog" aria-label="Da ripetere"><div class="ask-icon q">🔁</div><h2>È un lavoro da ripetere?</h2>
    <p>Per esempio una revisione o una pulizia periodica. L'app ti avvisa quando è il momento di richiamare il cliente.</p>
    ${MN_EVERY.map(([v, l]) => `<button type="button" class="btn full" data-r="${v}" style="margin-top:8px">${l}</button>`).join('')}
    <button type="button" class="btn full" data-r="x" style="margin-top:8px">Altro…</button>
    <button type="button" class="btn full" data-r="" style="margin-top:8px;background:var(--line);color:var(--text)">No</button></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b && e.target !== el) return;
    el.remove(); const r = b ? b.dataset.r : '';
    if (r) mnFromJob(j, r === 'x' ? 12 : +r);
    if (r === 'x') setTimeout(() => { const f = document.querySelector('.sheet-wrap form'); if (f) { f.every.value = 'x'; f.dispatchEvent(new Event('change')); f.months.focus(); } }, 50);
  });
}

/* ---------- Messaggio WhatsApp ---------- */
function mnWaText(m) {
  const B = biz(), who = B.name || [B.nome, B.cognome].filter(Boolean).join(' ');
  return `Buongiorno${m.client ? ' ' + m.client : ''}, ${who ? 'sono ' + who + '. ' : ''}È il momento della manutenzione${m.what ? ' (' + m.what.toLowerCase() + ')' : ''}${m.impianto ? ' di ' + m.impianto : ''}. Quando le andrebbe bene fissare l'appuntamento?`;
}
function mnWaDialog(m) {
  const t = waNum(m.phone);
  const el = document.createElement('div'); el.className = 'ask-wrap';
  el.innerHTML = `<div class="ask" role="dialog" aria-label="Messaggio WhatsApp"><h2>Messaggio al cliente</h2>
    <textarea class="mn-msg" rows="6" style="width:100%;margin:6px 0 12px">${esc(mnWaText(m))}</textarea>
    <a class="btn solid full" target="_blank" rel="noopener" data-send>💬 Apri WhatsApp</a>
    <button type="button" class="btn full" data-no style="margin-top:8px">Annulla</button></div>`;
  document.body.appendChild(el);
  const ta = el.querySelector('textarea'), a = el.querySelector('[data-send]');
  const upd = () => { a.href = `https://wa.me/${t}?text=${encodeURIComponent(ta.value)}`; };
  ta.addEventListener('input', upd); upd();
  el.addEventListener('click', e => {
    if (e.target.closest('[data-send]')) { m.contacted = Date.now(); save(); setTimeout(() => { el.remove(); render(); }, 300); }
    else if (e.target === el || e.target.closest('[data-no]')) el.remove();
  });
}

/* ---------- Account → Mestiere: anticipo dell'avviso ---------- */
let mnTimer = null;
const mnLeadCard = () => `<div class="sec">Manutenzioni periodiche</div>
  <div class="card"><label style="margin:0">Avviso in Agenda<select data-mnlead>${[15, 30, 60].map(n => opt(String(n), String(mnLead()), n + ' giorni prima della scadenza')).join('')}</select></label></div>`;
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-mnlead]')) { db.settings.mnLead = +e.target.value; save(); toast('Anticipo salvato'); } });
document.addEventListener('input', e => {
  if (e.target.id !== 'mnq') return;
  S.mnq = e.target.value; clearTimeout(mnTimer);
  mnTimer = setTimeout(() => { const pos = e.target.selectionStart; render(); const q = $('#mnq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} } }, 350);
});

Object.assign(A, {
  openManut: id => go({ manutId: id }),
  mnAll: () => { S.tab = 'lavori'; S.lavMode = 'manut'; Object.assign(S, NO_DETAIL); S.hist = []; render(); toTop(); },
  mnShowOff: () => { S.mnOff = true; render(); },
  mnEdit: id => mnForm(getManut(id)),
  mnFromJob: id => { const j = getJob(id); if (j) mnAskRepeat(j); },
  mnCall: id => { const m = getManut(id); if (m) { m.contacted = Date.now(); save(); setTimeout(render, 500); } },
  mnWa: id => { const m = getManut(id); if (m) mnWaDialog(m); },
  mnBook: id => {
    const m = getManut(id); if (!m) return;
    const j = { id: uid(), created: Date.now(), title: m.what || 'Manutenzione', client: m.client, phone: m.phone, address: m.address,
      date: m.next >= today() ? m.next : today(), time: '', status: 'programmato', minutes: 0, amount: 0, paid: false, manutId: m.id,
      notes: [m.impianto && 'Impianto: ' + m.impianto, m.matricola && 'Matricola: ' + m.matricola].filter(Boolean).join('\n') };
    db.jobs.push(j); save(); go({ jobId: j.id }); jobForm(j);
    toast('Scegli data e ora dell\'appuntamento');
  },
  mnSnooze: id => { const m = getManut(id); if (!m) return; const base = m.next > today() ? m.next : today(); m.next = addMonths(base, 1); m.snoozed = Date.now(); save(); render(); toast(`Rimandata al ${fmtDate(m.next, { day: 'numeric', month: 'long' })}`); },
  mnOff: async id => {
    const m = getManut(id); if (!m) return;
    if (!(await askConfirm('Non la vuole più?', 'La manutenzione viene messa da parte: niente più avvisi. Resta nell\'elenco e si può riattivare.', 'Sì, mettila da parte', 'Annulla', true))) return;
    m.active = false; save(); render();
  },
  mnOn: id => { const m = getManut(id); if (!m) return; m.active = true; if (m.next < today()) m.next = today(); save(); render(); toast('Manutenzione riattivata'); }
});
if (typeof dbReady !== 'undefined' && dbReady) render();
