/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* ================= Account dell'impresa e sincronizzazione (Cantiere in Tasca PRO) =================
   Facoltativo: senza account l'app funziona come sempre, con i dati solo sul telefono.
   Con l'account i dati sono quelli dell'IMPRESA, condivisi tra le persone della squadra,
   e ognuno riceve solo quello che il suo ruolo gli permette di vedere.

   Come funziona
   - Il servizio online è Firebase, in un progetto SOLO della PRO (vedi GUIDA-ACCOUNT.md e
     firebase-config.js). Le regole di sicurezza (firestore.rules) fanno rispettare i permessi
     anche dal server: un operaio non può leggere i prezzi nemmeno "smontando" l'app.
   - companies/<impresa>: scheda dell'impresa (nome, titolare).
     companies/<impresa>/members/<accesso>: chi è entrato, con il suo ruolo e i permessi (lv)
     calcolati dall'app del titolare. companies/<impresa>/invites/<codice>: inviti.
   - Ogni scheda è un documento companies/<impresa>/<tipo>/<id> = { j, ts, del, crew, by }.
     I prezzi e i dati dei clienti stanno in documenti a parte (jobs_p, jobs_c, materials_p,
     bolle_p): chi non ha il permesso non li riceve proprio. "crew" dice chi vede la scheda se
     vede "solo i suoi lavori" (responsabile, squadra, chi l'ha creata; '*' = tutti).
   - Il titolare entra e "crea l'impresa"; poi in Squadra, dentro ogni persona, tocca "Invita su
     WhatsApp": l'app crea un codice segreto che vale UNA volta per 24 ore e lo manda come link.
     Chi apre il link ed entra (Google o email) diventa quella persona, con il suo ruolo.
   - L'app continua a salvare tutto sul telefono. Dopo ogni salvataggio confronta le schede con
     l'ultima versione inviata (un'impronta per documento) e manda solo quelle cambiate e che la
     persona ha il permesso di scrivere. Le modifiche degli altri arrivano da sole.
   - Se la stessa scheda viene cambiata insieme su due telefoni vince l'ultimo invio
     (le parti diverse, per esempio prezzi e ore, restano separate).
   - Una scheda eliminata diventa un "segnaposto eliminato" online, così sparisce anche altrove. */

const SYNC_COLLS = ['jobs', 'quotes', 'todo', 'bolle', 'fatture', 'materials', 'moves', 'manut', 'dico', 'cons'];
/** Campi tenuti in documenti a parte: c = dati del cliente, p = prezzi e pagamenti */
const CO_SPLIT = {
  jobs: { c: ['client', 'phone'], p: ['amount', 'paid', 'paidDate', 'payMethod', 'rate'] },
  materials: { p: ['unitCost'] },
  bolle: { p: ['amount', 'pay', 'showAmount'] }
};
const CO_CREW = new Set(['jobs', 'jobs_c', 'jobs_p', 'materials', 'materials_p', 'todo', 'bolle', 'bolle_p']);
const CO_INVITE_KEY = 'citpro.invite';
const CO_ACT_KEY = 'citpro.attiva'; // codice di attivazione arrivato con il link del proprietario dell'app
const CO_INVITE_H = 24;
const CO_PASS_KEY = 'citpro.pass'; // link per diventare il nuovo titolare, creato dal proprietario dell'app
const CO_PASS_H = 48;
const SY = {
  st: null,        // sul telefono: { uid, email, cid, cname, mid, owner, h: {percorso: impronta}, by: {percorso: autore}, att: {id:1} }
  user: null, auth: null, fs: null, ready: null, unsubs: [],
  busy: false, dirty: false, timer: null, linking: false, status: 'off', err: '', lastOk: 0, pending: 0,
  backupAt: 0, pendingRender: false,
  parts: new Map(),     // percorso → parte arrivata dall'impresa (per i prezzi o i clienti arrivati prima del lavoro)
  waiting: 0,           // raccolte di cui si aspetta il primo arrivo
  joined: new Map(),    // (titolare) mid → { uid, dati } di chi è entrato
  invites: new Map(),   // (titolare) mid → { code, exp }
  denied: 0, gone: false,
  base: new Map()       // percorso → ultima versione comune con l'impresa (testo)
};
const syncConfigured = () => !!(window.FB_CONFIG && window.FB_CONFIG.apiKey);
const syncOn = () => !!(SY.st && SY.st.uid && SY.st.cid);
/** Persona della squadra collegata a questo telefono (null = titolare o senza account) */
const coMid = () => syncOn() && !SY.st.owner ? SY.st.mid : null;
const coRole = () => syncOn() ? SY.st.role || '' : '';
const coName = () => syncOn() ? SY.st.name || '' : '';

/* Impronta veloce di un testo (per capire se una scheda è cambiata) */
function syHash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
/** Testo di una scheda con i campi in ordine fisso (così la stessa scheda dà sempre la stessa impronta) */
const coJson = o => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]])));
const coH = (j, crew) => syHash(j + '|' + (crew || []).join(','));

/* ---------- Le parti di una scheda ---------- */
const coSubs = kind => { const sp = CO_SPLIT[kind]; return [kind, ...(sp && sp.c ? [kind + '_c'] : []), ...(sp && sp.p ? [kind + '_p'] : [])]; };
const coKindOf = sub => sub.replace(/_[cp]$/, '');
const coFields = sub => { const m = /_([cp])$/.exec(sub); return m ? CO_SPLIT[coKindOf(sub)][m[1]] : null; };
/** Divide una scheda: [[tipo, parte], …] */
function coSplit(kind, r) {
  const sp = CO_SPLIT[kind];
  if (!sp) return [[kind, r]];
  const base = {}, c = { id: r.id }, p = { id: r.id };
  for (const k of Object.keys(r)) {
    if (sp.c && sp.c.includes(k)) c[k] = r[k];
    else if (sp.p && sp.p.includes(k)) p[k] = r[k];
    else base[k] = r[k];
  }
  return [[kind, base], ...(sp.c ? [[kind + '_c', c]] : []), ...(sp.p ? [[kind + '_p', p]] : [])];
}
/** crew vista online (salvata nello stato: con l'arrivo solo delle novità non torna tutta ogni volta) */
const coCs = p => SY.st && SY.st.cs && SY.st.cs[p];
const coCsSet = (p, c) => { if (SY.st) (SY.st.cs || (SY.st.cs = {}))[p] = c; };
/** Chi vede la scheda se vede "solo i suoi lavori" */
const coJobCrew = j => [...new Set([j.boss, ...(j.crew || []), j.by].filter(Boolean))];
function coCrew(kind, r) {
  if (kind === 'jobs') return coJobCrew(r);
  if (kind === 'materials' || kind === 'todo' || kind === 'bolle') {
    if (r.jobId) { const j = getJob(r.jobId); if (j) return coJobCrew(j); const seen = coCs(kind + '/' + r.id); if (seen) return seen; }
    if (kind === 'bolle' && r.by) { const seen = !SY.st.owner && coCs('bolle/' + r.id); return seen || [r.by]; } // lavoro eliminato: chi non è titolare non può togliersela di mano
    return ['*'];
  }
  return ['*'];
}

/* ---------- Permessi (gli stessi delle regole del database) ---------- */
function coCanRead(sub) {
  if (SY.st && SY.st.owner) return true;
  switch (sub) {
    case 'jobs': return true;
    case 'jobs_c': return can('clienti');
    case 'jobs_p': return can('prezzi');
    case 'materials': return can('materiali') || can('lavori');
    case 'materials_p': return can('prezzi') && (can('materiali') || can('lavori'));
    case 'todo': return can('materiali');
    case 'bolle': return can('bolle');
    case 'bolle_p': return can('bolle') && can('prezzi');
    case 'quotes': return can('preventivi');
    case 'fatture': case 'cons': return can('fatture');
    case 'moves': return can('conti');
    case 'manut': return can('manut');
    case 'dico': return can('dico');
  }
  return false;
}
function coCanWrite(sub, del) {
  if (SY.st && SY.st.owner) return true;
  switch (sub) {
    case 'jobs': return can('lavori', 2) || (can('lavori', 1) && !del);
    case 'jobs_c': return can('clienti') && can('lavori', 2);
    case 'jobs_p': return can('prezzi') && (can('lavori', 2) || can('conti', 2));
    case 'materials': return can('materiali', 2) || (can('lavori', 1) && !del);
    case 'materials_p': return can('prezzi') && (can('materiali', 2) || can('lavori', 1));
    case 'todo': return can('materiali', 1);
    case 'bolle': return can('bolle', 2) && (!del || can('bolle', 3));
    case 'bolle_p': return can('prezzi') && can('bolle', 2);
    case 'quotes': return can('preventivi', 2) && (!del || can('preventivi', 3));
    case 'fatture': return can('fatture', 2);
    case 'cons': return can('fatture', 2) && !del; // le spunte si aggiungono e basta: le toglie solo il titolare
    case 'moves': return can('conti', 2);
    case 'manut': return can('manut', 2);
    case 'dico': return can('dico', 2);
  }
  return false;
}
/** Permessi di una persona già calcolati (ruolo + eccezioni), come li vuole il database */
const coLv = m => Object.fromEntries(PERM_AREAS.map(a => [a.k, lvl(a.k, m)]));

/* ---------- Impostazioni dell'impresa (le scrive solo il titolare) ---------- */
function coSettings() {
  const s = db.settings;
  return { biz: s.biz || null, trade: s.trade || null, mnLead: s.mnLead || null, dicoOn: typeof s.dicoOn === 'boolean' ? s.dicoOn : null, team: s.team || null };
}
function coApplySettings(o) {
  if (o.mnLead) db.settings.mnLead = o.mnLead;
  if (typeof o.dicoOn === 'boolean') db.settings.dicoOn = o.dicoOn;
  if (o.trade) { db.settings.trade = o.trade; if (typeof applyTheme === 'function') applyTheme(); }
  if (o.biz) { const b = db.settings.biz || (db.settings.biz = {}); Object.keys(b).forEach(k => delete b[k]); Object.assign(b, o.biz); setTimeout(syPullMissingAtt, 0); }
  if (o.team) db.settings.team = o.team;
}

/** Tutti i documenti di questo telefono: percorso → { sub, id, j, crew, h } */
function coLocal() {
  const m = new Map();
  for (const kind of SYNC_COLLS) for (const r of db[kind] || []) {
    if (!r || typeof r !== 'object') continue;
    if (!r.id) r.id = uid();
    const crew = coCrew(kind, r);
    for (const [sub, o] of coSplit(kind, r)) { const j = coJson(o); m.set(sub + '/' + r.id, { sub, id: r.id, j, crew, h: coH(j, crew) }); }
  }
  if (SY.st && SY.st.owner) { const j = coJson(coSettings()); m.set('settings/main', { sub: 'settings', id: 'main', j, crew: ['*'], h: coH(j, ['*']) }); }
  return m;
}
const coDoc = p => SY.fs.doc('companies/' + SY.st.cid + '/' + p);
const coCol = sub => SY.fs.collection('companies/' + SY.st.cid + '/' + sub);
const syAttCol = () => coCol('att');

/* ---------- Stato salvato sul telefono ---------- */
let syStTimer = null;
function sySaveState(now) {
  clearTimeout(syStTimer);
  const go = () => SY.st ? idbSet('sync', JSON.stringify(SY.st)).catch(() => {}) : idbDel('sync').catch(() => {});
  if (now) return go();
  syStTimer = setTimeout(go, 400);
}

/* ---------- Caricamento di Firebase (solo quando serve) ---------- */
function syScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('script')); document.head.appendChild(s); });
}
function syInit() {
  if (SY.ready) return SY.ready;
  SY.ready = (async () => {
    if (!window.firebase) {
      await syScript('vendor/firebase-app-compat.js');
      await syScript('vendor/firebase-auth-compat.js');
      await syScript('vendor/firebase-firestore-compat.js');
    }
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(window.FB_CONFIG);
    SY.auth = app.auth(); SY.fs = app.firestore();
    SY.auth.languageCode = 'it';
    if (window.FB_EMU) { SY.auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); SY.fs.useEmulator('127.0.0.1', 8085); }
    SY.auth.onAuthStateChanged(u => syOnUser(u));
    SY.auth.getRedirectResult().then(() => { if (SY.back) { SY.back = false; if (!SY.auth.currentUser) syWaitOff(); } }).catch(e => { SY.back = false; syLoginError(e); });
  })();
  SY.ready.catch(() => { SY.ready = null; });
  return SY.ready;
}

/* ---------- Schermata "Sto entrando…" (v32) ----------
   Dal tocco su "Entra con Google" fino ai dati dell'impresa: senza, la pagina di benvenuto restava ferma per qualche secondo.
   Si toglie prima di ogni domanda o avviso e non può restare bloccata: dopo un po' compare "Chiudi", che la nasconde e basta. */
