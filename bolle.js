/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* =====================================================================
   BOLLE DI LAVORO DIGITALI (rapporto d'intervento)
   - si creano dal "+" (Agenda / Lavori), dal blocco Bolle di Inizio o dalla scheda di un lavoro
   - firma del cliente e del tecnico fatta col dito
   - PDF da inviare al cliente o scaricare
   - collegate al lavoro: il numero della bolla finisce nel lavoro
   ===================================================================== */
const B_TIPI = ['Riparazione', 'Manutenzione', 'Installazione', 'Sostituzione', 'Pronto intervento', 'Sopralluogo', 'Altro'];
const B_ESITI = ['Lavoro completato', 'Da completare', 'Serve un nuovo intervento', 'Da preventivare'];
const B_UNITS = ['pz', 'm', 'kg', 'l', 'conf', 'rotolo', 'set'];
const getBolla = id => db.bolle.find(b => b.id === id);
const jobBolla = j => db.bolle.find(b => b.jobId === j.id);
/** Bolle di un cantiere (una per SAL o per la fine), in ordine di data */
const jobBolle = j => db.bolle.filter(b => b.jobId === j.id).sort((a, c) => (a.date || '').localeCompare(c.date || '') || (a.created || 0) - (c.created || 0));
/** Bolla di un periodo di cantiere: giornate dal ... al ... */
const bollaJobMulti = b => { const j = b.from && b.jobId && getJob(b.jobId); return j && isMulti(j) ? j : null; };
const bollaDays = b => { const j = bollaJobMulti(b); return j ? jobDays(j).filter(s => s >= b.from && s <= b.date) : []; };
function nextBollaNumber() {
  const y = new Date().getFullYear();
  const n = db.bolle.map(b => String(b.number || '')).filter(s => s.startsWith(y + '/')).map(s => parseInt(s.split('/')[1], 10) || 0);
  return `${y}/${(n.length ? Math.max(...n) : 0) + 1}`;
}
/** Durata in minuti tra ora di inizio e di fine (anche a cavallo della mezzanotte) */
function bollaMin(b) {
  const jm = b.from && b.jobId && typeof getJob === 'function' && bollaJobMulti(b);
  if (jm) return sum(bollaDays(b).map(s => dayMin(jm, s)));
  if (!b.start || !b.end) return 0;
  const [h1, m1] = b.start.split(':').map(Number), [h2, m2] = b.end.split(':').map(Number);
  let d = (h2 * 60 + m2) - (h1 * 60 + m1); if (d < 0) d += 1440;
  return d;
}
const addMin = (t, m) => { const [h, mi] = t.split(':').map(Number), x = (h * 60 + mi + m) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };

/* ---------- Elenco ---------- */
function bollaItem(b) {
  const signed = sigHas(b.sigClient);
  return `<button class="item" data-a="openBolla" data-id="${b.id}">
    <div class="time qnum">${esc(b.number || '—')}</div>
    <div class="main"><div class="t">${esc(b.client || 'Cliente')}${b.tipo ? ` <span class="muted">· ${esc(b.tipo)}</span>` : ''}</div>
      <div class="s">${esc(fmtDate(b.date, { day: 'numeric', month: 'short', year: 'numeric' }))} · ${signed ? '<span class="chip green">Firmata</span>' : '<span class="chip amber">Da firmare</span>'}${b.esito && b.esito !== 'Lavoro completato' ? ' <span class="chip">' + esc(b.esito) + '</span>' : ''}</div></div>
    ${b.showAmount && num(b.amount) && seePrices() ? `<div class="r num">${eur(b.amount)}</div>` : ''}</button>`;
}
/** Le bolle che questa persona può vedere */
const bolleSeen = () => can('vede') ? db.bolle.slice() : db.bolle.filter(b => b.jobId ? seeJob(getJob(b.jobId)) : b.by === me().id);
function bolleList() {
  const q = (S.bq || '').trim().toLowerCase();
  let list = bolleSeen();
  if (q) list = list.filter(b => [b.number, b.client, b.address, b.tipo, b.richiesta, b.eseguiti].join(' ').toLowerCase().includes(q));
  list.sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')) || (b.created || 0) - (a.created || 0));
  if (!list.length) return `<div class="list"><div class="empty">${db.bolle.length ? 'Nessuna bolla trovata.' : 'Nessuna bolla di lavoro ancora.<br>Tocca + per crearne una.'}</div></div>`;
  const total = list.length; list = list.slice(0, S.bShow || PAGE);
  return `<div class="list">${list.map(bollaItem).join('')}</div>` + moreBtn(total, list.length, 'moreBolle');
}
function viewBolle() {
  return `<input id="bq" class="search" type="search" placeholder="Cerca cliente, numero, indirizzo…" value="${esc(S.bq || '')}">
    <div id="list">${bolleList()}</div>`;
}

/* ---------- Pagina della bolla ---------- */
function viewBolla(b) {
  const job = b.jobId && getJob(b.jobId), mins = bollaMin(b);
  const lines = (b.lines || []).filter(l => (l.desc || '').trim());
  loadJsPdf().catch(() => {});
  const sig = (s, who, act) => `<div class="sigbox">${sigHas(s) ? `<img src="${sigSrc(s)}" alt="Firma ${who}">` : '<div class="sig-empty">Non firmata</div>'}
    <div class="small"><b>${who}</b>${s && s.name ? ' · ' + esc(s.name) : ''}${s && s.at ? '<br><span class="muted">' + esc(new Date(s.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span>' : ''}</div>
    ${s && s.ref ? '<div class="muted small">Firma predefinita</div>' : ''}
    <button class="btn ${sigHas(s) ? '' : 'solid'}" data-a="${act}" data-id="${b.id}">${sigHas(s) ? (act === 'signTech' ? 'Cambia firma' : 'Rifai la firma') : '✍️ Firma'}</button></div>`;
  return {
    title: 'Bolla di lavoro',
    html: `<div class="card jh">
      <div class="muted small">Bolla n. ${esc(b.number || '—')} · ${esc(fmtDateLong(b.date))}</div>
      <h2 style="margin-top:4px">${esc(b.client || 'Cliente')}</h2>
      ${b.address ? `<div class="muted small">${esc(b.address)}</div>` : ''}
      ${bollaDup(b) ? `<div class="hint" style="background:var(--red-soft);margin-top:10px"><b style="color:var(--red)">Numero doppio:</b> esiste già un'altra bolla n. ${esc(b.number)}. Cambia il numero in "Modifica".</div>` : ''}
      <div style="margin-top:6px">${sigHas(b.sigClient) ? '<span class="chip green">Firmata dal cliente</span>' : '<span class="chip amber">Da firmare</span>'} ${b.pay ? '<span class="chip green">Pagato · ' + esc(b.pay) + '</span>' : '<span class="chip red">Non pagato</span>'} ${b.tipo ? '<span class="chip blue">' + esc(b.tipo) + '</span>' : ''}</div>
      <div class="actions">
        <button class="btn solid" data-a="shareBolla" data-id="${b.id}">${ICON.share} Invia al cliente</button>
        <button class="btn" data-a="downloadBolla" data-id="${b.id}">${ICON.download} Scarica PDF</button>
        <button class="btn" data-a="editBolla" data-id="${b.id}">${ICON.edit} Modifica</button>
        ${typeof dicoBollaBtn === 'function' ? dicoBollaBtn(b) : ''}
        ${typeof bollaInv === 'function' && can('fatture', 2) ? `<button class="btn green" data-a="invFromBolla" data-id="${b.id}">🧾 ${bollaInv(b) ? 'Fattura ' + esc(bollaInv(b).num ? 'n. ' + invLabel(bollaInv(b)) : '(bozza)') : 'Crea fattura'}</button>` : ''}
      </div>
      ${job ? `<button class="btn full" data-a="openJob" data-id="${job.id}">Apri il lavoro collegato →</button>`
        : `<button class="btn green full" data-a="jobFromBolla" data-id="${b.id}">${ICON.calendar} Crea il lavoro in agenda con questi dati</button>`}
    </div>
    <div class="card"><h3>Intervento</h3>
      <div class="kv"><span>Data</span><span>${esc(fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))}</span></div>
      ${bollaJobMulti(b) ? `<div class="kv"><span>Periodo</span><span>${esc(fmtD(b.from))} – ${esc(fmtD(b.date))}</span></div>
        <div class="kv"><span>Giornate</span><span>${bollaDays(b).length}</span></div>` : `<div class="kv"><span>Orario</span><span>${b.start ? esc(b.start) + (b.end ? ' – ' + esc(b.end) : '') : '—'}</span></div>`}
      <div class="kv"><span>${bollaJobMulti(b) ? 'Ore totali' : 'Durata'}</span><span>${mins ? fmtMin(mins) : '—'}</span></div>
      <div class="kv"><span>Tecnico</span><span>${esc(b.tech || '—')}</span></div>
      <div class="kv"><span>Esito</span><span>${esc(b.esito || '—')}</span></div>
      ${b.showAmount && seePrices() ? `<div class="kv"><span>Importo</span><span>${eur(b.amount)}${b.pay ? ' · ' + esc(b.pay) : ''}</span></div>` : ''}
    </div>
    ${b.richiesta ? `<div class="card"><h3>Richiesta del cliente</h3><div style="white-space:pre-wrap">${esc(b.richiesta)}</div></div>` : ''}
    ${b.eseguiti ? `<div class="card"><h3>Lavori eseguiti</h3><div style="white-space:pre-wrap">${esc(b.eseguiti)}</div></div>` : ''}
    <div class="sec">Materiali utilizzati</div>
    <div class="list">${lines.map(l => `<div class="item"><div class="main"><div class="t" style="white-space:normal">${esc(l.desc)}</div></div><div class="r num">${numIn(num(l.qty)) || 1} ${esc(l.unit || 'pz')}</div></div>`).join('') || '<div class="empty">Nessun materiale.</div>'}</div>
    ${b.notes ? `<div class="card"><h3>Note</h3><div style="white-space:pre-wrap">${esc(b.notes)}</div></div>` : ''}
    ${typeof photoSection === 'function' ? photoSection('bolla', b.id) : ''}
    <div class="sec">Firme</div>
    <div class="sigs">${sig(b.sigTech, 'Tecnico', 'signTech')}${sig(b.sigClient, 'Cliente', 'signClient')}</div>
    <button class="btn danger full" data-a="delBolla" data-id="${b.id}">Elimina bolla</button>`
  };
}

/* ---------- Firma col dito ---------- */
function sigPad(title, askName, defName) {
  return new Promise(resolve => {
    const el = document.createElement('div'); el.className = 'sig-wrap';
    el.innerHTML = `<div class="sig"><div class="sig-h"><strong>${esc(title)}</strong></div>
      ${askName ? `<input class="sig-name" placeholder="Nome e cognome di chi firma" value="${esc(defName || '')}">` : ''}
      <div class="sig-area"><canvas></canvas><div class="sig-line"></div><div class="sig-hint">Firma qui con il dito</div></div>
      <div class="sig-b"><button type="button" class="btn" data-c>Cancella</button><button type="button" class="btn" data-x>Annulla</button><button type="button" class="btn solid" data-ok>Conferma</button></div></div>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), hint = el.querySelector('.sig-hint');
    const ctx = cv.getContext('2d'); let box = null, drawing = false, last = null, dirty = false, strokes = [];
    // girando il telefono la zona della firma cambia misura: si rifà la tela e si ridisegnano i tratti in scala
    // (prima la tela restava della misura iniziale e il tratto finiva lontano dal dito)
    const fit = () => {
      const nb = cv.getBoundingClientRect(); if (!nb.width || !nb.height) return;
      if (box && Math.abs(nb.width - box.width) < 1 && Math.abs(nb.height - box.height) < 1) return;
      const k = box ? nb.width / box.width : 1; box = nb; const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111'; ctx.fillStyle = '#111';
      strokes = strokes.map(st => st.map(p => [p[0] * k, p[1] * k])); if (last) last = [last[0] * k, last[1] * k];
      strokes.forEach(st => { ctx.beginPath(); ctx.arc(st[0][0], st[0][1], 1.3, 0, 7); ctx.fill(); if (st.length > 1) { ctx.beginPath(); ctx.moveTo(st[0][0], st[0][1]); st.slice(1).forEach(p => ctx.lineTo(p[0], p[1])); ctx.stroke(); } });
    };
    fit(); const onResize = () => setTimeout(fit, 80);
    window.addEventListener('resize', onResize); window.addEventListener('orientationchange', onResize);
    const close = () => { window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize); el.remove(); };
    const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); fit(); drawing = true; last = pt(e); strokes.push([last]); try { cv.setPointerCapture(e.pointerId); } catch (x) {} ctx.beginPath(); ctx.arc(last[0], last[1], 1.3, 0, 7); ctx.fill(); dirty = true; hint.hidden = true; });
    cv.addEventListener('pointermove', e => { if (!drawing) return; e.preventDefault(); const p = pt(e); if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5) return; ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p; strokes[strokes.length - 1].push(p); });
    const end = () => { drawing = false; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', end);
    el.querySelector('[data-c]').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; strokes = []; hint.hidden = false; };
    el.querySelector('[data-x]').onclick = () => { close(); resolve(null); };
    el.querySelector('[data-ok]').onclick = () => {
      if (!dirty) { toast('La firma è vuota'); return; }
      // si salvano i tratti (coordinate), non la foto: pochissimo spazio e qualità sempre nitida
      const k = 600 / box.width, W = 600, H = Math.round(box.height * k), lw = Math.round(2.6 * k * 10) / 10;
      const v = `${W},${H},${lw}|` + strokes.map(st => st.map(p => Math.round(p[0] * k) + ',' + Math.round(p[1] * k)).join(' ')).join(';');
      const name = askName ? el.querySelector('.sig-name').value.trim() : '';
      close(); resolve({ v, name, at: Date.now() });
    };
  });
}

