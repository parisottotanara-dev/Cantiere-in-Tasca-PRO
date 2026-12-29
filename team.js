/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* ================= Squadra e permessi (Cantiere in Tasca PRO) =================
   Chi fa parte dell'impresa e cosa può fare.
   - Il titolare vede e fa tutto, e decide i permessi degli altri.
   - Ogni persona ha un ruolo (Amministrazione, Responsabile di cantiere, Operaio… o ruoli nuovi
     creati dal titolare). Il ruolo dà i permessi di partenza; per la singola persona il titolare
     può cambiarne qualcuno ("eccezioni").
   - Ogni permesso è un livello: 0 = niente / il minimo, poi sempre di più.
   - I lavori hanno un responsabile (j.boss), una squadra (j.crew) e chi li ha creati (j.by): chi può
     vedere "solo i suoi lavori" vede questi.
   Prima fase: tutto sta sul telefono del titolare, che può "vedere l'app come" una persona
   per controllare cosa vedrà. Con l'account aziendale ognuno entrerà con il suo accesso.
   Questo file si carica prima di app.js: qui ci sono solo definizioni, i dati si leggono quando servono. */

const PERM_AREAS = [
  { k: 'vede', t: 'Quali lavori vede', l: ['Solo quelli dove è in squadra', 'Tutti i lavori'] },
  { k: 'lavori', t: 'Lavori e cantieri', l: ['Solo guardare', 'Segna ore, foto, attività e materiali usati', 'Crea, modifica e organizza i lavori'] },
  { k: 'clienti', t: 'Dati dei clienti', l: ['Solo l\'indirizzo del cantiere', 'Nome, telefono e indirizzo'] },
  { k: 'prezzi', t: 'Prezzi, costi e guadagni', l: ['Non li vede', 'Li vede'] },
  { k: 'preventivi', t: 'Preventivi (con i loro prezzi)', l: ['Niente', 'Solo guardare', 'Prepara le bozze', 'Crea, modifica e invia'] },
  { k: 'bolle', t: 'Bolle di lavoro', l: ['Niente', 'Solo guardare', 'Compila e fa firmare', 'Tutto, anche eliminare'] },
  { k: 'materiali', t: 'Materiali', l: ['Niente', 'Chiede il materiale (lista da ordinare)', 'Ordina e registra gli acquisti'] },
  { k: 'fatture', t: 'Fatture', l: ['Niente', 'Solo guardare', 'Crea, invia e registra'] },
  { k: 'conti', t: 'Incassi, spese e riepilogo', l: ['Niente', 'Solo guardare', 'Segna incassi e spese'] },
  { k: 'manut', t: 'Manutenzioni periodiche', l: ['Niente', 'Solo guardare', 'Gestisce e contatta i clienti'] },
  { k: 'dico', t: 'Dichiarazioni di conformità', l: ['Niente', 'Solo guardare', 'Compila', 'Compila e firma (responsabile tecnico)'] }
];
const ROLE_DEFAULTS = {
  amministrazione: { name: 'Amministrazione', p: { vede: 1, lavori: 0, clienti: 1, prezzi: 1, preventivi: 3, bolle: 1, materiali: 2, fatture: 2, conti: 2, manut: 2, dico: 1 } },
  capocantiere: { name: 'Responsabile di cantiere', p: { vede: 0, lavori: 2, clienti: 1, prezzi: 0, preventivi: 0, bolle: 3, materiali: 2, fatture: 0, conti: 0, manut: 1, dico: 2 } },
  operaio: { name: 'Operaio', p: { vede: 0, lavori: 1, clienti: 0, prezzi: 0, preventivi: 0, bolle: 0, materiali: 1, fatture: 0, conti: 0, manut: 0, dico: 0 } }
};
const BOSS = 'titolare';
const ME_KEY = 'citpro.me';
const NO_PERM = 'Non hai il permesso per questo: chiedi al titolare.';