const G_ICO = '<svg class="g-ico" viewBox="0 0 48 48" aria-hidden="true"><g stroke="none"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></g></svg>';
const SY_REDIR = 'citpro.entro', syWaitEl = () => document.querySelector('.sy-wait:not(.via)');
/** passo: 1 account, 2 impresa, 3 dati */
function syWait(step, title, text, canClose) {
  let el = syWaitEl();
  if (!el) {
    el = document.createElement('div'); el.className = 'sy-wait'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="sw-in"><div class="sw-ring"><span>🏗️</span></div><h2></h2><p></p>
      <ol>${['Account', 'Impresa', 'Lavori'].map(x => `<li>${x}</li>`).join('')}</ol>
      <button type="button" class="link small" hidden>Chiudi</button></div>`;
    el.querySelector('button').onclick = syWaitOff;
    document.body.appendChild(el);
  }
  el.querySelector('h2').textContent = title; el.querySelector('p').textContent = text;
  el.querySelectorAll('li').forEach((li, i) => { li.className = i + 1 < step ? 'ok' : i + 1 === step ? 'on' : ''; });
  el.querySelector('button').hidden = !canClose;
  clearTimeout(SY.waitT);
  if (!canClose) SY.waitT = setTimeout(() => { const e = syWaitEl(); if (e) { e.querySelector('p').textContent = 'Ci vuole più del solito: controlla la connessione.'; e.querySelector('button').hidden = false; } }, 12000);
}
function syWaitOff() {
  clearTimeout(SY.waitT); const el = syWaitEl(); if (!el) return;
  el.classList.add('via'); setTimeout(() => el.remove(), 250);
}
const syWaitFind = () => syWait(2, 'Sto entrando…', 'Cerco la tua impresa');
/** Entrato: si aspetta che arrivino i dati (al massimo 10 secondi, poi continuano ad arrivare con l'app aperta) */
function syWaitData() {
  const st = SY.st, t = Date.now(); syWait(3, 'Ci siamo quasi', 'Carico i dati dell\'impresa');
  const go = () => { if (SY.st === st && syncOn() && SY.waiting > 0 && !SY.off && Date.now() - t < 10000 && syWaitEl()) return setTimeout(go, 120); syWaitOff(); };
  go();
}
// tornando indietro dalla pagina di Google senza essere entrati
window.addEventListener('pageshow', e => { if (e.persisted) { try { localStorage.removeItem(SY_REDIR); } catch (x) {} syWaitOff(); } });

/* ---------- Accesso / uscita ---------- */
let syStDone; const syStReady = new Promise(r => { syStDone = r; }); // stato del telefono letto all'avvio
async function syOnUser(u) {
  await syStReady; // l'accesso può arrivare prima che il telefono abbia letto il suo stato: si aspetta
  SY.user = u || null;
  admCheck(u);
  if (!u) { syUnlisten(); if (syncOn()) syStatus('signedout'); else syStatus('off'); return; }
  closeSyEmail();
  // Account con email: prima di entrare nell'impresa l'indirizzo va confermato con il link arrivato per email.
  // (I telefoni già collegati prima della v10 continuano a funzionare.)
  if (syNeedsVerify(u) && !(syncOn() && SY.st.uid === u.uid)) { syWaitOff(); syVerifySheet(u); return; }
  closeSyVerify();
  if (syncOn() && SY.st.uid === u.uid && !coPendingInvite() && !coPendingPass()) { syWaitOff(); syStatus('ok'); termsSend(u); if (!SY.baseLoaded) { await coLoadBases(); SY.baseLoaded = true; } syListen(); return; }
  if (SY.st && SY.st.uid !== u.uid) { SY.st = null; await sySaveState(true); } // un account diverso da prima
  await coLink(u);
}
const SY_ERR = {
  'auth/invalid-credential': 'Email o password sbagliate.', 'auth/wrong-password': 'Password sbagliata.', 'auth/user-not-found': 'Non esiste un account con questa email: tocca "Crea un nuovo account".',
  'auth/invalid-login-credentials': 'Email o password sbagliate.', 'auth/email-already-in-use': 'Esiste già un account con questa email: tocca "Entra".',
  'auth/weak-password': 'Per un nuovo account la password deve avere almeno 8 caratteri, con lettere e numeri.', 'auth/invalid-email': 'L\'email non è scritta bene.', 'auth/missing-password': 'Scrivi la password.',
  'auth/network-request-failed': 'Manca la connessione a internet. Riprova quando c\'è campo.', 'auth/too-many-requests': 'Troppi tentativi: aspetta qualche minuto e riprova.',
  'auth/unauthorized-domain': 'Questo indirizzo dell\'app non è autorizzato nel servizio Firebase (vedi la guida, passo "Domini autorizzati").',
  'auth/operation-not-allowed': 'Questo tipo di accesso non è attivo nel servizio Firebase (vedi la guida, passo "Accesso").',
  'auth/user-disabled': 'Questo account è stato disattivato.', 'auth/admin-restricted-operation': 'La creazione di nuovi account è disattivata.',
  'permission-denied': 'Il servizio online ha rifiutato i dati: controlla le regole di sicurezza (vedi la guida).',
  'unavailable': 'Il servizio online non risponde: riprova quando c\'è campo.'
};
const syErr = e => SY_ERR[e && e.code] || SY_ERR[(e && e.code || '').replace('firestore/', '')] || ('Errore: ' + ((e && (e.code || e.message)) || e));
function syLoginError(e) {
  syWaitOff();
  if (!e || ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e.code)) return;
  alert(syErr(e));
}
async function syGoogle() {
  const redirect = async p => {
    syWait(1, 'Vado su Google', 'Scegli il tuo account: poi torni qui da solo');
    try { localStorage.setItem(SY_REDIR, Date.now()); } catch (e) {} // al ritorno si vede subito che sta entrando
    try { await SY.auth.signInWithRedirect(p); } catch (e) { try { localStorage.removeItem(SY_REDIR); } catch (x) {} syLoginError(e); }
  };
  syWait(1, 'Accesso con Google', 'Scegli il tuo account nella finestra di Google', true);
  if (!SY.auth) { try { await syInit(); } catch (e) { syWaitOff(); alert(SY_ERR['auth/network-request-failed']); return; } }
  const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  // Dall'icona sulla schermata Home la finestra di Google non riesce a ridare il risultato all'app (si tornava
  // alla pagina iniziale senza essere entrati): se la pagina di accesso sta sullo stesso indirizzo dell'app
  // (cantiere-in-tasca-pro.web.app) si va a Google e si torna nella stessa pagina.
  if (isStandalone() && window.FB_CONFIG.authDomain === location.hostname) {
    return redirect(p);
  }
  try { await SY.auth.signInWithPopup(p); }
  catch (e) {
    // Alcuni iPhone non aprono la finestra di Google dall'app sulla schermata Home: si prova con il reindirizzamento
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) {
      await redirect(p);
    } else syLoginError(e);
  }
}
const closeSyEmail = () => { const el = document.querySelector('.sy-email'); if (el) { el.remove(); document.body.style.overflow = ''; } };
function syEmailForm() {
  syInit().catch(() => {});
  const el = document.createElement('div');
  el.className = 'sheet-wrap sy-email';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="Accedi con email">
    <div class="sheet-head"><span></span><strong>Accedi con email</strong><button type="button" class="link bold" data-x>Chiudi</button></div>
    <form class="sheet-body">
      <p class="small muted" style="margin:0 0 12px">La prima volta tocca <b>Crea un nuovo account</b>: ti arriverà un'email per confermare l'indirizzo. Sugli altri dispositivi usa la stessa email e password e tocca <b>Entra</b>.</p>
      <label>Email<input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <label>Password<input name="pw" type="password" autocomplete="current-password" placeholder="Almeno 8 caratteri, lettere e numeri"></label>
      <button type="button" class="link small bold" data-reset style="display:block;margin:-6px 0 12px auto">Password dimenticata?</button>
      <div class="small out" data-err style="margin:-4px 0 10px"></div>
      <button type="button" class="btn solid full" data-in>Entra</button>
      <button type="button" class="btn full" data-new style="margin-top:8px">Crea un nuovo account</button>
      <p class="small muted" style="text-align:center;margin:12px 0 0"><a href="privacy.html" style="color:var(--accent)">Informativa privacy</a> · <a href="termini.html" style="color:var(--accent)">Termini e condizioni</a></p>
    </form></div>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  const f = el.querySelector('form'), err = el.querySelector('[data-err]');
  const vals = () => ({ email: f.email.value.trim(), pw: f.pw.value });
  const run = async (fn, btn) => {
    err.textContent = ''; err.className = 'small out'; const v = vals();
    if (!v.email) { err.textContent = 'Scrivi l\'email.'; return; }
    btn.disabled = true;
    try { await syInit(); await fn(v); } catch (e) { err.textContent = syErr(e); } finally { btn.disabled = false; }
  };
  el.querySelector('[data-x]').onclick = closeSyEmail;
  el.addEventListener('click', e => { if (e.target === el) closeSyEmail(); });
  el.querySelector('[data-in]').onclick = e => run(v => SY.auth.signInWithEmailAndPassword(v.email, v.pw), e.currentTarget);
  el.querySelector('[data-new]').onclick = e => run(v => {
    if (v.pw.length < 8 || !/[a-z]/i.test(v.pw) || !/\d/.test(v.pw)) throw { code: 'auth/weak-password' };
    return SY.auth.createUserWithEmailAndPassword(v.email, v.pw);
  }, e.currentTarget);
  el.querySelector('[data-reset]').onclick = async e => {
    const v = vals(), btn = e.currentTarget; err.className = 'small out';
    if (!v.email) { err.textContent = 'Scrivi qui sopra la tua email, poi tocca di nuovo "Password dimenticata?".'; f.email.focus(); return; }
    btn.disabled = true; err.textContent = '';
    try {
      await syInit(); await SY.auth.sendPasswordResetEmail(v.email);
      err.className = 'small in';
      err.textContent = `Se esiste un account con ${v.email}, ti è arrivata un'email con un link per scegliere una nuova password (guarda anche nella posta indesiderata). Dopo averla cambiata torna qui e tocca "Entra".`;
    } catch (er) { err.textContent = syErr(er); } finally { btn.disabled = false; }
  };
}

/* ---------- Conferma dell'email (account creati con email e password) ---------- */
const syNeedsVerify = u => !!u && !u.emailVerified && (u.providerData || []).some(p => p && p.providerId === 'password');
const closeSyVerify = () => { const el = document.querySelector('.sy-verify'); if (el) { el.remove(); document.body.style.overflow = ''; } };
SY.verifySent = SY.verifySent || {};
async function sySendVerify(u, force) {
  if (!force && SY.verifySent[u.uid]) return true;
  try { await u.sendEmailVerification(); SY.verifySent[u.uid] = Date.now(); return true; }
  catch (e) { if (e && e.code === 'auth/too-many-requests') SY.verifySent[u.uid] = SY.verifySent[u.uid] || Date.now(); throw e; }
}
/** Controlla con il server se l'email è stata confermata; se sì entra */
async function syVerifyCheck(quiet) {
  const u = SY.auth && SY.auth.currentUser; if (!u) return;
  try { await u.reload(); } catch (e) { if (!quiet) syVerifyMsg(syErr(e), true); return; }
  const cu = SY.auth.currentUser;
  if (cu && cu.emailVerified) { try { await cu.getIdToken(true); } catch (e) {} closeSyVerify(); syOnUser(cu); }
  else if (!quiet) syVerifyMsg('L\'email non risulta ancora confermata. Apri l\'email che ti abbiamo mandato e tocca il link, poi torna qui e riprova.', true);
}
function syVerifyMsg(t, bad) { const m = document.querySelector('.sy-verify [data-msg]'); if (m) { m.textContent = t; m.className = 'small ' + (bad ? 'out' : 'in'); } }
function syVerifySheet(u) {
  let el = document.querySelector('.sy-verify');
  if (!el) {
    el = document.createElement('div');
    el.className = 'sheet-wrap sy-verify';
    el.innerHTML = `<div class="sheet" role="dialog" aria-label="Conferma la tua email">
      <div class="sheet-head"><span></span><strong>Conferma la tua email</strong><span></span></div>
      <div class="sheet-body">
        <p style="margin:0 0 10px">Ti abbiamo mandato un'email a <b data-em></b>.</p>
        <p class="small muted" style="margin:0 0 10px">Aprila e tocca il link che c'è dentro: serve a dimostrare che l'indirizzo è davvero tuo. Se non la trovi guarda anche nella <b>posta indesiderata (spam)</b>.</p>
        <p class="small muted" style="margin:0 0 12px">Poi torna qui e tocca <b>Ho confermato</b>.</p>
        <div data-msg class="small" style="margin:0 0 10px"></div>
        <button type="button" class="btn solid full" data-ok>Ho confermato</button>
        <button type="button" class="btn full" data-again style="margin-top:8px">Mandami di nuovo l'email</button>
        <button type="button" class="link small" data-out style="display:block;margin:14px auto 0">Esci (ho sbagliato email)</button>
      </div></div>`;
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } };
    el.querySelector('[data-ok]').onclick = e => busy(e.currentTarget, () => syVerifyCheck(false));
    el.querySelector('[data-again]').onclick = e => busy(e.currentTarget, async () => {
      const cu = SY.auth.currentUser; if (!cu) return;
      try { await sySendVerify(cu, true); syVerifyMsg('Email mandata di nuovo a ' + (cu.email || '') + '.'); }
      catch (er) { syVerifyMsg(er && er.code === 'auth/too-many-requests' ? 'Ne abbiamo già mandate diverse: aspetta qualche minuto e controlla anche lo spam.' : syErr(er), true); }
    });
    el.querySelector('[data-out]').onclick = () => { closeSyVerify(); try { SY.auth.signOut(); } catch (e) {} };
  }
  el.querySelector('[data-em]').textContent = u.email || '';
  sySendVerify(u).catch(e => { if (!(e && e.code === 'auth/too-many-requests')) syVerifyMsg(syErr(e), true); });
}
// Quando si torna nell'app dopo aver toccato il link nell'email, si controlla da soli
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.querySelector('.sy-verify')) syVerifyCheck(true); });

/* ---------- Termini e condizioni: si accettano al primo accesso ----------
   Vale per ogni persona (titolare o invitata), prima di entrare in un'impresa. Resta scritto in accettazioni/{uid}_{versione}
   chi ha accettato e quando: si aggiunge e basta. Se termini.html cambia in modo importante, cambiare TERMS_V con la nuova
   data: al prossimo accesso da un telefono nuovo (o dopo un'uscita) li fa accettare di nuovo. */
