/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* =====================================================================
   CANTIERI DI PIÙ GIORNI e PAGAMENTI A RATE
   - Giornate: ogni giorno di lavoro del cantiere ha ore e nota; si possono togliere giorni
     (pioggia, fermo) o aggiungerne (un sabato). I calcoli stanno in app.js (jobDays, jobMinutes).
   - Rate: acconto, uno o più SAL, saldo (quello che resta). Ogni rata può avere la sua fattura:
     d'acconto (TD02) per acconto e SAL, normale (TD01) per il saldo, che cita le fatture d'acconto.
   ===================================================================== */

/* ---------- Ore: campi in comune tra lavoro e cantiere ---------- */
/** Ore e minuti di chi sta usando l'app (cantiere: quelle di oggi) */
function hrsInputs(j) {
  const m = Math.round(myMin(j) + runMin(j, me().id) + (soloTeam() ? sinceMin(j.timerStart) : 0)), w = (soloTeam() ? 'Ore' : 'Le tue ore') + (isMulti(j) ? ' oggi' : '');
  return `<div class="row" style="margin-top:12px">
        <label style="margin:0">${w}<input id="tH" inputmode="numeric" placeholder="0" value="${Math.floor(m / 60) || ''}"></label>
        <label style="margin:0">Minuti<input id="tM" inputmode="numeric" placeholder="0" value="${m % 60 || ''}"></label></div>`;
}
/** Il titolare e chi gestisce i lavori possono correggere le ore di tutti */
const hrsFixBtn = j => !soloTeam() && can('lavori', 2) ? `<button class="btn full" data-a="hrsFix" data-id="${j.id}" style="margin-top:8px">Correggi le ore di ognuno</button>` : '';
function clearMine(j) { setMyMin(j, 0); if (j.timers) delete j.timers[me().id]; if (soloTeam()) j.timerStart = null; save(); render(); }
/** Campi delle ore, una riga per persona: le proprie sempre, quelle degli altri solo per chi gestisce i lavori */
function hrsRows(j, s) {
  const [b, k] = hrsBox(j, s), mine = me().id, ids = [mine];
  if (!soloTeam() && can('lavori', 2)) for (const id of [j.boss, ...(j.crew || []), ...Object.keys(b.hrs || {})]) if (id && !ids.includes(id)) ids.push(id);
  const rows = ids.map(id => ['h_' + id, id === mine ? (soloTeam() ? '' : 'Le tue ore') : personName(id), Math.round(id === mine ? myMin(j, s) : (b.hrs || {})[id] || 0)]);
  if (!soloTeam() && can('lavori', 2) && +b[k]) rows.push(['h0', 'Ore senza nome', Math.round(b[k])]);
  return rows;
}
const hrsFields = rows => rows.map(([n, t, m]) => `${t ? `<div class="lbl">${esc(t)}</div>` : ''}<div class="row"><label>Ore<input name="${esc(n)}" inputmode="numeric" placeholder="0" value="${Math.floor(m / 60) || ''}"></label>
      <label>Minuti<input name="${esc(n)}_m" inputmode="numeric" placeholder="0" value="${m % 60 || ''}"></label></div>`).join('');
/** Salva solo le righe cambiate: quelle non toccate restano come arrivano dagli altri telefoni */
function hrsApply(j, s, rows, v) {
  for (const r of rows) {
    const m = Math.max(0, num(v[r[0]]) * 60 + num(v[r[0] + '_m'])); if (m === r[2]) continue;
    r[2] = m;
    if (r[0] === 'h0') { const [b, k] = hrsBox(j, s, true); b[k] = m; } else setMyMin(j, m, isMulti(j) ? s : undefined, r[0].slice(2));
  }
}
function hrsForm(j) {
  const rows = hrsRows(j, today());
  return openSheet('Ore di ognuno', hrsFields(rows), { isNew: false, noDelete: true, apply: v => hrsApply(j, today(), rows, v), empty: () => false, add: () => {}, remove: () => {} });
}