/* ---------- Dati ---------- */
function team() {
  const s = db.settings;
  if (!s.team || typeof s.team !== 'object' || Array.isArray(s.team)) s.team = {};
  const t = s.team;
  if (!Array.isArray(t.roles)) t.roles = Object.entries(ROLE_DEFAULTS).map(([id, r]) => ({ id, name: r.name, p: Object.assign({}, r.p) }));
  if (!Array.isArray(t.members)) t.members = [];
  if (!t.members.some(m => m.role === BOSS)) t.members.unshift({ id: 'titolare', name: 'Titolare', role: BOSS, active: true });
  return t;
}
const roleOf = id => team().roles.find(r => r.id === id);
const roleName = id => id === BOSS ? 'Titolare' : (roleOf(id) || {}).name || 'Senza ruolo';
const member = id => team().members.find(m => m.id === id);
const activeMembers = () => team().members.filter(m => m.active !== false);
const bossMember = () => team().members.find(m => m.role === BOSS);
function me() {
  // con l'account dell'impresa ognuno è sé stesso (solo il titolare può "vedere l'app come…")
  const cm = typeof coMid === 'function' ? coMid() : null;
  if (cm) return member(cm) || { id: cm, name: coName() || 'Io', role: coRole() || 'operaio', active: true };
  let id = null; if (DEMO) id = demoMe; else try { id = localStorage.getItem(ME_KEY); } catch (e) {}
  const m = id && member(id);
  return m && m.active !== false ? m : bossMember();
}
let demoMe = null; // dimostrazione: la persona scelta con "Vedi l'app come…" non si ricorda sul telefono
function setMe(id) { if (DEMO) { demoMe = id; return; } try { if (!id || id === bossMember().id) localStorage.removeItem(ME_KEY); else localStorage.setItem(ME_KEY, id); } catch (e) {} }
const isBoss = () => me().role === BOSS;
const areaMax = k => { const a = PERM_AREAS.find(x => x.k === k); return a ? a.l.length - 1 : 0; };
/** Livello del ruolo per un permesso */
function roleLvl(roleId, k) {
  if (roleId === BOSS) return areaMax(k);
  const r = roleOf(roleId); const v = r && r.p ? +r.p[k] : 0;
  return Math.max(0, Math.min(areaMax(k), v || 0));
}
/** Livello di una persona: l'eccezione, se c'è, altrimenti quello del ruolo */
function lvl(k, m = me()) {
  if (!m || m.role === BOSS) return areaMax(k);
  if (m.p && m.p[k] != null && m.p[k] !== '') return Math.max(0, Math.min(areaMax(k), +m.p[k] || 0));
  return roleLvl(m.role, k);
}
const can = (k, n = 1) => lvl(k) >= n;
const seePrices = () => can('prezzi');
const seeClient = () => can('clienti');
/** Un lavoro è "suo" se ne è il responsabile, è in squadra o l'ha creato lui */
const isMine = (j, id = me().id) => !!j && (j.boss === id || (j.crew || []).includes(id) || j.by === id);
const seeJob = j => !!j && (can('vede') || isMine(j));
const myJobs = () => db.jobs.filter(seeJob);
const crewNames = j => [j.boss && member(j.boss) ? member(j.boss).name + ' (resp.)' : '', ...(j.crew || []).filter(id => id !== j.boss).map(id => (member(id) || {}).name)].filter(Boolean);

/* ---------- Cosa serve per ogni pulsante ----------
   [permesso, livello minimo]; BOSS = solo il titolare. I pulsanti che non sono qui li usano tutti. */