const TERMS_V = '2026-12-28', TERMS_KEY = 'citpro.termini';
const termsSaved = u => { try { const x = JSON.parse(localStorage.getItem(TERMS_KEY) || 'null'); return x && x.uid === u.uid && x.v === TERMS_V ? x : null; } catch (e) { return null; } };
const termsKeep = x => { try { localStorage.setItem(TERMS_KEY, JSON.stringify(x)); } catch (e) {} };
const termsDoc = u => SY.fs.doc('accettazioni/' + u.uid + '_' + TERMS_V);
/** Manda la ricevuta. Se manca la rete, o il database ha ancora le regole di prima, riprova alla prossima apertura */
async function termsSend(u) {
  const x = termsSaved(u); if (!x || x.sent) return;
  try { await coTimeout(termsDoc(u).set({ uid: u.uid, versione: TERMS_V, email: u.email || '', at: x.at, ts: firebase.firestore.FieldValue.serverTimestamp() }), 8000); }
  catch (e) { try { const d = await coTimeout(termsDoc(u).get({ source: 'server' }), 8000); if (!d.exists) return; } catch (y) { return; } }
  termsKeep(Object.assign(x, { sent: true }));
}
/** true = già accettati o accettati adesso */
async function termsOk(u) {
  if (termsSaved(u)) { termsSend(u); return true; }
  try { const d = await coTimeout(termsDoc(u).get({ source: 'server' }), 8000); if (d.exists) { termsKeep({ uid: u.uid, v: TERMS_V, at: d.data().at, sent: true }); return true; } } catch (e) {}
  syWaitOff();
  const yes = await new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'ask-wrap sy-terms'; el.dataset.updOk = '1'; // si può ricaricare per aggiornare: dopo il riavvio ricompare
    el.innerHTML = `<div class="ask" role="alertdialog" aria-label="Termini e condizioni"><h2>Termini e condizioni</h2>
      <p>In breve:</p>
      <ul class="terms-l">
        <li><b>Che cosa si paga:</b> la <b>chiave</b>, cioè il codice di attivazione dato all'impresa. Fa usare l'app per il tempo scritto nel contratto; l'app non si compra.</li>
        <li><b>Ti ha invitato un'impresa?</b> Non paghi niente.</li>
        <li><b>Documenti:</b> controllali sempre prima di usarli. L'app non invia le fatture elettroniche.</li>
        <li><b>Per lavoro:</b> l'app è per imprese e artigiani, non per uso privato.</li></ul>
      <p class="small">Leggi tutto: <a href="termini.html" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Termini e condizioni</a> · <a href="privacy.html" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Privacy</a></p>
      <label class="check" style="text-align:left;margin:10px 0 0"><input type="checkbox" data-c> Ho letto e accetto i Termini e condizioni</label>
      <button type="button" class="btn solid full" data-ok disabled>Accetto e continuo</button>
      <button type="button" class="link small" data-no style="display:block;margin:14px auto 0">Non accetto: esci dall'account</button></div>`;
    document.body.appendChild(el);
    const ok = el.querySelector('[data-ok]'), done = v => { el.remove(); resolve(v); };
    el.querySelector('[data-c]').onchange = e => { ok.disabled = !e.target.checked; };
    ok.onclick = () => done(true); el.querySelector('[data-no]').onclick = () => done(false);
  });
  if (yes) { termsKeep({ uid: u.uid, v: TERMS_V, at: Date.now(), sent: false }); termsSend(u); syWaitFind(); }
  return yes;
}