/* ---------- Giornate ---------- */
function daysCard(j) {
  const days = jobDays(j), t = today(), tm = dayMin(j, t) + runMin(j);
  const done = days.filter(s => s <= t).length;
  const row = s => {
    const d = (j.days || {})[s] || {}, m = dayRecMin(d);
    return `<button class="item${s === t ? ' day-today' : ''}" data-a="dayEdit" data-id="${j.id}:${s}">
      <div class="time"><div class="small">${esc(fmtDate(s, { weekday: 'short' }))}</div>${esc(fmtDate(s, { day: 'numeric', month: 'short' }))}</div>
      <div class="main"><div class="t">${s === t ? 'Oggi' : s < t ? (m ? 'Lavorato' : 'Ore da segnare') : 'Previsto'}</div>
        ${d.note ? `<div class="s">${esc(d.note)}</div>` : ''}</div>
      <div class="r num">${m ? fmtMin(m) : s <= t ? '<span class="muted">—</span>' : ''}</div></button>`;
  };
  return `<div class="card"><h3>Giornate e ore</h3>
      <div class="kv"><span>Ore totali</span><span data-timer="${j.id}">${fmtMin(jobMinutes(j))}</span></div>${hrsWhoHtml(j)}
      <div class="kv"><span>Giornate fatte</span><span>${done} su ${days.length}</span></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px">
        <div><div class="muted small">Oggi</div><div class="big">${fmtMin(tm)}</div></div>
        <button class="btn ${timerOn(j) ? 'danger' : 'solid'}" data-a="timer" data-id="${j.id}">${timerOn(j) ? ICON.stop + ' Ferma' : ICON.play + ' Avvia'}</button>
      </div>
      ${hrsInputs(j)}
      <div class="quick">
        <button class="btn" data-a="addTime" data-id="60">+1 h</button>
        <button class="btn" data-a="addTime" data-id="240">+4 h</button>
        <button class="btn" data-a="addTime" data-id="480">+8 h</button>
        <button class="btn danger" data-a="resetTime">Azzera</button></div></div>
    <div class="sec">Giornate (${days.length})</div>
    <div class="list">${days.map(row).join('')}
      <button class="item" data-a="dayAdd" data-id="${j.id}" style="color:var(--accent);font-weight:600;justify-content:center">+ Aggiungi un giorno</button></div>
    <p class="muted small" style="margin:-6px 4px 14px">Tocca un giorno per segnare ore e note, o per toglierlo se non si è lavorato.</p>`;
}
/** Il giorno fa parte del calendario normale del cantiere (lun-ven tra inizio e fine)? */
function baseDay(j, s) { const wd = parseISO(s).getDay(); return s >= j.date && s <= j.end && wd >= 1 && wd <= 5; }
function dayForm(j, s) {
  const d = (j.days || {})[s] || {}, rows = hrsRows(j, s);
  const body = `${hrsFields(rows)}
    <label>Nota della giornata<textarea name="note" placeholder="Es. Posa massetto bagno, arrivato il materiale">${esc(d.note || '')}</textarea></label>
    <label class="check"><input type="checkbox" name="off"> Giorno non lavorato: toglilo dall'agenda</label><div style="height:12px"></div>`;
  return openSheet(fmtDateLong(s), body, {
    isNew: false, noDelete: true,
    apply: v => {
      const skip = new Set(j.skip || []), extra = new Set(j.extra || []);
      if (v.off) { skip.add(s); extra.delete(s); if (j.days) delete j.days[s]; }
      else {
        skip.delete(s); if (!baseDay(j, s)) extra.add(s);
        hrsBox(j, s, true)[0].note = v.note.trim(); hrsApply(j, s, rows, v);
      }
      j.skip = [...skip].sort(); j.extra = [...extra].sort();
    },
    empty: () => false, add: () => {}, remove: () => {},
    after: () => { if ((j.skip || []).includes(s)) toast('Giorno tolto dal cantiere'); }
  });
}
function dayAddForm(j) {
  let sel = '';
  const t = today(), last = jobDays(j).pop() || j.date, nx = parseISO(last); nx.setDate(nx.getDate() + 1);
  const def = t > last ? t : iso(nx);
  return openSheet('Aggiungi un giorno', `<label>Giorno<input type="date" name="d" value="${def}"></label>
    <p class="muted small">Per esempio un sabato, o un giorno dopo la fine prevista. Se il giorno è dopo la fine, la fine si sposta.</p>`, {
    isNew: false, noDelete: true,
    apply: v => { sel = v.d; }, empty: () => false, add: () => {}, remove: () => {},
    after: () => {
      if (!sel) return;
      j.skip = (j.skip || []).filter(x => x !== sel);
      if (sel > j.end) j.end = sel;
      if (sel < j.date) j.date = sel;
      if (!baseDay(j, sel)) j.extra = [...new Set((j.extra || []).concat(sel))].sort();
      save(); render(); setTimeout(() => dayForm(j, sel), 250);
    }
  });
}

