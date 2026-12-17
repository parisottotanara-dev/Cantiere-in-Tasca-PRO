/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* =====================================================================
   DICHIARAZIONE DI CONFORMITÀ (D.M. 22 gennaio 2008 n. 37, Allegato I)
   - Per chi fa impianti (idraulico, elettricista, termotecnico…); per gli altri mestieri
     si accende in Riepilogo.
   - Nasce da una bolla o da un lavoro (cliente, indirizzo e materiali già compilati) o vuota.
   - Dati dell'impresa una volta sola (Riepilogo → Dichiarazioni di conformità): registro
     imprese / albo artigiani, responsabile tecnico, lettere abilitate, timbro, visura.
   - Controlli come per le fatture: non si emette se manca qualcosa.
   - Emessa = bloccata: si corregge con una nuova dichiarazione che sostituisce la vecchia.
   - Un solo PDF: dichiarazione + relazione materiali + schema + progetto + visura.
   - db.dico = [{ id, created, status: 'bozza'|'emessa', num, date, jobId, bollaId,
       lettere, tipoLav, tipoAltro, descr, gas, potenza, committente, comune, prov, via, civico,
       scala, piano, interno, proprietario, uso, progetto: 'schema'|'professionista',
       progettista, progettistaAlbo, progettoAtt, schemaRinvio, nonNorm, norma,
       materiali: [{ desc, marca, conf, qty, unit }], relNote, schema: [{ id, kind, at }],
       precedenti, facoltativi, sigTech, sigDich, replaces, replacedBy, deposito, depositato,
       issuedAt, snap, log }]
   ===================================================================== */
const DICO_TRADES = ['idraulico', 'elettricista', 'termotecnico', 'antennista', 'fotovoltaico', 'fabbro', 'lattoniere', 'isolamenti', 'altro'];
const DICO_LETTERE = [
  ['a', 'Impianti elettrici, protezione dalle scariche atmosferiche, automazione di porte, cancelli e barriere', 'elettrici'],
  ['b', 'Impianti radiotelevisivi, antenne e impianti elettronici', 'radiotelevisivi ed elettronici'],
  ['c', 'Impianti di riscaldamento, climatizzazione, condizionamento e refrigerazione (con evacuazione di fumi e condense, ventilazione e aerazione)', 'di riscaldamento e climatizzazione'],
  ['d', 'Impianti idrici e sanitari', 'idrici e sanitari'],
  ['e', 'Impianti per la distribuzione e l\'utilizzazione di gas (con evacuazione dei prodotti della combustione, ventilazione e aerazione)', 'a gas'],
  ['f', 'Impianti di sollevamento di persone o cose (ascensori, montacarichi, scale mobili)', 'di sollevamento'],
  ['g', 'Impianti di protezione antincendio', 'antincendio']];
const DICO_DEF_LETTERE = { idraulico: ['c', 'd', 'e'], elettricista: ['a', 'b'], termotecnico: ['c', 'e'], antennista: ['b'], fotovoltaico: ['a'], fabbro: ['a'] };
const DICO_TIPI = [['nuovo', 'Nuovo impianto'], ['trasformazione', 'Trasformazione'], ['ampliamento', 'Ampliamento'], ['manutenzione', 'Manutenzione straordinaria'], ['altro', 'Altro']];
const DICO_USI = [['civile', 'Civile'], ['industriale', 'Industriale'], ['commercio', 'Commercio'], ['altri', 'Altri usi']];
const DICO_GAS = ['Metano da rete (2ª famiglia)', 'GPL da serbatoio fisso', 'GPL da recipienti mobili (bombole)', 'Gas canalizzato 1ª famiglia', 'GPL canalizzato (3ª famiglia)'];
const DICO_NORME = ['CEI 64-8', 'CEI EN 62305', 'CEI 0-21', 'CEI EN 60728-11', 'CEI 81-10', 'UNI 7129', 'UNI 11528', 'UNI 10683', 'UNI EN 806', 'UNI 9182', 'UNI EN 12056', 'UNI EN 378', 'UNI 10779', 'UNI EN 81-20', 'UNI EN 12845'];
const DICO_CONF = ['Marcatura CE', 'Marcatura CE e IMQ', 'Conforme alla norma di prodotto', 'Certificato di prova allegato'];
const getDico = id => (db.dico || []).find(d => d.id === id);
const dicoOn = () => db.settings.dicoOn === true || db.settings.dicoOn === false ? db.settings.dicoOn : DICO_TRADES.includes(db.settings.trade || 'altro');
const dicoLabel = d => d.num ? `${d.num}/${(d.date || '').slice(0, 4)}` : 'Bozza';
const dicoLocked = d => d.status === 'emessa';
const dicoSorted = () => (db.dico || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created || 0) - (a.created || 0));
/** Lettere per cui l'impresa è abilitata (di base quelle del mestiere) */
const dcLettere = B => Array.isArray(B.dcLettere) ? B.dcLettere : (DICO_DEF_LETTERE[db.settings.trade] || []);
const letNames = L => L.map(l => (DICO_LETTERE.find(x => x[0] === l) || [])[2]).filter(Boolean);
const letJoin = L => letNames(L).join(', ').replace(/, ([^,]*)$/, ' e $1');
function dcSettoreAuto(B) {
  const L = dcLettere(B);
  return L.length ? 'Impianti ' + letJoin(L) + ' (art. 1 D.M. 37/2008)' : '';
}
/** "via" davanti all'indirizzo solo se non c'è già (Via, Piazza, Corso…) */
const viaPre = v => /^(via|viale|v\.le|piazza|p\.za|p\.zza|piazzale|corso|c\.so|largo|vicolo|vico|strada|str\.|localit|loc\.|contrada|c\.da|frazione|fraz\.|borgo|lungo|salita|traversa|rione|regione|calle)/i.test((v || '').trim()) ? '' : 'via ';
/** Chi firma come dichiarante: il titolare (ditta individuale) o il legale rappresentante */
const dcDichiarante = B => B.tipoSogg === 'societa' ? (B.dcLegale || '') : [B.nome, B.cognome].filter(Boolean).join(' ');
const dcImpresa = B => B.tipoSogg === 'societa' ? (B.ragione || B.name || '') : (B.name || [B.nome, B.cognome].filter(Boolean).join(' '));
/** Dati dell'impresa: quelli di oggi per le bozze, quelli fotografati all'emissione per le emesse */
const dcBiz = d => d.snap || biz();
/** Le dichiarazioni collegate a un lavoro (anche tramite le sue bolle) */
function jobDico(j) {
  const bs = new Set(db.bolle.filter(b => b.jobId === j.id).map(b => b.id));
  return dicoSorted().filter(d => d.jobId === j.id || (d.bollaId && bs.has(d.bollaId)));
}
const bollaDico = b => dicoSorted().filter(d => d.bollaId === b.id || (b.jobId && d.jobId === b.jobId && !d.bollaId));
const dicoCur = list => list.find(d => !d.replacedBy) || list[0];

/* ---------- Controlli prima dell'emissione ---------- */
function dicoBizCheck(B) {
  const err = [];
  if (B.tipoSogg === 'societa' ? !B.ragione : !(B.nome && B.cognome)) err.push('Impresa: manca ' + (B.tipoSogg === 'societa' ? 'la ragione sociale' : 'nome e cognome del titolare') + ' (Intestazione documenti)');
  if (!pivaOk(B.piva || '')) err.push('Impresa: partita IVA mancante o non valida (Intestazione documenti)');
  if (!B.via || !B.comune || !/^[A-Z]{2}$/.test(B.prov || '')) err.push('Impresa: sede incompleta, servono via, comune e provincia (Intestazione documenti)');
  if (B.tipoSogg === 'societa' && !B.dcLegale) err.push('Impresa: manca il legale rappresentante');
  if (!B.dcRespTec) err.push('Impresa: manca il responsabile tecnico');
  const reg = B.dcCciaa && B.dcRea, alb = B.dcAlbo && B.dcAlboN;
  if (!reg && !alb) err.push('Impresa: manca l\'iscrizione al registro imprese (Camera di commercio e numero) o all\'albo artigiani');
  if (!dcLettere(B).length) err.push('Impresa: scegli le lettere per cui sei abilitato (art. 1)');
  if (!(B.dcVisura && B.dcVisura.id)) err.push('Impresa: carica la visura camerale o il certificato dei requisiti tecnico-professionali (allegato obbligatorio)');
  return err;
}
function dicoCheck(d) {
  const B = dcBiz(d), err = dicoBizCheck(B), warn = [];
  const L = d.lettere || [];
  if (!L.length) err.push('Impianto: scegli il tipo di impianto (lettera a–g)');
  const fuori = L.filter(l => !dcLettere(B).includes(l));
  if (fuori.length) err.push(`Impianto: l'impresa non risulta abilitata per la lettera ${fuori.join(', ')} (si cambia nei dati dell'impresa)`);
  if (!(d.descr || '').trim()) err.push('Impianto: manca la descrizione schematica dei lavori');
  if (d.tipoLav === 'altro' && !(d.tipoAltro || '').trim()) err.push('Impianto: spiega cosa intendi con "Altro"');
  if (L.includes('e') && !d.gas) err.push('Impianto gas: indica il tipo di gas distribuito');
  if (L.includes('a') && !(d.potenza || '').trim()) warn.push('Impianto elettrico: di norma va indicata la potenza massima impegnabile');
  if (!(d.committente || '').trim()) err.push('Manca il committente');
  if (!(d.comune || '').trim() || !(d.via || '').trim()) err.push('Luogo dell\'impianto: servono comune e via');
  if (!(d.proprietario || '').trim()) err.push('Manca il proprietario dei locali (nome e indirizzo)');
  if (!d.uso) err.push('Manca l\'uso dell\'edificio');
  if (d.progetto === 'professionista' && !(d.progettista || '').trim()) err.push('Progetto: manca il nome del professionista');
  if (d.nonNorm && d.progetto !== 'professionista') err.push('Materiali non normalizzati: serve il progetto di un ingegnere iscritto all\'albo');
  if (!(d.norma || '').trim()) err.push('Manca la norma tecnica seguita');
  if (!(d.materiali || []).some(m => (m.desc || '').trim())) err.push('Relazione materiali: aggiungi almeno un materiale');
  if (!(d.schema || []).length && !(d.progetto === 'professionista' && d.schemaRinvio)) err.push('Manca lo schema dell\'impianto realizzato: disegnalo o fotografalo');
  if (!sigHas(d.sigTech)) err.push('Manca la firma del responsabile tecnico');
  if (!sigHas(d.sigDich)) err.push('Manca la firma del dichiarante');
  if (!d.date) err.push('Manca la data');
  else if (d.date > today()) err.push('La data non può essere nel futuro');
  if (d.progetto === 'professionista' && !d.progettoAtt) warn.push('Il progetto del professionista non è allegato: consegnalo al cliente insieme alla dichiarazione');
  if (!(B.dcTimbro && B.dcTimbro.id)) warn.push('Nessun timbro caricato: il PDF avrà solo le firme');
  const lost = pdfLost([d.committente, d.descr, d.tipoAltro, d.gas, d.potenza, d.comune, d.via, d.civico, d.proprietario, d.progettista, d.norma, d.relNote, d.precedenti, d.facoltativi]
    .concat(...(d.materiali || []).map(m => [m.desc, m.marca, m.conf, m.unit])).join(' '));
  if (lost) warn.push(`Questi caratteri non si possono stampare nel PDF e verranno tolti: ${lost}. Scrivili con lettere normali.`);
  return { err, warn };
}
const nextDicoNum = year => 1 + Math.max(0, ...(db.dico || []).filter(x => x.num && (x.date || '').slice(0, 4) === year).map(x => +x.num));