/* ---------- Invito ricevuto con un link ---------- */
function coPendingInvite() {
  try { const x = JSON.parse(localStorage.getItem(CO_INVITE_KEY) || 'null'); if (x && x.cid && x.code && Date.now() - (x.at || 0) < 3 * 864e5) return x; } catch (e) {}
  return null;
}
const coClearInvite = () => { try { localStorage.removeItem(CO_INVITE_KEY); } catch (e) {} };
/** Legge "impresa.codice" da un link o da un codice incollato */
function coParseInvite(s) {
  const m = /(?:invito=)?([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9]{20,64})\s*$/.exec(String(s || '').trim());
  return m ? { cid: m[1], code: m[2], at: Date.now() } : null;
}
(() => { // all'apertura dal link: si ricorda l'invito e lo toglie dall'indirizzo
  const m = /[#&?]invito=([A-Za-z0-9_.-]+)/.exec(location.hash + location.search);
  if (!m) return;
  const inv = coParseInvite(m[1]);
  if (inv) try { localStorage.setItem(CO_INVITE_KEY, JSON.stringify(inv)); } catch (e) {}
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
})();

/* ---------- Passaggio dell'impresa a un nuovo titolare ----------
   Se il titolare perde il suo account (o cede l'impresa) il link lo può creare SOLO il proprietario dell'app, da
   "Imprese clienti e codici": #titolare=<codice>, vale una volta e 48 ore (raccolta passaggi/{codice}). Chi lo apre ed
   entra diventa il titolare; nel codice resta scritto chi e quando, così il proprietario dell'app lo vede. */
function coPendingPass() {
  try { const x = JSON.parse(localStorage.getItem(CO_PASS_KEY) || 'null'); if (x && x.code && Date.now() - (x.at || 0) < 3 * 864e5) return x.code; } catch (e) {}
  return null;
}
const coClearPass = () => { try { localStorage.removeItem(CO_PASS_KEY); } catch (e) {} };
(() => {
  const m = /[#&?]titolare=([A-Za-z0-9]{20,64})/.exec(location.hash + location.search);
  if (!m) return;
  try { localStorage.setItem(CO_PASS_KEY, JSON.stringify({ code: m[1], at: Date.now() })); } catch (e) {}
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
})();
async function coClaim(u, code) {
  const pr = SY.fs.doc('passaggi/' + code);
  const s = await coTimeout(pr.get({ source: 'server' })), x = s.exists && s.data();
  if (!x || x.usato) throw { code: 'co/pass-bad' };
  if (x.exp.toMillis() < Date.now()) throw { code: 'co/pass-old' };
  syWaitOff();
  if (!(await askConfirm(`Diventare il titolare di ${x.nome || 'questa impresa'}?`, `Entri come ${u.email || 'nuovo titolare'}: vedrai e gestirai tutto. Chi era titolare prima perde l'accesso. I dati già presenti su questo telefono vengono sostituiti da quelli dell'impresa.`, 'Sì, divento il titolare', 'Annulla', true))) throw { code: 'co/pass-no' };
  syWaitFind();
  const cref = SY.fs.doc('companies/' + x.cid), mref = cref.collection('members').doc(u.uid), TS = firebase.firestore.FieldValue.serverTimestamp();
  let old = ''; try { const m = await mref.get(); if (m.exists) old = m.data().mid; } catch (e) {}
  const name = (u.displayName || u.email || 'Titolare').slice(0, 200), b = SY.fs.batch();
  b.update(cref, { owner: u.uid, pass: code });
  b.set(mref, { uid: u.uid, mid: BOSS, name, email: u.email || '', role: BOSS, lv: {}, active: true, code: '' });
  b.update(pr, { usato: TS, da: u.uid, email: u.email || '' });
  await coTimeout(b.commit());
  SY.claim = { name, email: u.email || '', old: old === BOSS ? '' : old };
  return { cid: x.cid, cname: x.nome || '', mid: BOSS, role: BOSS, name, owner: true, claimed: true };
}
/** Il vecchio titolare apre l'app dopo il passaggio: non è più sua. Si controlla che sia davvero così prima di togliere i dati */
async function coOwnerGone() {
  const st = SY.st;
  try { const c = await SY.fs.doc('companies/' + st.cid).get({ source: 'server' }); if (!c.exists || c.data().owner === st.uid) return; }
  catch (e) { if (!/permission-denied/.test((e && e.code) || '') || (await coEnabled(st.cid)) !== true) return; } // senza rete o impresa sospesa: non si tocca niente
  if (SY.st === st) coGone('La titolarità di ' + (st.cname || 'questa impresa') + ' è passata a un\'altra persona: i dati dell\'impresa sono stati tolti da questo telefono.');
}

const coActSaved = () => { try { return localStorage.getItem(CO_ACT_KEY) || ''; } catch (e) { return ''; } };
(() => { // link del proprietario dell'app con il codice di attivazione: il codice si scrive da solo in "Crea l'impresa"
  const m = /[#&?]attiva=([A-Za-z0-9]{20,64})/.exec(location.hash + location.search);
  if (!m) return;
  try { localStorage.setItem(CO_ACT_KEY, m[1]); } catch (e) {}
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
})();

/* ---------- Collegamento di questo telefono all'impresa ---------- */
const CO_ERR = {
  'co/pass-bad': 'Questo link per diventare titolare non è valido o è già stato usato. Chiedine uno nuovo a chi ti ha dato l\'app.',
  'co/pass-old': 'Questo link per diventare titolare è scaduto (vale 48 ore). Chiedine uno nuovo a chi ti ha dato l\'app.',
  'co/pass-no': 'Hai annullato il passaggio.',
  'co/invite-missing': 'Questo invito non è più valido: è già stato usato oppure il titolare l\'ha ritirato. Chiedigliene uno nuovo.',
  'co/invite-expired': 'Questo invito è scaduto (vale 24 ore). Chiedi al titolare di mandartene uno nuovo.',
  'co/code-bad': 'Il codice di attivazione non è giusto oppure è già stato usato. Controllalo, o chiedilo a chi ti ha dato l\'app.',
  'co/noindex': 'Non riesco a cercare la tua impresa: nel database manca un\'impostazione (l\'indice "members / uid", vedi la guida dell\'account). Non creare un\'impresa nuova: avvisa chi ti ha dato l\'app.',
  'co/off': 'Questa impresa non è abilitata a usare l\'app (o è sospesa). Chiedi a chi ti ha dato l\'app.'
};
const coActCode = s => { const m = /^[A-Za-z0-9_-]{6,64}$/.exec(String(s || '').replace(/\s+/g, '')); return m ? m[0] : ''; };
/** L'impresa è abilitata dal proprietario dell'app? (false = no o sospesa, null = non si sa) */
async function coEnabled(cid) {
  try { const d = await SY.fs.doc('abilitate/' + cid).get(); return d.exists && d.data().attiva !== false; } catch (e) { return null; }
}
/* L'ultima impresa usata su questo telefono da questo account: rientrando la si ritrova leggendo la propria
   scheda (members/{uid}), anche se la ricerca generale non funziona (per esempio senza l'indice del database). */
const CO_LAST_KEY = 'citpro.lastco';
function coRemember(uid, cid) { try { localStorage.setItem(CO_LAST_KEY, JSON.stringify({ uid, cid })); } catch (e) {} }
async function coFindLast(u) {
  let x; try { x = JSON.parse(localStorage.getItem(CO_LAST_KEY) || 'null'); } catch (e) {}
  if (!x || x.uid !== u.uid || !x.cid) return null;
  try {
    const d = await SY.fs.doc('companies/' + x.cid + '/members/' + u.uid).get();
    if (!d.exists || d.data().active === false) return null;
    const m = d.data(); let cname = '';
    try { const c = await SY.fs.doc('companies/' + x.cid).get(); cname = c.exists ? c.data().name : ''; } catch (e) {}
    return { cid: x.cid, cname, mid: m.mid, role: m.role, name: m.name, owner: m.mid === BOSS, existing: true };
  } catch (e) { return null; }
}
/** Cerca l'impresa di cui questa persona fa parte */
async function coFind(u, cid) {
  if (!cid) { const last = await coFindLast(u); if (last) return last; }
  let q;
  try { q = await SY.fs.collectionGroup('members').where('uid', '==', u.uid).get(); }
  catch (e) { // manca l'indice members.uid nel database: NON si propone "Crea l'impresa" (ne nascerebbe una nuova vuota)
    if (/failed-precondition/.test((e && e.code) || '')) { const m = /https:\/\/\S+/.exec((e && e.message) || ''); try { console.warn('Indice mancante: ' + (m ? m[0] : '')); } catch (x) {} throw { code: 'co/noindex' }; }
    throw e;
  }
  const all = q.docs.map(d => Object.assign({ cid: d.ref.parent.parent.id }, d.data())).filter(x => x.active !== false);
  const x = all.find(m => m.cid === cid) || all.find(m => m.mid === BOSS) || all[0];
  if (!x) return null;
  let cname = ''; try { const c = await SY.fs.doc('companies/' + x.cid).get(); cname = c.exists ? c.data().name : ''; } catch (e) {}
  return { cid: x.cid, cname, mid: x.mid, role: x.role, name: x.name, owner: x.mid === BOSS, existing: true };
}
/** Accetta l'invito: diventa la persona della squadra scelta dal titolare. Il codice non vale più. */
async function coAccept(u, inv) {
  const ir = SY.fs.doc('companies/' + inv.cid + '/invites/' + inv.code);
  let s; try { s = await ir.get(); } catch (e) { throw { code: 'co/invite-missing' }; }
  if (!s.exists) throw { code: 'co/invite-missing' };
  const x = s.data();
  if (x.exp && x.exp.toMillis() < Date.now()) throw { code: 'co/invite-expired' };
  const b = SY.fs.batch();
  b.set(SY.fs.doc('companies/' + inv.cid + '/members/' + u.uid), { uid: u.uid, mid: x.mid, name: x.name, email: u.email || '', role: x.role, lv: x.lv, active: true, code: inv.code });
  b.delete(ir);
  try { await b.commit(); } catch (e) { if ((await coEnabled(inv.cid)) === false) throw { code: 'co/off' }; throw e; }
  let cname = ''; try { const c = await SY.fs.doc('companies/' + inv.cid).get(); cname = c.exists ? c.data().name : ''; } catch (e) {}
  return { cid: inv.cid, cname, mid: x.mid, role: x.role, name: x.name, owner: false };
}
/** Crea l'impresa con il codice di attivazione (che ne diventa l'id): chi la crea ne è il titolare */
async function coCreate(u, name, code) {
  if (!code && SY.appOwner) { // il proprietario dell'app non ha bisogno del codice: se lo crea da solo
    code = coCode();
    await coTimeout(SY.fs.doc('abilitate/' + code).set({ nome: name.slice(0, 200), attiva: true, creato: firebase.firestore.FieldValue.serverTimestamp() }));
  }
  if (!code || (await coEnabled(code)) === false) throw { code: 'co/code-bad' };
  const cref = SY.fs.collection('companies').doc(code), b = SY.fs.batch();
  const bm = bossMember(), me1 = (bm && bm.name && bm.name !== 'Titolare') ? bm.name : (u.displayName || 'Titolare');
  b.set(cref, { name, owner: u.uid, created: firebase.firestore.FieldValue.serverTimestamp() });
  b.set(cref.collection('members').doc(u.uid), { uid: u.uid, mid: BOSS, name: me1.slice(0, 200), email: u.email || '', role: BOSS, lv: {}, active: true, code: '' });
  try { await b.commit(); } catch (e) { if (/permission-denied/.test((e && e.code) || '')) throw { code: 'co/code-bad' }; throw e; }
  try { localStorage.removeItem(CO_ACT_KEY); } catch (e) {}
  const biz = db.settings.biz || (db.settings.biz = {}); if (!biz.name) biz.name = name;
  return { cid: cref.id, cname: name, mid: BOSS, role: BOSS, name: me1, owner: true };
}
/** Dopo l'accesso, se la persona non fa ancora parte di un'impresa */
async function coAskStart(u) {
  if (SY.admP) await SY.admP.catch(() => {});
  const own = !!SY.appOwner;
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'ask-wrap';
    el.dataset.updOk = '1'; // si può ricaricare per aggiornare: dopo il riavvio la finestra ricompare
    const biz = (db.settings.biz && db.settings.biz.name) || '';
    el.innerHTML = `<div class="ask" role="alertdialog" aria-label="La tua impresa" style="max-height:calc(100vh - 48px);overflow-y:auto">
      <div class="ask-icon q">🏗️</div><h2>Benvenuto${u.displayName ? ', ' + esc(u.displayName.split(' ')[0]) : ''}!</h2>
      <p><b>Sei il titolare?</b> Crea la tua impresa: poi inviti la tua squadra da Account (il cerchio in alto a destra) → La squadra.</p>
      <label style="text-align:left">Nome dell'impresa<input data-n value="${esc(biz)}" placeholder="Es. Rossi Impianti srl"></label>
      ${own ? `<p class="small">🔑 Sei il proprietario dell'app: <b>a te il codice non serve</b>.</p>` : `<label style="text-align:left">Codice di attivazione (la tua chiave)<input data-k value="${esc(coActSaved())}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Te lo dà chi ti ha dato l'app"></label><p class="small muted" style="text-align:left;margin:-6px 0 12px">Il pagamento riguarda questa chiave: dà il diritto di usare l'app per il tempo scritto nel contratto. Vale per una sola impresa: non darla ad altri.</p>`}
      <button type="button" class="btn solid full" data-new>Crea l'impresa (sono il titolare)</button>
      <div class="wel-or" style="margin:16px 0"><span>oppure</span></div>
      <p><b>Lavori in un'impresa?</b> Apri il link che ti ha mandato il titolare, oppure incollalo qui.</p>
      <label style="text-align:left">Link o codice d'invito<input data-c autocapitalize="off" spellcheck="false" placeholder="Incolla qui il link"></label>
      <div class="small out" data-err></div>
      <button type="button" class="btn full" data-join>Entra con l'invito</button>
      ${own ? `<button type="button" class="btn full" data-adm style="margin-top:8px">🔑 Imprese clienti e codici</button>` : ''}
      <button type="button" class="btn danger full" data-x style="margin-top:8px">Annulla, esci dall'account</button></div>`;
    document.body.appendChild(el);
    const err = el.querySelector('[data-err]');
    if (own) el.querySelector('[data-adm]').onclick = () => admOpen();
    el.querySelector('[data-new]').onclick = () => {
      const n = el.querySelector('[data-n]').value.trim();
      if (!n) { err.textContent = 'Scrivi il nome dell\'impresa.'; el.querySelector('[data-n]').focus(); return; }
      const k = own ? '' : coActCode(el.querySelector('[data-k]').value);
      if (!k && !own) { err.textContent = 'Scrivi il codice di attivazione: te lo dà chi ti ha dato l\'app.'; el.querySelector('[data-k]').focus(); return; }
      el.remove(); resolve({ name: n.slice(0, 200), key: k });
    };
    el.querySelector('[data-join]').onclick = () => {
      const inv = coParseInvite(el.querySelector('[data-c]').value);
      if (!inv) { err.textContent = 'Il link o il codice non è giusto: copialo tutto dal messaggio del titolare.'; return; }
      el.remove(); resolve(inv);
    };
    el.querySelector('[data-x]').onclick = () => { el.remove(); resolve(null); };
  });
}
/** Il titolare entra da un altro telefono che ha già dei dati */
function coAskOwnerMode(n, cname) {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'ask-wrap';
    el.innerHTML = `<div class="ask" role="alertdialog" aria-label="Dati su questo telefono">
      <div class="ask-icon q">?</div><h2>Su questo telefono ci sono già ${n} sched${n === 1 ? 'a' : 'e'}</h2>
      <p>Stai entrando nell'impresa <b>${esc(cname || '')}</b>. Ho già salvato una copia di sicurezza dei dati di questo telefono.</p>
      <button type="button" class="btn solid full" data-m="account">Usa solo i dati dell'impresa</button>
      <div class="small muted" style="margin:2px 0 10px">Le schede di questo telefono vengono tolte (restano nella copia).</div>
      <button type="button" class="btn full" data-m="merge">Unisci: porta anche queste nell'impresa</button>
      <div class="small muted" style="margin:2px 0 10px">Tutta la squadra, secondo i permessi, le vedrà.</div>
      <button type="button" class="btn danger full" data-m="">Annulla, non entrare</button></div>`;
    document.body.appendChild(el);
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { el.remove(); resolve(b.dataset.m); });
  });
}
const coCount = () => SYNC_COLLS.reduce((s, c) => s + (db[c] || []).length, 0);
async function coLink(u) {
  syWaitFind();
  try { await coLinkGo(u); } finally { if (syncOn() && SY.st.uid === u.uid && syWaitEl()) syWaitData(); else syWaitOff(); }
}
async function coLinkGo(u) {
  SY.linking = true; syStatus('linking');
  try {
    if (!dbReady) await new Promise(r => { const w = () => dbReady ? r() : setTimeout(w, 200); w(); });
    flushSave();
    if (!(await termsOk(u))) {
      if (syncOn() && SY.st.uid === u.uid) { coClearPass(); coClearInvite(); throw { code: 'co/pass-no' }; } // era già collegato: resta com'era
      SY.linking = false; try { await SY.auth.signOut(); } catch (e) {} syStatus('off'); render(); return;
    }
    let found = null;
    const inv = coPendingInvite(), pass = coPendingPass();
    if (pass) {
      try { found = await coClaim(u, pass); }
      catch (e) { if (/^co\//.test((e && e.code) || '')) coClearPass(); throw e; } // senza rete il link resta valido: si riprova
      coClearPass();
    } else if (inv) {
      try { found = await coAccept(u, inv); }
      catch (e) { found = await coFind(u, inv.cid).catch(() => null); if (!found) { coClearInvite(); throw e; } }
      coClearInvite();
    } else found = await coFind(u);
    if (!found) {
      if (SY.admP) await SY.admP.catch(() => {});
      syWaitOff(); const ch = await coAskStart(u);
      if (!ch) { SY.linking = false; try { await SY.auth.signOut(); } catch (e) {} syStatus('off'); render(); return; }
      syWait(2, 'Sto entrando…', ch.code ? 'Ti collego all\'impresa' : 'Preparo la tua impresa');
      found = ch.code ? await coAccept(u, ch) : await coCreate(u, ch.name, ch.key);
    }
    // copia di sicurezza dei dati di questo telefono, prima di qualsiasi cambiamento
    SY.backupAt = Date.now();
    await idbSet('presync', JSON.stringify({ at: SY.backupAt, email: u.email || '', data: db }));
    let clear = found.claimed || !found.owner || (db.settings.owner && db.settings.owner !== u.uid);
    if (found.owner && found.existing && !clear && coCount()) {
      syWaitOff(); const m = await coAskOwnerMode(coCount(), found.cname); if (m) syWaitFind();
      if (!m) { SY.linking = false; try { await SY.auth.signOut(); } catch (e) {} syStatus('off'); render(); return; }
      clear = m === 'account';
    }
    if (clear) await syClearDevice();
    SY.parts.clear(); SY.joined.clear(); SY.invites.clear(); SY.gone = false; SY.base = new Map(); SY.baseLoaded = true;
    coRemember(u.uid, found.cid);
    SY.st = { uid: u.uid, email: u.email || '', cid: found.cid, cname: found.cname, mid: found.mid, role: found.role, name: found.name, owner: !!found.owner, h: {}, by: {}, att: {} };
    if (found.owner) { const bm = bossMember(); if (bm && (!bm.name || bm.name === 'Titolare') && found.name) bm.name = found.name; }
    setMe(null);
    db.settings.owner = u.uid;
    SY.linking = false;
    await sySaveState(true);
    save(); render();
    toast(found.owner ? `Sei il titolare di ${found.cname || 'questa impresa'} ✓` : `Sei entrato in ${found.cname || 'impresa'} come ${roleName(found.role)} ✓`);
    syListen();
  } catch (e) {
    if (syncOn() && SY.st.uid === u.uid && !SY.claim && /^co\/pass/.test((e && e.code) || '')) { // passaggio non riuscito, ma era già collegato: resta com'era
      SY.linking = false; if (!SY.baseLoaded) { await coLoadBases(); SY.baseLoaded = true; }
      syWaitOff(); if (e.code !== 'co/pass-no') alert(CO_ERR[e.code]);
      syStatus('ok'); syListen(); return;
    }
    SY.linking = false; SY.st = null; await sySaveState(true);
    syStatus('off');
    try { await SY.auth.signOut(); } catch (e2) {}
    syWaitOff();
    alert('Non sono riuscito a entrare nell\'impresa. ' + (CO_ERR[e && e.code] || syErr(e)) + '\nI dati di questo telefono non sono stati toccati.');
    render();
  }
}
/* Toglie da questo dispositivo i dati dell'impresa (online restano): così chi entra dopo,
   con un altro account, non li vede. */
async function syClearDevice() {
  const keep = { trade: db.settings.trade, trialStart: db.settings.trialStart, hideInstall: db.settings.hideInstall };
  const att = allAttIds();
  db = normalize(); Object.assign(db.settings, keep); histReset();
  save();
  for (const id of att) { idbDel('att:' + id).catch(() => {}); idbDel('th:' + id).catch(() => {}); }
  if (typeof phThumbs !== 'undefined') phThumbs.clear();
}
async function syLogout(silent) {
  let n = SY.user && syncOn() ? syChanges().length : 0;
  if (n && navigator.onLine !== false && !silent) { // prova a inviare le ultime modifiche prima di uscire
    toast('Invio delle ultime modifiche…');
    // se un invio è già in corso syPush() non fa niente: prima si aspetta che finisca, altrimenti direbbe per sbaglio che manca la rete (v34)
    const till = Date.now() + 8000, left = () => Math.max(0, till - Date.now());
    while ((SY.busy || SY.waiting > 0) && left()) await new Promise(r => setTimeout(r, 100));
    await Promise.race([syPush(), new Promise(r => setTimeout(r, left()))]);
    n = SY.user && syncOn() ? syChanges().length : 0;
  }
  if (SY.user && syncOn() && !silent && navigator.onLine !== false) await Promise.race([coLogPush(SY.st, true), new Promise(r => setTimeout(r, 5000))]).catch(() => {}); // anche le ultime righe della cronologia
  const msg = n
    ? `ATTENZIONE: ${n} modific${n === 1 ? 'a non è ancora stata inviata' : 'he non sono ancora state inviate'} all'impresa (${licLocked() ? 'la chiave è scaduta' : 'manca la rete'}). Se esci ora andranno perse: meglio aspettare ${licLocked() ? 'il rinnovo' : 'di avere campo'} e riprovare.`
    : 'I dati restano al sicuro nell\'account dell\'impresa e vengono tolti da questo telefono. Rientrando li ritrovi.';
  if (!silent && !(await askConfirm('Uscire dall\'account?', msg, n ? 'Esci comunque' : 'Esci dall\'account', 'Annulla'))) return;
  if (SY.st && SY.st.cid) coRemember(SY.st.uid, SY.st.cid); // per ritrovare subito l'impresa quando rientra
  SY.off = false;
  syUnlisten(); SY.st = null; SY.parts.clear(); SY.joined.clear(); SY.invites.clear(); await sySaveState(true);
  setMe(null);
  try { if (SY.auth) await SY.auth.signOut(); } catch (e) {}
  await syClearDevice();
  delete db.settings.trade; delete db.settings.trialStart; delete db.settings.owner; delete db.settings.team; save();
  if (typeof W !== 'undefined') W.step = null;
  if (typeof applyTheme === 'function') applyTheme(true);
  syStatus('off'); render(); if (!silent) toast('Sei uscito dall\'account');
}

/* ---------- Invio delle modifiche ---------- */
function syChanges() {
  const loc = coLocal(), h = SY.st.h, ops = [];
  loc.forEach((v, p) => { if (h[p] !== v.h && coCanWrite(v.sub, false) && !coFrozen(p)) ops.push([p, v]); });
  for (const p of Object.keys(h)) {
    if (loc.has(p) || p === 'settings/main') continue;
    if (coCanWrite(p.slice(0, p.indexOf('/')), true)) ops.push([p, null]); else delete h[p];
  }
  return ops;
}
/** Fattura già emessa: la cambia solo il titolare (come nelle regole del database) */
const coFrozen = p => !SY.st.owner && p.startsWith('fatture/') && /"status":"emessa"/.test(SY.base.get(p) || '');
function sySchedule(ms) {
  if (!SY.user || !syncOn() || SY.linking) return;
  clearTimeout(SY.timer); SY.timer = setTimeout(syPush, ms);
}
function syncAfterSave() { if (syncOn() && SY.user) sySchedule(2500); }
const coTimeout = (p, ms = 20000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'unavailable' }), ms))]);
async function coWrite([p, v], st) {
  const by = st.by[p] || st.uid, crew = v ? v.crew : (coCs(p) || ['*']), tj = v ? '' : coTrashJ(p);
  const TS = firebase.firestore.FieldValue.serverTimestamp();
  try { await coTimeout(coDoc(p).set(v ? { j: v.j, ts: TS, del: false, crew, by } : { j: tj, ts: TS, del: true, crew, by })); if (!v) coTrashSent(p); }
  catch (e) { if (!/permission/.test((e && e.code) || '')) throw e; SY.denied++; }
  if (v) { st.h[p] = v.h; st.by[p] = by; coCsSet(p, crew); coSetBase(p, v.j); } else { delete st.h[p]; coSetBase(p, null); }
}
/* ---------- Cestino dell'impresa (cestino.js) ----------
   Il segnaposto "del" conserva il contenuto della parte eliminata: il titolare la ritrova nel cestino per 30 giorni. */
