/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* ================= Foto dei lavori (prima / durante / dopo) =================
   - Le foto stanno nel lavoro (j.photos). Una bolla collegata a un lavoro usa le foto del lavoro;
     una bolla senza lavoro ha le sue (b.photos) e, quando viene collegata, passano al lavoro.
   - Ogni foto: { id, tag: 'prima'|'durante'|'dopo', note, pdf, at }. L'immagine (JPEG, lato
     massimo 1600 px) sta a parte nel telefono ('att:<id>', come gli allegati delle fatture) e si
     sincronizza con l'account; la miniatura ('th:<id>') resta solo su questo dispositivo.
   - "Nel PDF": di base sì per Prima e Dopo, no per Durante. */
const PH_TAGS = [['prima', 'Prima'], ['durante', 'Durante'], ['dopo', 'Dopo']];
const phTagName = t => (PH_TAGS.find(x => x[0] === t) || PH_TAGS[0])[1];
/** Dove stanno le foto di una bolla: nel suo lavoro, se c'è */
function bollaPhotoHost(b) {
  const j = b && b.jobId && getJob(b.jobId);
  if (!j) return b;
  if (b.photos && b.photos.length) { j.photos = (j.photos || []).concat(b.photos); delete b.photos; saveSoon(); }
  return j;
}
/** Le foto di un lavoro, con quelle delle bolle collegate dopo averle scattate */
function jobPhotoHost(j) {
  if (!j) return j;
  for (const b of db.bolle || []) if (b.jobId === j.id && b.photos && b.photos.length) bollaPhotoHost(b);
  return j;
}
const phHost = (kind, id) => kind === 'job' ? jobPhotoHost(getJob(id)) : (getBolla(id) && bollaPhotoHost(getBolla(id)));
const phOrder = list => PH_TAGS.flatMap(([t]) => list.filter(p => p.tag === t).sort((a, b) => (a.at || 0) - (b.at || 0)));

/* ---------- Sezione nella pagina del lavoro e della bolla ---------- */
function photoSection(kind, id) {
  const host = phHost(kind, id); if (!host) return '';
  const list = host.photos || [];
  const groups = PH_TAGS.map(([t, l]) => {
    const g = phOrder(list.filter(p => p.tag === t));
    if (!g.length) return '';
    return `<div class="ph-g"><div class="ph-gt">${l} <span class="muted">(${g.length})</span></div><div class="ph-grid">${g.map(p =>
      `<button type="button" class="ph-th" data-a="phOpen" data-id="${kind}:${id}:${p.id}"><img data-phimg="${p.id}" alt="${esc(l)}">${p.pdf ? '<span class="ph-pdf">PDF</span>' : ''}${p.note ? '<span class="ph-note">✎</span>' : ''}</button>`).join('')}</div></div>`;
  }).join('');
  return `<div class="sec">Foto</div><div class="card ph-card">
    <div class="ph-add">${PH_TAGS.map(([t, l]) => `<label class="btn" data-phadd>+ ${l}<input type="file" accept="image/*" multiple hidden data-ph="${kind}:${id}:${t}"></label>`).join('')}</div>
    ${groups || '<div class="muted small" style="margin-top:10px">Nessuna foto. Tocca Prima, Durante o Dopo per scattarne o sceglierne dalla galleria.</div>'}
    ${list.length ? '<div class="muted small" style="margin-top:8px">Le foto con "PDF" compaiono nel PDF della bolla per il cliente. Tocca una foto per cambiarla.</div>' : ''}</div>`;
}

/* ---------- Miniature (caricate dopo il disegno della pagina) ---------- */
const phThumbs = new Map();
async function phThumb(id) {
  if (phThumbs.has(id)) return phThumbs.get(id);
  let t = null;
  try { t = await idbGet('th:' + id); } catch (e) {}
  if (!t) {
    let full = null; try { full = await idbGet('att:' + id); } catch (e) {}
    if (!full) return null; // non ancora arrivata da un altro dispositivo
    try { t = await shrinkImage(full, 360, 0.72); idbSet('th:' + id, t).catch(() => {}); } catch (e) { return null; }
  }
  phThumbs.set(id, t); return t;
}
function phHydrate() {
  document.querySelectorAll('img[data-phimg]:not([src])').forEach(async img => {
    const t = await phThumb(img.dataset.phimg);
    if (t) img.src = t; else img.closest('.ph-th') && img.closest('.ph-th').classList.add('ph-wait');
  });
}

/* ---------- Aggiunta ---------- */
document.addEventListener('click', e => { // a prova finita non si aggiungono foto
  const l = e.target.closest && e.target.closest('[data-phadd]');
  if (l && typeof isLocked === 'function' && isLocked()) { e.preventDefault(); signupChoice(); }
}, true);
document.addEventListener('change', async e => {
  const inp = e.target.closest && e.target.closest('input[data-ph]'); if (!inp) return;
  const [kind, id, tag] = inp.dataset.ph.split(':');
  const files = [...inp.files]; inp.value = '';
  const host = phHost(kind, id); if (!host || !files.length) return;
  toast(files.length === 1 ? 'Salvo la foto…' : `Salvo ${files.length} foto…`);
  let n = 0;
  for (const file of files) {
    if (!/^image\//.test(file.type || 'image/')) continue;
    try {
      const raw = await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(file); });
      const data = await shrinkImage(raw, 1600, 0.8), pid = uid();
      await idbSet('att:' + pid, data);
      (host.photos = host.photos || []).push({ id: pid, tag, note: '', pdf: tag !== 'durante', at: Date.now() + n });
      n++;
    } catch (err) { alert(`Non riesco a leggere "${file.name}". Prova con un'altra foto.`); }
  }
  if (n) { save(); render(); toast(n === 1 ? 'Foto aggiunta' : `${n} foto aggiunte`); }
});

