/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* ================= Inizio: i 6 blocchi =================
   Prima pagina dell'app: un blocco per ogni parte, con scritto quanto c'è da fare.
   Ognuno vede solo i blocchi permessi dal suo ruolo. Il Riepilogo (solo per chi vede i conti) è sotto i blocchi; l'Account (account.js) è il cerchio in alto a destra. */
const homeN = (n, one, many, none) => n ? `${n} ${n === 1 ? one : many}` : none;
/** Avvisi che si leggono in Agenda (promemoria, pianificazione, manutenzioni, depositi in Comune) */
function homeAlerts() {
  return dueReminders().length + dueRecaps().length + mnDue().length
    + (dicoOn() ? (db.dico || []).filter(d => dicoDepDue(d) && daysSince(d.date) >= 20).length : 0);
}
const HOME_BLOCKS = [
  { tab: 'agenda', name: 'Agenda', color: '#0b63ce', icon: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    sub: () => homeN(myJobs().filter(j => j.status === 'programmato' && jobOnDay(j, today())).length, 'lavoro oggi', 'lavori oggi', 'Oggi niente'), badge: () => homeN(homeAlerts(), 'avviso', 'avvisi', '') },
  { tab: 'lavori', mode: 'lavori', name: 'Lavori', color: '#b3401b', icon: '<path d="M14.7 6.3a4 4 0 0 0-5.3 5.3l-5.6 5.6a1.8 1.8 0 0 0 2.6 2.6l5.6-5.6a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    sub: () => homeN(myJobs().filter(j => j.status === 'programmato').length, 'da fare', 'da fare', 'Niente da fare') },
  { tab: 'lavori', mode: 'preventivi', name: 'Preventivi', color: '#6b3fc9', icon: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    sub: () => homeN(db.quotes.filter(q => q.status === 'inviato').length, 'in attesa', 'in attesa', 'Nessuno in attesa') },
  { tab: 'lavori', mode: 'bolle', name: 'Bolle', color: '#0b6f7d', icon: '<path d="M4 20c4-1 3-6 6-6s1 4 4 4 3-3 6-3M14 10l6-6"/>',
    sub: () => homeN(bolleSeen().filter(b => !sigHas(b.sigClient)).length, 'da firmare', 'da firmare', 'Nessuna da firmare') },
  { tab: 'soldi', name: 'Contabilità', color: '#11804a', icon: '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10.5h9M4 13.5h9"/>',
    sub: () => { if (!can('conti')) return 'Fatture'; const t = Math.round(sum(db.jobs.map(jobDue))); return t ? `${t.toLocaleString('it-IT', { useGrouping: 'always' })} € da avere` : 'Niente da avere'; } },
  { tab: 'materiali', name: 'Materiali', color: '#3d4654', icon: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    sub: () => homeN(todoSeen().filter(t => !t.done).length, 'da ordinare', 'da ordinare', 'Niente da ordinare') }
];
const homeAllowed = b => tabAllowed(b.tab) && (!LAV_MODE_PERM[b.mode] || can(LAV_MODE_PERM[b.mode]));
function viewHome() {
  return {
    title: 'Cantiere in Tasca',
    html: `${invDupBanner()}<p class="hb-d">${esc(fmtDateLong(today()))}</p>
    <div class="hb">${HOME_BLOCKS.map((b, i) => {
      if (!homeAllowed(b)) return '';
      const n = b.badge ? b.badge() : '';
      return `<button data-a="homeOpen" data-id="${i}" style="background:${b.color}"><svg viewBox="0 0 24 24">${b.icon}</svg>${n ? `<em>${n}</em>` : ''}<span><b>${b.name}</b>${esc(b.sub())}</span></button>`;
    }).join('')}</div>
    ${isBoss() || can('conti') ? `<button class="hb-r" data-a="tab" data-id="riepilogo"><svg viewBox="0 0 24 24"><path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/></svg><span>Riepilogo</span><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>` : ''}${installHint()}`
  };
}
VIEWS.home = viewHome;
A.homeOpen = i => {
  const b = HOME_BLOCKS[i];
  A.tab(b.tab);
  if (b.mode && b.mode !== S.lavMode) { S.lavMode = b.mode; render(); }
};
// caricato per ultimo: ora i conteggi di tutte le parti ci sono e si può disegnare la prima pagina
if (dbReady) render();