const coTrashOf = p => { const i = p.indexOf('/'), kind = coKindOf(p.slice(0, i)), id = p.slice(i + 1); return (db.trash || []).find(x => x.kind === kind && x.id === id); };
function coTrashJ(p) {
  const x = coTrashOf(p), sub = p.slice(0, p.indexOf('/')); let j = SY.base.get(p) || '';
  if (x) { const part = coSplit(x.kind, x.rec).find(y => y[0] === sub); if (part) j = coJson(part[1]); }
  return j.length < 1000000 ? j : '';
}
/** Segnaposto arrivato online: quando ci sono tutte le parti la scheda esce dal cestino di questo telefono */
function coTrashSent(p) {
  const x = coTrashOf(p); if (!x) return;
  const left = coSubs(x.kind).some(s => s + '/' + x.id !== p && SY.st.h[s + '/' + x.id] !== undefined && coCanWrite(s, true));
  if (!left) { db.trash = db.trash.filter(y => y !== x); clearTimeout(SY.trT); SY.trT = setTimeout(save, 1000); }
}
const coTrashItem = (kind, d) => {
  const x = d.data(); if (!x.del || !x.j) return null;
  let rec; try { rec = JSON.parse(x.j); } catch (e) { return null; }
  if (!rec || typeof rec !== 'object' || rec.id !== d.id || !recSafe(rec)) return null;
  return { kind, id: d.id, at: (rec._del && rec._del.at) || (x.ts && x.ts.toMillis ? x.ts.toMillis() : 0), rec, by: x.by, crew: x.crew || [] };
};
/** (titolare) Le schede eliminate da tutta la squadra */
async function coTrashList() {
  const q = await coTimeout(Promise.all(SYNC_COLLS.map(k => coCol(k).where('del', '==', true).get({ source: 'server' }))));
  return q.flatMap((s, i) => s.docs.map(d => coTrashItem(SYNC_COLLS[i], d)).filter(Boolean));
}
/** Aggiunge alle schede da recuperare le parti separate (cliente e prezzi) */
async function coTrashFull(items) {
  const out = [];
  for (let i = 0; i < items.length; i += 20) out.push(...await coTimeout(Promise.all(items.slice(i, i + 20).map(async x => {
    if (!x.by) return x; // eliminata su questo telefono e non ancora inviata: è già intera
    const rec = Object.assign({}, x.rec), pby = {};
    for (const a of recAttIds(rec)) if (!(await idbGet('att:' + a).catch(() => 1))) delete SY.st.att[a]; // foto da riscaricare
    for (const s of coSubs(x.kind).slice(1)) {
      const d = await coDoc(s + '/' + x.id).get({ source: 'server' }); if (!d.exists) continue;
      pby[s] = d.data().by;
      let r = null; try { r = JSON.parse(d.data().j); } catch (e) {}
      if (r && recSafe(r)) coFields(s).forEach(k => { if (k in r) rec[k] = r[k]; });
    }
    return Object.assign({}, x, { rec, pby });
  }))));
  return out;
}
/** L'autore di una scheda non cambia mai: recuperandola si riscrive con lo stesso */
function coRestoreMeta(x) {
  if (!syncOn()) return;
  for (const s of coSubs(x.kind)) { const p = s + '/' + x.id, by = s === x.kind ? x.by : (x.pby || {})[s]; if (by) SY.st.by[p] = by; coCsSet(p, x.crew); delete SY.st.h[p]; }
  sySaveState();
}
/** (titolare) Svuota davvero le schede: il segnaposto resta, senza contenuto */
async function coTrashPurge(items) {
  const TS = firebase.firestore.FieldValue.serverTimestamp();
  for (const x of items) for (const s of coSubs(x.kind)) {
    const ref = coDoc(s + '/' + x.id), d = await coTimeout(ref.get({ source: 'server' })); if (!d.exists) continue;
    if (s === x.kind && !d.data().del) break; // nel frattempo recuperata
    if (!d.data().del || d.data().j) await coTimeout(ref.set({ j: '', ts: TS, del: true, crew: d.data().crew, by: d.data().by }));
  }
}

/** Mette nella scheda del telefono una parte (scheda, cliente o prezzi) unita con quella dell'impresa */
function coPutPart(kind, sub, cur, m) {
  if (sub === kind) { const keep = {}; coSubs(kind).slice(1).forEach(s2 => coFields(s2).forEach(k => { if (k in cur) keep[k] = cur[k]; })); Object.keys(cur).forEach(k => delete cur[k]); Object.assign(cur, m, keep); }
  else { const f = coFields(sub); f.forEach(k => delete cur[k]); f.forEach(k => { if (k in m) cur[k] = m[k]; }); }
}
/** Modifica di una scheda già online: si legge com'è ora; se un altro l'ha appena cambiata, le due modifiche
    si uniscono campo per campo invece di cancellarsi a vicenda (due persone che salvano nello stesso momento) */
async function coWriteTx([p, v], st) {
  const sub = p.slice(0, p.indexOf('/')), id = p.slice(sub.length + 1), kind = coKindOf(sub), bj = SY.base.get(p);
  const ref = coDoc(p), by = st.by[p] || st.uid, TS = firebase.firestore.FieldValue.serverTimestamp();
  let out = v, merged = null;
  try {
    await coTimeout(SY.fs.runTransaction(async tx => {
      const d = await tx.get(ref), x = d.exists ? d.data() : null;
      out = v; merged = null;
      if (x && !x.del && bj && x.j !== bj && x.j !== v.j) {
        let r = null; try { r = JSON.parse(x.j); } catch (e) {}
        if (r && r.id === id && recSafe(r)) { merged = syMerge3(JSON.parse(bj), JSON.parse(v.j), r); const j = coJson(merged); out = { j, crew: v.crew, h: coH(j, v.crew) }; }
      }
      tx.set(ref, { j: out.j, ts: TS, del: false, crew: out.crew, by });
    }), 30000);
  } catch (e) { if (!/permission/.test((e && e.code) || '')) throw e; SY.denied++; return; }
  st.h[p] = out.h; st.by[p] = by; coCsSet(p, out.crew); coSetBase(p, out.j);
  if (merged) { const cur = coCur(kind, id); if (cur) { histScan(); coPutPart(kind, sub, cur, merged); histMark(kind, id); SY.merged = true; } }
}
/** Invio di un gruppo in un colpo solo: false se il database ne ha rifiutato qualcuno */
async function coWriteBatch(part, st) {
  const TS = firebase.firestore.FieldValue.serverTimestamp(), b = SY.fs.batch(), done = [];
  for (const [p, v] of part) {
    const by = st.by[p] || st.uid, crew = v ? v.crew : (coCs(p) || ['*']);
    b.set(coDoc(p), v ? { j: v.j, ts: TS, del: false, crew, by } : { j: coTrashJ(p), ts: TS, del: true, crew, by });
    done.push([p, v, by, crew]);
  }
  try { await coTimeout(b.commit(), 60000); }
  catch (e) { if (/permission/.test((e && e.code) || '')) return false; throw e; }
  for (const [p, v, by, crew] of done) {
    if (v) { st.h[p] = v.h; st.by[p] = by; coCsSet(p, crew); coSetBase(p, v.j); } else { delete st.h[p]; coSetBase(p, null); coTrashSent(p); }
  }
  return true;
}
async function syPush() {
  clearTimeout(SY.timer);
  if (!SY.user || !syncOn() || SY.linking || !dbReady || SY.gone) return;
  if (licLocked()) { SY.pending = 0; syStatus('ok'); return; } // chiave scaduta: le modifiche di prima restano sul telefono e partono dopo il rinnovo
  if (SY.waiting > 0) { sySchedule(1500); return; } // prima si aspetta di aver ricevuto i dati dell'impresa
  if (SY.busy) { SY.dirty = true; return; }
  SY.busy = true; SY.dirty = false;
  const st = SY.st;
  if (db.settings.owner !== st.uid) db.settings.owner = st.uid;
  try {
    if (navigator.onLine === false) { SY.pending = syChanges().length; syStatus(SY.pending ? 'sending' : 'ok'); return; }
    await syPushAtt();
    const all = syChanges().filter(([, v]) => !(v && v.j.length > 1000000));
    SY.pending = all.length;
    if (all.length) syStatus('sending');
    // modifiche a schede già online (un altro può averle appena cambiate): una per una, con il controllo
    const upd = all.filter(([p, v]) => v && st.h[p] !== undefined && SY.base.has(p)), us = new Set(upd), ops = all.filter(o => !us.has(o));
    SY.merged = false;
    for (let i = 0; i < upd.length; i += 10) {
      await Promise.all(upd.slice(i, i + 10).map(o => coWriteTx(o, st)));
      if (SY.st !== st) return;
      SY.pending = Math.max(0, SY.pending - Math.min(10, upd.length - i));
    }
    if (SY.merged) { SY.merged = false; coRendered(); }
    // a gruppi di 100 in un solo invio; se il database ne rifiuta uno, quel gruppo si rimanda uno per uno
    for (let i = 0; i < ops.length; i += 100) {
      const part = ops.slice(i, i + 100);
      if (!(await coWriteBatch(part, st))) await Promise.all(part.map(o => coWrite(o, st)));
      if (SY.st !== st) return;
      SY.pending = Math.max(0, SY.pending - part.length);
      sySaveState();
    }
    if (st.owner) await coSyncMembers();
    await coLogPush(st);
    if (st.owner) histPurge(st).catch(() => {});
    usoPush(st);
    if (SY.denied) { toast(`${SY.denied === 1 ? 'Una modifica non è stata accettata' : SY.denied + ' modifiche non sono state accettate'}: non hai il permesso.`); SY.denied = 0; }
    SY.lastOk = Date.now(); SY.err = ''; syStatus('ok');
  } catch (e) {
    const off = navigator.onLine === false || /unavailable|offline/i.test((e && (e.code || e.message)) || '');
    SY.err = syErr(e); syStatus(off ? 'sending' : 'error');
    SY.dirty = true;
    clearTimeout(SY.timer); SY.timer = setTimeout(syPush, off ? 15000 : 30000);
  } finally {
    SY.busy = false;
    if (SY.dirty && SY.st === st) sySchedule(1000);
  }
}
/** (titolare) Le persone entrate con l'account: nome, ruolo, permessi e "attivo" come nella Squadra */
async function coSyncMembers() {
  for (const [mid, x] of SY.joined) {
    if (mid === BOSS || x.uid === SY.st.uid) continue;
    const m = member(mid);
    if (!m) { try { await coDoc('members/' + x.uid).delete(); SY.joined.delete(mid); } catch (e) {} continue; } // tolta dalla squadra: potrà essere invitata di nuovo
    const want = { name: m.name, role: m.role, lv: coLv(m), active: m.active !== false };
    const d = x.d;
    if (Object.keys(want).every(k => k === 'lv' ? coJson(d.lv || {}) === coJson(want.lv) : d[k] === want[k])) continue;
    const nd = Object.assign({}, d, want);
    try { await coDoc('members/' + x.uid).set(nd); x.d = nd; } catch (e) {}
  }
}

/* ---------- Ricezione dei dati dell'impresa ---------- */
function syUnlisten() { SY.unsubs.forEach(f => { try { f(); } catch (e) {} }); SY.unsubs = []; SY.waiting = 0; }
const coReadSubs = () => SYNC_COLLS.flatMap(coSubs).filter(coCanRead);
/* Arrivi dall'impresa: la prima volta (e una volta a settimana) tutto l'elenco, poi solo le schede cambiate
   dall'ultima volta (campo ts, l'ora del server). Così aprire l'app non rilegge 2 anni di schede (letture a pagamento). */