/* ---------- Pagamenti a rate ---------- */
const RATE_KIND = { acconto: 'Acconto', sal: 'SAL (a metà lavoro)', saldo: 'Saldo' };
function ratesCard(j) {
  const tot = num(j.amount), inc = sum(jobIncomes(j).map(x => x.amount)), t = today();
  const over = sum(j.rate.filter(r => r.kind !== 'saldo').map(r => rateAmt(j, r))) > tot + 0.005;
  const row = r => {
    const a = rateAmt(j, r), f = r.invId && getInv(r.invId), late = !r.paid && r.due && r.due < t;
    const dd = s => esc(fmtDate(s, { day: 'numeric', month: 'short' }));
    const st = r.paid ? `Incassata il ${dd(r.paidDate)}${r.payMethod ? ' · ' + esc(r.payMethod) : ''}`
      : r.due ? `${late ? '<b class="out">Scaduta</b> · prevista' : 'Prevista'} il ${dd(r.due)}` : 'Data non indicata';
    return `<button class="item" data-a="rateEdit" data-id="${j.id}:${r.id}">
      <div class="main"><div class="t">${rateName(j, r)}${r.kind !== 'saldo' && r.pct != null && r.pct !== '' ? ` <span class="muted">· ${numIn(num(r.pct))}%</span>` : ''}</div>
        <div class="s" style="white-space:normal">${st}${f && can('fatture') ? `<br><span class="chip blue">🧾 ${f.num ? 'Fatt. ' + esc(invLabel(f)) : 'Fattura in bozza'}</span>` : ''}</div></div>
      <div class="r num ${r.paid ? 'in' : ''}">${eur(a)}<small>${r.paid ? '✓' : '<span class="out">Da incassare</span>'}</small></div></button>`;
  };
  return `<div class="sec">Pagamenti</div>
    <div class="card">
      <div class="kv"><span>Importo del lavoro</span><span>${eur(tot)}</span></div>
      <div class="kv"><span>Incassato</span><span class="in">${eur(inc)}</span></div>
      <div class="kv"><span>Resta da incassare</span><span class="${jobDue(j) > 0 ? 'out' : ''}">${eur(jobDue(j))}</span></div>
      ${over ? '<div class="hint" style="background:var(--red-soft);margin-top:8px">Le rate superano l\'importo del lavoro: controlla le percentuali o gli importi.</div>' : ''}
    </div>
    <div class="list">${j.rate.map(row).join('')}
      ${j.paid ? '' : `<button class="item" data-a="rateAddSal" data-id="${j.id}" style="color:var(--accent);font-weight:600;justify-content:center">+ Aggiungi un SAL (pagamento a metà lavoro)</button>`}</div>
    <p class="muted small" style="margin:-6px 4px 14px">Tocca una rata per segnarla incassata o per fare la sua fattura.</p>`;
}
function rateForm(j, r) {
  const isSaldo = r.kind === 'saldo', wasPaid = !!r.paid;
  const byPct = r.pct != null && r.pct !== '';
  let wantInv = false;
  const invLbl = () => { const f = r.invId && getInv(r.invId); return f ? `🧾 Apri la fattura ${f.num ? 'n. ' + invLabel(f) : '(bozza)'}` : `🧾 Fai la fattura ${isSaldo ? 'di saldo' : "d'acconto"}`; };
  const body = `
    ${isSaldo ? `<div class="totbox"><span>Saldo (quello che resta)</span><span id="rAmt">${eur(rateAmt(j, r))}</span></div>`
    : `<div class="radio"><label><input type="radio" name="mode" value="pct" ${byPct ? 'checked' : ''}><span class="r-in">In percentuale</span></label>
        <label><input type="radio" name="mode" value="eur" ${byPct ? '' : 'checked'}><span class="r-in">In euro</span></label></div>
      <div class="row"><label class="r-pct">Percentuale del lavoro (%)<input name="pct" inputmode="decimal" placeholder="30" value="${byPct ? numIn(num(r.pct)) : ''}"></label>
        <label class="r-eur">Importo (€)<input name="eur" inputmode="decimal" placeholder="0,00" value="${byPct ? '' : numIn(num(r.eur))}"></label></div>
      <div class="totbox"><span>Importo della rata</span><span id="rAmt">${eur(rateAmt(j, r))}</span></div>
      <p class="muted small" style="margin:-6px 0 12px">Importo del lavoro: ${eur(j.amount)} (IVA compresa, se c'è).</p>`}
    <label>Prevista il<input type="date" name="due" value="${esc(r.due || '')}"></label>
    <label class="check"><input type="checkbox" name="paid" ${r.paid ? 'checked' : ''}> Incassata</label><div style="height:12px"></div>
    <div class="row"><label>Data incasso<input type="date" name="paidDate" value="${esc(r.paidDate || '')}"></label>
      <label>Pagamento<select name="payMethod">${opt('', r.payMethod || '', '—')}${['Contanti', 'Bonifico', 'POS / Carta', 'Assegno', 'Altro'].map(x => opt(x, r.payMethod)).join('')}</select></label></div>
    ${rateInvOk(r) ? `<button type="button" class="btn full green" data-rinv>${invLbl()}</button>` : ''}`;
  return openSheet(rateName(j, r), body, {
    isNew: false, noDelete: isSaldo,
    apply: v => {
      if (!isSaldo) {
        if (v.mode === 'pct') { r.pct = num(v.pct); r.eur = 0; } else { r.pct = null; r.eur = Math.abs(num(v.eur)); }
      }
      Object.assign(r, { due: v.due, paid: !!v.paid, paidDate: v.paid ? (v.paidDate || today()) : '', payMethod: v.payMethod });
      rateSyncPaid(j);
    },
    empty: () => false, add: () => {},
    remove: () => { j.rate = j.rate.filter(x => x !== r); rateSyncPaid(j); },
    delTitle: `Togliere ${rateName(j, r)}?`, delMsg: () => 'La rata viene tolta dal piano dei pagamenti. Il suo importo passa al saldo.' + (r.invId && getInv(r.invId) ? ' La sua fattura resta.' : ''),
    after: async () => {
      if (wantInv) return rateInvoice(j, r);
      if (r.paid && !wasPaid) {
        toast(`${rateName(j, r)} incassata: ${eur(rateAmt(j, r))}`);
        if (!(r.invId && getInv(r.invId)) && can('fatture', 2) && await askConfirm(isSaldo ? 'Vuoi fare la fattura di saldo?' : "Vuoi fare la fattura d'acconto?",
          isSaldo ? 'Fattura per la parte che resta, con il riferimento alle fatture d\'acconto già fatte.' : `Un acconto incassato va fatturato: l'app prepara la fattura di ${eur(rateAmt(j, r))} con i dati del cliente.`,
          'Sì, prepara la fattura', 'Non ora', true)) rateInvoice(j, r);
      }
    },
    init: f => {
      const upd = () => setTimeout(() => {
        const el = $('#rAmt'); if (el) el.textContent = eur(rateAmt(j, r));
        if (!isSaldo) { const p = f.querySelector('[name=mode]:checked').value === 'pct'; f.querySelector('.r-pct').hidden = !p; f.querySelector('.r-eur').hidden = p; }
      }, 0);
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
      f.paid.addEventListener('change', () => { if (f.paid.checked && !f.paidDate.value) f.paidDate.value = today(); });
      if (f.querySelector('[data-rinv]')) f.querySelector('[data-rinv]').addEventListener('click', () => { wantInv = true; f.closest('.sheet').querySelector('[data-x]').click(); });
    }
  });
}
/** Fattura della rata: aprirla serve "Fatture: guardare", prepararla "Fatture: crea" (chi segna gli incassi non per forza fa le fatture) */
const rateInvOk = r => r.invId && getInv(r.invId) ? can('fatture') : can('fatture', 2);
/** Apre la fattura della rata, o la prepara */
function rateInvoice(j, r) {
  const ex = r.invId && getInv(r.invId);
  if (!rateInvOk(r)) { toast('Non hai il permesso per le fatture'); return; }
  if (ex) { A.openInv(ex.id); return; }
  const f = invFromRate(j, r); db.fatture.push(f); r.invId = f.id; save();
  go({ invId: f.id }); invForm(f);
}
/** Fattura della rata: d'acconto (TD02) per acconto e SAL, normale (TD01) per il saldo */
function invFromRate(j, r) {
  const q = j.quoteId && typeof getQuote === 'function' && getQuote(j.quoteId);
  const lb = jobBolle(j).pop(); // dati del cliente presi anche dall'ultima bolla
  const client = j.client || (lb && lb.client) || '';
  const ad = parseAddress(j.address || (lb && lb.address) || ''), nm = splitName(client), isAz = nm.azienda;
  let iv = defaultIva(); if (q && q.iva) iv = { forf: 'N2.2', occ: 'N1', '0': 'N1' }[q.iva] || q.iva;
  const gross = rateAmt(j, r), price = r2(gross / (1 + ivaRateOf(iv) / 100));
  const work = j.title || 'lavori', refQ = q ? ` come da preventivo n. ${q.number}` : '', name = rateName(j, r);
  let desc, causale, refs = [];
  if (r.kind === 'saldo') {
    const prev = j.rate.filter(x => x !== r && x.invId && getInv(x.invId) && getInv(x.invId).num && getInv(x.invId).tipoDoc === 'TD02').map(x => getInv(x.invId));
    refs = prev.map(f => ({ num: invLabel(f), date: f.date }));
    desc = `Saldo ${work}${refQ}` + (prev.length ? ` (totale lavori ${eur(num(j.amount))}, dedotti gli acconti già fatturati ${eur(sum(prev.map(f => invTotals(f).tot)))})` : '');
    causale = `Saldo lavori${prev.length ? ', dedotti gli acconti: ' + prev.map(f => `fatt. n. ${invLabel(f)} del ${fmtD(f.date)}`).join(', ') : ''}`;
  } else {
    const pc = r.pct != null && r.pct !== '' ? ` pari al ${numIn(num(r.pct))}%` : '';
    desc = r.kind === 'acconto' ? `Acconto${pc} su ${work}${refQ}` : `Stato avanzamento lavori (${name})${pc} su ${work}${refQ}`;
    causale = `${r.kind === 'acconto' ? 'Acconto' : name} su ${work}`;
  }
  const payMap = { 'Contanti': 'MP01', 'Bonifico': 'MP05', 'POS / Carta': 'MP08', 'Assegno': 'MP02' };
  const f = newInvoice({
    tipoDoc: r.kind === 'saldo' ? 'TD01' : 'TD02', jobId: j.id, rateId: r.id, refs,
    clTipo: isAz ? 'azienda' : 'privato', clNome: isAz ? '' : nm.nome, clCognome: isAz ? '' : nm.cognome, clRagione: isAz ? client : '', nameCheck: !!client,
    clVia: ad.via, clCivico: ad.civico, clCap: ad.cap, clComune: ad.comune, clProv: ad.prov, clPec: '',
    lines: [{ desc, qty: 1, unit: '', price, iva: iv }], pay: payMap[r.payMethod] || '', causale
  });
  // la bolla del periodo (SAL o fine) va nel pacchetto della fattura come rapportino
  const b = r.kind !== 'acconto' && jobBolle(j).filter(x => !db.fatture.some(y => y.bollaId === x.id)).pop();
  if (b) f.bollaId = b.id;
  const prev = db.fatture.filter(x => (invClientName(x) || '').toLowerCase() === client.trim().toLowerCase()).pop();
  if (prev) { ['clTipo', 'clNome', 'clCognome', 'clRagione', 'clCf', 'clPiva', 'clVia', 'clCivico', 'clCap', 'clComune', 'clProv', 'clSdi', 'clPec'].forEach(k => { if (prev[k]) f[k] = prev[k]; }); f.nameCheck = false; }
  // con alcune cifre lo scorporo dell'IVA non torna al centesimo: l'arrotondamento fa coincidere il totale con l'importo della rata
  const t0 = invTotals(f), diff = r2(gross - t0.tot);
  if (diff && Math.abs(diff) <= 0.02) { f.arr = diff; f.arrBase = t0.tot; }
  if (invTotals(f).exempt > 77.47) f.bollo = true;
  logInv(f, `${invKind(f)} per ${name.toLowerCase()} del lavoro "${work}"`);
  return f;
}
/** Rate non incassate con data prevista (per l'agenda) e quelle scadute (per la contabilità) */
function ratesDue() {
  const out = [];
  db.jobs.forEach(j => { if (j.status !== 'annullato' && hasRate(j)) j.rate.forEach(r => { if (!r.paid && r.due && rateAmt(j, r) > 0) out.push({ j, r, amt: rateAmt(j, r) }); }); });
  return out.sort((a, b) => a.r.due.localeCompare(b.r.due));
}
const ratesLate = () => ratesDue().filter(x => x.r.due <= today());
function rateDueItem(x, showDate) {
  return `<button class="item" data-a="openJob" data-id="${x.j.id}">
    <div class="time">${showDate ? `<div class="small">${esc(fmtDate(x.r.due, { day: 'numeric', month: 'short' }))}</div>` : ''}💶</div>
    <div class="main"><div class="t">Da incassare: ${rateName(x.j, x.r)}</div><div class="s">${esc(x.j.title || 'Lavoro')}${x.j.client ? ' · ' + esc(x.j.client) : ''}</div></div>
    <div class="r num out">${eur(x.amt)}</div></button>`;
}