const ACT_PERM = (() => {
  const m = {};
  const set = (names, p) => names.split(' ').forEach(n => { m[n] = p; });
  set('newJob editJob delJob toggleImp completeJob jobFromQuote jobFromBolla', ['lavori', 2]);
  set('hrsFix', ['lavori', 2]);
  set('timer addTime resetTime dayEdit dayAdd newMat editMat', ['lavori', 1]);
  set('dupMat delMat todoTick todoBuy todoClear', ['materiali', 2]);
  set('todoQuick todoEdit dupTodo delTodo', ['materiali', 1]);
  set('togglePaid rateStart rateAddSal rateEdit', ['conti', 2]);
  set('allUnpaid openFlow exportCsv openRecap shareRecap statM statN statSel', ['conti', 1]);
  set('invFilter moreInv openInv invDupShow pdfInv sharePdfInv', ['fatture', 1]);
  set('editInv invFromBolla genInv xmlInv zipInv invSent invIssued invRejected creditNote invCons invAttDel delInv', ['fatture', 2]);
  set('qFilter moreQuotes openQuote', ['preventivi', 1]);
  set('editQuote', ['preventivi', 2]);
  set('qStatus delQuote shareQuote downloadQuote', ['preventivi', 3]);
  set('openBolla moreBolle downloadBolla', ['bolle', 1]);
  set('editBolla newBollaForJob signClient signTech shareBolla', ['bolle', 2]);
  set('delBolla', ['bolle', 3]);
  set('openManut mnAll mnShowOff', ['manut', 1]);
  set('mnEdit mnFromJob mnCall mnWa mnBook mnSnooze mnOff mnOn', ['manut', 2]);
  set('openDico shareDico downloadDico', ['dico', 1]);
  set('dicoNew dicoFromJob dicoFromBolla dicoEdit dicoDraw dicoSchemaOpen dicoProgDel dicoDep dicoReplace', ['dico', 2]);
  set('dicoSignTech dicoSignDich dicoIssue dicoDel', ['dico', 3]);
  set('bizForm dicoBizForm exportJson importJson wipe tradePick syRestorePre teamOpen memberNew roleNew trashOpen trashBack trashEmpty histOpen histFilter histMore', BOSS); // entrare, uscire e sincronizzare: sempre permesso a tutti
  return m;
})();
const LAV_MODE_PERM = { preventivi: 'preventivi', bolle: 'bolle', manut: 'manut', dico: 'dico' };
function actAllowed(a, id) {
  if (a === 'openJob') return seeJob(getJob(id));
  if (a === 'lavMode') return !LAV_MODE_PERM[id] || can(LAV_MODE_PERM[id]);
  if (a === 'tab') return tabAllowed(id);
  if (a === 'homeOpen') return !!HOME_BLOCKS[id] && homeAllowed(HOME_BLOCKS[id]);
  if (a === 'moneyMode') return id === 'fatt' ? can('fatture') : can('conti');
  if (a === 'editMat') { const mt = getMat(id); return can('materiali', 2) || (can('lavori', 1) && !!mt && !!mt.jobId && seeJob(getJob(mt.jobId))); }
  if (a === 'newMat') return can('materiali', 2) || (can('lavori', 1) && (!id || seeJob(getJob(id))));
  if (/^(team|member|role)[A-Z]/.test(a) && a !== 'teamAsBoss') return isBoss(); // "Torna al titolare" resta sempre possibile nell'anteprima
  const p = ACT_PERM[a];
  if (!p) return true;
  if (p === BOSS) return isBoss();
  return can(p[0], p[1]);
}
/** Chiamato a ogni tocco su un pulsante: true = bloccato */
function permGuard(a, id) {
  if (actAllowed(a, id)) return false;
  toast(NO_PERM);
  return true;
}
function tabAllowed(id) {
  if (id === 'soldi') return can('conti') || can('fatture');
  if (id === 'materiali') return can('materiali') || can('lavori', 1);
  return true;
}
/** Il + in basso: compare solo se in quella pagina si può creare qualcosa */
function fabAllowed() {
  if (S.tab === 'lavori') {
    if (S.lavMode === 'preventivi') return can('preventivi', 2);
    if (S.lavMode === 'bolle') return can('bolle', 2);
    if (S.lavMode === 'manut') return can('manut', 2);
    if (S.lavMode === 'dico') return can('dico', 2);
  }
  if (S.tab === 'home' || S.tab === 'agenda' || S.tab === 'lavori') return can('lavori', 2) || can('preventivi', 2) || can('bolle', 2) || can('fatture', 2);
  if (S.tab === 'soldi') return S.moneyMode === 'fatt' ? can('fatture', 2) : can('conti', 2);
  if (S.tab === 'materiali') return S.matMode === 'todo' ? can('materiali', 1) : can('materiali', 2);
  return false;
}
/** Prima di disegnare: niente pagine o schede non permesse */
function permFix() {
  if (!tabAllowed(S.tab)) S.tab = 'home';
  if (S.tab === 'riepilogo' && !isBoss() && !can('conti')) S.tab = 'account'; // il Riepilogo sono solo numeri
  if (S.tab === 'lavori' && LAV_MODE_PERM[S.lavMode] && !can(LAV_MODE_PERM[S.lavMode])) S.lavMode = 'lavori';
  if (S.tab === 'soldi') { if (S.moneyMode === 'fatt' && !can('fatture')) S.moneyMode = 'mov'; if (S.moneyMode !== 'fatt' && !can('conti')) S.moneyMode = 'fatt'; }
  if (S.tab === 'materiali' && !can('materiali', 2) && !can('lavori', 1)) S.matMode = 'todo';
  if (S.jobId && !seeJob(getJob(S.jobId))) S.jobId = null;
  const det = [['quoteId', 'preventivi'], ['bollaId', 'bolle'], ['invId', 'fatture'], ['manutId', 'manut'], ['dicoId', 'dico']];
  det.forEach(([k, p]) => { if (S[k] && !can(p)) S[k] = null; });
  if (S.recap && !can('conti')) S.recap = null;
  if (S.page && !isBoss() && !/^(hours(:|$)|acc:(link|perm)$)/.test(S.page)) S.page = null; // le ore del mese le aprono tutti (ore.js decide di chi)
  document.querySelectorAll('#tabs .tab').forEach(b => { b.hidden = !tabAllowed(b.dataset.id); });
}