const coListenKey = subs => subs.join(',') + (SY.st && !SY.st.owner && can('vede') ? '|tutti' : '');
// chi vede tutto (titolare, amministrazione): elenco intero una volta a settimana, poi solo le novità
const CO_FULL_EVERY = 7 * 864e5, CO_OVERLAP = 0; // l'ora salvata è arrotondata al millesimo: le schede dell'ultimo istante si rileggono comunque
function syListen() {
  syUnlisten();
  if (!SY.user || !syncOn() || SY.gone) return;
  const st = SY.st, subs = coReadSubs(), first = new Set(), gen = (SY.gen = (SY.gen || 0) + 1);
  if (!st.owner) { histScan(); coPrune(subs); histReset(); }
  st.since = st.since || {}; st.full = st.full || {};
  SY.listening = coListenKey(subs);
  SY.waiting = subs.length + 1;
  const live = () => SY.st === st && SY.gen === gen;
  const done = k => { if (first.has(k)) return; first.add(k); SY.waiting--; next(); if (!SY.waiting) { syPullMissingAtt(); sySchedule(300); } };
  const fail = e => {
    if (!live()) return;
    SY.err = syErr(e); syStatus('error');
    if (/permission-denied/.test((e && e.code) || '')) coEnabled(st.cid).then(on => { if (on === false && live()) { SY.err = CO_ERR['co/off']; syStatus('error'); if (!SY.off) { SY.off = true; coRendered(); } } });
    syUnlisten(); SY.waiting = 1; // niente invii finché non si sono ricevuti di nuovo i dati
    setTimeout(() => { if (live() && !SY.unsubs.length) syListen(); }, 30000);
  };
  // la propria scheda: se il titolare toglie l'accesso o cambia il ruolo
  // senza rete Firebase risponde "dalla memoria" (vuota): quelle risposte non valgono, si aspetta il server
  const MD = { includeMetadataChanges: true };
  SY.unsubs.push(coDoc('members/' + st.uid).onSnapshot(MD, d => { if (SY.st === st && !d.metadata.fromCache) coMeDoc(d); }, () => {}));
  SY.unsubs.push(SY.fs.doc('abilitate/' + st.cid).onSnapshot(MD, d => { if (live() && !d.metadata.fromCache && d.exists) licDoc(d.data()); }, () => {})); // scadenza della chiave
  if (st.owner) {
    SY.unsubs.push(coCol('members').onSnapshot(MD, s => { if (s.metadata.fromCache) return; SY.joined.clear(); s.forEach(d => { const x = d.data(); if (x.mid === BOSS && d.id !== st.uid) { d.ref.delete().catch(() => {}); return; } SY.joined.set(x.mid, { uid: d.id, d: x }); }); coTeamRefresh(); sySchedule(800); }, () => {}));
    SY.unsubs.push(coCol('invites').onSnapshot(MD, s => { if (s.metadata.fromCache) return; SY.invites.clear(); s.forEach(d => { const x = d.data(); SY.invites.set(x.mid, { code: d.id, exp: x.exp ? x.exp.toMillis() : 0 }); }); coTeamRefresh(); }, () => {}));
  }
  // un elenco alla volta: si apre il successivo quando il precedente è arrivato (meno peso sul telefono)
  const todo = [() => SY.unsubs.push(coDoc('settings/main').onSnapshot(MD, d => { if (!live() || d.metadata.fromCache) return; coSettingsDoc(d); if (SY.off) { SY.off = false; coRendered(); } done('settings'); }, e => fail(e)))];
  for (const sub of subs) todo.push(() => {
    let q = coCol(sub);
    const crewQ = !st.owner && !can('vede') && CO_CREW.has(sub), key = sub + (crewQ ? '#c' : '');
    if (crewQ) q = q.where('crew', 'array-contains-any', [st.mid, '*']);
    // chi vede solo i suoi lavori scarica sempre il suo elenco (piccolo): così se viene tolto da un lavoro
    // il lavoro sparisce subito dal suo telefono (con "solo le novità" non se ne accorgerebbe)
    const now = Date.now(), inc = !crewQ && !!st.since[key] && now - (st.full[key] || 0) < CO_FULL_EVERY;
    if (inc) q = q.where('ts', '>', firebase.firestore.Timestamp.fromMillis(st.since[key] - CO_OVERLAP));
    SY.unsubs.push(q.onSnapshot(MD, snap => {
      if (!live() || snap.metadata.fromCache) return;
      const isFirst = !first.has(sub);
      let mx = st.since[key] || 0;
      // tutto l'elenco (non solo i cambi): le proprie schede confermate mentre la risposta era "dalla memoria" non tornano come cambi
      for (const d of snap.docs) { const t = d.get('ts'); if (t && t.toMillis && t.toMillis() > mx) mx = t.toMillis(); }
      st.since[key] = mx; const gn = isFirst ? snap.size : snap.docChanges().length; SY.got = (SY.got || 0) + gn; (SY.gotBy || (SY.gotBy = {}))[key] = (SY.gotBy[key] || 0) + gn;
      if (isFirst && !inc) st.full[key] = now;
      coApply(sub, snap, isFirst, inc);
      done(sub);
    }, e => sub === 'cons' && /permission-denied/.test((e && e.code) || '') ? done(sub) : fail(e))); // regole del database di prima della v23: il resto funziona lo stesso
  });
  let at = 0;
  const next = () => { if (at < todo.length && live()) todo[at++](); };
  next();
}
/** Permessi ridotti dal titolare: via dal telefono quello che la persona non può più vedere */
function coPrune(subs) {
  const ok = new Set(subs); let n = 0;
  for (const kind of SYNC_COLLS) for (const sub of coSubs(kind)) {
    if (ok.has(sub)) continue;
    if (SY.st.since) [sub, sub + '#c'].forEach(k => { delete SY.st.since[k]; if (SY.st.full) delete SY.st.full[k]; }); // se torna visibile: di nuovo l'elenco intero
    if (sub === kind) { if ((db[kind] || []).length) { n += db[kind].length; for (const r of db[kind].slice()) coDrop(kind, r.id); db[kind] = []; } continue; }
    const f = coFields(sub);
    for (const r of db[kind] || []) { if (f.some(k => k in r)) { f.forEach(k => delete r[k]); n++; } delete SY.st.h[sub + '/' + r.id]; SY.parts.delete(sub + '/' + r.id); coSetBase(sub + '/' + r.id, null); }
  }
  if (n) { sySaveState(); coRendered(); }
}
const coTeamRefresh = () => { if (S.page && /^(team|member:)/.test(S.page) && !document.querySelector('.sheet-wrap, .ask-wrap')) render(); };
const coRendered = () => { save(); if (document.querySelector('.sheet-wrap, .ask-wrap')) SY.pendingRender = true; else render(); };
function coMeDoc(d) {
  const st = SY.st;
  if (st.owner) { if (!d.exists) coOwnerGone(); return; }
  if (!d.exists || d.data().active === false) return coGone();
  const x = d.data();
  if (x.role !== st.role || x.name !== st.name) { st.role = x.role; st.name = x.name; sySaveState(); coRendered(); }
}
/** Il titolare ha tolto l'accesso: i dati dell'impresa vengono tolti da questo telefono */
async function coGone(msg) {
  if (SY.gone) return;
  SY.gone = true;
  const cname = SY.st.cname;
  await syLogout(true);
  SY.gone = false;
  alert(msg || `Il titolare di ${cname || 'questa impresa'} ha tolto il tuo accesso: i dati dell'impresa sono stati tolti da questo telefono.`);
}
function coSettingsDoc(d) {
  const st = SY.st;
  if (!d.exists || d.metadata.hasPendingWrites) return;
  const x = d.data(); if (x.del) return;
  const p = 'settings/main', rh = coH(x.j, x.crew);
  if (rh === st.h[p]) return;
  let o; try { o = JSON.parse(x.j); } catch (e) { return; }
  if (!o || typeof o !== 'object' || !recSafe(o)) return;
  if (st.owner && st.h[p] !== undefined && coH(coJson(coSettings()), ['*']) !== st.h[p]) return; // cambiate qui e non ancora inviate
  histScan(); coApplySettings(o); histMark('settings'); st.h[p] = rh; sySaveState();
  if (st.owner && SY.claim) { // appena diventato titolare: nella squadra il titolare prende il suo nome
    const c = SY.claim, bm = bossMember(), o1 = c.old && member(c.old); SY.claim = null;
    if (bm) Object.assign(bm, { name: (o1 && o1.name) || c.name, email: c.email, phone: (o1 && o1.phone) || '' });
    if (o1) o1.active = false; // la sua vecchia scheda resta nello storico dei lavori
    save();
  }
  coRendered();
  if (!st.owner && coListenKey(coReadSubs()) !== SY.listening) setTimeout(syListen, 0); // il titolare ha cambiato i permessi
}
/* ---------- Stessa scheda cambiata su due telefoni ----------
   Per ogni documento il telefono ricorda l'ultima versione comune con l'impresa (la "base"). Se arriva una
   versione nuova mentre qui ci sono modifiche non ancora inviate, unisce campo per campo: base + modifiche
   di qui + modifiche di là (per esempio le ore segnate dall'operaio e il titolo cambiato dal titolare restano
   tutte e due). Solo se lo stesso campo è cambiato in modo diverso vince questo telefono. */
const SY_NOB = Symbol('senza base');
const syEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const syIsObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** Unione a tre vie di un valore: base comune, versione di qui, versione online */
function syMerge3(b, l, r) {
  if (syEq(l, r)) return l;
  if (b !== SY_NOB) { if (syEq(l, b)) return r; if (syEq(r, b)) return l; }
  // cambiato da tutte e due le parti
  if (syIsObj(l) && syIsObj(r)) {
    const bo = b === SY_NOB ? SY_NOB : syIsObj(b) ? b : {}, o = {};
    for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) { const v = syMerge3(bo === SY_NOB ? SY_NOB : bo[k], l[k], r[k]); if (v !== undefined) o[k] = v; }
    return o;
  }
  if (Array.isArray(l) && Array.isArray(r)) {
    const ba = b !== SY_NOB && Array.isArray(b) ? b : [], all = [...ba, ...l, ...r];
    if (all.every(x => syIsObj(x) && x.id != null)) { // foto, rate…: per elemento
      const B = new Map(ba.map(x => [x.id, x])), L = new Map(l.map(x => [x.id, x])), R = new Map(r.map(x => [x.id, x])), out = [];
      for (const x of r) { if (L.has(x.id)) out.push(syMerge3(B.has(x.id) ? B.get(x.id) : (b === SY_NOB ? SY_NOB : undefined), L.get(x.id), x)); else if (!B.has(x.id)) out.push(x); } // tolta qui → resta tolta
      for (const x of l) if (!R.has(x.id) && !B.has(x.id)) out.push(x); // aggiunta qui
      return out;
    }
    if (all.every(x => syIsObj(x) && x.at != null && x.id == null)) { // registro delle operazioni: tutte e due, in ordine di tempo
      const m = new Map(); [...l, ...r].forEach(x => m.set(JSON.stringify(x), x)); return [...m.values()].sort((x, y) => x.at - y.at);
    }
  }
  return l === undefined && b === SY_NOB ? r : l; // stesso campo cambiato in modo diverso: vince questo dispositivo
}
const coBaseQ = new Map(); let coBaseT = null;
const coBaseKey = p => 'cob:' + SY.st.cid + ':' + p;
function coSetBase(p, j) {
  if (!SY.st) return;
  if (j == null) SY.base.delete(p); else SY.base.set(p, j);
  coBaseQ.set(coBaseKey(p), j == null ? null : j); clearTimeout(coBaseT); coBaseT = setTimeout(coFlushBase, 500);
}
async function coFlushBase() {
  const e = [...coBaseQ]; coBaseQ.clear(); if (!e.length) return;
  try { const d = await idb(), t = d.transaction('kv', 'readwrite'), os = t.objectStore('kv'); e.forEach(([k, v]) => v == null ? os.delete(k) : os.put(v, k)); } catch (x) {}
}
/** All'avvio: le basi salvate sul telefono */
async function coLoadBases() {
  SY.base = new Map();
  if (!SY.st) return;
  const pre = 'cob:' + SY.st.cid + ':';
  try {
    const d = await idb();
    await new Promise(res => {
      const r = d.transaction('kv').objectStore('kv').openCursor(IDBKeyRange.bound(pre, pre + '\uffff'));
      r.onsuccess = () => { const c = r.result; if (!c) return res(); SY.base.set(c.key.slice(pre.length), c.value); c.continue(); };
      r.onerror = () => res();
    });
  } catch (e) {}
}
const coCur = (kind, id) => (db[kind] || []).find(r => r.id === id);
/** La parte di una scheda è stata cambiata qui e non ancora inviata? */
function coDirty(sub, cur) {
  if (!coCanWrite(sub, false) || coFrozen(sub + '/' + cur.id)) return false;
  const kind = coKindOf(sub), h = SY.st.h[sub + '/' + cur.id];
  const part = coSplit(kind, cur).find(x => x[0] === sub)[1];
  if (h === undefined) return Object.keys(part).some(k => k !== 'id'); // mai inviata: conta solo se qui c'è qualcosa
  return coH(coJson(part), coCrew(kind, cur)) !== h;
}
function coDrop(kind, id) {
  const cur = coCur(kind, id); if (!cur) return 0;
  db[kind] = db[kind].filter(r => r !== cur);
  for (const s of coSubs(kind)) { delete SY.st.h[s + '/' + id]; SY.parts.delete(s + '/' + id); coSetBase(s + '/' + id, null); }
  histMark(kind, id);
  return 1;
}
function coApply(sub, snap, isFirst, partial) {
  if (!dbReady) { setTimeout(() => coApply(sub, snap, isFirst, partial), 300); return; }
  const st = SY.st, h = st.h, kind = coKindOf(sub), fields = coFields(sub), needAtt = [], seen = new Set();
  let changed = 0;
  histScan(); // prima si annotano le modifiche fatte qui, poi si applicano quelle degli altri
  // al primo arrivo si guarda tutto l'elenco (le risposte "dalla memoria" sono state saltate)
  const changes = isFirst ? snap.docs.map(doc => ({ type: 'added', doc })) : snap.docChanges();
  for (const ch of changes) {
    const d = ch.doc, id = d.id, p = sub + '/' + id;
    seen.add(id);
    if (ch.type === 'removed') { // non la vede più (per esempio non è più nella squadra del lavoro)
      if (sub === kind) changed += coDrop(kind, id); else { SY.parts.delete(p); delete h[p]; }
      continue;
    }
    if (d.metadata.hasPendingWrites) continue; // è un nostro invio non ancora confermato
    const x = d.data();
    st.by[p] = x.by; coCsSet(p, x.crew || []);
    const cur = coCur(kind, id);
    if (x.del) {
      SY.parts.delete(p);
      if (!cur) { delete h[p]; continue; }
      if (h[p] !== undefined && coDirty(sub, cur)) continue; // modificata qui dopo: resta
      if (sub === kind) changed += coDrop(kind, id);
      else { fields.forEach(k => delete cur[k]); delete h[p]; changed++; }
      continue;
    }
    let r; try { r = JSON.parse(x.j); } catch (e) { continue; }
    if (!r || typeof r !== 'object' || r.id !== id || !recSafe(r)) continue; // dati non validi: non entrano
    const rh = coH(x.j, x.crew);
    SY.parts.set(p, { r, h: rh, j: x.j });
    if (rh === h[p]) { if (!SY.base.has(p)) coSetBase(p, x.j); continue; } // già nostra
    if (cur && coDirty(sub, cur)) {
      // cambiata qui e non ancora inviata: si uniscono le due versioni (se manca la base vince questo telefono)
      const bj = h[p] !== undefined && SY.base.get(p);
      if (!bj) continue;
      const loc = coSplit(kind, cur).find(y => y[0] === sub)[1], m = syMerge3(JSON.parse(bj), loc, r);
      coPutPart(kind, sub, cur, m);
      h[p] = rh; coSetBase(p, x.j); changed++; SY.dirty = true;
      continue;
    }
    if (sub === kind) {
      const rec = Object.assign({}, r);
      for (const s2 of coSubs(kind).slice(1)) {
        const f2 = coFields(s2), part = SY.parts.get(s2 + '/' + id);
        if (cur) f2.forEach(k => { if (k in cur) rec[k] = cur[k]; });
        else if (part) { f2.forEach(k => { if (k in part.r) rec[k] = part.r[k]; }); h[s2 + '/' + id] = part.h; coSetBase(s2 + '/' + id, part.j); }
      }
      if (cur) { Object.keys(cur).forEach(k => delete cur[k]); Object.assign(cur, rec); } else db[kind].push(rec);
      for (const a of recAttIds(rec)) if (!st.att[a]) needAtt.push(a);
    } else {
      if (!cur) continue; // la scheda arriva dopo: la parte aspetta
      fields.forEach(k => delete cur[k]);
      fields.forEach(k => { if (k in r) cur[k] = r[k]; });
    }
    h[p] = rh; coSetBase(p, x.j); changed++;
  }
  histMarkAll(kind, seen);
  // una volta a settimana il titolare riceve l'elenco intero: si svuota quello che è nel cestino da più di 30 giorni
  if (isFirst && !partial && sub === kind && st.owner) {
    const old = snap.docs.map(d => coTrashItem(kind, d)).filter(x => x && trashOld(x.at)); if (old.length) setTimeout(() => { if (SY.st === st) trashPurge(old).catch(() => {}); }, 5000);
  }
  // primo arrivo dell'elenco intero: le schede già inviate che l'impresa non ha più (o che non vede più) si tolgono
  if (isFirst && !partial && sub === kind) for (const r of (db[kind] || []).slice()) if (!seen.has(r.id) && h[kind + '/' + r.id] !== undefined) changed += coDrop(kind, r.id);
  sySaveState();
  if (changed) coRendered();
  if (needAtt.length) syPullAtt(needAtt);
}