/* ---------- Elenco (Lavori → Dichiarazioni) ---------- */
function dicoItem(d) {
  const st = d.replacedBy ? '<span class="chip red">Sostituita</span>' : dicoLocked(d) ? '<span class="chip green">Emessa</span>' : '<span class="chip amber">Bozza</span>';
  const dep = dicoDepDue(d) ? ' <span class="chip amber">Da depositare</span>' : '';
  return `<button class="item" data-a="openDico" data-id="${d.id}">
    <div class="main"><div class="t">${esc(d.committente || 'Committente da completare')}</div>
      <div class="s" style="white-space:normal">${esc(d.descr || 'Impianto')}${d.comune ? ' · ' + esc(d.comune) : ''}<br>${st}${dep}</div></div>
    <div class="r small">${d.num ? 'N. ' + esc(dicoLabel(d)) : ''}<small>${esc(fmtD(d.date))}</small></div></button>`;
}
function viewDicoList() {
  const q = (S.dcq || '').trim().toLowerCase();
  const all = dicoSorted().filter(d => !q || [d.committente, d.descr, d.comune, d.via, d.proprietario, dicoLabel(d)].join(' ').toLowerCase().includes(q));
  if (!(db.dico || []).length) return `<div class="list"><div class="empty">Nessuna dichiarazione di conformità.<br>Si crea dalla pagina di una bolla o di un lavoro ("📋 Dichiarazione di conformità"), oppure con +.</div></div>
    ${dicoBizCheck(biz()).length ? '<div class="hint">Prima della prima dichiarazione inserisci i dati dell\'impresa (iscrizioni, responsabile tecnico, timbro, visura).<button class="btn full" data-a="dicoBizForm" style="margin-top:10px">Dati dell\'impresa per le dichiarazioni</button></div>' : ''}`;
  const dep = all.filter(dicoDepDue), bozze = all.filter(d => !dicoLocked(d)), em = all.filter(d => dicoLocked(d) && !dicoDepDue(d));
  return `<input id="dcq" class="search" type="search" placeholder="Cerca cliente, impianto, comune, numero…" value="${esc(S.dcq || '')}">
    ${dep.length ? `<div class="sec">Da depositare in Comune (${dep.length})</div><div class="list">${dep.map(dicoItem).join('')}</div>` : ''}
    ${bozze.length ? `<div class="sec">Bozze (${bozze.length})</div><div class="list">${bozze.map(dicoItem).join('')}</div>` : ''}
    ${em.length ? `<div class="sec">Emesse</div><div class="list">${em.map(dicoItem).join('')}</div>` : ''}
    ${!all.length ? '<div class="list"><div class="empty">Nessuna dichiarazione trovata.</div></div>' : ''}`;
}
/** Bottone accanto a Manutenzioni */
const dicoSegBtn = () => dicoOn() ? `<button class="${S.lavMode === 'dico' ? 'on' : ''}" data-a="lavMode" data-id="dico">📋 Dichiarazioni${(db.dico || []).filter(dicoDepDue).length ? ` <span class="badge">${(db.dico || []).filter(dicoDepDue).length}</span>` : ''}</button>` : '';

/* ---------- Deposito in Comune (art. 11) ---------- */
const dicoDepDue = d => dicoLocked(d) && d.deposito && !d.depositato && !d.replacedBy;
function dicoBanner() {
  if (!dicoOn()) return '';
  const L = (db.dico || []).filter(d => dicoDepDue(d) && daysSince(d.date) >= 20);
  if (!L.length) return '';
  return `<div class="remind mn-remind"><div class="remind-h">📋 Dichiarazioni da depositare in Comune</div>
    ${L.slice(0, 3).map(d => { const g = 30 - daysSince(d.date); return `<div class="remind-it"><button class="link" data-a="openDico" data-id="${d.id}"><b>${esc(d.committente || 'Cliente')}</b> · n. ${esc(dicoLabel(d))} — ${g < 0 ? `<b class="out">scaduta da ${-g} giorn${g === -1 ? 'o' : 'i'}</b>` : g === 0 ? '<b class="out">scade oggi</b>' : `mancano ${g} giorn${g === 1 ? 'o' : 'i'}`}</button></div>`; }).join('')}</div>`;
}
const daysSince = s => Math.round((parseISO(today()) - parseISO(s)) / 864e5);