/* ---------- Visualizzazione a tutto schermo ---------- */
function phViewer(kind, id, pid) {
  const host = phHost(kind, id); if (!host) return;
  const ro = typeof isLocked === 'function' && isLocked();
  const el = document.createElement('div'); el.className = 'ph-view';
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  let cur = pid;
  const list = () => phOrder(host.photos || []);
  const close = () => { el.remove(); document.body.style.overflow = ''; flushSave(); render(); };
  const draw = async () => {
    const L = list(), i = L.findIndex(p => p.id === cur), p = L[i];
    if (!p) return close();
    el.innerHTML = `<div class="ph-top"><button type="button" class="link bold" data-v="x">Chiudi</button><span>${i + 1} di ${L.length}</span>
        <button type="button" class="link" data-v="share">Condividi</button></div>
      <div class="ph-img"><img alt="${esc(phTagName(p.tag))}">
        ${i > 0 ? '<button type="button" class="ph-nav l" data-v="prev" aria-label="Precedente">‹</button>' : ''}${i < L.length - 1 ? '<button type="button" class="ph-nav r" data-v="next" aria-label="Successiva">›</button>' : ''}</div>
      <div class="ph-ctl">
        <div class="seg">${PH_TAGS.map(([t, l]) => `<button type="button" class="${p.tag === t ? 'on' : ''}" data-tag="${t}" ${ro ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        <input class="ph-n" placeholder="Nota (facoltativa), es. tubo corroso" value="${esc(p.note || '')}" ${ro ? 'disabled' : ''}>
        <label class="check"><input type="checkbox" class="ph-p" ${p.pdf ? 'checked' : ''} ${ro ? 'disabled' : ''}> Nel PDF della bolla per il cliente</label>
        ${ro ? '' : '<button type="button" class="btn danger full" data-v="del">Elimina foto</button>'}</div>`;
    let src = null; try { src = await idbGet('att:' + p.id); } catch (e) {}
    const img = el.querySelector('.ph-img img');
    if (src) img.src = src; else img.replaceWith(Object.assign(document.createElement('div'), { className: 'muted ph-miss', textContent: 'La foto non è ancora arrivata su questo dispositivo: arriva appena c\'è la rete.' }));
    const n = el.querySelector('.ph-n');
    n.addEventListener('input', () => { p.note = n.value; saveSoon(); });
    el.querySelector('.ph-p').addEventListener('change', e => { p.pdf = e.target.checked; save(); });
  };
  el.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tag]');
    if (tb && !ro) { const p = list().find(x => x.id === cur); p.tag = tb.dataset.tag; save(); draw(); return; }
    const v = e.target.closest('[data-v]'); if (!v) return;
    const L = list(), i = L.findIndex(p => p.id === cur);
    if (v.dataset.v === 'x') close();
    else if (v.dataset.v === 'prev' && i > 0) { cur = L[i - 1].id; draw(); }
    else if (v.dataset.v === 'next' && i < L.length - 1) { cur = L[i + 1].id; draw(); }
    else if (v.dataset.v === 'share') {
      let d = null; try { d = await idbGet('att:' + cur); } catch (e2) {}
      if (d) shareBlob(await (await fetch(d)).blob(), `Foto ${phTagName(L[i].tag)}.jpg`, 'image/jpeg');
    } else if (v.dataset.v === 'del') {
      if (!(await askConfirm('Eliminare questa foto?', 'Verrà tolta dal lavoro, dalla bolla e da tutti i dispositivi.'))) return;
      const next = L[i + 1] || L[i - 1];
      host.photos = (host.photos || []).filter(p => p.id !== cur); phDropData([cur]); save();
      if (next) { cur = next.id; draw(); } else close();
      toast('Foto eliminata');
    }
  });
  draw();
}
/** Toglie le immagini dal telefono (e dall'account, se collegato) */
function phDropData(ids) {
  for (const id of ids) { idbDel('att:' + id).catch(() => {}); idbDel('th:' + id).catch(() => {}); phThumbs.delete(id); if (typeof syDelAtt === 'function') syDelAtt(id); }
}
const phDropAll = host => { if (host && host.photos && host.photos.length) phDropData(host.photos.map(p => p.id)); };

/* ---------- Foto per il PDF della bolla ---------- */
async function bollaPdfPhotos(b) {
  const host = bollaPhotoHost(b), out = [];
  for (const p of phOrder((host.photos || []).filter(p => p.pdf))) {
    let d = null; try { d = await idbGet('att:' + p.id); } catch (e) {}
    if (!d) continue;
    try { d = await shrinkImage(d, 1000, 0.7); } catch (e) {} // più leggera per il PDF
    out.push({ data: d, label: phTagName(p.tag) + (p.note ? ' · ' + p.note : '') });
  }
  return out;
}

Object.assign(A, { phOpen: v => { const [kind, id, pid] = v.split(':'); phViewer(kind, id, pid); } });