/* ---------- Foto e allegati: divisi in pezzi da ~700 KB ---------- */
const SY_CHUNK = 700000;
async function syPushAtt() {
  const st = SY.st; st.att = st.att || {};
  for (const id of allAttIds()) {
    if (st.att[id]) continue;
    let d = null; try { d = await idbGet('att:' + id); } catch (e) {}
    if (!d) continue;
    const n = Math.ceil(d.length / SY_CHUNK), b = SY.fs.batch(), col = syAttCol();
    for (let i = 0; i < n; i++) b.set(col.doc(id + '_' + i), { d: d.slice(i * SY_CHUNK, (i + 1) * SY_CHUNK), n, i, by: st.uid });
    try { await coTimeout(b.commit(), 60000); } catch (e) { if (!/permission/.test((e && e.code) || '')) throw e; } // già inviata da un altro
    if (SY.st !== st) return;
    st.att[id] = 1; sySaveState();
  }
}
async function syDelAtt(id) {
  if (!syncOn() || !SY.user) return;
  delete SY.st.att[id]; sySaveState();
  try {
    const col = syAttCol(), d0 = await col.doc(id + '_0').get();
    const n = d0.exists ? (d0.data().n || 1) : 0, b = SY.fs.batch();
    for (let i = 0; i < n; i++) b.delete(col.doc(id + '_' + i));
    if (n) await b.commit();
  } catch (e) {}
}
async function syPullAtt(ids) {
  const st = SY.st; let got = 0;
  for (const id of ids) {
    try {
      if (await idbGet('att:' + id)) { st.att[id] = 1; continue; }
      const col = syAttCol(), d0 = await col.doc(id + '_0').get();
      if (!d0.exists) continue;
      let s = d0.data().d; const n = d0.data().n || 1;
      for (let i = 1; i < n; i++) s += (await col.doc(id + '_' + i).get()).data().d;
      if (!attSafe(id, s)) continue;
      await idbSet('att:' + id, s);
      if (SY.st !== st) return;
      st.att[id] = 1; got++;
    } catch (e) {}
  }
  if (got) { sySaveState(); if (typeof phHydrate === 'function') phHydrate(); }
}
function syPullMissingAtt() {
  if (!syncOn()) return;
  const ids = allAttIds().filter(id => !SY.st.att[id]);
  if (ids.length) syPullAtt(ids);
}

/* ---------- Inviti (titolare) ---------- */
function coCode() {
  const a = new Uint8Array(32), abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  crypto.getRandomValues(a);
  return [...a].map(x => abc[x % abc.length]).join('');
}
const coInviteUrl = (cid, code) => location.origin + location.pathname.replace(/index\.html$/, '') + '#invito=' + cid + '.' + code;
const coWaPhone = p => { let d = String(p || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, ''); if (d && d.length <= 10 && /^3/.test(d)) d = '39' + d; return d; };
/** Crea un codice nuovo per la persona (quelli vecchi non valgono più) e lo manda su WhatsApp o lo copia */
async function coInvite(mid, how) {
  const m = member(mid);
  if (!m || m.role === BOSS || !syncOn() || !SY.st.owner) return;
  if (!m.name) return toast('Prima scrivi il nome della persona');
  const code = coCode(), link = coInviteUrl(SY.st.cid, code);
  const text = `Ciao ${m.name}, ti invito nella squadra di ${SY.st.cname || 'impresa'} su Cantiere in Tasca PRO, come ${roleName(m.role)}.\nApri questo link dal tuo telefono ed entra con Google o con la tua email (vale 24 ore e una volta sola):\n${link}`;
  let w = null;
  if (how === 'wa') w = window.open('https://wa.me/' + coWaPhone(m.phone) + '?text=' + encodeURIComponent(text), '_blank');
  try {
    const old = SY.invites.get(mid);
    const b = SY.fs.batch();
    if (old) b.delete(coDoc('invites/' + old.code));
    b.set(coDoc('invites/' + code), { mid, name: m.name, role: m.role, lv: coLv(m), exp: firebase.firestore.Timestamp.fromMillis(Date.now() + CO_INVITE_H * 3600e3) });
    await coTimeout(b.commit());
  } catch (e) {
    if (w) try { w.close(); } catch (x) {}
    alert('Non sono riuscito a creare l\'invito. ' + syErr(e) + (how === 'wa' ? '\nIl link appena mandato NON funziona: riprova quando c\'è campo.' : ''));
    return;
  }
  if (how === 'copy') {
    try { await navigator.clipboard.writeText(text); toast('Invito copiato: incollalo in un messaggio'); }
    catch (e) { prompt('Copia questo invito e mandalo alla persona:', text); }
  } else toast('Invito creato: vale 24 ore');
}
async function coUninvite(mid) {
  const old = SY.invites.get(mid); if (!old) return;
  try { await coDoc('invites/' + old.code).delete(); toast('Invito ritirato'); } catch (e) { alert(syErr(e)); }
}
/** Nella pagina della persona (titolare): accesso con l'account e invito */
function coMemberCard(m) {
  if (!syncConfigured() || m.role === BOSS) return '';
  if (!syncOn()) return `<div class="card"><h3>Accesso dal suo telefono</h3><div class="small muted">Per invitare ${esc(m.name)} entra prima con il tuo account: Inizio → cerchio in alto a destra.</div></div>`;
  if (!SY.st.owner) return '';
  const j = SY.joined.get(m.id), inv = SY.invites.get(m.id);
  const hm = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  let st;
  if (j && j.d.active !== false) st = `<div class="small in">✓ È entrato con il suo account${j.d.email ? ' (' + esc(j.d.email) + ')' : ''}.</div>`;
  else if (j) st = '<div class="small out">Accesso sospeso: non è "Attivo". Per ridarglielo modifica la persona e rimetti "Attivo".</div>';
  else if (inv && inv.exp > Date.now()) st = `<div class="small" style="color:var(--amber)">Invito mandato: vale fino a ${esc(hm(inv.exp))}, una volta sola.</div>`;
  else st = `<div class="small muted">Non è ancora entrato. Mandagli l'invito: gli arriva un link che vale 24 ore e una volta sola.${inv ? ' L\'ultimo invito è scaduto.' : ''}</div>`;
  const btns = j ? '' : `<button class="btn solid full" data-a="coInviteWa" data-id="${esc(m.id)}" style="margin-top:10px">📲 ${inv ? 'Manda un nuovo invito' : 'Invita'} su WhatsApp</button>
    <button class="btn full" data-a="coInviteCopy" data-id="${esc(m.id)}" style="margin-top:8px">Copia l'invito (per SMS o email)</button>
    ${inv && inv.exp > Date.now() ? `<button class="btn full" data-a="coUninvite" data-id="${esc(m.id)}" style="margin-top:8px">Ritira l'invito</button>` : ''}`;
  return `<div class="card"><h3>Accesso dal suo telefono</h3>${st}${btns}</div>`;
}
/* ---------- Stato mostrato in Account ---------- */
function syStatus(s) {
  SY.status = s;
  const box = document.getElementById('syncBox');
  if (box) box.innerHTML = syncBoxInner();
  const chip = document.getElementById('syncChip');
  if (chip && typeof accChipInner === 'function') chip.innerHTML = accChipInner();
}
function syStatusText() {
  const hm = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  if (SY.status === 'linking') return ['muted', 'Collegamento all\'account in corso…'];
  if (SY.status === 'signedout') return ['out', 'L\'accesso è scaduto: entra di nuovo con lo stesso account per riprendere la sincronizzazione.'];
  if (!SY.user) return ['muted', navigator.onLine === false ? 'Senza rete: la sincronizzazione riparte quando torna la connessione.' : 'Collegamento in corso…'];
  if (licLocked()) return ['out', 'Chiave scaduta: i dati si vedono ma non si modificano. Ripartono appena viene rinnovata.'];
  if (SY.status === 'error') return ['out', 'Problema di sincronizzazione: ' + SY.err + ' Riprovo da solo.'];
  if (SY.status === 'sending' && SY.pending) return navigator.onLine === false
    ? ['amber', `Senza rete: ${SY.pending} modific${SY.pending === 1 ? 'a verrà inviata' : 'he verranno inviate'} appena torna la connessione.`]
    : ['muted', `Invio di ${SY.pending} modific${SY.pending === 1 ? 'a' : 'he'}…`];
  return ['in', 'Sincronizzato ✓' + (SY.lastOk ? ' alle ' + hm(SY.lastOk) : '')];
}
function syncBoxInner() {
  if (!syncOn()) return `<div class="small muted">Entra con l'account per lavorare <b style="color:var(--text)">insieme alla tua squadra</b>: ognuno dal suo telefono, ognuno vede solo quello che gli permetti. Se sei il titolare crei la tua impresa; se ti hanno invitato apri il link che ti hanno mandato.</div>
    <button class="btn solid full" data-a="syGoogle" style="margin-top:10px">${G_ICO}Accedi con Google</button>
    <button class="btn full" data-a="syEmail" style="margin-top:8px">Accedi con email</button>`;
  const [cls, txt] = syStatusText(), st = SY.st;
  const relog = SY.status === 'signedout' ? `<button class="btn solid full" data-a="syGoogle" style="margin-top:10px">${G_ICO}Accedi con Google</button><button class="btn full" data-a="syEmail" style="margin-top:8px">Accedi con email</button>` : '';
  return `<div class="kv"><span>Impresa</span><span><b>${esc(st.cname || '—')}</b></span></div>
    <div class="kv"><span>Tu</span><span>${esc(st.owner ? 'Titolare' : (st.name || '') + ' · ' + roleName(st.role))}</span></div>
    <div class="kv"><span>Account</span><span>${esc(st.email || 'collegato')}</span></div>
    <div class="small ${cls === 'amber' ? '' : cls}" ${cls === 'amber' ? 'style="color:var(--amber)"' : ''}>${esc(txt)}</div>${relog}
    ${SY.user ? '<button class="btn full" data-a="syNow" style="margin-top:10px">Sincronizza adesso</button>' : ''}
    <button class="btn full" data-a="syLogout" style="margin-top:8px">Esci dall'account</button>`;
}
function syncCard() {
  if (!syncConfigured()) return '';
  const adm = SY.appOwner ? `<div class="sec">Proprietario dell'app</div><div class="card"><div class="small muted" style="margin-bottom:8px">Crea i codici di attivazione per le imprese che usano l'app, e sospendile se serve.</div>
    <button class="btn solid full" data-a="admOpen">🔑 Imprese clienti e codici</button></div>` : '';
  if (!SY.ready && !syncOn()) setTimeout(() => syInit().catch(() => {}), 0); // così "Accedi con Google" apre subito la finestra
  const bk = SY.backupAt && (!syncOn() || SY.st.owner) ? `<div class="card"><div class="small muted">Copia dei dati di questo telefono fatta prima di entrare nell'impresa (${new Date(SY.backupAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}).</div>
    <button class="btn full" data-a="syRestorePre" style="margin-top:8px">Ripristina i dati di prima dell'accesso</button></div>` : '';
  return `<div class="sec">Account dell'impresa</div><div class="card" id="syncBox">${syncBoxInner()}</div>${bk}${adm}`;
}

Object.assign(A, {
  syGoogle: () => syGoogle(),
  syEmail: () => syEmailForm(),
  syLogout: () => syLogout(),
  syNow: () => { syListen(); syPush(); syPullMissingAtt(); toast('Sincronizzazione avviata'); },
  coInviteWa: id => coInvite(id, 'wa'),
  coInviteCopy: id => coInvite(id, 'copy'),
  coUninvite: id => coUninvite(id),
  admOpen: () => admOpen(),
  syRestorePre: async () => {
    let p = null; try { p = JSON.parse(await idbGet('presync') || 'null'); } catch (e) {}
    if (!p || !p.data) { alert('Copia non trovata.'); return; }
    const d = normalize(p.data); d.log = db.log;
    if (!(await askConfirm('Ripristinare i dati di prima dell\'accesso?', `Tornano i dati che c'erano su questo telefono il ${new Date(p.at).toLocaleString('it-IT')} (${d.jobs.length} lavori, ${d.fatture.length} fatture).`
      + (syncOn() ? ' Essendo collegato all\'impresa, anche gli altri telefoni li riceveranno.' : ''), 'Ripristina', 'Annulla'))) return;
    const keep = { lastBackup: db.settings.lastBackup, hideInstall: db.settings.hideInstall, owner: db.settings.owner, team: db.settings.team };
    db = d; Object.assign(db.settings, keep); save(); render(); toast('Dati ripristinati');
  }
});

/** Avviso in cima a ogni pagina: impresa sospesa dal creatore dell'app */
function offBanner() {
  if (!syncOn()) return '';
  if (!SY.off) return licBanner();
  return `<div class="hint co-off"><b>⛔ Impresa sospesa dal creatore dell'app</b><br>Per ora non si sincronizza niente: i dati di questo telefono restano, ma gli altri non ricevono le modifiche. Contatta chi ti ha dato l'app.</div>`;
}
/* ---------- Scadenza della chiave (v30) ----------
   Il proprietario dell'app la decide nel sito di gestione (abilitate/{cid}.fine). Senza "fine" la chiave non scade.
   30 giorni prima lo vede il titolare; dopo la scadenza ci sono 15 giorni di tolleranza, poi sola lettura per tutti. */
