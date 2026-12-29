/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* ================= Account (v33) =================
   Si apre dal cerchio con le iniziali, in alto a destra in Inizio. Il Riepilogo resta solo per i numeri.
   - Titolare: i suoi dati, la squadra, e in riquadri intestazione, permessi, cronologia, cestino, backup, promemoria, mestiere, chiave.
   - Gli altri: i propri dati (li cambia solo il titolare), lavori e ore del mese, permessi. Mai soldi.
   Pagine interne: S.page = 'acc:backup' | 'acc:mestiere' | 'acc:link' | 'acc:perm' (le ultime due per tutti, vedi permFix). */
const AV_COL = ['#6b3fc9', '#b3401b', '#0b6f7d', '#11804a', '#8a5a00', '#a02c6b'];
const initials = n => (String(n || '').trim().split(/\s+/).filter(Boolean).map(w => [...w][0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('') || '?').toUpperCase();
function avatar(m, xl) {
  const i = team().members.findIndex(x => x.id === m.id);
  return `<span class="av${xl ? ' xl' : ''}" style="background:${m.role === BOSS ? 'var(--accent)' : AV_COL[Math.max(0, i - 1) % AV_COL.length]}${m.role === BOSS ? ';color:var(--on-accent,#fff)' : ''}" aria-hidden="true">${esc(initials(m.name))}</span>`;
}
/** Il cerchio in alto a destra: solo in Inizio */
function accHeader(show) {
  const b = document.getElementById('acc'); if (!b) return;
  b.hidden = !show; if (show) b.innerHTML = avatar(me());
}
/** Stato della sincronizzazione in due parole (syStatus lo aggiorna) */
function accChipInner() {
  if (typeof syncOn !== 'function' || !syncOn()) return '';
  const [cls, txt] = syStatusText();
  const t = cls === 'in' ? 'Sincronizzato ✓' : cls === 'out' ? 'Da controllare' : navigator.onLine === false ? 'Senza rete' : /^Invio/.test(txt) ? 'Invio…' : 'Collegamento…';
  return `<button class="chip ${cls === 'in' ? 'green' : cls === 'out' ? 'red' : 'amber'}" data-a="accOpen" data-id="link">${t}</button>`;
}
const accTile = (a, id, i, t, s) => `<button class="acc-t" data-a="${a}"${id ? ` data-id="${id}"` : ''}><i aria-hidden="true">${i}</i><b>${t}</b><small>${esc(s)}</small></button>`;
const accMonth = () => today().slice(0, 7);
function accFoot() {
  return `<p class="muted small" style="text-align:center">Cantiere in Tasca PRO · Versione ${APP_VERSION} · © 2026 parisottotanara-dev<br><a href="privacy.html" style="color:var(--accent)">Informativa privacy</a> · <a href="termini.html" style="color:var(--accent)">Termini e condizioni</a></p>`;
}
function backupAge() { const lb = db.settings.lastBackup; return lb ? Math.floor((Date.now() - lb) / 864e5) : null; }
const backupTxt = n => n === null ? 'Mai fatto' : n === 0 ? 'Fatto oggi' : `${n} giorn${n === 1 ? 'o' : 'i'} fa`;
function accTeam() {
  const min = {}; hoursRows(accMonth()).forEach(r => { min[r.who] = (min[r.who] || 0) + r.min; });
  const ms = activeMembers().filter(m => m.role !== BOSS), show = ms.slice(0, ms.length > 7 ? 6 : 7);
  return `<div class="card acc-team"><div class="acc-h"><b>La squadra</b>${ms.length ? `<button class="link small" data-a="teamOpen">Vedi tutti (${ms.length}) ›</button>` : ''}</div>
    <div class="acc-ms">${show.map(m => `<button data-a="memberOpen" data-id="${esc(m.id)}">${avatar(m)}<b>${esc(String(m.name || 'Senza nome').split(' ')[0])}</b><small>${min[m.id] ? fmtMin(min[m.id]) : '0 h'}</small></button>`).join('')}
      <button data-a="memberNew"><span class="av plus" aria-hidden="true">+</span><b>Aggiungi</b><small>persona</small></button></div>
    <div class="muted small" style="margin-top:8px">${ms.length ? 'Sotto ogni nome, le ore di questo mese.' : 'Aggiungi chi lavora con te e scegli cosa può vedere e fare.'}</div></div>`;
}
function viewAccount() {
  const m = me(), boss = isBoss(), on = typeof syncOn === 'function' && syncOn();
  const firm = (on && SY.st.cname) || biz().name || '', mail = m.email || (on && !(boss && m.id !== bossMember().id) && coMid && (boss || coMid()) ? SY.st.email : '') || '';
  const hero = `<div class="card acc-hero">${avatar(m, true)}<h2>${esc(m.name)}</h2>
    <div class="muted">${esc(roleName(m.role))}${firm ? ' · ' + esc(firm) : ''}</div>
    ${m.phone || mail ? `<div class="muted small">${[m.phone, mail].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
    <div id="syncChip">${accChipInner()}</div>
    ${boss ? `<button class="link small" data-a="memberEdit" data-id="${esc(m.id)}">Modifica i miei dati</button>` : ''}</div>`;
  const old = on && SY.status === 'signedout';
  const link = (!on || old) && typeof syncCard === 'function' ? syncCard() : '';
  const own = typeof SY !== 'undefined' && SY.appOwner && on ? accTile('admOpen', '', '🔑', 'Imprese clienti', 'Codici di attivazione') + accTile('demoOpen', '', '👀', 'Dimostrazione', 'Da mostrare ai clienti') : '';
  const out = on && !old ? '<button class="btn danger full" data-a="syLogout" style="margin-bottom:14px">Esci dall\'account</button>' : '';
  if (boss) {
    const fine = on ? licEnd() : 0, vuota = !db.jobs.length && !db.materials.length && !db.moves.length && !db.quotes.length;
    return { title: 'Account', html: `${hero}${link}${accTeam()}
      <div class="acc-g">${accTile('bizForm', '', '🧾', 'Intestazione', biz().name || 'Da compilare')}${accTile('teamOpen', '', '🔐', 'Permessi', 'Chi vede che cosa')}
      ${accTile('histOpen', '', '🕘', 'Cronologia', `Modifiche, ${HIST_DAYS} giorni`)}${accTile('trashOpen', '', '🗑️', 'Cestino', `Ultimi ${TRASH_DAYS} giorni`)}
      ${accTile('accOpen', 'backup', '💾', 'Backup e dati', backupTxt(backupAge()))}${accTile('notifForm', '', '🔔', 'Promemoria', 'Impostazioni')}
      ${accTile('accOpen', 'mestiere', TR().icon, 'Mestiere', db.settings.trade ? TR().name : 'Non scelto')}${on ? accTile('accOpen', 'link', '☁️', 'Chiave', fine ? 'Fino ' + licIl('al', fine) : 'Senza scadenza') : ''}${own}</div>
      ${vuota ? `<div class="hint"><b>Hai già usato l'app su questo telefono?</b> Se l'avevi cancellata e rimessa, i dati si recuperano dal file di backup.
        <button class="btn solid full" data-a="importJson">Ripristina i miei dati da un backup</button></div>` : ''}${out}${accFoot()}` };
  }
  const mo = accMonth(), mine = db.jobs.filter(j => isMine(j, m.id));
  const done = mine.filter(j => j.status === 'completato' && String(j.end || j.date).startsWith(mo)).length, todo = mine.filter(j => j.status === 'programmato').length;
  const min = sum(hoursRows(mo).filter(r => r.who === m.id).map(r => r.min));
  return { title: 'Account', html: `${hero}${link}<div class="sec">${MONTHS[+mo.slice(5) - 1]}</div>
    <div class="grid3">${[['Fatti', done], ['Da fare', todo], ['Ore', min ? fmtMin(min) : '0 h']].map(([l, v]) => `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
    <div class="acc-g">${accTile('hoursWho', esc(m.id), '🕒', 'Le mie ore', 'Giorno per giorno')}${accTile('accOpen', 'perm', '🔐', 'Permessi', 'Che cosa posso fare')}
    ${accTile('notifForm', '', '🔔', 'Promemoria', 'Impostazioni')}${on ? accTile('accOpen', 'link', '☁️', 'Dati online', 'Sincronizzazione') : ''}${own}</div>
    <p class="muted small" style="margin:-4px 4px 14px">Se un tuo dato è sbagliato avvisa il titolare: lo corregge lui. Il titolare può vedere la cronologia delle modifiche che ognuno fa nell'app. Dopo ${HIST_DAYS} giorni si cancella.</p>${out}${accFoot()}` };
}
function viewAccPage(id) {
  if (id === 'perm' && !isBoss()) return { title: 'Permessi', html: profileCard() };
  if (id === 'link') {
    const f = syncOn() ? licEnd() : 0;
    return { title: isBoss() ? 'Chiave e dati online' : 'Dati online', html: `${syncOn() && isBoss() ? `<div class="card"><h3>🔑 Chiave dell'impresa</h3><div>${f ? (Date.now() > f ? 'Scaduta ' + licIl('il', f) : 'Valida fino ' + licIl('al', f)) : 'Senza scadenza'}</div></div>` : ''}${syncCard()}` };
  }
  if (id === 'mestiere' && isBoss()) return { title: 'Mestiere', html: tradeCard() + mnLeadCard() + dicoCard() };
  if (id === 'backup' && isBoss()) {
    const n = backupAge(), on = syncOn();
    return { title: 'Backup e dati', html: `<div class="card">
      <div class="small ${!on && (n === null || n > 14) ? 'out' : 'muted'}">${n === null ? 'Non hai ancora fatto un backup.' : n === 0 ? 'Ultimo backup: oggi.' : `Ultimo backup: ${backupTxt(n)}.`}
        ${on ? 'I dati sono anche nel tuo account; un backup su file ogni tanto resta comunque una sicurezza in più.' : 'I dati stanno solo su questo telefono: fai un backup ogni tanto (salvalo in File/iCloud o mandalo via WhatsApp/email).'}</div>
      <button class="btn solid full" data-a="exportJson">Salva backup</button>
      <button class="btn full" data-a="importJson">Ripristina da backup</button>
      <button class="btn full" data-a="exportCsv">Esporta movimenti per Excel (CSV)</button></div>
      <p class="muted small" style="text-align:center">${db.jobs.length} lavori · ${db.materials.length} materiali · ${db.moves.length} movimenti · ${db.quotes.length} preventivi</p>
      <div class="sec">Attenzione</div><div class="card"><div class="small muted">Toglie tutte le schede${on ? ', anche dai telefoni della squadra' : ''}. Prima salva un backup.</div><button class="btn danger full" data-a="wipe">Cancella tutti i dati</button></div>` };
  }
  return viewAccount();
}
VIEWS.account = viewAccount;
Object.assign(A, { accOpen: id => go({ page: 'acc:' + id }) });
