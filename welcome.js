/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* ================= Benvenuto, prova gratuita, blocco a prova finita =================
   Primo avvio: 1) "Che lavoro fai?"  2) "Come vuoi iniziare?": accedi / crea un account,
   oppure prova 14 giorni senza account (i dati restano sul dispositivo e, quando ci si
   registra, finiscono nell'account).
   A prova finita senza account si possono ancora vedere i dati e salvarne una copia,
   ma non aggiungere o modificare, finché non si entra con un account. */
const TRIAL_DAYS = 14;
const accountsOn = () => typeof syncConfigured === 'function' && syncConfigured();
const signedIn = () => typeof syncOn === 'function' && syncOn();
function trialLeft() {
  const s = db.settings.trialStart; if (!s) return null;
  return TRIAL_DAYS - Math.floor((Date.now() - s) / 864e5);
}
const trialActive = () => accountsOn() && !signedIn() && db.settings.trialStart && trialLeft() > 0;
const licOut = () => signedIn() && licLocked(); // chiave dell'impresa scaduta (sync.js)
const isLocked = () => licOut() || (accountsOn() && !signedIn() && !!db.settings.trialStart && trialLeft() <= 0);
const hasInvite = () => typeof coPendingInvite === 'function' && !!coPendingInvite();
const hasPass = () => typeof coPendingPass === 'function' && !!coPendingPass(); // link per diventare il nuovo titolare
// con l'account il mestiere arriva dall'impresa; chi ha aperto un invito vede subito "Entra"
const needsWelcome = () => !DEMO && !signedIn() && (hasInvite() || hasPass() || !db.settings.trade || !db.settings.trialStart);

let W = { step: null };
function welcomeHTML() {
  if (hasPass() && accountsOn()) return `<div class="wel-in">
      <div class="wel-logo">🏗️</div><h1>Cantiere in Tasca PRO</h1>
      <h2>Diventi il nuovo titolare</h2>
      <p class="muted">Entra con l'account che userai da ora in poi per gestire l'impresa. Trovi tutti i lavori e la squadra. Chi era titolare prima perde l'accesso.</p>
      <button type="button" class="btn solid full big" data-w="google">${G_ICO}Entra con Google</button>
      <button type="button" class="btn full big" data-w="email">Entra con email</button>
      <button type="button" class="link small wel-bk" data-w="nopass">Non è per me: lascia perdere</button><p class="small muted" style="margin:14px 0 0"><a href="privacy.html" style="color:var(--accent)">Informativa privacy</a> · <a href="termini.html" style="color:var(--accent)">Termini e condizioni</a></p></div>`;
  if (hasInvite() && accountsOn()) return `<div class="wel-in">
      <div class="wel-logo">🏗️</div><h1>Cantiere in Tasca PRO</h1>
      <h2>Ti hanno invitato nella squadra</h2>
      <p class="muted">Entra con Google o con la tua email: ti colleghi all'impresa con il ruolo che ha scelto il titolare. L'invito vale una volta sola.</p>
      <button type="button" class="btn solid full big" data-w="google">${G_ICO}Entra con Google</button>
      <button type="button" class="btn full big" data-w="email">Entra con email</button>
      <p class="small muted" style="margin:6px 0 0">Con email: la prima volta tocca "Crea un nuovo account" e scegli una password.</p>
      <button type="button" class="link small wel-bk" data-w="noinvite">Non è per me: lascia perdere l'invito</button><p class="small muted" style="margin:14px 0 0"><a href="privacy.html" style="color:var(--accent)">Informativa privacy</a> · <a href="termini.html" style="color:var(--accent)">Termini e condizioni</a></p></div>`;
  if (W.step !== 'start' || !db.settings.trade) return `<div class="wel-in">
      <div class="wel-logo">🏗️</div><h1>Cantiere in Tasca PRO</h1>
      <p class="muted">Agenda, preventivi, bolle, fatture e conti per chi lavora nell'edilizia.</p>
      <button type="button" class="btn full" data-w="demo" style="margin-top:18px">👀 Guarda un'azienda di esempio</button>
      <h2>Che lavoro fai?</h2>
      <p class="small muted" style="margin-top:-6px">L'app prende i colori e gli esempi del tuo mestiere. Puoi cambiarlo quando vuoi.</p>
      ${tradeGrid(db.settings.trade)}</div>`;
  const t = TR(), acc = accountsOn();
  return `<div class="wel-in">
    <button type="button" class="wel-trade" data-w="trade"><span>${t.icon}</span><b>${esc(t.name)}</b><span class="link small">Cambia</span></button>
    <div class="wel-logo">🏗️</div><h1>Cantiere in Tasca PRO</h1>
    ${acc ? `<h2>Come vuoi iniziare?</h2>
      <button type="button" class="btn solid full big" data-w="google">${G_ICO}Continua con Google</button>
      <button type="button" class="btn full big" data-w="email">Continua con email</button>
      <p class="small muted" style="margin:6px 0 0">Con l'account trovi gli stessi dati su telefono, tablet e computer. Se l'hai già, entri e ritrovi tutto.</p>
      <div class="wel-or"><span>oppure</span></div>
      <button type="button" class="btn full big" data-w="trial">Prova gratis ${TRIAL_DAYS} giorni senza account</button>
      <p class="small muted" style="margin:6px 0 0">I dati restano su questo dispositivo. Quando crei l'account li ritrovi tutti.</p>`
    : `<h2>Pronto a iniziare</h2><button type="button" class="btn solid full big" data-w="trial">Inizia</button>`}
    <button type="button" class="btn full" data-w="demo" style="margin-top:18px">👀 Guarda un'azienda di esempio</button>
    <button type="button" class="link small wel-bk" data-w="backup">Ho un file di backup da ripristinare</button><p class="small muted" style="margin:14px 0 0"><a href="privacy.html" style="color:var(--accent)">Informativa privacy</a> · <a href="termini.html" style="color:var(--accent)">Termini e condizioni</a></p></div>`;
}
function showWelcome() {
  let el = document.getElementById('welcome');
  if (!W.step) W.step = db.settings.trade ? 'start' : 'trade';
  if (!el) {
    el = document.createElement('div'); el.id = 'welcome';
    el.addEventListener('click', welcomeClick);
    document.body.appendChild(el);
  }
  el.innerHTML = welcomeHTML();
  if ((W.step === 'start' || hasInvite() || hasPass()) && accountsOn()) syInit().catch(() => {}); // così "Continua con Google" apre subito la finestra
}
function hideWelcome() { const el = document.getElementById('welcome'); if (el) el.remove(); W.step = null; }
function welcomeClick(e) {
  const tb = e.target.closest('[data-trade]');
  if (tb) { setTrade(tb.dataset.trade); W.step = 'start'; showWelcome(); document.getElementById('welcome').scrollTop = 0; return; }
  const b = e.target.closest('[data-w]'); if (!b) return;
  const w = b.dataset.w;
  if (w === 'trade') { W.step = 'trade'; showWelcome(); }
  else if (w === 'google') syGoogle();
  else if (w === 'email') syEmailForm();
  else if (w === 'trial') { db.settings.trialStart = Date.now(); save(); hideWelcome(); render(); if (accountsOn()) toast(`Prova gratuita: ${TRIAL_DAYS} giorni`); }
  else if (w === 'demo') demoOpen();
  else if (w === 'backup') $('#importFile').click();
  else if (w === 'nopass') { coClearPass(); W.step = null; showWelcome(); }
  else if (w === 'noinvite') { coClearInvite(); W.step = null; showWelcome(); }
}
/** Chiamata da render(): mostra o toglie il benvenuto */
function welcomeCheck() {
  if (!dbReady) return;
  if (needsWelcome()) showWelcome(); else if (document.getElementById('welcome')) hideWelcome();
}

/* ---------- Avvisi in cima alle pagine ---------- */
function trialBanner(isMain) {
  if (licOut()) return ''; // l'avviso è in offBanner()
  if (isLocked()) return `<div class="hint lockbar"><b>La prova gratuita è finita.</b> Puoi vedere i tuoi dati e salvarne una copia (Account → Backup e dati).
    Per continuare a lavorare crea un account gratuito: tutti i dati di questo dispositivo vengono portati nell'account.
    <button class="btn solid full" data-a="trialSignup">Crea un account o accedi</button></div>`;
  if (!trialActive()) return '';
  const n = trialLeft();
  if (!(isMain && (S.tab === 'home' || n <= 3))) return '';
  return `<div class="trialbar"><span>Prova gratuita: ${n === 1 ? 'ultimo giorno' : `ancora <b>${n}</b> giorni`}</span><button class="link small" data-a="trialSignup">Crea l'account</button></div>`;
}
function signupChoice() {
  if (licOut()) { toast('Chiave scaduta: i dati si possono solo vedere'); return Promise.resolve(''); }
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'ask-wrap';
    el.innerHTML = `<div class="ask" role="alertdialog" aria-label="Crea un account">
      <div class="ask-icon q">👤</div><h2>Crea un account o accedi</h2>
      <p>Tutti i dati di questo dispositivo vengono portati nell'account. Poi li ritrovi anche su tablet e computer.</p>
      <button type="button" class="btn solid full" data-c="google">${G_ICO}Continua con Google</button>
      <button type="button" class="btn full" data-c="email" style="margin-top:8px">Continua con email</button>
      <button type="button" class="btn full" data-c="" style="margin-top:8px">Non ora</button></div>`;
    document.body.appendChild(el);
    if (accountsOn()) syInit().catch(() => {});
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-c]');
      if (!b && e.target !== el) return;
      el.remove();
      const c = b ? b.dataset.c : '';
      if (c === 'google') syGoogle(); else if (c === 'email') syEmailForm();
      resolve(c);
    });
  });
}
/* Azioni che si possono fare anche a prova finita: guardare, cercare, condividere, salvare copie, entrare nell'account */
const READ_OK = /^(tab|homeOpen|accOpen|back|open\w*|cal(Prev|Next|Today)|pickDay|[mp](Prev|Next|Today)|period|\w*Mode|\w*Filter|filter|more\w*|searchMat|statSel|export\w*|share\w*|download\w*|pdfInv|xmlInv|zipInv|phone|map\w*|sy\w+|trial\w*|hist\w*|tradePick|phOpen|openManut|mnCall|mnWa|mnShowOff|dicoSchemaOpen|hideInstall|installApp|seen\w*|addToCal|calPendingAdd|importJson|notifForm|demoOpen)$/;
/** Chiamata dal gestore dei tocchi: true = azione bloccata */
function lockGuard(action) {
  if (!isLocked() || (READ_OK.test(action) && !(licOut() && /^(importJson|syRestorePre)$/.test(action)))) return false;
  signupChoice();
  return true;
}
Object.assign(A, { trialSignup: () => signupChoice() });
// i file dei mestieri e del benvenuto si caricano dopo il primo disegno della pagina: si ridisegna
if (dbReady) render();