const LIC_GRACE = 15, LIC_WARN = 30;
const licEnd = () => (syncOn() && SY.st.fine) || 0;
const licLast = () => licEnd() + LIC_GRACE * 864e5;
const licLocked = () => !!licEnd() && Date.now() > licLast();
function licDoc(x) {
  const st = SY.st, f = x.fine && x.fine.toMillis ? x.fine.toMillis() : 0;
  if ((st.fine || 0) === f) return;
  const was = licLocked(); st.fine = f; sySaveState(); coRendered();
  if (was && !licLocked()) sySchedule(500);
}
const licDay = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
const licIl = (p, t) => { const l = [8, 11].includes(new Date(t).getDate()); return (p === 'il' ? (l ? 'l\'' : 'il ') : (l ? 'all\'' : 'al ')) + licDay(t); }; // l'8, l'11
function licBanner() {
  const f = licEnd(), now = Date.now(); if (!f) return '';
  const chi = SY.st.owner ? 'Per rinnovarla contatta chi ti ha dato l\'app.' : 'Avvisa il titolare.';
  if (licLocked()) return `<div class="hint co-off"><b>La chiave dell'impresa è scaduta ${licIl('il', f)}</b><br>Puoi vedere tutto e salvare una copia, ma non aggiungere o modificare. I dati sono al sicuro. ${chi}</div>`;
  if (!SY.st.owner || now < f - LIC_WARN * 864e5) return '';
  return `<div class="hint lockbar"><b>${now > f ? 'La chiave è scaduta' : 'La chiave scade'} ${licIl('il', f)}.</b> ${now > f ? `Puoi lavorare fino ${licIl('al', licLast())}, poi i dati si potranno solo vedere. ` : ''}${chi}</div>`;
}
/** Spazio occupato online: schede, foto e allegati. Lo stima il telefono del titolare, che li ha tutti. Escono solo i totali */
async function usoSpazio(st) {
  const att = st.att || {}; let byte = 0, foto = 0, nuovi = 0;
  for (const id of allAttIds()) {
    if (!att[id]) continue;
    if (!(att[id] > 1)) { // mai misurata (1 = c'è): si legge una volta sola, poi resta la misura
      let d = null; try { d = await idbGet('att:' + id); } catch (e) {}
      if (SY.st !== st) return null;
      if (d && att[id]) { att[id] = Math.max(2, d.length); nuovi++; }
    }
    if (att[id]) { byte += att[id]; foto++; }
  }
  if (nuovi) sySaveState();
  for (const j of SY.base.values()) byte += j.length + 300;
  return { byte, foto };
}
/** Una volta al giorno: "oggi l'impresa ha usato l'app" e, dal titolare, quante persone sono iscritte e quanto spazio occupano. Nessun dato di lavoro */
const USO_KEY = 'citpro.uso';
async function usoPush(st) {
  if (SY.usoNo || SY.usoBusy) return;
  const n = st.owner ? [...SY.joined.values()].filter(x => x.d.active !== false).length : 0, tutte = n && allAttIds().every(id => (st.att || {})[id]) ? 1 : 0, k = [st.cid, st.uid, today(), n, tutte].join('|'); // foto ancora in arrivo: si rimanda quando ci sono tutte
  try { if (localStorage.getItem(USO_KEY) === k) return; } catch (e) {}
  const d = { ultimo: firebase.firestore.FieldValue.serverTimestamp() }, manda = x => coTimeout(SY.fs.doc('uso/' + st.cid).set(x, { merge: true })), no = e => /permission/.test((e && e.code) || '');
  SY.usoBusy = true;
  try {
    if (n) Object.assign(d, { persone: n, titolare: (st.name || '').slice(0, 200), email: st.email || '' });
    const sp = n ? await usoSpazio(st) : null; if (SY.st !== st) return;
    try { await manda(sp ? { ...d, ...sp } : d); }
    catch (e) { if (!sp || !no(e)) throw e; await manda(d); } // regole di prima della v31: senza lo spazio
    try { localStorage.setItem(USO_KEY, k); } catch (e) {}
  } catch (e) { if (no(e)) SY.usoNo = true; } // regole del database di prima della v30: si riprova alla prossima apertura
  finally { SY.usoBusy = false; }
}
/* ---------- Proprietario dell'app: codici di attivazione per le imprese clienti ----------
   Chi è in proprietari/{uid} (lo crea il proprietario una volta dalla console) crea qui i codici
   (abilitate/{codice}) e li manda su WhatsApp; può sospendere e riattivare un'impresa. */
function admCheck(u) {
  return SY.admP = (async () => {
    const was = !!SY.appOwner;
    SY.appOwner = false;
    if (u) try { const d = await SY.fs.doc('proprietari/' + u.uid).get(); SY.appOwner = d.exists && SY.user === u; } catch (e) {}
    if (was !== SY.appOwner && !document.querySelector('.sheet-wrap, .ask-wrap')) render();
  })();
}
const admLink = code => location.origin + location.pathname.replace(/index\.html$/, '') + '#attiva=' + code;
const admText = (x, code) => `Ciao! Ecco il tuo accesso a Cantiere in Tasca PRO${x.nome ? ' per ' + x.nome : ''}.\n1) Apri questo link dal telefono del titolare: ${admLink(code)}\n2) Scegli il mestiere ed entra con Google o con la tua email.\n3) Scrivi il nome dell'impresa e tocca "Crea l'impresa": il codice di attivazione è già scritto (${code}).`;
async function admOpen() {
  if (!SY.appOwner) return;
  const el = document.createElement('div');
  el.className = 'ask-wrap';
  el.innerHTML = `<div class="ask adm" role="dialog" aria-label="Imprese clienti" style="text-align:left">
    <h2 style="text-align:center">🔑 Imprese clienti</h2>
    <p>Crea un codice per ogni impresa nuova e mandalo al titolare: con quel codice può aprire la sua impresa nell'app.</p>
    <label>Nome dell'impresa cliente<input data-n placeholder="Es. Idraulica Rossi"></label>
    <div class="small out" data-err></div>
    <button type="button" class="btn solid full" data-new>Crea il codice e mandalo su WhatsApp</button>
    <div class="sec" style="margin-top:14px">Codici creati</div><div data-list class="small muted">Carico…</div>
    <button type="button" class="btn full" data-x style="margin-top:12px">Chiudi</button></div>`;
  document.body.appendChild(el);
  const err = el.querySelector('[data-err]'), list = el.querySelector('[data-list]');
  let rows = [], pass = {};
  const passInfo = r => { const p = (pass[r.id] || [])[0]; if (!p) return ''; const t = x => x && x.toMillis ? new Date(x.toMillis()).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'adesso';
    return p.usato ? `<div class="small" style="margin-top:6px">👤 Titolare cambiato il ${esc(t(p.usato))}: ${esc(p.email || 'senza email')}</div>` : p.exp.toMillis() > Date.now() ? `<div class="small" style="margin-top:6px;color:var(--amber)">Cambio di titolare in attesa: link valido fino a ${esc(t(p.exp))}</div>` : ''; };
  const draw = () => {
    list.className = rows.length ? '' : 'small muted';
    list.innerHTML = rows.length ? rows.map(r => `<div class="card adm-row" style="padding:10px;margin:6px 0">
      <div><b>${esc(r.nome || 'Senza nome')}</b> · ${r.attiva === false ? '<span class="out">sospesa</span>' : '<span class="in">attiva</span>'}</div>
      <div class="small muted" style="word-break:break-all">${esc(r.id)}</div>
      <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:nowrap">
        <button type="button" class="btn" style="flex:1;padding:8px 4px;font-size:14px" data-wa="${esc(r.id)}">WhatsApp</button><button type="button" class="btn" style="flex:1;padding:8px 4px;font-size:14px" data-cp="${esc(r.id)}">Copia</button>
        <button type="button" class="btn ${r.attiva === false ? '' : 'danger'}" style="flex:1;padding:8px 4px;font-size:14px" data-onoff="${esc(r.id)}">${r.attiva === false ? 'Riattiva' : 'Sospendi'}</button></div>
      ${passInfo(r)}<button type="button" class="btn full" style="margin-top:6px;padding:8px 6px" data-pass="${esc(r.id)}">Cambia titolare</button></div>`).join('')
      : 'Ancora nessun codice.';
  };
  const load = async () => {
    try { const q = await coTimeout(SY.fs.collection('abilitate').get()); rows = q.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => ((b.creato && b.creato.toMillis && b.creato.toMillis()) || 0) - ((a.creato && a.creato.toMillis && a.creato.toMillis()) || 0)); draw(); }
    catch (e) { list.textContent = 'Non riesco a leggere i codici. ' + syErr(e); }
  };
  const loadPass = async () => {
    try { const q = await coTimeout(SY.fs.collection('passaggi').get()); pass = {}; q.docs.map(d => Object.assign({ code: d.id }, d.data())).sort((a, b) => b.exp.toMillis() - a.exp.toMillis()).forEach(p => (pass[p.cid] = pass[p.cid] || []).push(p)); draw(); } catch (e) {}
  };
  const changeBoss = async r => {
    if (!(await askConfirm(`Cambiare il titolare di ${r.nome || 'questa impresa'}?`, 'Prima accertati di parlare con la persona giusta: telefona al titolare che conosci, non fidarti di un messaggio. Chi apre il link vede tutti i dati dell\'impresa e il vecchio titolare perde l\'accesso. Il link vale una volta sola, per 48 ore.', 'Crea il link', 'Annulla'))) return;
    const code = coCode(), F = firebase.firestore;
    try {
      const b = SY.fs.batch();
      (pass[r.id] || []).filter(p => !p.usato).forEach(p => b.delete(SY.fs.doc('passaggi/' + p.code))); // quello di prima non vale più
      b.set(SY.fs.doc('passaggi/' + code), { cid: r.id, nome: r.nome || '', exp: F.Timestamp.fromMillis(Date.now() + CO_PASS_H * 3600e3) });
      await coTimeout(b.commit());
    } catch (x) { alert('Non ci sono riuscito. ' + syErr(x)); return; }
    await loadPass();
    const t = `Ciao! Con questo link diventi il titolare di ${r.nome || 'la tua impresa'} su Cantiere in Tasca PRO.\nAprilo dal telefono del nuovo titolare ed entra con Google o con la tua email (vale 48 ore e una volta sola). Non girarlo a nessuno:\n${location.origin + location.pathname.replace(/index\.html$/, '')}#titolare=${code}`;
    if (await askConfirm('Link pronto', 'Mandalo solo al nuovo titolare.', 'Manda su WhatsApp', 'Copia il messaggio', true)) window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
    else { try { await navigator.clipboard.writeText(t); toast('Messaggio copiato'); } catch (e) { prompt('Copia questo messaggio:', t); } }
  };
  const send = (r, how) => {
    const t = admText(r, r.id);
    if (how === 'wa') window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
    else { try { navigator.clipboard.writeText(t); toast('Messaggio copiato: incollalo dove vuoi'); } catch (e) { prompt('Copia questo messaggio:', t); } }
  };
  el.querySelector('[data-new]').onclick = async e => {
    const btn = e.currentTarget, n = el.querySelector('[data-n]').value.trim();
    if (!n) { err.textContent = 'Scrivi il nome dell\'impresa cliente.'; return; }
    err.textContent = '';
    const code = coCode(), r = { id: code, nome: n.slice(0, 200), attiva: true };
    const w = window.open('https://wa.me/?text=' + encodeURIComponent(admText(r, code)), '_blank');
    btn.disabled = true;
    try { await coTimeout(SY.fs.doc('abilitate/' + code).set({ nome: r.nome, attiva: true, creato: firebase.firestore.FieldValue.serverTimestamp() })); el.querySelector('[data-n]').value = ''; rows.unshift(r); draw(); toast('Codice creato ✓'); }
    catch (x) { if (w) try { w.close(); } catch (y) {} err.textContent = 'Non sono riuscito a creare il codice (il messaggio appena aperto NON funziona). ' + syErr(x); }
    btn.disabled = false;
  };
  list.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.wa || b.dataset.cp || b.dataset.onoff || b.dataset.pass, r = rows.find(x => x.id === id); if (!r) return;
    if (b.dataset.wa) return send(r, 'wa');
    if (b.dataset.cp) return send(r, 'copy');
    if (b.dataset.pass) return changeBoss(r);
    const off = r.attiva !== false;
    if (off && !(await askConfirm(`Sospendere ${r.nome || 'questa impresa'}?`, 'Tutta la squadra non potrà più usare l\'account dell\'impresa finché non la riattivi. I dati restano.', 'Sospendi', 'Annulla'))) return;
    try { await coTimeout(SY.fs.doc('abilitate/' + id).set({ attiva: !off }, { merge: true })); r.attiva = !off; draw(); toast(off ? 'Impresa sospesa' : 'Impresa riattivata'); }
    catch (x) { alert('Non ci sono riuscito. ' + syErr(x)); }
  };
  el.querySelector('[data-x]').onclick = () => { el.remove(); if (SY.pendingRender) { SY.pendingRender = false; render(); } };
  load().then(loadPass);
}

/* ---------- Avvio ---------- */
window.addEventListener('online', () => { if (syncOn()) { syStatus(SY.status); sySchedule(500); } });
window.addEventListener('offline', () => syStatus(SY.status));
document.addEventListener('visibilitychange', () => { if (!document.hidden && syncOn() && SY.user) sySchedule(800); });
// dopo la chiusura di un modulo, se nel frattempo erano arrivate modifiche
document.addEventListener('click', () => { if (SY.pendingRender && !document.querySelector('.sheet-wrap, .ask-wrap')) { SY.pendingRender = false; setTimeout(render, 0); } }, true);
(async () => {
  if (!syncConfigured()) return syStDone();
  try { SY.st = JSON.parse(await idbGet('sync') || 'null'); } catch (e) { SY.st = null; }
  syStDone();
  if (SY.st && !SY.st.cid) SY.st = null; // stato di una versione senza impresa
  try { const p = JSON.parse(await idbGet('presync') || 'null'); if (p && p.at && Date.now() - p.at < 30 * 864e5) SY.backupAt = p.at; } catch (e) {}
  if (syncOn() || coPendingInvite() || coPendingPass()) { if (syncOn()) syStatus('starting'); if (dbReady) render(); syInit().catch(() => syStatus('off')); }
})();

(() => {
  if (DEMO) return;
  let t = 0; try { t = +localStorage.getItem(SY_REDIR) || 0; localStorage.removeItem(SY_REDIR); } catch (e) {}
  if (!t || Date.now() - t > 5 * 60000 || !syncConfigured()) return;
  SY.back = true; syWait(1, 'Sto entrando…', 'Controllo il tuo account Google');
  syInit().catch(() => { SY.back = false; syWaitOff(); });
})();