/* ---------- Avviso "stai vedendo l'app come…" ---------- */
function teamBanner() {
  if (isBoss() || (typeof coMid === 'function' && coMid())) return '';
  const m = me();
  return `<div class="hint team-as"><b>Anteprima: stai vedendo l'app come ${esc(m.name)}</b> (${esc(roleName(m.role))}). Vedi solo quello che vedrà lui.
    <button class="btn full" data-a="teamAsBoss">Torna al titolare</button></div>`;
}

/* ---------- Campi "Squadra" nel modulo del lavoro ---------- */
function crewField(j) {
  const ms = activeMembers(); // v34: anche il titolare si può assegnare
  if (!ms.some(m => m.role !== BOSS)) return isBoss() ? '<p class="muted small" style="margin:-4px 0 12px">Per assegnare il lavoro a una squadra aggiungi le persone in Account → La squadra.</p>' : '';
  const crew = j.crew || [];
  return `<div class="crew-f"><label>Responsabile del lavoro<select name="boss">${opt('', j.boss || '', '— Nessuno —')}${ms.map(m => opt(m.id, j.boss || '', `${m.name} · ${roleName(m.role)}`)).join('')}</select></label>
    <label>In squadra<select data-pick="crewBox"></select></label><div class="chips pick" id="crewBox">${ms.map(m => `<label class="chipbox"><input type="checkbox" name="crew_${esc(m.id)}" ${crew.includes(m.id) ? 'checked' : ''}><span>${esc(m.name)}</span></label>`).join('')}</div></div>`;
}
/** Menu a tendina per scegliere più persone (con 20 operai i nomi tutti in vista sono scomodi): nel menu chi manca, sotto chi è
    già scelto (un tocco lo toglie). La scelta sta nelle caselle di "box"; more = [[valore, testo]] voci in più, gestite da chi chiama */
function pickMenu(f, more = [], onMore) {
  f.querySelectorAll('[data-pick]').forEach(sel => {
    const box = f.querySelector('#' + sel.dataset.pick); if (!box) return;
    const all = [...box.querySelectorAll('.chipbox')].map((l, i) => ({ i, x: l.querySelector('input'), n: l.innerText.trim() || l.textContent.trim() })).sort((a, b) => a.n.localeCompare(b.n, 'it'));
    const draw = () => {
      const free = all.filter(o => !o.x.checked);
      sel.innerHTML = `<option value="">${free.length === all.length ? 'Scegli una persona…' : free.length ? 'Aggiungi un\'altra persona…' : 'Ci sono tutti'}</option>${free.map(o => `<option value="${o.i}">${esc(o.n)}</option>`).join('')}${more.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}`;
      box.hidden = free.length === all.length;
    };
    sel.addEventListener('change', () => {
      const v = sel.value, o = v !== '' && all.find(z => String(z.i) === v);
      if (o) { o.x.checked = true; o.x.dispatchEvent(new Event('change', { bubbles: true })); } else if (v && onMore) onMore(v);
      draw();
    });
    box.addEventListener('change', draw); box.pickDraw = draw; draw();
  });
}
/** Il nome di una persona come tecnico. "Titolare" non è un nome: si usa quello dell'intestazione, se c'è */
function techName(m) {
  const B = biz(), n = m.role === BOSS && /^titolare$/i.test(String(m.name || '').trim()) ? [B.nome, B.cognome].filter(Boolean).join(' ') : m.name;
  return String(n || '').replace(/\s*,\s*/g, ' ').trim();
}
const techSplit = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const techSame = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Tecnici tra cui scegliere: la squadra attiva e chi ha una firma salvata */
function techList() {
  const out = [];
  [...activeMembers().map(techName), ...techSigs().map(t => String(t.name || '').replace(/\s*,\s*/g, ' ').trim())].forEach(n => { if (n && !out.some(x => techSame(x, n))) out.push(n); });
  return out;
}
/** Chi è assegnato a un lavoro: la squadra, altrimenti il responsabile */
function jobTechs(j) {
  if (!j) return [];
  const ids = (j.crew || []).length ? j.crew : j.boss ? [j.boss] : [];
  return ids.map(member).filter(Boolean).map(techName).filter(Boolean);
}
function crewApply(j, d) {
  if (!j.by) j.by = me().id;
  if (d.boss === undefined) return; // modulo senza campi squadra
  j.boss = d.boss || '';
  const known = new Set(team().members.map(m => m.id));
  const keep = (j.crew || []).filter(id => !known.has(id) || !(('crew_' + id) in d)); // persone non mostrate nel modulo: restano
  j.crew = [...new Set([...keep, ...Object.keys(d).filter(k => k.startsWith('crew_') && d[k]).map(k => k.slice(5))])].filter(id => known.has(id));
}
/** Chi crea un lavoro senza poter vedere tutti i lavori ne diventa responsabile, così continua a vederlo */
function crewDefaults(j) {
  if (!j.by) j.by = me().id;
  if (!isBoss() && !j.boss && lvl('lavori') >= 2) j.boss = me().id;
}