/* Firme: disegno dai tratti salvati. Le firme dei tecnici possono essere predefinite (Intestazione documenti). */
const sigCache = new Map();
function sigToImg(v, jpeg) {
  const key = (jpeg ? 'j' : 'p') + v;
  if (sigCache.has(key)) return sigCache.get(key);
  const [head, body] = v.split('|'), [W, H, lw] = head.split(',').map(Number);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#111'; x.fillStyle = '#111'; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round';
  (body || '').split(';').filter(Boolean).forEach(st => {
    const pts = st.split(' ').map(q => q.split(',').map(Number));
    if (pts.length === 1) { x.beginPath(); x.arc(pts[0][0], pts[0][1], lw / 2, 0, 7); x.fill(); return; }
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(q => x.lineTo(q[0], q[1])); x.stroke();
  });
  const url = jpeg ? c.toDataURL('image/jpeg', 0.85) : c.toDataURL('image/png'); sigCache.set(key, url); return url;
}
const techSigs = () => biz().techSigs || [];
/** Immagine di una firma: tratti, firma predefinita di un tecnico, oppure vecchia foto */
function sigSrc(s, jpeg) {
  if (!s) return '';
  if (s.ref) { const t = techSigs().find(x => x.id === s.ref); return t ? sigToImg(t.v, jpeg) : ''; }
  if (s.v) return sigToImg(s.v, jpeg);
  return s.img || '';
}
const sigHas = s => !!sigSrc(s);
const bollaDup = b => db.bolle.find(x => x !== b && x.number && x.number === b.number);
/** Scelta della firma del tecnico: una di quelle salvate oppure a mano */
function chooseTechSig(b) {
  return new Promise(resolve => {
    const list = techSigs();
    const el = document.createElement('div'); el.className = 'ask-wrap';
    el.innerHTML = `<div class="ask"><h2>Firma del tecnico</h2><p>Scegli una firma salvata o firma a mano.</p>
      ${list.map(t => `<button class="btn full techsig" data-t="${t.id}"><img src="${sigToImg(t.v)}" alt=""><span>${esc(t.name)}</span></button>`).join('')}
      <button class="btn solid full" data-hand>✍️ Firma a mano</button><button class="btn full" data-no style="background:var(--line);color:var(--text)">Annulla</button></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const t = e.target.closest('[data-t]'), h = e.target.closest('[data-hand]'), n = e.target.closest('[data-no]');
      if (t) { el.remove(); const ts = list.find(x => x.id === t.dataset.t); resolve({ ref: ts.id, name: ts.name, at: Date.now() }); }
      else if (h) { el.remove(); resolve('hand'); }
      else if (n || e.target === el) { el.remove(); resolve(null); }
    });
  });
}

/* ---------- Modulo ---------- */
function bLineRow(l, i) {
  return `<div class="qline" data-i="${i}">
    <div class="qline-h"><b>Materiale ${i + 1}</b><button type="button" class="link small qdel" data-brm="${i}">Togli</button></div>
    <input name="bd_${i}" list="dlBM" placeholder="${ex('mat')}" value="${esc(l.desc)}" style="margin-top:0">
    <div class="row" style="margin-top:8px">
      <label style="margin:0">Q.tà<input name="bq_${i}" inputmode="decimal" value="${numIn(num(l.qty)) || ''}" placeholder="1"></label>
      <label style="margin:0">Unità<select name="bu_${i}">${tradeUnits(B_UNITS, l.unit).map(u => opt(u, l.unit || 'pz')).join('')}</select></label></div></div>`;
}
/** Dati di un lavoro da copiare nella bolla */
function fillFromJob(f, j, b) {
  if (!j) return;
  f.client.value = j.client || f.client.value; f.phone.value = j.phone || f.phone.value; f.address.value = j.address || f.address.value;
  if (isMulti(j)) { // cantiere: periodo dalla bolla precedente (o dall'inizio) a oggi
    const prev = jobBolle(j).filter(x => x !== b).pop(), t = today();
    let from = j.date; if (prev && prev.date >= j.date) { const d = parseISO(prev.date); d.setDate(d.getDate() + 1); from = iso(d); }
    f.from.value = from; f.date.value = t < from ? from : t > j.end ? j.end : t;
    f.esito.value = f.date.value >= j.end ? 'Lavoro completato' : 'Da completare';
  } else if (j.date) f.date.value = j.date;
  if (j.time && !isMulti(j)) { f.start.value = j.time; if (jobSpan(j)) f.end.value = addMin(j.time, Math.round(jobSpan(j))); }
  if (!f.richiesta.value) f.richiesta.value = j.title || '';
  if (num(j.amount)) { f.amount.value = numIn(num(j.amount)); }
  if (j.paid && j.payMethod) f.pay.value = j.payMethod;
  const mats = jobMaterials(j.id);
  if (mats.length && !(b.lines || []).some(l => l.desc)) {
    b.lines = mats.map(m => ({ desc: m.name + (m.brand ? ' ' + m.brand : ''), qty: num(m.qty) || 1, unit: m.unit || 'pz' }));
    f.querySelector('#bLines').innerHTML = b.lines.map(bLineRow).join('');
  }
}
function bollaForm(b, jobId) {
  const isNew = !b, B = biz();
  const T0 = (B.techSigs || [])[0]; // prima firma predefinita: usata in automatico
  b = b || { id: uid(), created: Date.now(), number: nextBollaNumber(), date: today(), start: '', end: '', tech: T0 ? T0.name : (B.name || ''), tipo: 'Riparazione',
    esito: 'Lavoro completato', lines: [], showAmount: false, amount: 0, pay: '', jobId: jobId || '', by: me().id, sigTech: T0 ? { ref: T0.id, name: T0.name, at: Date.now() } : null };
  if (!b.lines) b.lines = [];
  const techs = techList();
  const jobs = myJobs().filter(x => x.status !== 'annullato').sort((a, c) => Math.abs(parseISO(a.date) - Date.now()) - Math.abs(parseISO(c.date) - Date.now())).slice(0, 60);
  if (b.jobId && !jobs.find(x => x.id === b.jobId) && getJob(b.jobId)) jobs.unshift(getJob(b.jobId));
  const body = `
    <label>Lavoro collegato<select name="jobId">${opt('', b.jobId || '', '— Nessuno —')}${jobs.map(x => { const other = !isMulti(x) && db.bolle.find(o => o !== b && o.jobId === x.id); return `<option value="${x.id}" ${x.id === b.jobId ? 'selected' : ''} ${other ? 'disabled' : ''}>${esc(`${fmtDate(x.date, { day: 'numeric', month: 'short' })}${x.time ? ' ' + x.time : ''} · ${x.title || 'Lavoro'}${x.client ? ' · ' + x.client : ''}${other ? ' (ha già la bolla n. ' + other.number + ')' : ''}`)}</option>`; }).join('')}</select></label>
    <div class="row"><label>Numero<input name="number" value="${esc(b.number)}"><span class="small out" id="bDupW"></span></label>
      <label class="b-per">Periodo dal<input type="date" name="from" value="${esc(b.from || '')}"></label>
      <label><span class="b-dl">${b.from ? 'al' : 'Data'}</span><input type="date" name="date" value="${esc(b.date)}"></label></div>
    <p class="muted small b-per" style="margin:-6px 0 12px">Cantiere: la bolla riassume le giornate e le ore di questo periodo.</p>
    <div class="row"><label>Ora inizio<input type="time" name="start" value="${esc(b.start)}"></label>
      <label>Ora fine<input type="time" name="end" value="${esc(b.end)}"></label></div>
    <div class="totbox"><span>Durata</span><span id="bDur">${bollaMin(b) ? fmtMin(bollaMin(b)) : '—'}</span></div>
    ${techs.length > 1 ? `<label>Tecnico<select data-pick="bTechs"></select></label><div class="chips pick" id="bTechs">${techs.map((n, i) => `<label class="chipbox"><input type="checkbox" data-tech="${i}"><span>${esc(n)}</span></label>`).join('')}</div>` : ''}
    <label id="bTechTxt">${techs.length > 1 ? 'Nome sulla bolla' : 'Tecnico'}<input name="tech" list="dlTech" placeholder="Nome di chi ha eseguito il lavoro" value="${esc(b.tech)}"></label>${datalist('dlTech', techs)}
    <p class="muted small" id="bTechSig" style="margin:-6px 0 12px"></p>
    <label class="ac-wrap">Cliente<input name="client" placeholder="Nome e cognome / ditta" value="${esc(b.client)}"></label>
    <div class="row"><label>Telefono<input name="phone" type="tel" value="${esc(b.phone)}"></label>
      <label>Email<input name="email" type="email" inputmode="email" value="${esc(b.email)}"></label></div>
    <label>Indirizzo dell'intervento<input name="address" placeholder="Via, numero, città" value="${esc(b.address)}"></label>
    <label>Tipo di intervento<select name="tipo">${tradeTipi(b.tipo).map(t => opt(t, b.tipo)).join('')}</select></label>
    <label>Richiesta del cliente / guasto segnalato<textarea name="richiesta" placeholder="${ex('req')}">${esc(b.richiesta)}</textarea></label>
    <label>Lavori eseguiti<textarea name="eseguiti" placeholder="${ex('done')}">${esc(b.eseguiti)}</textarea></label>
    <div class="sec" style="margin:18px 0 8px">Materiali utilizzati</div>
    ${datalist('dlBM', db.materials.map(m => m.name + (m.brand ? ' ' + m.brand : '')))}
    <div id="bLines">${b.lines.map(bLineRow).join('')}</div>
    <div class="quick" style="grid-template-columns:1fr 1fr;margin:0 0 14px">
      <button type="button" class="btn" data-badd>+ Materiale</button>
      <button type="button" class="btn" data-bjob>Prendi dal lavoro</button></div>
    <label>Esito<select name="esito">${B_ESITI.map(t => opt(t, b.esito)).join('')}</select></label>
    <label>Note / osservazioni<textarea name="notes" placeholder="${ex('note')}">${esc(b.notes)}</textarea></label>
    <div${seePrices() ? '' : ' hidden'}><label class="check"><input type="checkbox" name="showAmount" ${b.showAmount ? 'checked' : ''}> Mostra l'importo sulla bolla</label><div style="height:12px"></div>
    <div class="row"><label>Importo (€)<input name="amount" inputmode="decimal" placeholder="0,00" value="${numIn(b.amount)}"></label>
      <label>Pagamento<select name="pay">${opt('', b.pay || '', 'Non ancora pagato')}${['Contanti', 'Bonifico', 'POS / Carta', 'Assegno', 'Altro'].map(x => opt(x, b.pay)).join('')}</select></label></div></div>
    <p class="muted small">Le firme si fanno dalla pagina della bolla, dopo aver toccato "Fine".</p>`;
  return openSheet(isNew ? 'Nuova bolla di lavoro' : 'Modifica bolla', body, {
    isNew,
    apply: d => {
      const n = document.querySelectorAll('#bLines .qline').length, lines = [];
      for (let i = 0; i < n; i++) lines.push({ desc: (d['bd_' + i] || '').trim(), qty: Math.abs(num(d['bq_' + i])) || 1, unit: d['bu_' + i] || 'pz' });
      Object.assign(b, {
        jobId: d.jobId, number: d.number.trim(), date: d.date || b.date || today(), from: getJob(d.jobId) && isMulti(getJob(d.jobId)) ? (d.from || '') : '', start: d.start, end: d.end, tech: techSplit(d.tech).join(', '),
        client: d.client.trim(), phone: d.phone.trim(), email: d.email.trim(), address: d.address.trim(), tipo: d.tipo,
        richiesta: d.richiesta.trim(), eseguiti: d.eseguiti.trim(), lines, esito: d.esito, notes: d.notes.trim(),
        showAmount: !!d.showAmount, amount: Math.abs(num(d.amount)), pay: d.pay
      });
    },
    empty: () => !(b.client || b.richiesta || b.eseguiti || b.address || b.lines.some(l => l.desc)),
    add: () => db.bolle.push(b),
    remove: () => { db.bolle = db.bolle.filter(x => x !== b); if (S.bollaId === b.id) S.bollaId = null; },
    after: () => {
      const j = b.jobId && getJob(b.jobId);
      if (j) { // il lavoro collegato prende numero della bolla, tempo e stato
        j.bolla = b.number;
        if (!isMulti(j) && !jobMinutes(j) && bollaMin(b)) j.minutes = bollaMin(b);
        if (b.esito === 'Lavoro completato' && j.status === 'programmato') j.status = 'completato';
        save();
      }
      if (isNew) go({ bollaId: b.id }, true);
      if (isNew && !j) setTimeout(() => offerJobFromBolla(b), 300);
    },
    delTitle: 'Eliminare questa bolla?',
    delMsg: () => `Bolla n. ${b.number}${b.client ? ' di ' + b.client : ''}, con le firme. ${TRASH_MSG}`,
    init: f => {
      clientPicker(f, b);
      // numero doppio: avviso subito sotto il campo
      const dupW = () => { const d = db.bolle.find(x => x !== b && x.number === f.number.value.trim()); f.querySelector('#bDupW').textContent = d ? 'Numero già usato da un\'altra bolla' : ''; };
      f.number.addEventListener('input', dupW); dupW();
      // tecnico: se ha una firma predefinita la usa da sola
      const techInfo = () => { const s = b.sigTech; f.querySelector('#bTechSig').textContent = s && !s.ref && s.name && !techSplit(f.tech.value).some(n => techSplit(s.name).some(x => techSame(x, n))) ? 'Attenzione: la firma già fatta è di ' + s.name + '. Se serve rifalla dalla pagina della bolla.' : s && s.ref ? '✓ Firma predefinita di ' + s.name + ' inserita' : techSigs().length ? 'Firma del tecnico: dalla pagina della bolla' : ''; };
      const techSig = () => {
        const L = techSplit(f.tech.value), t = techSigs().find(x => techSame(x.name, f.tech.value)) || L.map(n => techSigs().find(x => techSame(x.name, n))).find(Boolean);
        if (b.sigTech && !b.sigTech.ref) { techInfo(); return; } // firmata a mano: non si tocca
        b.sigTech = t ? { ref: t.id, name: t.name, at: Date.now() } : null;
        techInfo();
      };
      // i nomi da toccare e il campo scritto dicono sempre la stessa cosa
      const boxes = [...f.querySelectorAll('[data-tech]')];
      const techShow = () => { const L = techSplit(f.tech.value); boxes.forEach(x => { x.checked = L.some(n => techSame(n, techs[+x.dataset.tech])); }); const bx = f.querySelector('#bTechs'); if (bx && bx.pickDraw) bx.pickDraw();
        // il campo da scrivere si vede solo se c'è un nome che non è nel menu (o se lo si chiede)
        if (boxes.length) f.querySelector('#bTechTxt').hidden = !scrivi && L.every(n => techs.some(t => techSame(t, n))); };
      let scrivi = false;
      let proposto = isNew; // il nome messo dall'app: il primo tocco lo sostituisce, invece di aggiungersi
      const techSet = L => { f.tech.value = L.join(', '); techShow(); techSig(); };
      boxes.forEach(x => x.addEventListener('change', () => {
        const n = techs[+x.dataset.tech], L = proposto && x.checked ? [] : techSplit(f.tech.value).filter(y => !techSame(y, n));
        proposto = false; techSet(x.checked ? L.concat(n) : L);
      }));
      f.tech.addEventListener('input', () => { proposto = false; techShow(); });
      f.tech.addEventListener('change', techSig);
      // nuova bolla da un lavoro: i tecnici sono quelli assegnati (se c'è una firma automatica resta quella)
      const techJob = j => { if (!isNew || !(proposto || dalLavoro) || techSigs().length) return; const L = jobTechs(j); if (L.length) { techSet(L); proposto = false; dalLavoro = true; } };
      let dalLavoro = false; boxes.forEach(x => x.addEventListener('change', () => { dalLavoro = false; })); f.tech.addEventListener('input', () => { dalLavoro = false; });
      pickMenu(f, [['altro', 'Altro nome (da scrivere)…']], () => { scrivi = true; f.tech.value = proposto ? '' : f.tech.value ? f.tech.value + ', ' : ''; proposto = false; techShow(); techSig(); f.tech.focus(); });
      techShow(); techInfo();
      const box = f.querySelector('#bLines');
      const dur = () => setTimeout(() => { const el = $('#bDur'); if (el) { const m = bollaMin({ start: f.start.value, end: f.end.value }); el.textContent = m ? fmtMin(m) : '—'; } }, 0);
      f.start.addEventListener('change', dur); f.end.addEventListener('change', dur); f.start.addEventListener('input', dur); f.end.addEventListener('input', dur);
      const redraw = focus => { box.innerHTML = b.lines.map(bLineRow).join(''); f.dispatchEvent(new Event('change')); if (focus) { const x = box.querySelector('.qline:last-child input'); if (x) x.focus(); } };
      f.addEventListener('click', e => {
        if (e.target.closest('[data-badd]')) { b.lines.push({ desc: '', qty: 1, unit: 'pz' }); redraw(true); }
        const rm = e.target.closest('[data-brm]'); if (rm) { b.lines.splice(+rm.dataset.brm, 1); redraw(false); }
        if (e.target.closest('[data-bjob]')) {
          const j = getJob(f.jobId.value);
          if (!j) { toast('Scegli prima il lavoro collegato'); return; }
          const mats = jobMaterials(j.id); if (!mats.length) { toast('Il lavoro non ha materiali'); return; }
          b.lines = b.lines.filter(l => l.desc).concat(mats.map(m => ({ desc: m.name + (m.brand ? ' ' + m.brand : ''), qty: num(m.qty) || 1, unit: m.unit || 'pz' })));
          redraw(false); toast(`Aggiunti ${mats.length} materiali dal lavoro`);
        }
      });
      // scegliendo il lavoro, la bolla si compila con i suoi dati
      const per = () => { const j = getJob(f.jobId.value), m = !!(j && isMulti(j)); f.querySelectorAll('.b-per').forEach(x => x.hidden = !m); f.querySelector('.b-dl').textContent = m ? 'al' : 'Data'; };
      f.jobId.addEventListener('change', () => { const j = getJob(f.jobId.value); if (j) { fillFromJob(f, j, b); techJob(j); dur(); } per(); });
      per();
      if (isNew && jobId) { fillFromJob(f, getJob(jobId), b); techJob(getJob(jobId)); dur(); setTimeout(() => f.dispatchEvent(new Event('change')), 0); } // dati subito visibili, salvataggio appena pronto
    }
  });
}
/** Bolla fatta senza lavoro: propone di creare anche il lavoro in agenda */
function offerJobFromBolla(b) {
  if (document.querySelector('.ask-wrap') || !getBolla(b.id) || (b.jobId && getJob(b.jobId))) return;
  const el = document.createElement('div'); el.className = 'ask-wrap';
  el.innerHTML = `<div class="ask"><div class="ask-icon" style="background:var(--accent-soft);color:var(--accent)">📄</div><h2>Creare anche il lavoro?</h2>
    <p>Così l'intervento compare in agenda e nella contabilità (ore${b.showAmount || num(b.amount) ? ', importo' : ''}).</p>
    <button class="btn solid full" data-ok>${ICON.calendar} Crea il lavoro</button><button class="btn full" data-no>No, solo la bolla</button></div>`;
  document.body.appendChild(el);
  el.querySelector('[data-ok]').onclick = () => { el.remove(); A.jobFromBolla(b.id); };
  el.querySelector('[data-no]').onclick = () => el.remove();
}

/* ---------- PDF ---------- */
function bollaPdf(b, jspdf, photos = []) {
  const { jsPDF } = jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const B = biz(), M = 15, R = 195, BOTTOM = 277, ACC = [11, 99, 206];
  let y = M;
  const font = (st, sz, c) => { doc.setFont('helvetica', st); doc.setFontSize(sz); doc.setTextColor(...(Array.isArray(c) ? c : [c, c, c])); };
  const wrap = (s, w) => doc.splitTextToSize(pdfTx(s), w);
  const need = h => { if (y + h > BOTTOM) { doc.addPage(); y = M + 4; return true; } return false; };
  const section = (title, text) => {
    if (!text) return;
    need(14); font('bold', 9, ACC); doc.text(title.toUpperCase(), M, y); y += 1.5;
    doc.setDrawColor(220); doc.setLineWidth(0.3); doc.line(M, y, R, y); y += 5;
    font('normal', 10, 30); wrap(text, R - M).forEach(t => { need(5); doc.text(t, M, y); y += 4.8; }); y += 4;
  };
  // intestazione
  font('bold', 15, 20); const nl = wrap(B.name || 'Il tuo nome / ditta', 115); doc.text(nl, M, y + 6);
  let hy = y + 6 + nl.length * 6; font('normal', 9, 90);
  [B.address, [B.piva && 'P.IVA ' + B.piva, B.cf && 'C.F. ' + B.cf].filter(Boolean).join('  ·  '), [B.phone && 'Tel. ' + B.phone, B.email].filter(Boolean).join('  ·  ')]
    .filter(Boolean).forEach(l => wrap(l, 115).forEach(t => { doc.text(t, M, hy); hy += 4.3; }));
  font('bold', 17, ACC); doc.text('BOLLA DI LAVORO', R, y + 6, { align: 'right' });
  font('normal', 10, 50); doc.text(pdfTx('N. ' + (b.number || '')), R, y + 12, { align: 'right' }); doc.text('Data: ' + fmtD(b.date), R, y + 17, { align: 'right' });
  y = Math.max(hy, y + 20) + 3; doc.setDrawColor(...ACC); doc.setLineWidth(0.7); doc.line(M, y, R, y); y += 7;
  // cliente e intervento (due riquadri)
  const half = (R - M - 6) / 2, bx2 = M + half + 6;
  const cl = [[b.client, 'bold'], [b.address], [b.phone && 'Tel. ' + b.phone], [b.email]].filter(x => x[0]);
  const mins = bollaMin(b);
  const jm = bollaJobMulti(b), bd = jm ? bollaDays(b) : [];
  const iv = (jm ? [['Tipo', b.tipo], ['Periodo', fmtD(b.from) + ' – ' + fmtD(b.date)], ['Giornate', String(bd.length)], ['Ore', mins ? fmtMin(mins) : ''], ['Tecnico', b.tech]]
    : [['Tipo', b.tipo], ['Orario', b.start ? b.start + (b.end ? ' – ' + b.end : '') : ''], ['Durata', mins ? fmtMin(mins) : ''], ['Tecnico', b.tech]]).filter(x => x[1]);
  font('normal', 10, 25);
  const clL = cl.map(([t, st]) => [wrap(t, half - 8), st]), hC = 9 + clL.reduce((a, [l]) => a + l.length * 4.8, 0) + 2, hI = 9 + iv.length * 5.2 + 2, hB = Math.max(hC, hI, 22);
  doc.setFillColor(243, 245, 249); doc.roundedRect(M, y, half, hB, 2, 2, 'F'); doc.roundedRect(bx2, y, half, hB, 2, 2, 'F');
  font('bold', 7.5, 120); doc.text('CLIENTE', M + 4, y + 5); doc.text('INTERVENTO', bx2 + 4, y + 5);
  let cy = y + 10.5; clL.forEach(([l, st]) => { font(st || 'normal', 10, 25); l.forEach(t => { doc.text(t, M + 4, cy); cy += 4.8; }); });
  let iy = y + 10.5; iv.forEach(([k, v]) => { font('normal', 9, 110); doc.text(k, bx2 + 4, iy); font('bold', 10, 25); doc.text(pdfTx(v), bx2 + 24, iy); iy += 5.2; });
  y += hB + 8;
  section('Richiesta del cliente / guasto segnalato', b.richiesta);
  section('Lavori eseguiti', b.eseguiti);
  // cantiere: giornate del periodo
  if (bd.length) {
    need(20); font('bold', 9, ACC); doc.text('GIORNATE DI LAVORO', M, y); y += 2.5;
    const head = () => { doc.setFillColor(...ACC); doc.rect(M, y, R - M, 7, 'F'); font('bold', 8.5, 255); doc.text('GIORNO', M + 2, y + 4.8); doc.text('ORE', 75, y + 4.8, { align: 'right' }); doc.text('NOTE', 82, y + 4.8); y += 7; };
    head();
    bd.forEach((s, i) => {
      const n = ((jm.days || {})[s] || {}).note || '', m = dayMin(jm, s);
      font('normal', 9.5, 25); const nl = wrap(n, R - 84), h = Math.max(1, nl.length) * 4.4 + 3;
      if (need(h)) head();
      if (i % 2) { doc.setFillColor(248, 249, 252); doc.rect(M, y, R - M, h, 'F'); }
      font('normal', 9.5, 25); doc.text(pdfTx(fmtDate(s, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })), M + 2, y + 4.8);
      doc.text(m ? fmtMin(m) : '—', 75, y + 4.8, { align: 'right' }); if (n) doc.text(nl, 82, y + 4.8);
      y += h;
    });
    font('bold', 9.5, 25); doc.text(pdfTx('Totale ' + fmtMin(mins)), 75, y + 5, { align: 'right' }); y += 11;
  }
  // materiali
  const lines = (b.lines || []).filter(l => (l.desc || '').trim());
  if (lines.length) {
    need(20); font('bold', 9, ACC); doc.text('MATERIALI UTILIZZATI', M, y); y += 2.5;
    const head = () => { doc.setFillColor(...ACC); doc.rect(M, y, R - M, 7, 'F'); font('bold', 8.5, 255); doc.text('DESCRIZIONE', M + 2, y + 4.8); doc.text('Q.TÀ', 172, y + 4.8, { align: 'right' }); doc.text('U.M.', 176, y + 4.8); y += 7; };
    head();
    lines.forEach((l, i) => {
      font('normal', 10, 25); const dl = wrap(l.desc, 145), h = dl.length * 4.6 + 3;
      if (need(h)) head();
      if (i % 2) { doc.setFillColor(248, 249, 252); doc.rect(M, y, R - M, h, 'F'); }
      font('normal', 10, 25); doc.text(dl, M + 2, y + 4.8); doc.text(pdfTx(numIn(num(l.qty)) || '1'), 172, y + 4.8, { align: 'right' }); doc.text(pdfTx(l.unit || 'pz'), 176, y + 4.8);
      y += h;
    });
    y += 6;
  }
  section('Esito', b.esito);
  section('Note / osservazioni', b.notes);
  if (b.showAmount) section('Importo', `${pdfMoney(b.amount)}${b.pay ? '  ·  Pagamento: ' + b.pay : '  ·  Da pagare'}`);
  // firme
  need(50); y += 2;
  font('normal', 9, 70);
  wrap('Il cliente conferma che i lavori descritti sono stati eseguiti e che l\'impianto è stato riconsegnato in funzione.', R - M).forEach(t => { doc.text(t, M, y); y += 4.4; });
  y += 4;
  const sw = 80, sh = 28;
  [[M, 'Firma del tecnico', b.sigTech, b.tech], [R - sw, 'Firma del cliente', b.sigClient, b.sigClient && b.sigClient.name]].forEach(([x, label, s, who]) => {
    font('bold', 9, 60); doc.text(label, x, y);
    const src = sigSrc(s, true); // JPEG: PDF leggero
    if (src) { try { const p = doc.getImageProperties(src); let w = sw, h = w * p.height / p.width; if (h > sh) { h = sh; w = h * p.width / p.height; } doc.addImage(src, /^data:image\/png/.test(src) ? 'PNG' : 'JPEG', x, y + 2, w, h); } catch (e) {} }
    doc.setDrawColor(140); doc.setLineWidth(0.3); doc.line(x, y + sh + 3, x + sw, y + sh + 3);
    font('normal', 8.5, 90); doc.text(pdfTx([who, s && s.at ? new Date(s.at).toLocaleDateString('it-IT') : ''].filter(Boolean).join(' · ')), x, y + sh + 7.5);
  });
  y += sh + 14;
  // documentazione fotografica (foto con "Nel PDF")
  if (photos.length) {
    const pw = (R - M - 8) / 2, maxH = 72;
    need(30); font('bold', 9, ACC); doc.text('DOCUMENTAZIONE FOTOGRAFICA', M, y); y += 1.5;
    doc.setDrawColor(220); doc.setLineWidth(0.3); doc.line(M, y, R, y); y += 5;
    for (let i = 0; i < photos.length; i += 2) {
      const row = photos.slice(i, i + 2).map(ph => {
        let w = pw, h = pw * 0.75;
        try { const pr = doc.getImageProperties(ph.data); h = w * pr.height / pr.width; if (h > maxH) { h = maxH; w = h * pr.width / pr.height; } } catch (e) {}
        font('normal', 8.5, 70); return { ph, w, h, cap: wrap(ph.label, pw) };
      });
      const rh = Math.max(...row.map(r => r.h + 3 + r.cap.length * 3.8)) + 6;
      need(rh);
      row.forEach((r, k) => {
        const x = M + k * (pw + 8);
        try { doc.addImage(r.ph.data, 'JPEG', x + (pw - r.w) / 2, y, r.w, r.h); } catch (e) {}
        font('normal', 8.5, 70); doc.text(r.cap, x + (pw - r.w) / 2, y + r.h + 4);
      });
      y += rh;
    }
  }
  // piè di pagina
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); font('normal', 8, 140); doc.text(pdfTx([B.name, 'Bolla di lavoro n. ' + (b.number || '')].filter(Boolean).join(' · ')), M, 289); doc.text(`Pagina ${i} di ${n}`, R, 289, { align: 'right' }); }
  return doc.output('blob');
}
const bollaFileName = b => pdfTx(`Bolla ${String(b.number || '').replace(/\//g, '-')}${b.client ? ' ' + b.client : ''}`).replace(/[\\/:*?"<>|]+/g, '').trim() + '.pdf';
async function makeBollaPdf(b) {
  let lib; try { lib = await loadJsPdf(); } catch (e) { alert('Non riesco a preparare il PDF. Apri l\'app una volta con internet attivo e riprova.'); return null; }
  return bollaPdf(b, lib, await bollaPdfPhotos(b));
}

/* ---------- Azioni ---------- */
Object.assign(A, {
  openBolla: id => go({ bollaId: id }),
  editBolla: id => bollaForm(getBolla(id)),
  newBollaForJob: id => { const ex = db.bolle.find(b => b.jobId === id); if (ex && !isMulti(getJob(id))) A.openBolla(ex.id); else bollaForm(null, id); },
  moreBolle: () => { S.bShow = (S.bShow || PAGE) + PAGE * 2; $('#list').innerHTML = bolleList(); },
  signClient: async id => {
    const b = getBolla(id); if (!b) return;
    const s = await sigPad('Firma del cliente', true, (b.sigClient && b.sigClient.name) || b.client || '');
    if (s) { b.sigClient = s; save(); render(); toast('Firma del cliente salvata'); }
  },
  signTech: async id => {
    const b = getBolla(id); if (!b) return;
    let s = techSigs().length ? await chooseTechSig(b) : 'hand';
    if (s === 'hand') { s = await sigPad('Firma del tecnico', false); if (s) s.name = b.tech || ''; }
    if (s) { b.sigTech = s; if (s.ref && !b.tech) b.tech = s.name; save(); render(); toast('Firma del tecnico salvata'); }
  },
  shareBolla: async id => {
    const b = getBolla(id); if (!b) return;
    if (bollaDup(b)) { alert(`Numero doppio: esiste già un'altra bolla n. ${b.number}. Cambialo prima di inviarla.`); return; }
    if (!sigHas(b.sigClient) && !(await askConfirm('La bolla non è firmata dal cliente', 'Vuoi inviarla lo stesso?', 'Invia senza firma', 'Annulla'))) return;
    const blob = await makeBollaPdf(b); if (blob) await shareBlob(blob, bollaFileName(b), 'application/pdf');
  },
  downloadBolla: async id => { const b = getBolla(id); if (!b) return; if (bollaDup(b)) { alert(`Numero doppio: esiste già un'altra bolla n. ${b.number}. Cambialo prima di scaricarla.`); return; } const blob = await makeBollaPdf(b); if (blob) downloadBlob(blob, bollaFileName(b)); },
  delBolla: async id => {
    const b = getBolla(id); if (!b) return;
    if (!(await askConfirm('Eliminare questa bolla?', `Bolla n. ${b.number}${b.client ? ' di ' + b.client : ''}, con le firme. ${TRASH_MSG}`))) return;
    withTrash(() => { db.bolle = db.bolle.filter(x => x !== b); }); save(); A.back(); toast('Bolla eliminata');
  },
  jobFromBolla: id => {
    const b = getBolla(id); if (!b) return;
    const mins = bollaMin(b);
    const j = { id: uid(), created: Date.now(), title: b.richiesta ? b.richiesta.split('\n')[0].slice(0, 80) : (b.tipo || 'Intervento'), bolla: b.number,
      client: b.client, phone: b.phone, address: b.address, date: b.date, time: b.start || '',
      status: b.esito === 'Lavoro completato' ? 'completato' : 'programmato', minutes: mins, amount: num(b.amount),
      paid: !!b.pay, paidDate: b.pay ? b.date : '', payMethod: b.pay || '', notes: [b.eseguiti, b.notes].filter(Boolean).join('\n\n'), reminders: [] };
    j.by = me().id; j.crew = activeMembers().filter(m => techSplit(b.tech).some(n => techSame(n, techName(m)))).map(m => m.id); // i tecnici della bolla sono la squadra del lavoro
    db.jobs.push(j); b.jobId = j.id; save(); render(); toast('Lavoro creato in agenda');
  }
});