/* ---------- Pagina della dichiarazione ---------- */
function viewDico(d) {
  const B = dcBiz(d), chk = dicoCheck(d), lk = dicoLocked(d);
  const job = d.jobId && getJob(d.jobId), bo = d.bollaId && getBolla(d.bollaId);
  const old = d.replaces && getDico(d.replaces.id), nw = d.replacedBy && getDico(d.replacedBy);
  // stesso numero emesso su due telefoni senza rete: va corretta una delle due
  const dup = lk && !d.replacedBy ? (db.dico || []).filter(x => x !== d && x.num && +x.num === +d.num && !x.replacedBy && (x.date || '').slice(0, 4) === (d.date || '').slice(0, 4)) : [];
  loadJsPdf().catch(() => {});
  const L = d.lettere || [];
  const sig = (s, who, act) => `<div class="sigbox">${sigHas(s) ? `<img src="${sigSrc(s)}" alt="Firma ${who}">` : '<div class="sig-empty">Non firmata</div>'}
    <div class="small"><b>${who}</b>${s && s.name ? ' · ' + esc(s.name) : ''}</div>
    ${s && s.ref ? '<div class="muted small">Firma predefinita</div>' : ''}
    ${lk ? '' : `<button class="btn ${sigHas(s) ? '' : 'solid'}" data-a="${act}" data-id="${d.id}">${sigHas(s) ? 'Cambia firma' : '✍️ Firma'}</button>`}</div>`;
  const kv = (k, v) => v ? `<div class="kv"><span>${k}</span><span style="white-space:pre-wrap">${esc(v)}</span></div>` : '';
  const mats = (d.materiali || []).filter(m => (m.desc || '').trim());
  return {
    title: 'Dichiarazione',
    html: `<div class="card jh">
      <div class="muted small">${d.num ? 'Dichiarazione n. ' + esc(dicoLabel(d)) : 'Bozza (il numero si assegna all\'emissione)'} · ${esc(fmtDateLong(d.date))}</div>
      <h2 style="margin-top:4px">${esc(d.committente || 'Committente da completare')}</h2>
      ${d.via || d.comune ? `<div class="muted small">${esc(dicoPlace(d))}</div>` : ''}
      <div style="margin-top:6px">${d.replacedBy ? '<span class="chip red">Sostituita</span>' : lk ? '<span class="chip green">Emessa</span>' : '<span class="chip amber">Bozza</span>'}
        ${L.length ? `<span class="chip">Lettera ${esc(L.join(', '))}</span>` : ''}</div>
      ${d.replaces ? `<div class="small" style="margin-top:8px">Sostituisce la dichiarazione n. ${esc(d.replaces.label)} del ${esc(fmtD(d.replaces.date))}${old ? ` · <button class="link small" data-a="openDico" data-id="${old.id}">apri</button>` : ''}</div>` : ''}
      ${dup.length ? `<div class="hint" style="background:var(--amber-soft);margin:10px 0 0"><b>Numero doppio:</b> c'è un'altra dichiarazione con lo stesso numero ${esc(dicoLabel(d))} (${esc(dup[0].committente || 'senza committente')}). Succede se le emetti su due telefoni senza rete. Correggi una delle due con "Correggi con una nuova dichiarazione": prenderà un numero nuovo. <button class="link" data-a="openDico" data-id="${dup[0].id}">Apri l'altra →</button></div>` : ''}
      ${nw ? `<div class="hint" style="background:var(--red-soft);margin:10px 0 0">Questa dichiarazione è stata sostituita dalla ${nw.num ? 'n. ' + esc(dicoLabel(nw)) : 'nuova dichiarazione (bozza)'}. <button class="link" data-a="openDico" data-id="${nw.id}">Apri la nuova →</button></div>` : ''}
      <div class="actions">
        ${lk ? `<button class="btn solid" data-a="shareDico" data-id="${d.id}">${ICON.share} Invia al cliente</button>
          <button class="btn" data-a="downloadDico" data-id="${d.id}">${ICON.download} Scarica PDF</button>`
        : `<button class="btn solid" data-a="dicoIssue" data-id="${d.id}">${ICON.check} Emetti</button>
          <button class="btn" data-a="dicoEdit" data-id="${d.id}">${ICON.edit} Modifica</button>
          <button class="btn" data-a="downloadDico" data-id="${d.id}">${ICON.download} Anteprima PDF</button>`}
      </div>
      ${lk && !d.replacedBy ? `<button class="btn full" data-a="dicoReplace" data-id="${d.id}" style="margin-top:10px">Correggi con una nuova dichiarazione</button>
        <p class="muted small" style="margin:8px 0 0">Dichiarazione emessa: non si può più modificare. Per correggerla se ne fa una nuova che sostituisce questa.</p>` : ''}
    </div>
    ${chk.err.length && !lk ? `<div class="card" style="border:1.5px solid var(--red)"><h3 style="color:var(--red)">Da completare prima di emettere</h3>${chk.err.map(e => `<div class="small" style="padding:3px 0">• ${esc(e)}</div>`).join('')}
      ${chk.err.some(e => e.startsWith('Impresa')) ? '<button class="btn full" data-a="dicoBizForm">Completa i dati dell\'impresa</button>' : ''}
      ${chk.err.some(e => !e.startsWith('Impresa') && !e.startsWith('Manca la firma') && !e.startsWith('Manca lo schema')) ? `<button class="btn full" data-a="dicoEdit" data-id="${d.id}">Completa la dichiarazione</button>` : ''}</div>` : ''}
    ${chk.warn.length && !lk ? `<div class="card" style="border:1.5px dashed var(--amber)"><h3 style="color:var(--amber)">Da controllare</h3>${chk.warn.map(e => `<div class="small" style="padding:3px 0">• ${esc(e)}</div>`).join('')}</div>` : ''}
    ${lk && d.deposito && !d.replacedBy ? `<div class="card" ${d.depositato ? '' : 'style="border:1.5px solid var(--amber)"'}><h3>Deposito in Comune</h3>
      ${d.depositato ? `<div class="small">✓ Depositata il ${esc(fmtD(d.depositato))}</div><button class="link small" data-a="dicoDep" data-id="${d.id}">Non ancora depositata</button>`
      : `<div class="small">Va depositata allo Sportello unico per l'edilizia del Comune entro 30 giorni dalla fine dei lavori (art. 11): ${daysSince(d.date) <= 30 ? `mancano <b>${30 - daysSince(d.date)} giorni</b>` : `<b class="out">scaduta da ${daysSince(d.date) - 30} giorni</b>`}.</div>
        <button class="btn full" data-a="dicoDep" data-id="${d.id}" style="margin-top:10px">${ICON.check} Fatto: depositata in Comune</button>`}</div>` : ''}
    <div class="card"><h3>Impianto</h3>
      ${kv('Tipo', L.map(l => l + ') ' + (DICO_LETTERE.find(x => x[0] === l) || ['', ''])[1]).join('\n'))}
      ${kv('Lavoro', d.tipoLav === 'altro' ? 'Altro: ' + (d.tipoAltro || '') : (DICO_TIPI.find(x => x[0] === d.tipoLav) || ['', ''])[1])}
      ${kv('Descrizione', d.descr)}
      ${L.includes('e') ? kv('Gas', d.gas) : ''}${L.includes('a') ? kv('Potenza impegnabile', d.potenza) : ''}
      ${kv('Norma tecnica', d.norma)}
      ${kv('Uso dell\'edificio', (DICO_USI.find(x => x[0] === d.uso) || ['', ''])[1])}
      ${kv('Proprietario', d.proprietario)}
      ${kv('Progetto', d.progetto === 'professionista' ? [d.progettista, d.progettistaAlbo].filter(Boolean).join(' · ') : 'Schema del responsabile tecnico' + (B.dcRespTec ? ' (' + B.dcRespTec + ')' : ''))}
      ${kv('Dichiarazioni precedenti', d.precedenti)}${kv('Allegati facoltativi', d.facoltativi)}
      ${!L.length && !d.descr ? `<div class="muted small">Ancora da compilare. <button class="link small" data-a="dicoEdit" data-id="${d.id}">Compila</button></div>` : ''}</div>
    <div class="sec">Relazione materiali (${mats.length})</div>
    <div class="list">${mats.map(m => `<div class="item"><div class="main"><div class="t" style="white-space:normal">${esc(m.desc)}</div><div class="s" style="white-space:normal">${esc([m.marca, m.conf].filter(Boolean).join(' · ') || '—')}</div></div><div class="r num">${numIn(num(m.qty)) || 1} ${esc(m.unit || 'pz')}</div></div>`).join('') || '<div class="empty">Nessun materiale.</div>'}</div>
    <div class="sec">Schema dell'impianto</div>
    <div class="card ph-card">
      ${lk ? '' : `<div class="ph-add" style="grid-template-columns:1fr 1fr"><button type="button" class="btn" data-a="dicoDraw" data-id="${d.id}">✏️ Disegna</button>
        <label class="btn">📷 Foto<input type="file" accept="image/*" multiple hidden data-dcschema="${d.id}"></label></div>`}
      ${(d.schema || []).length ? `<div class="ph-grid" style="margin-top:12px">${d.schema.map(s => `<button type="button" class="ph-th" data-a="dicoSchemaOpen" data-id="${d.id}:${s.id}"><img data-phimg="${s.id}" alt="Schema"><span class="ph-pdf">${s.kind === 'draw' ? '✏️' : '📷'}</span></button>`).join('')}</div>`
      : `<div class="muted small" style="margin-top:10px">${d.progetto === 'professionista' && d.schemaRinvio ? 'Si rinvia al progetto del professionista (nessuna variante).' : 'Disegna lo schema col dito o fotografa uno schizzo su carta.'}</div>`}</div>
    ${d.progetto === 'professionista' ? `<div class="sec">Progetto del professionista</div><div class="list">
      ${d.progettoAtt ? `<div class="item"><div class="main"><div class="t">${esc(d.progettoAtt.name || 'Progetto')}</div><div class="s">Allegato in fondo al PDF</div></div>${lk ? '' : `<button class="link small" style="color:var(--red)" data-a="dicoProgDel" data-id="${d.id}">Togli</button>`}</div>` : ''}
      ${!lk && !d.progettoAtt ? `<label class="item" style="color:var(--accent);font-weight:600;justify-content:center;margin:0">+ Allega il progetto (PDF o foto)<input type="file" accept="application/pdf,image/*" hidden data-dcprog="${d.id}"></label>` : ''}
      ${lk && !d.progettoAtt ? '<div class="empty">Non allegato</div>' : ''}</div>` : ''}
    <div class="sec">Firme</div>
    <div class="sigs">${sig(d.sigTech, 'Responsabile tecnico', 'dicoSignTech')}${sig(d.sigDich, 'Dichiarante', 'dicoSignDich')}</div>
    ${!lk ? `<div class="hint">📄 Nel PDF vanno anche ${B.dcTimbro && B.dcTimbro.id ? 'il timbro, ' : ''}la relazione dei materiali, lo schema${d.progettoAtt ? ', il progetto' : ''} e ${B.dcVisura && B.dcVisura.id ? 'la visura camerale' : 'la visura (da caricare nei dati dell\'impresa)'}.</div>` : ''}
    <div class="card"><h3>Da sapere</h3>
      <p class="small" style="margin:0 0 8px">Il modulo segue il modello dell'Allegato I del D.M. 37/2008. La responsabilità di quello che si dichiara resta dell'impresa: la prima volta fai controllare un esempio alla tua associazione (CNA, Confartigianato) o al tuo consulente.</p>
      <p class="small" style="margin:0">Quando l'impianto richiede il progetto di un professionista, o se lo chiede il Comune, la dichiarazione va depositata allo Sportello unico per l'edilizia entro 30 giorni dalla fine dei lavori (art. 11).</p>
      ${d.replacedBy ? '' : `<label class="check" style="margin-top:10px"><input type="checkbox" data-dcdep="${d.id}" ${d.deposito ? 'checked' : ''}> Va depositata in Comune: ricordamelo</label>`}</div>
    ${job ? `<button class="btn full" data-a="openJob" data-id="${job.id}">Apri il lavoro collegato →</button>` : ''}
    ${bo ? `<button class="btn full" data-a="openBolla" data-id="${bo.id}">Apri la bolla n. ${esc(bo.number)} →</button>` : ''}
    ${(d.log || []).length ? `<div class="card"><h3>Storico</h3>${d.log.slice().reverse().map(l => `<div class="kv small"><span>${esc(l.t)}</span><span class="muted">${esc(new Date(l.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</span></div>`).join('')}</div>` : ''}
    ${!lk || dicoIsLast(d) ? `<button class="btn danger full" data-a="dicoDel" data-id="${d.id}">Elimina ${lk ? 'dichiarazione' : 'bozza'}</button>` : ''}`
  };
}
const dicoPlace = d => [[d.via, d.civico].filter(Boolean).join(' '), [d.scala && 'scala ' + d.scala, d.piano && 'piano ' + d.piano, d.interno && 'int. ' + d.interno].filter(Boolean).join(' '), d.comune + (d.prov ? ` (${d.prov})` : '')].filter(s => s && s.trim()).join(', ');
/** Ultima emessa dell'anno: si può ancora eliminare senza lasciare buchi nella numerazione */
const dicoIsLast = d => d.num && !(db.dico || []).some(x => x !== d && x.num && (x.date || '').slice(0, 4) === (d.date || '').slice(0, 4) && +x.num > +d.num);
const logDico = (d, t) => { (d.log = d.log || []).push({ t, at: Date.now() }); };

/* ---------- Nuova dichiarazione (da bolla, da lavoro o vuota) ---------- */
function dicoBlank() {
  const B = biz(), L = dcLettere(B);
  return { id: uid(), created: Date.now(), status: 'bozza', date: today(), lettere: L.length === 1 ? L.slice() : [], tipoLav: 'nuovo', uso: 'civile',
    progetto: 'schema', materiali: [], schema: [], sigTech: null, sigDich: null, deposito: false, log: [] };
}
/** Materiali di una bolla (o, se non ne ha, del lavoro) per la relazione */
function dicoSrcMats(src) {
  const j = src.job, b = src.bolla;
  if (b && (b.lines || []).some(l => (l.desc || '').trim())) return b.lines.filter(l => (l.desc || '').trim()).map(l => ({ desc: l.desc, marca: '', conf: 'Marcatura CE', qty: num(l.qty) || 1, unit: l.unit || 'pz' }));
  return j ? jobMaterials(j.id).map(m => ({ desc: m.name, marca: m.brand || '', conf: 'Marcatura CE', qty: num(m.qty) || 1, unit: m.unit || 'pz' })) : [];
}
/** Compila con i dati di una bolla o di un lavoro (force: sovrascrive, altrimenti solo i campi vuoti) */
function dicoFill(d, src, force) {
  const j = src.job, b = src.bolla;
  const client = (b && b.client) || (j && j.client) || '', addr = (b && b.address) || (j && j.address) || '';
  const set = (k, v) => { if (v && (force || !(d[k] || '').trim())) d[k] = v; };
  set('committente', client);
  if (addr && (force || (!d.via && !d.comune))) { const p = parseAddress(addr); Object.assign(d, { via: p.via, civico: p.civico, comune: p.comune, prov: p.prov }); }
  set('proprietario', client + (client && addr ? ', ' + addr : ''));
  set('descr', ((b && (b.eseguiti || b.richiesta)) || (j && j.title) || '').split('\n')[0].slice(0, 200));
  if (force) {
    const end = b && b.date ? b.date : j ? (isMulti(j) ? (jobDays(j).pop() || j.date) : j.date) : '';
    if (end) d.date = end > today() ? today() : end;
  }
  const mats = dicoSrcMats(src);
  if (mats.length && (force || !(d.materiali || []).some(m => m.desc))) d.materiali = mats;
  d.jobId = j ? j.id : ''; d.bollaId = b ? b.id : '';
}
function dicoNew(src) {
  const d = dicoBlank();
  if (src) dicoFill(d, src, true);
  (db.dico = db.dico || []).push(d); logDico(d, 'Creata'); save();
  go({ dicoId: d.id }, true); dicoForm(d, true);
}

/* ---------- Modulo ---------- */
function dmLineRow(m, i) {
  return `<div class="qline" data-i="${i}">
    <div class="qline-h"><b>Materiale ${i + 1}</b><button type="button" class="link small qdel" data-dcrm="${i}">Togli</button></div>
    <input name="md_${i}" list="dlBM" placeholder="Es. tubo multistrato 16 mm" value="${esc(m.desc)}" style="margin-top:0">
    <div class="row" style="margin-top:8px"><label style="margin:0">Marca e modello<input name="mm_${i}" value="${esc(m.marca)}"></label>
      <label style="margin:0;flex:.5">Q.tà<input name="mq_${i}" inputmode="decimal" value="${numIn(num(m.qty)) || ''}" placeholder="1"></label>
      <label style="margin:0;flex:.5">Unità<select name="mu_${i}">${tradeUnits(B_UNITS, m.unit).map(u => opt(u, m.unit || 'pz')).join('')}</select></label></div>
    <label style="margin:8px 0 0">Conformità (norme, marchi, certificati)<input name="mc_${i}" list="dlConf" value="${esc(m.conf)}"></label></div>`;
}
function dicoForm(d, isNew) {
  if (dicoLocked(d)) return;
  const B = biz(), abil = dcLettere(B);
  const srcs = [...db.bolle.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 40).map(b => ['b:' + b.id, `Bolla n. ${b.number} · ${fmtD(b.date)} · ${b.client || ''}`]),
    ...myJobs().filter(j => j.status !== 'annullato').sort((a, b) => byDateTime(b, a)).slice(0, 40).map(j => ['j:' + j.id, `Lavoro · ${fmtD(j.date)} · ${j.client || ''} · ${j.title || ''}`])];
  const curSrc = d.bollaId ? 'b:' + d.bollaId : d.jobId ? 'j:' + d.jobId : '';
  const body = `
    <label>Prendi i dati da<select name="src">${opt('', curSrc, '— Nessuna bolla o lavoro —')}${srcs.map(([v, l]) => opt(v, curSrc, l)).join('')}</select></label>
    <p class="muted small" style="margin:-6px 0 12px">Scegliendo una bolla o un lavoro si compilano cliente, indirizzo, descrizione e materiali.</p>
    <label>Data<input type="date" name="date" value="${esc(d.date)}" max="${today()}"></label>
    <div class="sec" style="margin:18px 0 8px">Impianto (art. 1)</div>
    ${DICO_LETTERE.map(([l, t]) => `<label class="check" style="margin:0 0 6px;align-items:flex-start${abil.includes(l) ? '' : ';opacity:.55'}"><input type="checkbox" name="l_${l}" ${(d.lettere || []).includes(l) ? 'checked' : ''}><span><b>${l})</b> ${esc(t)}${abil.includes(l) ? '' : ' <span class="small out">(non abilitato)</span>'}</span></label>`).join('')}
    <label style="margin-top:12px">Il lavoro è<select name="tipoLav">${DICO_TIPI.map(([v, l]) => opt(v, d.tipoLav || 'nuovo', l)).join('')}</select></label>
    <label class="dc-altro">Altro: cosa<input name="tipoAltro" placeholder="Es. sostituzione di un apparecchio fisso" value="${esc(d.tipoAltro)}"></label>
    <label>Descrizione schematica dei lavori<textarea name="descr" placeholder="Es. rifacimento impianto idrico del bagno con allacciamento sanitari">${esc(d.descr)}</textarea></label>
    <label class="dc-gas">Tipo di gas distribuito<select name="gas">${opt('', d.gas || '', '— Scegli —')}${DICO_GAS.map(g => opt(g, d.gas || '')).join('')}</select></label>
    <label class="dc-pot">Potenza massima impegnabile<input name="potenza" placeholder="Es. 3 kW" value="${esc(d.potenza)}"></label>
    <label>Norma tecnica seguita<input name="norma" list="dlNorme" placeholder="Es. UNI 7129" value="${esc(d.norma)}"></label>${datalist('dlNorme', DICO_NORME)}
    <div class="sec" style="margin:18px 0 8px">Committente e luogo</div>
    <label>Commissionato da<input name="committente" list="dlCli" placeholder="Nome e cognome / ditta" value="${esc(d.committente)}"></label>${datalist('dlCli', getClients().map(c => c.name))}
    <div class="row"><label style="flex:2">Comune<input name="comune" value="${esc(d.comune)}"></label><label style="flex:1">Prov.<input name="prov" maxlength="2" style="text-transform:uppercase" value="${esc(d.prov)}"></label></div>
    <div class="row"><label style="flex:3">Via / piazza<input name="via" value="${esc(d.via)}"></label><label style="flex:1">N.<input name="civico" value="${esc(d.civico)}"></label></div>
    <div class="row"><label>Scala<input name="scala" value="${esc(d.scala)}"></label><label>Piano<input name="piano" value="${esc(d.piano)}"></label><label>Interno<input name="interno" value="${esc(d.interno)}"></label></div>
    <label>Di proprietà di (nome e indirizzo)<input name="proprietario" placeholder="Es. Mario Rossi, Via Roma 1, Milano" value="${esc(d.proprietario)}"></label>
    <label>Edificio adibito a uso<select name="uso">${DICO_USI.map(([v, l]) => opt(v, d.uso || 'civile', l)).join('')}</select></label>
    <div class="sec" style="margin:18px 0 8px">Progetto</div>
    <div class="radio"><label><input type="radio" name="progetto" value="schema" ${d.progetto !== 'professionista' ? 'checked' : ''}><span class="r-in">Schema del responsabile tecnico</span></label>
      <label><input type="radio" name="progetto" value="professionista" ${d.progetto === 'professionista' ? 'checked' : ''}><span class="r-in">Progetto di un professionista</span></label></div>
    <div class="dc-prof">
      <label>Professionista (nome, cognome, qualifica)<input name="progettista" placeholder="Es. Ing. Luca Bianchi" value="${esc(d.progettista)}"></label>
      <label>Iscrizione all'albo<input name="progettistaAlbo" placeholder="Es. Ordine Ingegneri di Milano n. 12345" value="${esc(d.progettistaAlbo)}"></label>
      <label class="check"><input type="checkbox" name="schemaRinvio" ${d.schemaRinvio ? 'checked' : ''}> Eseguito come da progetto, senza varianti (lo schema rinvia al progetto)</label>
      <p class="muted small">Il file del progetto si allega dalla pagina della dichiarazione.</p></div>
    <label class="check" style="margin-top:8px"><input type="checkbox" name="nonNorm" ${d.nonNorm ? 'checked' : ''}> Usati materiali o sistemi non normalizzati (raro)</label>
    <div class="sec" style="margin:18px 0 8px">Relazione: materiali utilizzati</div>
    ${datalist('dlBM', db.materials.map(m => m.name))}${datalist('dlConf', DICO_CONF)}
    <div id="dcLines">${(d.materiali || []).map(dmLineRow).join('')}</div>
    <div class="quick" style="grid-template-columns:1fr 1fr;margin:0 0 14px">
      <button type="button" class="btn" data-dcadd>+ Materiale</button>
      <button type="button" class="btn" data-dcsrc>Prendi dalla bolla / lavoro</button></div>
    <label>Note tecniche (facoltative)<textarea name="relNote" placeholder="Es. apparecchi installati e potenza, ventilazione dei locali, scarico fumi">${esc(d.relNote)}</textarea></label>
    <div class="sec" style="margin:18px 0 8px">Altri allegati</div>
    <label>Dichiarazioni precedenti o parziali<input name="precedenti" placeholder="Es. Idraulica Verdi, dichiarazione del 10/03/2015" value="${esc(d.precedenti)}"></label>
    <label>Allegati facoltativi<input name="facoltativi" placeholder="Es. verbale prova di tenuta" value="${esc(d.facoltativi)}"></label>
    <p class="muted small">Schema, firme e progetto si aggiungono dalla pagina della dichiarazione, dopo aver toccato "Fine".</p>`;
  return openSheet(isNew ? 'Nuova dichiarazione' : 'Modifica dichiarazione', body, {
    isNew: false, noDelete: true,
    apply: x => {
      const n = document.querySelectorAll('#dcLines .qline').length, mats = [];
      for (let i = 0; i < n; i++) mats.push({ desc: (x['md_' + i] || '').trim(), marca: (x['mm_' + i] || '').trim(), conf: (x['mc_' + i] || '').trim(), qty: Math.abs(num(x['mq_' + i])) || 1, unit: x['mu_' + i] || 'pz' });
      Object.assign(d, {
        date: x.date || d.date, lettere: DICO_LETTERE.map(l => l[0]).filter(l => x['l_' + l]), tipoLav: x.tipoLav, tipoAltro: x.tipoAltro.trim(), descr: x.descr.trim(),
        gas: x.gas, potenza: x.potenza.trim(), norma: x.norma.trim(), committente: x.committente.trim(), comune: x.comune.trim(), prov: x.prov.trim().toUpperCase(),
        via: x.via.trim(), civico: x.civico.trim(), scala: x.scala.trim(), piano: x.piano.trim(), interno: x.interno.trim(), proprietario: x.proprietario.trim(), uso: x.uso,
        progetto: x.progetto || 'schema', progettista: x.progettista.trim(), progettistaAlbo: x.progettistaAlbo.trim(), schemaRinvio: !!x.schemaRinvio, nonNorm: !!x.nonNorm,
        materiali: mats, relNote: x.relNote.trim(), precedenti: x.precedenti.trim(), facoltativi: x.facoltativi.trim()
      });
      const [k, id] = (x.src || '').split(':');
      d.bollaId = k === 'b' ? id : ''; d.jobId = k === 'j' ? id : (k === 'b' && getBolla(id) && getBolla(id).jobId) || '';
    },
    empty: () => false, add: () => {}, remove: () => {},
    init: f => {
      const vis = () => {
        f.querySelector('.dc-altro').hidden = f.tipoLav.value !== 'altro';
        f.querySelector('.dc-gas').hidden = !f.l_e.checked; f.querySelector('.dc-pot').hidden = !f.l_a.checked;
        f.querySelector('.dc-prof').hidden = f.querySelector('[name=progetto]:checked').value !== 'professionista';
      };
      f.addEventListener('change', vis); vis();
      f.committente.addEventListener('change', () => { // cliente già in rubrica: indirizzo e proprietario
        const c = getClients().find(x => x.name.toLowerCase() === f.committente.value.trim().toLowerCase());
        if (c && c.address && !f.via.value.trim() && !f.comune.value.trim()) { const p = parseAddress(c.address); f.via.value = p.via; f.civico.value = p.civico; f.comune.value = p.comune; f.prov.value = p.prov; }
        if (!f.proprietario.value.trim()) f.proprietario.value = f.committente.value.trim() + (c && c.address ? ', ' + c.address : '');
      });
      const box = f.querySelector('#dcLines');
      const redraw = focus => { box.innerHTML = d.materiali.map(dmLineRow).join(''); f.dispatchEvent(new Event('change')); if (focus) { const i = box.querySelector('.qline:last-child input'); if (i) i.focus(); } };
      const srcOf = () => { const [k, id] = (f.src.value || '').split(':'); const b = k === 'b' ? getBolla(id) : null, j = k === 'j' ? getJob(id) : b && b.jobId ? getJob(b.jobId) : null; return b || j ? { bolla: b, job: j } : null; };
      const toForm = () => { // riporta nel modulo i dati appena compilati
        ['date', 'descr', 'committente', 'comune', 'prov', 'via', 'civico', 'proprietario'].forEach(k => { f[k].value = d[k] || ''; });
        redraw(false);
      };
      f.src.addEventListener('change', () => { const s = srcOf(); if (!s) return; dicoFill(d, s, true); toForm(); toast('Dati presi ' + (s.bolla ? 'dalla bolla' : 'dal lavoro')); });
      f.addEventListener('click', e => {
        if (e.target.closest('[data-dcadd]')) { d.materiali.push({ desc: '', marca: '', conf: 'Marcatura CE', qty: 1, unit: 'pz' }); redraw(true); }
        const rm = e.target.closest('[data-dcrm]'); if (rm) { d.materiali.splice(+rm.dataset.dcrm, 1); redraw(false); }
        if (e.target.closest('[data-dcsrc]')) {
          const s = srcOf(); if (!s) { toast('Scegli prima la bolla o il lavoro in alto'); return; }
          const have = new Set(d.materiali.map(m => (m.desc || '').trim().toLowerCase())), add = dicoSrcMats(s).filter(m => !have.has(m.desc.trim().toLowerCase()));
          d.materiali = d.materiali.filter(m => m.desc).concat(add); redraw(false);
          toast(add.length ? `Aggiunti ${add.length} materiali` : 'Nessun materiale nuovo da aggiungere');
        }
      });
    }
  });
}

/* ---------- Dati dell'impresa (Riepilogo) ---------- */
function dicoCard() {
  const on = dicoOn(), errs = dicoBizCheck(biz());
  return `<div class="sec">Dichiarazioni di conformità</div>
  <div class="card"><label class="check" style="margin:0"><input type="checkbox" data-dicoon ${on ? 'checked' : ''}> Faccio impianti: uso le dichiarazioni di conformità (D.M. 37/2008)</label>
    ${on ? `<div class="small ${errs.length ? 'out' : 'muted'}" style="margin:10px 0 0">${errs.length ? 'Mancano dei dati dell\'impresa: senza questi la dichiarazione non si può emettere.' : '✓ Dati dell\'impresa completi.'}</div>
      <button class="btn full" data-a="dicoBizForm">Dati dell'impresa per le dichiarazioni</button>` : ''}</div>`;
}
document.addEventListener('change', e => {
  if (e.target.matches && e.target.matches('[data-dicoon]')) { db.settings.dicoOn = e.target.checked; save(); render(); toast(e.target.checked ? 'Dichiarazioni attive: le trovi in Lavori' : 'Dichiarazioni nascoste'); }
  if (e.target.matches && e.target.matches('[data-dcdep]')) { const d = getDico(e.target.dataset.dcdep); if (d) { d.deposito = e.target.checked; save(); render(); } }
});
function dicoBizForm() {
  const B = biz(), L = dcLettere(B), soc = B.tipoSogg === 'societa';
  if (!B.dcRespTec && !soc && (B.nome || B.cognome)) B.dcRespTec = [B.nome, B.cognome].filter(Boolean).join(' ');
  const body = `
    <p class="muted small" style="margin-top:0">Servono per la dichiarazione di conformità. Nome, sede, telefono e partita IVA si prendono da "Intestazione documenti".</p>
    <div class="card" style="margin:0 0 14px;padding:10px 12px"><div class="small"><b>${esc(dcImpresa(B) || 'Nome dell\'impresa mancante')}</b><br>${esc(fmtAddr(B) || 'Sede mancante')}${B.piva ? ' · P.IVA ' + esc(B.piva) : ''}</div>
      <button type="button" class="link small" data-dcbiz>Cambia nell'intestazione</button></div>
    ${soc ? `<label>Legale rappresentante (chi firma come dichiarante)<input name="dcLegale" value="${esc(B.dcLegale)}"></label>` : ''}
    <label>Responsabile tecnico<input name="dcRespTec" placeholder="Nome e cognome" value="${esc(B.dcRespTec)}"></label>
    <p class="muted small" style="margin:-6px 0 12px">Nelle ditte individuali di solito è il titolare.</p>
    <div class="sec" style="margin:18px 0 8px">Iscrizioni</div>
    <div class="row"><label style="flex:2">Registro imprese: Camera di commercio di<input name="dcCciaa" placeholder="Es. Milano" value="${esc(B.dcCciaa)}"></label>
      <label style="flex:1">Numero<input name="dcRea" placeholder="Es. MI-1234567" value="${esc(B.dcRea)}"></label></div>
    <div class="row"><label style="flex:2">Albo imprese artigiane di<input name="dcAlbo" placeholder="Es. Milano" value="${esc(B.dcAlbo)}"></label>
      <label style="flex:1">Numero<input name="dcAlboN" value="${esc(B.dcAlboN)}"></label></div>
    <p class="muted small" style="margin:-6px 0 12px">Basta una delle due; se sei artigiano metti anche l'albo.</p>
    <div class="sec" style="margin:18px 0 8px">Abilitato per (art. 1)</div>
    ${DICO_LETTERE.map(([l, t]) => `<label class="check" style="margin:0 0 6px;align-items:flex-start"><input type="checkbox" name="L_${l}" ${L.includes(l) ? 'checked' : ''}><span><b>${l})</b> ${esc(t)}</span></label>`).join('')}
    <label style="margin-top:12px">Operante nel settore<input name="dcSettore" placeholder="${esc(dcSettoreAuto(B) || 'Es. impianti termoidraulici')}" value="${esc(B.dcSettore)}"></label>
    <p class="muted small" style="margin:-6px 0 12px">Se lo lasci vuoto si scrive in base alle lettere scelte.</p>
    <div class="sec" style="margin:18px 0 8px">Timbro</div>
    <div id="dcTimbroBox"></div>
    <div class="sec" style="margin:18px 0 8px">Visura camerale / certificato dei requisiti</div>
    <p class="muted small" style="margin:0 0 8px">Allegato obbligatorio: copia del certificato di riconoscimento dei requisiti tecnico-professionali (va bene la visura camerale dove compaiono le abilitazioni). PDF o foto.</p>
    <div id="dcVisuraBox"></div>
    <div class="sec" style="margin:18px 0 8px">Firme</div>
    <p class="muted small" style="margin:0">Le firme predefinite sono quelle dei tecnici in "Intestazione documenti": si possono usare anche qui.</p>`;
  return openSheet('Dati per le dichiarazioni', body, {
    isNew: false, noDelete: true,
    apply: x => {
      const b = biz();
      Object.assign(b, { dcRespTec: x.dcRespTec.trim(), dcCciaa: x.dcCciaa.trim(), dcRea: x.dcRea.trim(), dcAlbo: x.dcAlbo.trim(), dcAlboN: x.dcAlboN.trim(),
        dcSettore: x.dcSettore.trim(), dcLettere: DICO_LETTERE.map(l => l[0]).filter(l => x['L_' + l]) });
      if (x.dcLegale !== undefined) b.dcLegale = x.dcLegale.trim();
    },
    empty: () => false, add: () => {}, remove: () => {},
    init: f => {
      f.querySelector('[data-dcbiz]').onclick = () => { f.closest('.sheet-wrap').querySelector('[data-x]').click(); setTimeout(() => A.bizForm(), 50); };
      const tb = f.querySelector('#dcTimbroBox'), vb = f.querySelector('#dcVisuraBox');
      const drawT = async () => {
        const t = biz().dcTimbro;
        tb.innerHTML = t && t.id ? `<div class="techsig-row"><img data-dct alt="Timbro"><div class="main"><b>Timbro caricato</b><div class="muted small">Va nel PDF accanto alle firme</div></div><button type="button" class="link small" style="color:var(--red)" data-dctdel>Togli</button></div>`
          : `<label class="btn full">📷 Carica la foto del timbro<input type="file" accept="image/*" hidden data-dcup="timbro"></label>
            <p class="muted small" style="margin:6px 0 0">Timbra un foglio bianco e fotografalo da vicino, dritto e con buona luce.</p>`;
        const im = tb.querySelector('[data-dct]'); if (im) { let s = null; try { s = await idbGet('att:' + t.id); } catch (e) {} if (s) im.src = s; }
      };
      const drawV = () => {
        const v = biz().dcVisura;
        vb.innerHTML = v && v.id ? `<div class="techsig-row"><div style="font-size:26px">${/pdf/.test(v.type) ? '📄' : '🖼️'}</div><div class="main"><b>${esc(v.name || 'Visura')}</b><div class="muted small">Caricata il ${esc(new Date(v.at || Date.now()).toLocaleDateString('it-IT'))} · va in fondo a ogni PDF</div></div><button type="button" class="link small" style="color:var(--red)" data-dcvdel>Togli</button></div>`
          : `<label class="btn full">📎 Carica la visura (PDF o foto)<input type="file" accept="application/pdf,image/*" hidden data-dcup="visura"></label>`;
      };
      drawT(); drawV();
      f.addEventListener('change', async e => {
        const inp = e.target.closest('[data-dcup]'); if (!inp) return;
        const file = inp.files[0]; inp.value = ''; if (!file) return;
        const a = await dicoReadFile(file, inp.dataset.dcup === 'timbro' ? 900 : 1600); if (!a) return;
        const b = biz(), k = inp.dataset.dcup === 'timbro' ? 'dcTimbro' : 'dcVisura';
        if (k === 'dcTimbro' && !/^image\//.test(a.type)) { dicoDropAtt([a.id]); alert('Per il timbro serve una foto.'); return; }
        const old = b[k]; b[k] = a; save(); if (old && old.id) dicoDropAtt([old.id]);
        k === 'dcTimbro' ? drawT() : drawV(); toast(k === 'dcTimbro' ? 'Timbro salvato' : 'Visura salvata');
      });
      f.addEventListener('click', async e => {
        const k = e.target.closest('[data-dctdel]') ? 'dcTimbro' : e.target.closest('[data-dcvdel]') ? 'dcVisura' : null; if (!k) return;
        if (!(await askConfirm(k === 'dcTimbro' ? 'Togliere il timbro?' : 'Togliere la visura?', 'Le dichiarazioni già emesse lo conservano.', 'Togli', 'Annulla'))) return;
        const b = biz(), old = b[k]; delete b[k]; save(); if (old && old.id) dicoDropAtt([old.id]);
        k === 'dcTimbro' ? drawT() : drawV();
      });
    }
  });
}
/** File scelto dal telefono → archivio a parte ('att:<id>'). Le foto si rimpiccioliscono. */
async function dicoReadFile(file, max) {
  try {
    if ((/pdf/.test(file.type || '') || /\.pdf$/i.test(file.name || '')) && file.size > 8 * 1048576) { alert(`"${file.name}" è troppo grande (massimo 8 MB).`); return null; }
    let data = await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(file); });
    let type = file.type || (/\.pdf$/i.test(file.name || '') ? 'application/pdf' : ''), name = file.name || 'allegato';
    if (/^image\//.test(type) && !/svg/.test(type)) { data = await shrinkImage(data, max || 1600, 0.85); type = 'image/jpeg'; name = name.replace(/\.\w+$/, '') + '.jpg'; }
    else if (!/pdf/.test(type)) { alert('Scegli un PDF o una foto.'); return null; }
    else if (file.size > 8 * 1048576) { alert(`"${file.name}" è troppo grande (massimo 8 MB).`); return null; }
    else { const pb = await dicoPdfProblem(dataUrlBytes(data)); if (pb) { alert(`"${name}" ${pb}`); return null; } }
    const id = uid(); await idbSet('att:' + id, data);
    return { id, type, name, at: Date.now() };
  } catch (e) { alert('Non riesco a leggere il file. Prova con un altro.'); return null; }
}
/** Controlla che un PDF si possa unire alla dichiarazione: null se va bene, altrimenti il motivo */
async function dicoPdfProblem(bytes) {
  let PL; try { PL = await loadPdfLib(); } catch (e) { return null; } // senza la libreria (prima volta senza rete) non si può controllare
  try { const x = await PL.PDFDocument.load(bytes, { updateMetadata: false }); return x.getPageCount() ? null : 'non ha pagine. Scaricalo di nuovo o carica una foto delle pagine.'; }
  catch (e) {
    if (/encrypt/i.test(e && e.message || '')) return 'è protetto da password: non si può unire alla dichiarazione. Carica una foto o uno screenshot delle pagine, oppure stampalo come nuovo PDF.';
    return 'sembra rovinato: non riesco ad aprirlo. Scaricalo di nuovo o carica una foto delle pagine.';
  }
}
/** Tutti i riferimenti a immagini e file delle dichiarazioni (anche quelli fotografati nelle emesse) */
function dicoAttIds() {
  const ids = [];
  for (const d of db.dico || []) for (const a of [...(d.schema || []), d.progettoAtt, d.snap && d.snap.dcTimbro, d.snap && d.snap.dcVisura]) if (a && a.id) ids.push(a.id);
  const B = db.settings.biz || {};
  for (const a of [B.dcTimbro, B.dcVisura]) if (a && a.id) ids.push(a.id);
  return ids;
}
/** Toglie i file non più usati da nessuna parte */
function dicoDropAtt(ids) {
  setTimeout(() => {
    const used = new Set(allAttIds());
    for (const id of ids) if (!used.has(id)) { idbDel('att:' + id).catch(() => {}); idbDel('th:' + id).catch(() => {}); if (typeof phThumbs !== 'undefined') phThumbs.delete(id); if (typeof syDelAtt === 'function') syDelAtt(id); }
  }, 0);
}

/* ---------- Schema: foto o disegno col dito ---------- */
document.addEventListener('click', e => { // a prova finita non si aggiungono file
  const l = e.target.closest && e.target.closest('label:has(input[data-dcschema]), label:has(input[data-dcprog])');
  if (l && typeof isLocked === 'function' && isLocked()) { e.preventDefault(); signupChoice(); }
}, true);
document.addEventListener('change', async e => {
  const inp = e.target.closest && e.target.closest('input[data-dcschema], input[data-dcprog]'); if (!inp) return;
  const d = getDico(inp.dataset.dcschema || inp.dataset.dcprog), files = [...inp.files]; inp.value = '';
  if (!d || dicoLocked(d) || !files.length) return;
  if (inp.dataset.dcprog) {
    const a = await dicoReadFile(files[0], 1800); if (!a) return;
    d.progettoAtt = a; logDico(d, 'Progetto allegato'); save(); render(); toast('Progetto allegato'); return;
  }
  let n = 0;
  for (const file of files) { const a = await dicoReadFile(file, 1600); if (a) { (d.schema = d.schema || []).push({ id: a.id, kind: 'photo', at: Date.now() + n }); n++; } }
  if (n) { save(); render(); toast(n === 1 ? 'Schema aggiunto' : `${n} foto aggiunte`); }
});
/** Foglio a tutto schermo per disegnare lo schema (anche sopra un disegno già fatto) */
function drawPad(base) {
  return new Promise(resolve => {
    const el = document.createElement('div'); el.className = 'dc-pad';
    el.innerHTML = `<div class="dc-top"><button type="button" class="link" data-p="x">Annulla</button><b>Schema dell'impianto</b><button type="button" class="link bold" data-p="ok">Salva</button></div>
      <div class="dc-tools"><button type="button" class="btn on" data-p="thin"><span class="ic">✏️ </span>Sottile</button><button type="button" class="btn" data-p="thick"><span class="ic">🖊️ </span>Spesso</button>
        <button type="button" class="btn" data-p="text"><span class="ic">🔤 </span>Scritta</button><button type="button" class="btn" data-p="undo" aria-label="Indietro">↩︎</button><button type="button" class="btn" data-p="clear" aria-label="Cancella tutto">🗑</button></div>
      <div class="dc-area"><canvas></canvas><div class="dc-hint">Disegna con il dito: tubi, linee, apparecchi. Con "Scritta" aggiungi i nomi (es. caldaia, contatore).</div></div>`;
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    const cv = el.querySelector('canvas'), area = el.querySelector('.dc-area'), hint = el.querySelector('.dc-hint');
    const dpr = window.devicePixelRatio || 1, ctx = cv.getContext('2d');
    let img = null, ops = [], cur = null, mode = 'thin', W = 0, H = 0;
    const paint = (c, k) => {
      c.save(); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#111'; c.fillStyle = '#111';
      if (img) { const s = Math.min(W / img.width, H / img.height); c.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); }
      for (const o of ops) {
        if (o.t === 'text') { c.font = '600 18px -apple-system, Helvetica, Arial, sans-serif'; c.fillText(o.s, o.x, o.y); continue; }
        c.lineWidth = o.w;
        if (o.p.length === 1) { c.beginPath(); c.arc(o.p[0][0], o.p[0][1], o.w / 2, 0, 7); c.fill(); continue; }
        c.beginPath(); c.moveTo(o.p[0][0], o.p[0][1]); o.p.slice(1).forEach(q => c.lineTo(q[0], q[1])); c.stroke();
      }
      c.restore();
    };
    const redraw = () => { ctx.clearRect(0, 0, cv.width, cv.height); paint(ctx, dpr); hint.hidden = !!(ops.length || img); };
    // il foglio prende lo spazio disponibile; se si gira il telefono dopo aver disegnato, resta lo stesso foglio, intero e centrato
    const fit = () => {
      const box = { width: area.clientWidth, height: area.clientHeight }; if (!box.width || !box.height) return; // spazio dentro il bordo
      if (!W || (!ops.length && !img)) { W = Math.round(box.width); H = Math.round(box.height); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const k = Math.min(box.width / W, box.height / H);
      Object.assign(cv.style, { width: W * k + 'px', height: H * k + 'px', left: (box.width - W * k) / 2 + 'px', top: (box.height - H * k) / 2 + 'px' });
      redraw();
    };
    fit(); const onResize = () => setTimeout(fit, 60); window.addEventListener('resize', onResize);
    if (base) { const im = new Image(); im.onload = () => { img = im; redraw(); }; im.src = base; }
    const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const setMode = m => { mode = m; el.querySelectorAll('[data-p=thin],[data-p=thick],[data-p=text]').forEach(b => b.classList.toggle('on', b.dataset.p === m)); };
    cv.addEventListener('pointerdown', async e => {
      e.preventDefault(); const p = pt(e);
      if (mode === 'text') {
        const s = await askText('Scritta sullo schema', 'Es. caldaia, contatore, collettore'); setMode('thin');
        if (s) { ops.push({ t: 'text', s, x: p[0], y: p[1] }); redraw(); }
        return;
      }
      cur = { t: 'line', w: mode === 'thick' ? 5 : 2.4, p: [p] }; ops.push(cur); try { cv.setPointerCapture(e.pointerId); } catch (x) {} redraw();
    });
    cv.addEventListener('pointermove', e => {
      if (!cur) return; e.preventDefault(); const p = pt(e), l = cur.p[cur.p.length - 1];
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 1.5) return;
      cur.p.push(p); ctx.save(); ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.strokeStyle = '#111'; ctx.lineWidth = cur.w; ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.restore();
    });
    const end = () => { cur = null; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    const close = v => { window.removeEventListener('resize', onResize); el.remove(); document.body.style.overflow = ''; resolve(v); };
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      const p = b.dataset.p;
      if (p === 'thin' || p === 'thick' || p === 'text') setMode(p);
      else if (p === 'undo') { ops.pop(); redraw(); }
      else if (p === 'clear') { if (!ops.length && !img) return; if (await askConfirm('Cancellare tutto il disegno?', 'Il foglio torna bianco.', 'Cancella', 'Annulla')) { ops = []; img = null; redraw(); } }
      else if (p === 'x') { if (!ops.length || await askConfirm('Uscire senza salvare?', 'Il disegno non viene salvato.', 'Esci', 'Continua a disegnare')) close(null); }
      else if (p === 'ok') {
        if (!ops.length && !img) { toast('Il foglio è vuoto'); return; }
        const k = Math.min(1800 / Math.max(W, H), 2.5), out = document.createElement('canvas');
        out.width = Math.round(W * k); out.height = Math.round(H * k);
        const c = out.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height); paint(c, k);
        close(out.toDataURL('image/jpeg', 0.85));
      }
    });
  });
}
/** Piccola richiesta di testo */
function askText(title, ph) {
  return new Promise(resolve => {
    const el = document.createElement('div'); el.className = 'ask-wrap'; el.style.zIndex = 90;
    el.innerHTML = `<div class="ask" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2><input class="dc-txt" placeholder="${esc(ph)}" style="width:100%;margin:6px 0 12px">
      <button type="button" class="btn solid full" data-ok>Metti la scritta</button><button type="button" class="btn full" data-no style="margin-top:8px">Annulla</button></div>`;
    document.body.appendChild(el);
    const inp = el.querySelector('input'); setTimeout(() => inp.focus(), 50);
    const done = v => { el.remove(); resolve(v); };
    el.querySelector('[data-ok]').onclick = () => done(inp.value.trim());
    el.querySelector('[data-no]').onclick = () => done('');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); done(inp.value.trim()); } });
  });
}
/** Schema a tutto schermo: ridisegna o elimina */
async function dicoSchemaView(d, sid) {
  const s = (d.schema || []).find(x => x.id === sid); if (!s) return;
  const lk = dicoLocked(d);
  const el = document.createElement('div'); el.className = 'ph-view';
  el.innerHTML = `<div class="ph-top"><button type="button" class="link bold" data-v="x">Chiudi</button><span>Schema ${d.schema.indexOf(s) + 1} di ${d.schema.length}</span><span style="width:40px"></span></div>
    <div class="ph-img"><img alt="Schema"></div>
    ${lk ? '' : `<div class="ph-ctl"><button type="button" class="btn full" data-v="draw">✏️ ${s.kind === 'draw' ? 'Continua il disegno' : 'Disegna sopra la foto'}</button>
      <button type="button" class="btn danger full" data-v="del" style="margin-top:8px">Elimina</button></div>`}`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  let src = null; try { src = await idbGet('att:' + s.id); } catch (e) {}
  if (src) el.querySelector('.ph-img img').src = src;
  else el.querySelector('.ph-img').innerHTML = '<div class="muted ph-miss">Lo schema non è ancora arrivato su questo dispositivo: arriva appena c\'è la rete.</div>';
  const close = () => { el.remove(); document.body.style.overflow = ''; render(); };
  el.addEventListener('click', async e => {
    const v = e.target.closest('[data-v]'); if (!v) return;
    if (v.dataset.v === 'x') close();
    else if (v.dataset.v === 'del') {
      if (!(await askConfirm('Eliminare lo schema?', 'Verrà tolto dalla dichiarazione.'))) return;
      d.schema = d.schema.filter(x => x !== s); save(); dicoDropAtt([s.id]); close(); toast('Schema eliminato');
    } else if (v.dataset.v === 'draw' && src) {
      const out = await drawPad(src); if (!out) return;
      const id = uid(); await idbSet('att:' + id, out);
      const old = s.id; s.id = id; s.kind = 'draw'; s.at = Date.now(); save(); dicoDropAtt([old]); close(); toast('Schema salvato');
    }
  });
}

/* ---------- Firme ---------- */
function dicoChooseSig(title, def) {
  return new Promise(resolve => {
    const list = techSigs();
    if (!list.length) return resolve('hand');
    const el = document.createElement('div'); el.className = 'ask-wrap';
    el.innerHTML = `<div class="ask"><h2>${esc(title)}</h2><p>Scegli una firma salvata o firma a mano.</p>
      ${list.map(t => `<button class="btn full techsig" data-t="${t.id}"><img src="${sigToImg(t.v)}" alt=""><span>${esc(t.name)}${def && t.name.trim().toLowerCase() === def.trim().toLowerCase() ? ' ✓' : ''}</span></button>`).join('')}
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
async function dicoSign(id, k) {
  const d = getDico(id); if (!d || dicoLocked(d)) return;
  const B = biz(), title = k === 'sigTech' ? 'Firma del responsabile tecnico' : 'Firma del dichiarante', who = k === 'sigTech' ? B.dcRespTec : dcDichiarante(B);
  let s = await dicoChooseSig(title, who);
  if (s === 'hand') { s = await sigPad(title, false); if (s) s.name = who || ''; }
  if (s) { d[k] = s; save(); render(); toast('Firma salvata'); }
}
/** Firma predefinita eliminata: le dichiarazioni che la usavano restano firmate */
function dicoSigUnref(t) {
  for (const d of db.dico || []) for (const k of ['sigTech', 'sigDich']) if (d[k] && d[k].ref === t.id) d[k] = { v: t.v, name: t.name, at: d[k].at };
}

/* ---------- Emissione e sostituzione ---------- */
async function dicoIssue(d) {
  const chk = dicoCheck(d);
  if (chk.err.length) { alert('Prima di emettere completa:\n\n• ' + chk.err.join('\n• ')); return; }
  const yr = (d.date || today()).slice(0, 4), n = nextDicoNum(yr);
  const when = d.date && d.date !== today() ? ` Porterà la data del ${fmtD(d.date)}: se non va bene, prima cambiala con "Modifica".` : '';
  if (!(await askConfirm(`Emettere la dichiarazione n. ${n}/${yr}?`, 'Dopo non si potrà più modificare. Se serve correggerla farai una nuova dichiarazione che sostituisce questa.' + when, 'Sì, emetti', 'Non ancora', true))) return;
  const B = biz(), snap = {};
  ['name', 'tipoSogg', 'nome', 'cognome', 'ragione', 'piva', 'cf', 'via', 'civico', 'cap', 'comune', 'prov', 'phone', 'email', 'address',
    'dcLegale', 'dcRespTec', 'dcCciaa', 'dcRea', 'dcAlbo', 'dcAlboN', 'dcSettore', 'dcLettere', 'dcTimbro', 'dcVisura'].forEach(k => { if (B[k] !== undefined) snap[k] = JSON.parse(JSON.stringify(B[k])); });
  if (!snap.dcLettere) snap.dcLettere = dcLettere(B).slice();
  if (!snap.dcSettore) snap.dcSettore = dcSettoreAuto(B);
  d.snap = snap;
  for (const k of ['sigTech', 'sigDich']) if (d[k] && d[k].ref) { const t = techSigs().find(x => x.id === d[k].ref); if (t) d[k] = { v: t.v, name: t.name, at: d[k].at }; }
  Object.assign(d, { num: n, status: 'emessa', issuedAt: Date.now() });
  if (d.replaces) { const o = getDico(d.replaces.id); if (o) { o.replacedBy = d.id; logDico(o, `Sostituita dalla n. ${dicoLabel(d)}`); } }
  logDico(d, `Emessa n. ${dicoLabel(d)}`); save(); render();
  if (await askConfirm('Dichiarazione emessa', 'Vuoi mandare il PDF al cliente adesso?', 'Invia al cliente', 'Più tardi', true)) A.shareDico(d.id);
}
async function dicoReplace(o) {
  const ex = db.dico.find(x => x.replaces && x.replaces.id === o.id && !dicoLocked(x));
  if (ex) { go({ dicoId: ex.id }); toast('La correzione è già pronta: completala ed emettila'); return; }
  if (!(await askConfirm('Correggere la dichiarazione?', `Si prepara una nuova dichiarazione con gli stessi dati, da correggere e firmare. Quando la emetti sostituisce la n. ${dicoLabel(o)}.`, 'Prepara la nuova', 'Annulla', true))) return;
  const cp = JSON.parse(JSON.stringify(o));
  ['num', 'issuedAt', 'snap', 'replacedBy', 'depositato', 'log', 'sigTech', 'sigDich'].forEach(k => delete cp[k]);
  Object.assign(cp, { id: uid(), created: Date.now(), status: 'bozza', date: today(), replaces: { id: o.id, label: dicoLabel(o), date: o.date }, log: [] });
  const dup = async a => { if (!a) return a; let s = null; try { s = await idbGet('att:' + a.id); } catch (e) {} if (!s) return null; const id = uid(); await idbSet('att:' + id, s); return Object.assign({}, a, { id }); };
  cp.schema = (await Promise.all((cp.schema || []).map(dup))).filter(Boolean); // copie: la vecchia resta com'era
  cp.progettoAtt = await dup(cp.progettoAtt);
  logDico(cp, `Creata per sostituire la n. ${dicoLabel(o)}`);
  db.dico.push(cp); save(); go({ dicoId: cp.id }); toast('Correggi i dati, firma ed emetti');
}

/* ---------- PDF (modello dell'Allegato I) ---------- */
let pdfLibP = null;
function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  return pdfLibP || (pdfLibP = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/pdf-lib.min.js';
    s.onload = () => res(window.PDFLib); s.onerror = () => { pdfLibP = null; s.remove(); rej(new Error('pdf-lib')); };
    document.head.appendChild(s);
  }));
}
function dicoPdf(d, jspdf, at, extraPages) {
  const { jsPDF } = jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const B = dcBiz(d), M = 15, R = 195, W = R - M, BOTTOM = 280;
  const L = d.lettere || [], draft = !dicoLocked(d);
  let y = M;
  const font = (st, sz, c = 20) => { doc.setFont('helvetica', st); doc.setFontSize(sz); doc.setTextColor(...(Array.isArray(c) ? c : [c, c, c])); };
  const need = h => { if (y + h > BOTTOM) { doc.addPage(); y = M + 2; return true; } return false; };
  const blank = '……………';
  /** Testo con parti normali e parti in grassetto (i dati), che va a capo da solo */
  const rich = (segs, x0 = M, w = W, sz = 9.5, lh = 4.9) => {
    let x = x0; need(lh);
    for (const [t, bold] of segs) {
      const words = pdfTx(t === '' || t === undefined || t === null ? blank : t).split(/(\s+)/).filter(s => s.length);
      for (const wd of words) {
        font(bold ? 'bold' : 'normal', sz, bold ? 10 : 45);
        if (/^\s+$/.test(wd)) { if (x > x0) x += doc.getTextWidth(' '); continue; }
        const ww = doc.getTextWidth(wd);
        if (x + ww > x0 + w && x > x0) { y += lh; x = x0; need(lh); }
        doc.text(wd, x, y); x += ww;
      }
    }
    y += lh;
  };
  const box = (x, yy, on) => {
    doc.setDrawColor(60); doc.setLineWidth(0.3); doc.rect(x, yy - 2.9, 3.2, 3.2);
    if (on) { doc.setLineWidth(0.5); doc.line(x + 0.6, yy - 2.3, x + 2.6, yy - 0.3); doc.line(x + 2.6, yy - 2.3, x + 0.6, yy - 0.3); }
  };
  const cbLine = (on, segs, sz = 9.5) => { need(5); box(M + 1, y, on); rich(segs, M + 6.5, W - 6.5, sz); };
  /** Riga di caselle una accanto all'altra */
  const cbRow = (label, items, sz = 9.5) => {
    need(6); font('normal', sz, 45); let x = M;
    if (label) { doc.text(pdfTx(label), x, y); x += doc.getTextWidth(pdfTx(label)) + 3; }
    for (const [t, on] of items) {
      font(on ? 'bold' : 'normal', sz, on ? 10 : 45); const tw = doc.getTextWidth(pdfTx(t));
      if (x + 5 + tw > R) { y += 5; x = M + 4; need(5); }
      box(x, y, on); doc.text(pdfTx(t), x + 4.5, y); x += 4.5 + tw + 5;
    }
    y += 5.6;
  };
  const center = (t, sz, st = 'bold', c = 10) => { need(7); font(st, sz, c); doc.text(pdfTx(t), (M + R) / 2, y, { align: 'center' }); y += sz * 0.45 + 1.5; };
  const gap = h => { y += h; };
  const nLab = d.num ? dicoLabel(d) : 'BOZZA';
  // intestazione
  font('normal', 8, 110); doc.text('Allegato I (art. 7) - D.M. 22 gennaio 2008, n. 37', M, y); doc.text(pdfTx('N. ' + nLab), R, y, { align: 'right' }); y += 8;
  center('DICHIARAZIONE DI CONFORMITÀ DELL\'IMPIANTO', 13); center('ALLA REGOLA DELL\'ARTE', 13); gap(2);
  if (d.replaces) { font('bold', 9, [180, 30, 30]); doc.text(pdfTx(`Sostituisce la dichiarazione n. ${d.replaces.label} del ${fmtD(d.replaces.date)}`), (M + R) / 2, y, { align: 'center' }); y += 6; }
  gap(1);
  rich([['Il sottoscritto '], [dcDichiarante(B), 1], [' titolare o legale rappresentante dell\'impresa (ragione sociale) '], [dcImpresa(B), 1],
    [' operante nel settore '], [B.dcSettore || dcSettoreAuto(B), 1], [' con sede in ' + viaPre(B.via)], [B.via, 1], [' n. '], [B.civico, 1], [' comune '], [[B.cap, B.comune].filter(Boolean).join(' '), 1],
    [' (prov. '], [B.prov, 1], [') tel. '], [B.phone, 1], [' part. IVA '], [B.piva, 1]]);
  gap(1.5);
  const reg = !!(B.dcCciaa && B.dcRea), alb = !!(B.dcAlbo && B.dcAlboN);
  cbLine(reg, [['iscritta nel registro delle imprese (d.P.R. 7/12/1995, n. 581) della Camera C.I.A.A. di '], [reg ? B.dcCciaa : '', 1], [' n. '], [reg ? B.dcRea : '', 1]]);
  cbLine(alb, [['iscritta all\'Albo Provinciale delle imprese artigiane (l. 8/8/1985, n. 443) di '], [alb ? B.dcAlbo : '', 1], [' n. '], [alb ? B.dcAlboN : '', 1]]);
  gap(1.5);
  const impTxt = (L.length ? 'Impianti ' + letJoin(L) + ' (art. 1, comma 2, lett. ' + L.join(', ') + '): ' : '') + (d.descr || '');
  rich([['esecutrice dell\'impianto (descrizione schematica): '], [impTxt, 1]]);
  cbRow('inteso come:', DICO_TIPI.map(([v, l]) => [v === 'altro' && d.tipoLav === 'altro' ? `altro (1): ${d.tipoAltro || ''}` : v === 'altro' ? 'altro (1)' : l.toLowerCase(), d.tipoLav === v]));
  if (L.includes('e') || L.includes('a')) {
    const nota = [L.includes('e') && ['Tipo di gas distribuito: ', d.gas], L.includes('a') && ['Potenza massima impegnabile: ', d.potenza]].filter(Boolean);
    nota.forEach(([k, v]) => rich([[k], [v, 1]], M, W, 9));
  }
  font('italic', 7.5, 100); doc.splitTextToSize(pdfTx('Nota - Per gli impianti a gas specificare il tipo di gas distribuito: canalizzato della 1a - 2a - 3a famiglia; GPL da recipienti mobili; GPL da serbatoio fisso. Per gli impianti elettrici specificare la potenza massima impegnabile.'), W)
    .forEach(t => { need(4); doc.text(t, M, y); y += 3.4; });
  gap(2.5);
  rich([['commissionato da: '], [d.committente, 1], [' installato nei locali siti nel comune di '], [d.comune, 1], [' (prov. '], [d.prov, 1], [') ' + viaPre(d.via)], [d.via, 1], [' n. '], [d.civico, 1],
    [' scala '], [d.scala || '-', 1], [' piano '], [d.piano || '-', 1], [' interno '], [d.interno || '-', 1], [' di proprietà di (nome, cognome o ragione sociale e indirizzo) '], [d.proprietario, 1]]);
  cbRow('in edificio adibito ad uso:', DICO_USI.map(([v, l]) => [l.toLowerCase(), d.uso === v]));
  gap(2); center('DICHIARA', 11.5); gap(0.5);
  rich([['sotto la propria personale responsabilità, che l\'impianto è stato realizzato in modo conforme alla regola dell\'arte, secondo quanto previsto dall\'art. 6, tenuto conto delle condizioni di esercizio e degli usi a cui è destinato l\'edificio, avendo in particolare:']]);
  gap(1);
  const prog = d.progetto === 'professionista' ? [d.progettista, d.progettistaAlbo].filter(Boolean).join(', ') : `${B.dcRespTec || ''}, responsabile tecnico dell'impresa installatrice (art. 5, comma 1)`;
  cbLine(true, [['rispettato il progetto redatto ai sensi dell\'art. 5 da (2) '], [prog, 1], [';']]);
  cbLine(true, [['seguito la norma tecnica applicabile all\'impiego (3) '], [d.norma, 1], [';']]);
  cbLine(true, [['installato componenti e materiali costruiti a regola d\'arte e adatti al luogo di installazione (artt. 5 e 6);']]);
  cbLine(true, [['controllato l\'impianto ai fini della sicurezza e della funzionalità con esito positivo, avendo eseguito le verifiche richieste dalle norme e dalle disposizioni di legge.']]);
  gap(2); need(10); font('bold', 9.5, 10); doc.text('Allegati obbligatori:', M, y); y += 5;
  const progAll = d.progetto === 'professionista' ? (d.progettoAtt ? 'allegato' : 'consegnato al committente') : 'elaborato dal responsabile tecnico, vedi schema allegato';
  const schemaAll = (d.schema || []).length ? `allegato (${d.schema.length} ${d.schema.length === 1 ? 'tavola' : 'tavole'})` : 'si rinvia al progetto, eseguito senza varianti';
  cbLine(true, [['progetto ai sensi degli articoli 5 e 7 (4): '], [progAll, 1]]);
  cbLine(true, [['relazione con tipologie dei materiali utilizzati (5): '], ['allegata', 1]]);
  cbLine(true, [['schema di impianto realizzato (6): '], [schemaAll, 1]]);
  cbLine(!!d.precedenti, [['riferimento a dichiarazioni di conformità precedenti o parziali, già esistenti (7)'], ...(d.precedenti ? [[': '], [d.precedenti, 1]] : [])]);
  cbLine(true, [['copia del certificato di riconoscimento dei requisiti tecnico-professionali: '], ['allegata', 1]]);
  cbLine(!!d.nonNorm, [['attestazione di conformità per impianto realizzato con materiali o sistemi non normalizzati (8)']]);
  gap(1); rich([['Allegati facoltativi (9): '], [d.facoltativi || '-', 1]]);
  gap(2); center('DECLINA', 11.5); gap(0.5);
  rich([['ogni responsabilità per sinistri a persone o a cose derivanti da manomissione dell\'impianto da parte di terzi ovvero da carenze di manutenzione o riparazione.']]);
  // data, firme e timbro
  gap(3); need(52);
  rich([['Data '], [fmtD(d.date), 1]]); gap(2);
  const sw = (W - 10) / 2;
  [[M, 'Il responsabile tecnico', d.sigTech, B.dcRespTec], [M + sw + 10, 'Il dichiarante', d.sigDich, dcDichiarante(B)]].forEach(([x, label, s, who]) => {
    font('bold', 9, 30); doc.text(pdfTx(label), x, y); const lw = doc.getTextWidth(pdfTx(label)); font('normal', 8, 100); doc.text('(timbro e firma)', x + lw + 2, y);
    if (at.timbro) { try { const p = doc.getImageProperties(at.timbro); let h = 24, w = h * p.width / p.height; if (w > 30) { w = 30; h = w * p.height / p.width; } doc.addImage(at.timbro, 'JPEG', x, y + 3, w, h); } catch (e) {} }
    const src = sigSrc(s, true);
    if (src) { try { const p = doc.getImageProperties(src); const mw = at.timbro ? sw - 32 : sw; let w = mw, h = w * p.height / p.width; if (h > 24) { h = 24; w = h * p.width / p.height; } doc.addImage(src, /^data:image\/png/.test(src) ? 'PNG' : 'JPEG', x + (at.timbro ? 32 : 0), y + 3, w, h); } catch (e) {} }
    doc.setDrawColor(140); doc.setLineWidth(0.3); doc.line(x, y + 29, x + sw, y + 29);
    font('normal', 8.5, 70); doc.text(pdfTx(who || ''), x, y + 33);
  });
  y += 40;
  need(10); rich([['AVVERTENZE PER IL COMMITTENTE: ', 1], ['responsabilità del committente o del proprietario, art. 8 (10).']], M, W, 9);
  // legenda
  gap(3); need(20); font('bold', 8.5, 30); doc.text('LEGENDA', M, y); y += 4;
  ['(1) Come esempio nel caso di impianti a gas, con "altro" si può intendere la sostituzione di un apparecchio installato in modo fisso.',
    '(2) Indicare: nome, cognome, qualifica e, quando ne ricorra l\'obbligo ai sensi dell\'articolo 5, comma 2, estremi di iscrizione nel relativo Albo professionale, del tecnico che ha redatto il progetto.',
    '(3) Citare la o le norme tecniche e di legge, distinguendo tra quelle riferite alla progettazione, all\'esecuzione e alle verifiche.',
    '(4) Qualora l\'impianto eseguito su progetto sia variato in opera, il progetto presentato alla fine dei lavori deve comprendere le varianti realizzate in corso d\'opera. Fa parte del progetto la citazione della pratica prevenzione incendi (ove richiesto).',
    '(5) La relazione deve contenere, per i prodotti soggetti a norme, la dichiarazione di rispondenza alle stesse completata, ove esistente, con riferimenti a marchi, certificati di prova, ecc. rilasciati da istituti autorizzati. Per gli altri prodotti (da elencare) il firmatario deve dichiarare che trattasi di materiali, prodotti e componenti conformi a quanto previsto dagli articoli 5 e 6. La relazione deve dichiarare l\'idoneità rispetto all\'ambiente di installazione. Quando rilevante ai fini del buon funzionamento dell\'impianto, si devono fornire indicazioni sul numero e caratteristiche degli apparecchi installati od installabili (ad esempio per il gas: 1) numero, tipo e potenza degli apparecchi; 2) caratteristiche dei componenti il sistema di ventilazione dei locali; 3) caratteristiche del sistema di scarico dei prodotti della combustione; 4) indicazioni sul collegamento elettrico degli apparecchi, ove previsto).',
    '(6) Per schema dell\'impianto realizzato si intende la descrizione dell\'opera come eseguita (si fa semplice rinvio al progetto quando questo è stato redatto da un professionista abilitato e non sono state effettuate varianti in corso d\'opera). Nel caso di trasformazione, ampliamento e manutenzione straordinaria, l\'intervento deve essere inquadrato, se possibile, nello schema dell\'impianto preesistente. Lo schema citerà la pratica prevenzione incendi (ove richiesto).',
    '(7) I riferimenti sono costituiti dal nome dell\'impresa esecutrice e dalla data della dichiarazione. Per gli impianti o parti di impianto costruiti prima dell\'entrata in vigore del presente decreto, il riferimento a dichiarazioni di conformità precedenti o parziali, già esistenti, può essere sostituito dalla dichiarazione di rispondenza di cui all\'art. 7, comma 6.',
    '(8) Se nell\'impianto risultano incorporati dei prodotti o sistemi legittimamente utilizzati per il medesimo impiego in un altro Stato membro dell\'Unione europea o che sia parte contraente dell\'Accordo sullo Spazio economico europeo, per i quali non esistono norme tecniche di prodotto o di installazione, la dichiarazione di conformità deve essere sempre corredata con il progetto redatto e sottoscritto da un ingegnere iscritto all\'albo professionale secondo la specifica competenza tecnica richiesta, che attesta di avere eseguito l\'analisi dei rischi connessi con l\'impiego del prodotto o sistema sostitutivo, di avere prescritto e fatto eseguire le prove e i collaudi necessari e di avere verificato e dichiarato la conformità alle prescrizioni tecniche applicabili.',
    '(9) Esempio: eventuali certificazioni dei risultati delle verifiche eseguite sull\'impianto prima della messa in esercizio o trattamenti per pulizia, disinfezione, ecc.',
    '(10) Al termine dei lavori l\'impresa installatrice è tenuta a rilasciare al committente la dichiarazione di conformità degli impianti nel rispetto delle norme di cui all\'art. 7. Il committente o il proprietario è tenuto ad affidare i lavori di installazione, di trasformazione, di ampliamento e di manutenzione straordinaria degli impianti indicati all\'art. 1, comma 2, ad imprese abilitate ai sensi dell\'art. 3.'
  ].forEach(t => { font('normal', 7, 80); doc.splitTextToSize(pdfTx(t), W).forEach(l => { need(3.5); doc.text(l, M, y); y += 3.1; }); y += 0.8; });

  // ---- Allegato: relazione con tipologie dei materiali ----
  const allHead = title => {
    doc.addPage(); y = M;
    font('normal', 8, 110); doc.text(pdfTx(`Allegato alla dichiarazione di conformità n. ${nLab} del ${fmtD(d.date)} - ${dcImpresa(B)}`), M, y); y += 8;
    font('bold', 12, 10); doc.splitTextToSize(pdfTx(title), W).forEach(t => { doc.text(t, M, y); y += 6; }); y += 2;
  };
  allHead('RELAZIONE CON TIPOLOGIE DEI MATERIALI UTILIZZATI');
  rich([['Impianto: '], [impTxt, 1]]); rich([['Luogo: '], [dicoPlace(d), 1], [' - Committente: '], [d.committente, 1]]); gap(3);
  const mats = (d.materiali || []).filter(m => (m.desc || '').trim());
  const cols = [[M + 2, 'MATERIALE / COMPONENTE', 64], [M + 68, 'MARCA E MODELLO', 42], [M + 112, 'Q.TÀ', 14], [M + 128, 'CONFORMITÀ (NORME, MARCHI)', 50]];
  const head = () => { doc.setFillColor(40, 40, 40); doc.rect(M, y, W, 7, 'F'); font('bold', 7.5, 255); cols.forEach(([x, t]) => doc.text(pdfTx(t), x, y + 4.8)); y += 7; };
  head();
  mats.forEach((m, i) => {
    font('normal', 9, 25);
    const cells = [doc.splitTextToSize(pdfTx(m.desc), 63), doc.splitTextToSize(pdfTx(m.marca || '-'), 41), [pdfTx((numIn(num(m.qty)) || '1') + ' ' + (m.unit || 'pz'))], doc.splitTextToSize(pdfTx(m.conf || '-'), 49)];
    const h = Math.max(...cells.map(c => c.length)) * 4.2 + 3;
    if (need(h)) head();
    if (i % 2) { doc.setFillColor(245, 245, 245); doc.rect(M, y, W, h, 'F'); }
    font('normal', 9, 25); cells.forEach((c, k) => doc.text(c, cols[k][0], y + 4.6));
    y += h;
  });
  gap(5);
  rich([['Il sottoscritto dichiara che i materiali, prodotti e componenti sopra elencati sono costruiti a regola d\'arte, rispondenti alle norme tecniche applicabili ove esistenti (con i riferimenti a marchi e certificazioni indicati) e comunque conformi a quanto previsto dagli articoli 5 e 6 del D.M. 37/2008, e che sono idonei rispetto all\'ambiente di installazione.']]);
  if (d.relNote) { gap(2); rich([['Note tecniche (apparecchi installati, ventilazione, scarico dei prodotti della combustione): '], [d.relNote, 1]]); }
  gap(4); need(30); rich([['Data '], [fmtD(d.date), 1], ['    Il responsabile tecnico '], [B.dcRespTec, 1]]);
  { const src = sigSrc(d.sigTech, true); if (src) { try { const p = doc.getImageProperties(src); let h = 20, w = h * p.width / p.height; if (w > 70) { w = 70; h = w * p.height / p.width; } doc.addImage(src, /^data:image\/png/.test(src) ? 'PNG' : 'JPEG', M, y, w, h); if (at.timbro) { const q = doc.getImageProperties(at.timbro); doc.addImage(at.timbro, 'JPEG', M + w + 6, y, 20 * q.width / q.height, 20); } } catch (e) {} } }

  // ---- Allegati in immagine: schema, progetto, visura ----
  const imgPages = (title, list, note) => {
    list.forEach((src, i) => {
      allHead(title + (list.length > 1 ? ` (${i + 1} di ${list.length})` : ''));
      if (note && !i) { rich([[note]], M, W, 9); gap(2); }
      try { const p = doc.getImageProperties(src), mh = BOTTOM - y - 4; let w = W, h = w * p.height / p.width; if (h > mh) { h = mh; w = h * p.width / p.height; } doc.addImage(src, 'JPEG', M + (W - w) / 2, y, w, h); } catch (e) {}
    });
  };
  if (at.schema.length) imgPages('SCHEMA DI IMPIANTO REALIZZATO', at.schema, `${impTxt} - ${dicoPlace(d)}`);
  if (at.progettoImg) imgPages('PROGETTO', [at.progettoImg], [d.progettista, d.progettistaAlbo].filter(Boolean).join(', '));
  if (at.visuraImg) imgPages('COPIA DEL CERTIFICATO DI RICONOSCIMENTO DEI REQUISITI TECNICO-PROFESSIONALI', [at.visuraImg]);

  // piè di pagina (e "BOZZA" sulle anteprime)
  const n = doc.getNumberOfPages(), tot = n + (extraPages || 0);
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    if (draft) { font('bold', 70, 225); doc.text('BOZZA', 105, 160, { align: 'center', angle: 35 }); }
    font('normal', 7.5, 140); doc.text(pdfTx(`${dcImpresa(B)} · Dichiarazione di conformità n. ${nLab}`), M, 290); doc.text(`Pagina ${i} di ${tot}`, R, 290, { align: 'right' });
  }
  return { doc, pages: n, tot };
}
const dicoFileName = d => pdfTx(`Dichiarazione conformita ${d.num ? dicoLabel(d).replace('/', '-') : 'bozza'}${d.committente ? ' ' + d.committente : ''}`).replace(/[\\/:*?"<>|]+/g, '').trim() + '.pdf';
async function makeDicoPdf(d) {
  let lib; try { lib = await loadJsPdf(); } catch (e) { alert('Non riesco a preparare il PDF. Apri l\'app una volta con internet attivo e riprova.'); return null; }
  const B = dcBiz(d), get = async a => { if (!a || !a.id) return null; try { return await idbGet('att:' + a.id); } catch (e) { return null; } };
  const at = { timbro: await get(B.dcTimbro), schema: [], progettoImg: null, visuraImg: null };
  const missing = [];
  for (const s of d.schema || []) { let x = await get(s); if (x) { try { x = await shrinkImage(x, 1600, 0.8); } catch (e) {} at.schema.push(x); } else missing.push('uno schema'); }
  // file PDF (progetto, visura): si uniscono in fondo
  const pdfs = [];
  for (const [a, label, k] of [[d.progetto === 'professionista' && d.progettoAtt, 'il progetto', 'progettoImg'], [B.dcVisura, 'la visura', 'visuraImg']]) {
    if (!a) continue;
    const x = await get(a); if (!x) { missing.push(label); continue; }
    if (/pdf/.test(a.type)) pdfs.push({ data: x, label }); else at[k] = x;
  }
  if (missing.length) alert(`Su questo dispositivo manca ancora ${missing.join(', ')}: arriva appena c'è la rete. Il PDF viene fatto senza.`);
  let PL = null, srcDocs = [], extra = 0;
  if (pdfs.length) {
    try { PL = await loadPdfLib(); } catch (e) { alert('Non riesco a unire i PDF allegati (serve internet la prima volta). Il PDF viene fatto senza.'); }
    if (PL) for (const p of pdfs) {
      try { const sd = await PL.PDFDocument.load(dataUrlBytes(p.data), { updateMetadata: false }); srcDocs.push(sd); extra += sd.getPageCount(); }
      catch (e) { alert(`Non riesco a unire ${p.label}: ${/encrypt/i.test(e && e.message || '') ? 'il PDF è protetto da password' : 'il PDF sembra rovinato'}. La dichiarazione viene fatta senza: caricala come foto.`); }
    }
  }
  const { doc, tot } = dicoPdf(d, lib, at, extra);
  if (!srcDocs.length) return doc.output('blob');
  try {
    const out = await PL.PDFDocument.load(doc.output('arraybuffer'));
    const helv = await out.embedFont(PL.StandardFonts.Helvetica);
    let pg = out.getPageCount();
    for (const sd of srcDocs) {
      const pages = await out.copyPages(sd, sd.getPageIndices());
      for (const p of pages) {
        out.addPage(p); pg++;
        const t = pdfTx(`Allegato alla dichiarazione di conformità n. ${d.num ? dicoLabel(d) : 'BOZZA'} - Pagina ${pg} di ${tot}`);
        try { p.drawText(t, { x: 20, y: 8, size: 7, font: helv, color: PL.rgb(0.4, 0.4, 0.4) }); } catch (e) {}
      }
    }
    return new Blob([await out.save()], { type: 'application/pdf' });
  } catch (e) { alert('Non riesco a unire i PDF allegati: il PDF viene fatto senza.'); const r = dicoPdf(d, lib, at, 0); return r.doc.output('blob'); }
}

async function dicoPdfSafe(d) {
  try { return await makeDicoPdf(d); } catch (e) { alert('Non sono riuscito a preparare il PDF. Riprova; se succede ancora scrivici: ' + (e && e.message || e)); return null; }
}

/* ---------- Bottoni nella pagina del lavoro e della bolla ---------- */
function dicoJobBtn(j) {
  if (!dicoOn()) return '';
  const c = dicoCur(jobDico(j));
  return c ? `<button class="btn" data-a="openDico" data-id="${c.id}">📋 Dichiarazione ${c.num ? 'n. ' + esc(dicoLabel(c)) : '(bozza)'}</button>`
    : `<button class="btn" data-a="dicoFromJob" data-id="${j.id}">📋 Dichiarazione di conformità</button>`;
}
function dicoBollaBtn(b) {
  if (!dicoOn()) return '';
  const c = dicoCur(bollaDico(b));
  return c ? `<button class="btn" data-a="openDico" data-id="${c.id}">📋 Dichiarazione ${c.num ? 'n. ' + esc(dicoLabel(c)) : '(bozza)'}</button>`
    : `<button class="btn" data-a="dicoFromBolla" data-id="${b.id}">📋 Dichiarazione di conformità</button>`;
}

let dcTimer = null;
document.addEventListener('input', e => {
  if (e.target.id !== 'dcq') return;
  S.dcq = e.target.value; clearTimeout(dcTimer);
  dcTimer = setTimeout(() => { const pos = e.target.selectionStart; render(); const q = $('#dcq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} } }, 350);
});

Object.assign(A, {
  openDico: id => go({ dicoId: id }),
  dicoNew: () => dicoNew(null),
  dicoFromJob: id => { const j = getJob(id); if (!j) return; const bs = jobBolle(j); dicoNew({ job: j, bolla: bs[bs.length - 1] || null }); },
  dicoFromBolla: id => { const b = getBolla(id); if (!b) return; dicoNew({ bolla: b, job: b.jobId ? getJob(b.jobId) : null }); },
  dicoEdit: id => { const d = getDico(id); if (d) dicoForm(d); },
  dicoBizForm: () => dicoBizForm(),
  dicoSignTech: id => dicoSign(id, 'sigTech'),
  dicoSignDich: id => dicoSign(id, 'sigDich'),
  dicoDraw: async id => {
    const d = getDico(id); if (!d || dicoLocked(d)) return;
    const out = await drawPad(null); if (!out) return;
    const sid = uid(); await idbSet('att:' + sid, out);
    (d.schema = d.schema || []).push({ id: sid, kind: 'draw', at: Date.now() }); save(); render(); toast('Schema salvato');
  },
  dicoSchemaOpen: v => { const [id, sid] = v.split(':'); const d = getDico(id); if (d) dicoSchemaView(d, sid); },
  dicoProgDel: async id => {
    const d = getDico(id); if (!d || dicoLocked(d) || !d.progettoAtt) return;
    if (!(await askConfirm('Togliere il progetto allegato?', 'Il file verrà tolto dalla dichiarazione.', 'Togli', 'Annulla'))) return;
    const old = d.progettoAtt.id; d.progettoAtt = null; save(); dicoDropAtt([old]); render();
  },
  dicoIssue: id => { const d = getDico(id); if (d && !dicoLocked(d)) dicoIssue(d); },
  dicoReplace: id => { const d = getDico(id); if (d && dicoLocked(d)) dicoReplace(d); },
  dicoDep: id => { const d = getDico(id); if (!d) return; d.depositato = d.depositato ? '' : today(); logDico(d, d.depositato ? 'Depositata in Comune' : 'Deposito annullato'); save(); render(); },
  shareDico: async id => { const d = getDico(id); if (!d) return; toast('Preparo il PDF…'); const b = await dicoPdfSafe(d); if (b) await shareBlob(b, dicoFileName(d), 'application/pdf'); },
  downloadDico: async id => { const d = getDico(id); if (!d) return; toast('Preparo il PDF…'); const b = await dicoPdfSafe(d); if (b) downloadBlob(b, dicoFileName(d)); },
  dicoDel: async id => {
    const d = getDico(id); if (!d) return;
    const lk = dicoLocked(d);
    if (!(await askConfirm(lk ? 'Eliminare la dichiarazione emessa?' : 'Eliminare la bozza?', lk ? `La n. ${dicoLabel(d)} sparisce dall'app. Se l'hai già consegnata al cliente, conserva comunque una copia del PDF.` : 'Con lo schema e le firme. Non si potrà più recuperare.'))) return;
    const ids = (d.schema || []).map(s => s.id).concat(d.progettoAtt ? [d.progettoAtt.id] : []);
    if (d.replaces) { const o = getDico(d.replaces.id); if (o && o.replacedBy === d.id) { delete o.replacedBy; logDico(o, 'La dichiarazione che la sostituiva è stata eliminata'); } }
    db.dico = db.dico.filter(x => x !== d); save(); dicoDropAtt(ids); A.back(); toast('Dichiarazione eliminata');
  }
});
if (typeof dbReady !== 'undefined' && dbReady) render();