/* ---------- Pagine del titolare: squadra, persona, ruolo ---------- */
const lvlText = (k, n) => (PERM_AREAS.find(a => a.k === k) || { l: [] }).l[n] || '';
function viewTeamPage(page) {
  const [kind, id] = String(page).split(':');
  if (kind === 'acc') return viewAccPage(id);
  if (kind === 'trash') return viewTrash();
  if (kind === 'hist') return viewHist();
  if (kind === 'hours') return viewHours(id);
  if (kind === 'member' && member(id)) return viewMember(member(id));
  if (kind === 'role' && roleOf(id)) return viewRole(roleOf(id));
  const t = team();
  const byRole = r => t.members.filter(m => m.role === r).length;
  const order = r => r === BOSS ? 0 : 1 + Math.max(0, t.roles.findIndex(x => x.id === r));
  const people = t.members.slice().sort((a, b) => order(a.role) - order(b.role) || (b.active !== false) - (a.active !== false) || a.name.localeCompare(b.name, 'it'));
  const levels = [{ id: BOSS, name: 'Titolare' }, ...t.roles];
  return {
    title: 'Squadra e permessi',
    html: `<div class="hint">Qui decidi <b>chi fa parte dell'impresa</b> e <b>cosa può vedere e fare</b> ognuno.
      Dall'alto in basso: il titolare vede tutto, poi ogni ruolo vede solo quello che gli serve. Tocca un ruolo per cambiarlo.</div>
    <div class="sec">Chi vede cosa</div>
    ${levels.map((r, i) => roleTier(r, i + 1, t.members.filter(m => m.role === r.id && m.active !== false))).join('')}
    <button class="btn full" data-a="roleNew">+ Nuovo ruolo</button>
    <div class="sec">Persone (${activeMembers().length} attive)</div>
    <div class="list">${people.map(m => `<button class="item" data-a="memberOpen" data-id="${esc(m.id)}">
      <div class="main"><div class="t">${esc(m.name)}${m.active === false ? ' <span class="chip">Disattivato</span>' : ''}</div>
      <div class="s">${[m.p && Object.keys(m.p).length ? 'con eccezioni' : '', m.phone].filter(Boolean).map(esc).join(' · ') || (m.role === BOSS ? 'vede e fa tutto' : 'permessi del ruolo')}</div></div>
      <div class="r"><span class="chip ${m.role === BOSS ? 'amber' : 'blue'}">${m.role === BOSS ? 'Titolare' : esc(roleName(m.role))}</span></div></button>`).join('')}
      <button class="item" data-a="memberNew" style="color:var(--accent);font-weight:600;justify-content:center">+ Aggiungi persona</button></div>
    <p class="muted small" style="margin:0 4px">Per ora i dati sono su questo telefono: con "Vedi l'app come…" (dentro ogni persona) controlli cosa vedrà.
      Con l'account aziendale ognuno entrerà dal suo telefono con il suo accesso.</p>`
  };
}
/** Nomi brevi delle voci, per il riassunto di ogni ruolo */
const AREA_SHORT = { lavori: 'Lavori', clienti: 'Clienti', prezzi: 'Prezzi e guadagni', preventivi: 'Preventivi', bolle: 'Bolle', materiali: 'Materiali', fatture: 'Fatture', conti: 'Incassi e spese', manut: 'Manutenzioni', dico: 'Dichiarazioni di conformità' };
/** Riassunto di un ruolo: cosa gestisce, cosa fa in parte, cosa non vede */
function roleGroups(rid) {
  const full = [], part = [], none = [];
  PERM_AREAS.filter(a => a.k !== 'vede').forEach(a => {
    const v = roleLvl(rid, a.k), name = AREA_SHORT[a.k] || a.t;
    if (v === areaMax(a.k)) full.push(name);
    else if (v === 0 && /^(Niente|Non li vede)$/.test(a.l[0])) none.push(name);
    else part.push(`${name}: ${a.l[v].toLowerCase()}`);
  });
  return { full, part, none };
}
/** Un gradino della gerarchia: il ruolo, chi ce l'ha e cosa vede */
function roleTier(r, n, ppl) {
  const boss = r.id === BOSS, g = boss ? null : roleGroups(r.id);
  const row = (k, v) => v.length ? `<div class="tier-r"><b>${k}</b> ${v.map(esc).join(', ')}</div>` : '';
  return `<button class="card tier" data-a="${boss ? 'memberOpen' : 'roleOpen'}" data-id="${esc(boss ? bossMember().id : r.id)}">
    <div class="tier-h"><span class="tier-n">${n}</span><span class="tier-t">${esc(r.name)}</span><span class="chip ${boss ? 'amber' : 'blue'}">${ppl.length} person${ppl.length === 1 ? 'a' : 'e'}</span></div>
    ${ppl.length ? `<div class="muted small">${ppl.map(m => esc(m.name)).join(', ')}</div>` : ''}
    ${boss ? '<div class="tier-r"><b>Vede e fa tutto.</b> Decide i permessi degli altri.</div>'
      : `<div class="tier-r"><b>Lavori che vede:</b> ${roleLvl(r.id, 'vede') ? 'tutti' : 'solo i suoi (dove è responsabile o in squadra)'}</div>
      ${row('Gestisce:', g.full)}${row('In parte:', g.part)}${row('Non vede:', g.none)}`}
  </button>`;
}
function roleSummary(rid) {
  const out = [];
  if (roleLvl(rid, 'vede')) out.push('tutti i lavori'); else out.push('solo i suoi lavori');
  if (!roleLvl(rid, 'prezzi')) out.push('niente prezzi');
  if (roleLvl(rid, 'fatture')) out.push('fatture');
  if (roleLvl(rid, 'conti')) out.push('incassi');
  return out.join(', ');
}
/** Scelte dei permessi: un gruppo di pulsanti per ogni voce (il testo si legge tutto, anche sul telefono) */
function permSelects(kind, id, getVal, roleId) {
  return PERM_AREAS.map(a => {
    const v = getVal(a.k), dp = `${kind}:${esc(id)}:${a.k}`, nm = `perm_${kind}_${esc(id)}_${a.k}`;
    const chip = (val, label, on) => `<label class="chipbox"><input type="radio" name="${nm}" value="${val}" data-perm="${dp}" ${on ? 'checked' : ''}><span>${esc(label)}</span></label>`;
    const base = roleId != null ? chip('', 'Come il ruolo', v == null) : '';
    const hint = roleId != null ? `<div class="muted small perm-h">${v == null ? 'Adesso' : 'Il ruolo direbbe'}: ${esc(a.l[roleLvl(roleId, a.k)])}</div>` : '';
    return `<div class="perm"><div class="lbl">${esc(a.t)}</div><div class="chips">${base}${a.l.map((l, i) => chip(i, l, v != null && +v === i)).join('')}</div>${hint}</div>`;
  }).join('');
}
function viewMember(m) {
  const boss = m.role === BOSS;
  const jobs = db.jobs.filter(j => isMine(j, m.id) && j.status === 'programmato').sort(byDateTime);
  const exc = m.p ? Object.keys(m.p).length : 0;
  return {
    title: m.name,
    html: `<div class="card"><h2>${esc(m.name)}</h2>
      <div class="muted">${esc(roleName(m.role))}${m.active === false ? ' · <b>disattivato</b>' : ''}</div>
      ${m.phone ? `<div class="muted small">${esc(m.phone)}</div>` : ''}${m.email ? `<div class="muted small">${esc(m.email)}</div>` : ''}
      <div class="actions"><button class="btn" data-a="memberEdit" data-id="${esc(m.id)}">${ICON.edit} Modifica</button>
        ${m.phone ? `<a class="btn" href="tel:${esc(telFirst(m.phone))}">${ICON.phone} Chiama</a>` : ''}
        ${!boss && m.active !== false ? `<button class="btn solid" data-a="teamAs" data-id="${esc(m.id)}">👁 Vedi l'app come ${esc(m.name)}</button>` : ''}</div></div>
    ${typeof coMemberCard === 'function' ? coMemberCard(m) : ''}
    ${boss ? '<div class="card"><h3>Permessi</h3><div class="muted">Il titolare vede e fa tutto. I suoi permessi non si possono togliere.</div></div>'
      : `<div class="sec">Permessi${exc ? ` · ${exc} eccezion${exc === 1 ? 'e' : 'i'}` : ''}</div>
      <div class="card">${permSelects('m', m.id, k => m.p && m.p[k] != null ? m.p[k] : null, m.role)}
        ${exc ? `<button class="btn full" data-a="memberReset" data-id="${esc(m.id)}">Togli le eccezioni (torna come il ruolo)</button>` : ''}
        <p class="muted small" style="margin:6px 0 0">"Come il ruolo" segue il ruolo ${esc(roleName(m.role))}: se cambi il ruolo, cambia anche qui.</p></div>`}
    <div class="sec">Lavori in programma${jobs.length ? ' (' + jobs.length + ')' : ''}</div>
    <div class="list">${jobs.slice(0, 30).map(j => jobItem(j)).join('') || '<div class="empty">Nessun lavoro assegnato.</div>'}</div>`
  };
}
function viewRole(r) {
  const n = team().members.filter(m => m.role === r.id).length;
  return {
    title: r.name,
    html: `<div class="card"><label>Nome del ruolo<input data-role-name="${esc(r.id)}" value="${esc(r.name)}"></label>
      <div class="muted small">${n} person${n === 1 ? 'a ha' : 'e hanno'} questo ruolo. Quello che cambi qui vale per tutti loro (tranne le eccezioni della singola persona).</div></div>
    <div class="sec">Cosa può fare</div>
    <div class="card">${permSelects('r', r.id, k => roleLvl(r.id, k), null)}</div>
    ${ROLE_DEFAULTS[r.id] ? `<button class="btn full" data-a="roleReset" data-id="${esc(r.id)}">Rimetti i permessi di partenza</button>` : ''}
    <button class="btn full" data-a="roleCopy" data-id="${esc(r.id)}">Crea un ruolo nuovo partendo da questo</button>
    ${n ? '' : `<button class="btn danger full" data-a="roleDel" data-id="${esc(r.id)}">Elimina il ruolo</button>`}`
  };
}
function memberForm(m) {
  const isNew = !m;
  m = m || { id: uid(), name: '', role: 'operaio', active: true, created: Date.now() };
  const boss = m.role === BOSS;
  const body = `<label>Nome e cognome<input name="name" placeholder="Es. Marco Rossi" value="${esc(m.name)}"></label>
    <label>Telefono<input name="phone" type="tel" value="${esc(m.phone)}"></label>
    <label>Email <span class="muted">(servirà per l'invito con l'account aziendale)</span><input name="email" type="email" value="${esc(m.email)}"></label>
    ${boss ? '' : `<label>Ruolo<select name="role">${team().roles.map(r => opt(r.id, m.role, r.name)).join('')}</select></label>
    <label class="check"><input type="checkbox" name="active" ${m.active !== false ? 'checked' : ''}> Attivo (se lo togli non può più usare l'app, ma il suo lavoro resta)</label><div style="height:12px"></div>`}`;
  return openSheet(isNew ? 'Nuova persona' : 'Modifica persona', body, {
    isNew, noDelete: boss,
    apply: d => { m.name = d.name.trim(); m.phone = d.phone.trim(); m.email = d.email.trim(); if (!boss) { m.role = d.role || m.role; m.active = !!d.active; } },
    empty: () => !m.name,
    add: () => team().members.push(m),
    remove: () => {
      const t = team(); t.members = t.members.filter(x => x !== m);
      db.jobs.forEach(j => { if (j.boss === m.id) j.boss = ''; if (j.crew) j.crew = j.crew.filter(x => x !== m.id); });
      if (S.page === 'member:' + m.id) S.page = 'team';
    },
    delTitle: 'Eliminare questa persona?',
    delMsg: () => `${m.name || 'La persona'} verrà tolta dalla squadra e dai lavori a cui era assegnata. Se ha solo smesso di lavorare con voi, meglio togliere "Attivo": così resta nello storico.`,
    after: () => { if (isNew) go({ page: 'member:' + m.id }); }
  });
}
function roleCreate(fromId) {
  const src = roleOf(fromId);
  const name = prompt('Nome del nuovo ruolo (es. Magazziniere, Geometra, Ufficio tecnico)', src ? src.name + ' 2' : '');
  if (!name || !name.trim()) return;
  const r = { id: 'r' + uid(), name: name.trim().slice(0, 60), p: Object.assign({}, src ? src.p : ROLE_DEFAULTS.operaio.p) };
  team().roles.push(r); save(); go({ page: 'role:' + r.id });
}

/* ---------- Che cosa può fare chi non è il titolare (Account → Permessi) ---------- */
function profileCard() {
  const m = me();
  return `<div class="card"><h2>${esc(m.name)}</h2><div class="muted">${esc(roleName(m.role))}</div></div>
    <div class="sec">Cosa puoi fare</div>
    <div class="card">${PERM_AREAS.map(a => `<div class="kv"><span>${esc(a.t)}</span><span>${esc(a.l[lvl(a.k)])}</span></div>`).join('')}</div>`;
}

/* ---------- Pulsanti ---------- */
window.addEventListener('DOMContentLoaded', () => {
  Object.assign(A, {
    teamOpen: () => go({ page: 'team' }),
    memberOpen: id => go({ page: 'member:' + id }),
    memberNew: () => memberForm(),
    memberEdit: id => memberForm(member(id)),
    memberReset: id => { const m = member(id); if (m) { delete m.p; save(); render(); toast('Eccezioni tolte'); } },
    roleOpen: id => go({ page: 'role:' + id }),
    roleNew: () => roleCreate(),
    roleCopy: id => roleCreate(id),
    roleReset: id => { const r = roleOf(id); if (r && ROLE_DEFAULTS[id]) { r.p = Object.assign({}, ROLE_DEFAULTS[id].p); save(); render(); toast('Permessi di partenza rimessi'); } },
    roleDel: async id => {
      if (team().members.some(m => m.role === id)) return toast('Prima cambia il ruolo delle persone che lo hanno');
      if (!(await askConfirm('Eliminare questo ruolo?', `Il ruolo "${(roleOf(id) || {}).name}" verrà eliminato.`, 'Elimina il ruolo', 'Annulla'))) return;
      const t = team(); t.roles = t.roles.filter(r => r.id !== id); save(); go({ page: 'team' });
    },
    teamAs: id => { const m = member(id); if (!m) return; setMe(id); S.hist = []; Object.assign(S, NO_DETAIL, { tab: 'home' }); render(); toTop(); toast('Ora vedi l\'app come ' + m.name); },
    teamAsBoss: () => { const back = me().id; setMe(null); S.hist = []; Object.assign(S, NO_DETAIL, { tab: 'account', page: 'member:' + back }); render(); toTop(); }
  });
});
// Permessi e nome dei ruoli: si salvano appena cambiano
document.addEventListener('change', e => {
  const s = e.target.closest && e.target.closest('[data-perm]');
  if (!s || !isBoss()) return;
  const [kind, id, k] = s.dataset.perm.split(':');
  if (kind === 'm') { const m = member(id); if (!m || m.role === BOSS) return; m.p = m.p || {}; if (s.value === '') delete m.p[k]; else m.p[k] = +s.value; if (!Object.keys(m.p).length) delete m.p; }
  if (kind === 'r') { const r = roleOf(id); if (!r) return; r.p = r.p || {}; r.p[k] = +s.value; }
  save(); toast('Salvato ✓');
  if (kind === 'm') render(); // aggiorna "Adesso: …" e il numero di eccezioni
});
document.addEventListener('input', e => {
  const id = e.target.dataset && e.target.dataset.roleName;
  if (!id || !isBoss()) return;
  const r = roleOf(id); if (!r) return;
  r.name = e.target.value.slice(0, 60); $('#title').textContent = r.name || 'Ruolo'; saveSoon();
});