Object.assign(A, {
  hrsFix: id => { const j = getJob(id); if (j) hrsForm(j); },
  dayEdit: v => { const [id, s] = v.split(':'); const j = getJob(id); if (j) dayForm(j, s); },
  dayAdd: id => { const j = getJob(id); if (j) dayAddForm(j); },
  rateStart: id => {
    const j = getJob(id); if (!j || hasRate(j)) return;
    j.rate = [{ id: uid(), kind: 'acconto', pct: 30, eur: 0, due: today(), paid: false },
      { id: uid(), kind: 'saldo', pct: null, eur: 0, due: j.end || j.date, paid: false }];
    j.paid = false; j.paidDate = ''; save(); render();
    rateForm(j, j.rate[0]);
  },
  rateAddSal: id => {
    const j = getJob(id); if (!j || !hasRate(j)) return;
    const r = { id: uid(), kind: 'sal', pct: 30, eur: 0, due: '', paid: false };
    j.rate.splice(j.rate.length - 1, 0, r); rateSyncPaid(j); save(); render(); rateForm(j, r);
  },
  rateEdit: v => { const [id, rid] = v.split(':'); const j = getJob(id), r = j && (j.rate || []).find(x => x.id === rid); if (r) rateForm(j, r); }
});
if (typeof dbReady !== 'undefined' && dbReady) render();
