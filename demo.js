/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* ================= Impresa dimostrativa (v35) =================
   Aprendo l'app con #demo si vede "Azienda Prova S.R.L.", tutta inventata, da mostrare ai clienti.
   - Non tocca MAI i dati veri: niente account (FB_CONFIG = null), niente scrittura in localStorage['citpro.data.v1'],
     foto in un IndexedDB a parte ('cantiere-demo'). I dati stanno in memoria: a ogni apertura si riparte da capo.
   - Le date si calcolano da oggi, così ci sono sempre lavori passati, in corso e in programma.
   - Persone, telefoni, partite IVA e codici fiscali sono inventati: non metterne mai di veri.
   Si carica prima di app.js: qui ci sono solo definizioni. */
const DEMO = /^#demo\b/.test(location.hash);
const DEMO_NAME = 'Azienda Prova S.R.L.';
/** Si apre anche da un pulsante (benvenuto; Account del proprietario dell'app): il link perde #demo se si salva l'app sulla schermata Home */
const demoOpen = () => { location.hash = '#demo'; };
window.addEventListener('hashchange', () => { if (/^#demo\b/.test(location.hash) !== DEMO) location.reload(); });

function demoData() {
  const now = new Date(), T = iso(now), DAY = 864e5;
  const D = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)); // giorni di calendario
  const wk = d => d.getDay() > 0 && d.getDay() < 6;
  const W = n => { if (!n) return T; const d = parseISO(T), s = n < 0 ? -1 : 1; for (let k = Math.abs(n); k;) { d.setDate(d.getDate() + s); if (wk(d)) k--; } return iso(d); }; // giorni lavorativi
  const span = (a, b) => { const out = []; for (const d = parseISO(a), e = parseISO(b); d <= e; d.setDate(d.getDate() + 1)) if (wk(d)) out.push(iso(d)); return out; };
  const at = (s, h = 9, m = 0) => Math.min(Date.now() - 60000, parseISO(s).getTime() + h * 36e5 + m * 60000);
  const tel = n => '300 000 ' + String(n).padStart(4, '0');
  const piva = n => { const p = '9999' + String(n).padStart(6, '0'); let s = 0; for (let i = 0; i < 10; i++) { let c = +p[i]; if (i % 2) { c *= 2; if (c > 9) c -= 9; } s += c; } return p + (10 - s % 10) % 10; };
  const cf = k => { const c = k + '80A01X000', odd = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23]; let s = 0; for (let i = 0; i < 15; i++) { const v = /\d/.test(c[i]) ? +c[i] : c.charCodeAt(i) - 65; s += i % 2 ? v : odd[v]; } return c + String.fromCharCode(65 + s % 26); };
  const firma = seme => { let x = 60, y = 130, r = seme * 97 + 13; const p = [], rnd = () => (r = (r * 73 + 41) % 1009) / 1009; for (let i = 0; i < 60; i++) { x += 4 + rnd() * 7; y = 125 + Math.sin(i * (0.7 + seme % 3 * 0.15)) * (18 + rnd() * 45); p.push(Math.round(x) + ',' + Math.round(y)); } return '600,250,4|' + p.join(' ') + ';' + `70,${190 + seme % 9} ${Math.round(x)},${180 + seme % 7}`; };

  /* ---------- Squadra ---------- */
  const P = [['titolare', 'Marco Ferri', 'titolare'], ['giulia', 'Giulia Conti', 'amministrazione'], ['davide', 'Davide Riva', 'capocantiere'], ['stefano', 'Stefano Galli', 'capocantiere'],
    ['luca', 'Luca Moretti', 'operaio'], ['paolo', 'Paolo Greco', 'operaio'], ['ahmed', 'Ahmed Said', 'operaio'], ['ionut', 'Ionut Popa', 'operaio'], ['matteo', 'Matteo Villa', 'operaio'], ['andrea', 'Andrea Sala', 'operaio']];
  const members = P.map(([id, name, role], i) => ({ id, name, role, active: true, phone: tel(i + 1), email: name.toLowerCase().replace(/ /g, '.') + '@example.com', created: at(D(-400)) }));
  const nome = id => P.find(x => x[0] === id)[1], seme = id => P.findIndex(x => x[0] === id) + 1;

  /* ---------- Clienti ---------- */
  const C = {
    neri: ['Anna Neri', 'Via Verdi 14, 20100 Milano MI', 'NREGLI'], tigli: ['Condominio I Tigli', 'Via dei Tigli 8, 20900 Monza MB', 0, 1], marchi: ['Roberto Marchi', 'Via Mazzini 3, 20900 Monza MB', 'MRCRRT'],
    forno: ['Panificio Il Forno S.r.l.', 'Piazza Garibaldi 5, 20100 Milano MI', 0, 2], meca: ['Meccanica Alfa S.r.l.', "Via dell'Industria 21, 20090 Segrate MI", 0, 3], costa: ['Laura Costa', 'Via Dante 27, 20100 Milano MI', 'CSTLRA'],
    aurora: ['Condominio Aurora', 'Viale Europa 40, 20093 Cologno Monzese MI', 0, 4], fonta: ['Paolo Fontana', 'Via Manzoni 9, 20900 Monza MB', 'FNTPLA'], studio: ['Studio Dentistico Bianco', 'Corso Italia 18, 20100 Milano MI', 0, 5],
    serra: ['Elena Serra', 'Via Pascoli 6, 20090 Segrate MI', 'SRRLNE'], longo: ['Giuseppe Longo', 'Via Leopardi 31, 20100 Milano MI', 'LNGGPP'], hotel: ['Hotel Belvedere S.r.l.', 'Via Lago 2, 20900 Monza MB', 0, 6]
  };
  const cl = k => { const i = Object.keys(C).indexOf(k); return { client: C[k][0], phone: tel(101 + i), address: C[k][1] }; };
  const mail = k => C[k][0].toLowerCase().replace(/[^a-z]+/g, '.').replace(/\.$/, '') + '@example.com';

  const jobs = [], quotes = [], bolle = [], fatture = [], materials = [], todo = [], moves = [], manut = [], dico = [], log = [], trash = [];

  /* ---------- Preventivi: [id, cliente, data, stato, oggetto, IVA, tempi, descrizione, voci [descrizione, q.tà, unità, prezzo, costo], sconto] ---------- */
  [['q1', 'neri', W(-30), 'accettato', 'Ristrutturazione completa appartamento', '10', '7 settimane', 'Demolizioni, impianti, pavimenti, bagno e tinteggiatura di un appartamento di 95 m².',
    [['Demolizioni e smaltimento macerie', 1, 'a corpo', 4200, 1100], ['Rifacimento impianto idrico e sanitario', 1, 'a corpo', 5900, 2300], ['Rifacimento impianto elettrico', 1, 'a corpo', 6400, 2600], ['Fornitura e posa pavimento in gres', 95, 'm²', 62, 27], ['Rivestimento bagno', 28, 'm²', 68, 30], ['Rasatura e tinteggiatura', 310, 'm²', 14, 3.5], ['Porte interne con posa', 6, 'pz', 520, 310]], 500],
  ['q2', 'tigli', W(-24), 'accettato', 'Rifacimento tetto condominio', '10', '4 settimane', 'Rimozione del manto esistente, isolamento, impermeabilizzazione e nuove tegole.',
    [['Ponteggio e linea vita', 1, 'a corpo', 7800, 4200], ['Rimozione tegole e smaltimento', 260, 'm²', 24, 6], ['Isolante termico 12 cm', 260, 'm²', 46, 25], ['Guaina impermeabilizzante', 260, 'm²', 22, 9], ['Posa nuove tegole', 260, 'm²', 55, 24], ['Lattoneria e gronde', 1, 'a corpo', 5200, 2100]], 0],
  ['q3', 'marchi', W(-55), 'accettato', 'Rifacimento bagno', '10', '10 giorni', 'Rifacimento completo del bagno principale con piatto doccia a filo pavimento.',
    [['Demolizione e smaltimento', 1, 'a corpo', 1300, 300], ['Impianto idrico', 1, 'a corpo', 2400, 800], ['Sanitari e rubinetteria', 1, 'a corpo', 2350, 1450], ['Pavimento e rivestimento', 32, 'm²', 75, 32], ['Box doccia', 1, 'pz', 890, 560]], 0],
  ['q4', 'fonta', W(-12), 'accettato', 'Cappotto termico villetta', '10', '5 settimane', 'Isolamento a cappotto delle facciate con finitura colorata.',
    [['Ponteggio', 1, 'a corpo', 5400, 2900], ['Cappotto EPS 14 cm', 240, 'm²', 98, 49], ['Rasatura e finitura', 240, 'm²', 31, 11], ['Davanzali e soglie', 11, 'pz', 165, 88]], 0],
  ['q5', 'meca', W(-108), 'accettato', 'Pavimento industriale capannone', '22', '5 settimane', 'Nuovo pavimento industriale con finitura al quarzo.',
    [['Demolizione pavimento esistente', 420, 'm²', 13, 3], ['Massetto armato', 420, 'm²', 27, 13], ['Finitura al quarzo', 420, 'm²', 14, 6]], 0],
  ['q6', 'forno', W(-75), 'accettato', 'Opere interne nuovo negozio', '22', '3 settimane', 'Pareti in cartongesso, controsoffitto, pavimento e tinteggiatura.',
    [['Pareti in cartongesso', 85, 'm²', 48, 19], ['Controsoffitto', 110, 'm²', 41, 17], ['Pavimento in gres', 110, 'm²', 58, 26], ['Tinteggiatura', 280, 'm²', 9, 2.5]], 300],
  ['q7', 'aurora', W(-50), 'accettato', 'Ripristino facciata condominio', '10', '5 settimane', 'Ripristino dei frontalini ammalorati e tinteggiatura della facciata.',
    [['Ponteggio', 1, 'a corpo', 6900, 3700], ['Ripristino calcestruzzo', 64, 'm', 88, 31], ['Rasatura e tinteggiatura', 520, 'm²', 29, 9]], 0],
  ['q8', 'costa', W(-6), 'inviato', 'Ristrutturazione cucina', '10', '2 settimane', 'Spostamento attacchi, nuovo pavimento e rivestimento.', [['Opere murarie e demolizioni', 1, 'a corpo', 2100, 500], ['Spostamento attacchi acqua e gas', 1, 'a corpo', 1250, 380], ['Pavimento e rivestimento', 26, 'm²', 72, 31]], 0],
  ['q9', 'hotel', W(-4), 'inviato', 'Rifacimento 6 bagni camere', '22', '8 settimane', 'Rifacimento a turno di sei bagni, senza chiudere la struttura.', [['Bagno completo, chiavi in mano', 6, 'pz', 7450, 4100]], 1200],
  ['q10', 'serra', W(-2), 'inviato', 'Recinzione e cancello', '22', '1 settimana', '', [['Muretto con rete', 34, 'm', 96, 44], ['Cancello scorrevole con posa', 1, 'pz', 2650, 1750]], 0],
  ['q11', 'studio', W(-1), 'bozza', 'Divisione locali studio', '22', '6 giorni', '', [['Pareti in cartongesso insonorizzate', 42, 'm²', 64, 28], ['Porte interne', 2, 'pz', 540, 320]], 0],
  ['q12', 'longo', W(-38), 'rifiutato', 'Rifacimento terrazzo', '10', '2 settimane', '', [['Impermeabilizzazione', 48, 'm²', 45, 19], ['Pavimento da esterno', 48, 'm²', 66, 29]], 0]
  ].forEach(([id, k, date, status, title, iva, timing, description, L, discount]) => quotes.push(Object.assign({ id, created: at(date), date, status, title, description, iva, discount, validity: 30, timing, payment: '30% all\'accettazione, saldo a fine lavori', email: mail(k),
    notes: 'Eventuali lavori non previsti nel presente preventivo saranno concordati e quotati a parte.', lines: L.map(([desc, qty, unit, price, cost]) => ({ desc, qty, unit, price, cost })) }, cl(k))));
  const tot = id => { const q = quotes.find(x => x.id === id), b = q.lines.reduce((s, l) => s + l.qty * l.price, 0) - q.discount; return Math.round(b * (100 + +q.iva)) / 100; };

  /* ---------- Cantieri: [id, preventivo, cliente, inizio, fine, stato, responsabile, squadra, rate [tipo, %, scadenza, incassata il], note delle giornate] ---------- */
  const rate = (id, R) => R.map(([kind, pct, due, paid], i) => ({ id: id + 'r' + i, kind, pct, eur: 0, due, paid: !!paid, paidDate: paid || '', payMethod: paid ? 'Bonifico' : '' }));
  [['j1', 'q1', 'neri', W(-18), W(14), 'programmato', 'davide', ['luca', 'ahmed'], [['acconto', 30, W(-18), W(-17)], ['sal', 40, W(-3), W(-2)], ['saldo', null, W(14)]], ['Demolizioni e protezione dei pavimenti comuni', 'Demolizioni bagno e cucina', 'Portate via le macerie', 'Tracce per gli impianti', 'Tracce per gli impianti', 'Tubi acqua e scarichi', 'Tubi acqua e scarichi', 'Prova di tenuta: tutto bene', 'Corrugati e scatole', 'Corrugati e scatole', 'Chiuse le tracce', 'Massetto', 'Massetto in asciugatura', 'Impermeabilizzazione del bagno', 'Posa pavimento soggiorno', 'Posa pavimento soggiorno', 'Posa pavimento camere', 'Rivestimento bagno']],
  ['j2', 'q2', 'tigli', W(-9), W(11), 'programmato', 'stefano', ['paolo', 'ionut', 'matteo'], [['acconto', 30, W(-9), W(-8)], ['sal', 30, W(-1)], ['saldo', null, W(11)]], ['Montaggio ponteggio', 'Montaggio ponteggio', 'Linea vita e rimozione tegole', 'Rimozione tegole', 'Mattina ferma per pioggia', 'Posa isolante', 'Posa isolante', 'Guaina lato strada', 'Guaina lato cortile']],
  ['j3', 'q3', 'marchi', W(-45), W(-34), 'completato', 'davide', ['luca', 'ahmed'], [['acconto', 30, W(-45), W(-45)], ['saldo', null, W(-34), W(-32)]], ['Demolizione', 'Smaltimento e tracce', 'Impianto idrico', 'Impianto idrico', 'Massetto', 'Guaina', 'Rivestimento', 'Rivestimento', 'Pavimento', 'Stuccatura', 'Sanitari', 'Box doccia e pulizia finale']],
  ['j4', 'q4', 'fonta', W(12), W(36), 'programmato', 'stefano', ['paolo', 'ionut', 'matteo'], [['acconto', 30, W(8)], ['saldo', null, W(36)]], []],
  ['j5', 'q5', 'meca', W(-95), W(-70), 'completato', 'stefano', ['paolo', 'ionut', 'matteo'], [['acconto', 40, W(-95), W(-94)], ['saldo', null, W(-68), W(-60)]], []],
  ['j6', 'q6', 'forno', W(-66), W(-50), 'completato', 'davide', ['luca', 'ahmed'], [['acconto', 50, W(-66), W(-65)], ['saldo', null, W(-44)]], []],
  ['j7', 'q7', 'aurora', W(-41), W(-13), 'completato', 'stefano', ['paolo', 'ionut', 'matteo'], [['acconto', 30, W(-41), W(-40)], ['sal', 40, W(-25), W(-23)], ['saldo', null, W(-13), W(-10)]], []]
  ].forEach(([id, q, k, date, end, status, boss, crew, R, N]) => {
    const days = {}; if (date < T) span(date, end < T ? end : W(-1)).forEach((s, i) => { const rain = /pioggia/.test(N[i] || ''); days[s] = { min: 0, note: N[i] || '', hrs: Object.fromEntries([boss, ...crew].map((p, n) => [p, rain ? 240 : n ? 480 : 420])) }; });
    jobs.push(Object.assign({ id, created: at(W(-20)), title: quotes.find(x => x.id === q).title, quoteId: q, date, end, multi: true, time: '', status, minutes: 0, days, amount: tot(q), paid: R.every(r => r[3]), paidDate: '', payMethod: 'Bonifico', rate: rate(id, R), boss, crew, by: 'titolare', reminders: [], bolla: '',
      notes: id === 'j1' ? 'Chiavi dal portiere. Ascensore solo per le persone: il materiale sale dal balcone.' : id === 'j2' ? 'Parcheggio furgoni nel cortile interno. Avvisare l\'amministratore prima di staccare la corrente.' : '' }, cl(k)));
  });

  /* ---------- Lavori di un giorno: [id, cliente, data, ora, titolo, ore, importo, pagato con, persone, tipo, richiesta, eseguiti, firma cliente] ---------- */
  [['s1', 'costa', W(-88), '09:00', 'Infiltrazione dal balcone', 5, 480, 'Bonifico', ['andrea'], 'Riparazione', 'Macchia di umidità nel soffitto del piano di sotto', 'Ripristinata la guaina e rifatta la fuga lungo il muro', 1],
  ['s2', 'studio', W(-79), '08:00', 'Tinteggiatura sala d\'attesa', 8, 890, 'Bonifico', ['andrea'], 'Altro', 'Rinfrescare la sala prima della riapertura', 'Due mani di idropittura lavabile su pareti e soffitto', 1],
  ['s3', 'longo', W(-71), '14:00', 'Sostituzione porta cantina', 3, 390, 'Contanti', ['andrea'], 'Sostituzione', 'Porta deformata che non chiude', 'Montata la nuova porta in metallo e regolata la serratura', 1],
  ['s4', 'serra', W(-60), '08:30', 'Riparazione gradini esterni', 6, 620, 'POS / Carta', ['andrea'], 'Riparazione', 'Due gradini rotti all\'ingresso', 'Rifatti i due gradini e sigillate le fughe', 1],
  ['s5', 'hotel', W(-48), '07:30', 'Ripristino intonaco cantina', 7, 760, 'Bonifico', ['andrea'], 'Riparazione', 'Intonaco che si stacca per l\'umidità', 'Tolto l\'intonaco ammalorato, applicato intonaco deumidificante', 1],
  ['s6', 'aurora', W(-36), '09:00', 'Sostituzione pluviale', 4, 450, 'Bonifico', ['andrea'], 'Sostituzione', 'Pluviale bucato lato cortile', 'Sostituiti 9 metri di pluviale e i collari', 1],
  ['s7', 'marchi', W(-28), '14:30', 'Ritocchi dopo il bagno nuovo', 2, 0, '', ['andrea'], 'Altro', 'Piccoli segni sul muro del corridoio', 'Stuccati e ritinteggiati i punti segnati', 1],
  ['s8', 'forno', W(-22), '15:00', 'Piastrella rotta dietro il banco', 2, 180, 'Contanti', ['andrea'], 'Riparazione', 'Piastrella rotta', 'Sostituita la piastrella, rifatte le fughe', 1],
  ['s9', 'studio', W(-15), '08:00', 'Perdita sotto il lavandino', 2, 210, 'Bonifico', ['andrea'], 'Pronto intervento', 'Acqua sul pavimento del bagno', 'Sostituiti sifone e flessibili, verificata la tenuta', 1],
  ['s10', 'costa', W(-11), '09:00', 'Crepa sulla parete del soggiorno', 5, 540, '', ['andrea'], 'Riparazione', 'Crepa che si è allargata', 'Aperta la crepa, applicata rete e rasatura', 1],
  ['s11', 'longo', W(-7), '08:30', 'Sostituzione vaso WC', 3, 420, 'POS / Carta', ['andrea'], 'Sostituzione', 'WC che perde alla base', 'Montato il nuovo vaso, provata la tenuta', 1],
  ['s12', 'meca', W(-4), '08:00', 'Ripristino buche nel piazzale', 6, 980, '', ['andrea'], 'Riparazione', 'Due buche davanti al carico merci', 'Riempite e compattate le buche, rifatto il manto', 1],
  ['s13', 'tigli', W(-1), '14:00', 'Portone garage bloccato', 2, 260, '', ['andrea'], 'Pronto intervento', 'Il portone non si apre', 'Raddrizzata la guida e sostituite due ruote', 0],
  ['s14', 'serra', T, '08:30', 'Sopralluogo recinzione', 0, 0, '', ['titolare']], ['s15', 'hotel', T, '14:00', 'Infiltrazione camera 12', 0, 340, '', ['andrea']],
  ['s16', 'studio', W(1), '09:00', 'Sostituzione serratura ingresso', 0, 230, '', ['andrea']], ['s17', 'marchi', W(2), '10:00', 'Montaggio tettoia ingresso', 0, 1250, '', ['andrea', 'matteo']],
  ['s18', 'costa', W(4), '11:00', 'Consegna campioni piastrelle', 0, 0, '', ['titolare']], ['s19', 'forno', W(6), '14:30', 'Controllo del controsoffitto', 0, 0, '', ['davide']], ['s20', 'aurora', W(9), '08:30', 'Pulizia gronde', 0, 520, '', ['andrea', 'matteo']]
  ].forEach(([id, k, date, time, title, h, amount, pay, who, tipo, richiesta, eseguiti, sig]) => {
    const op = who.filter(x => !['titolare', 'davide'].includes(x)), boss = who.length > op.length ? who[0] : 'davide', done = !!eseguiti;
    jobs.push(Object.assign({ id, created: at(date < T ? date : W(-3), 8), title, date, time, status: done ? 'completato' : 'programmato', minutes: 0, hrs: done ? { andrea: h * 60 } : {}, hd: done ? { andrea: { [date]: h * 60 } } : {}, amount, paid: !!pay, paidDate: pay ? date : '', payMethod: pay, boss, crew: op, by: 'giulia', reminders: [], notes: id === 's15' ? 'Chiedere le chiavi alla reception.' : '', important: id === 's15', bolla: '' }, cl(k)));
    if (done) { const e = +time.slice(0, 2) + h, end = pad(e) + time.slice(2); bolle.push(Object.assign({ id: 'b' + id, created: at(date, e), date, from: '', start: time, end, tech: op.map(nome).join(', '), tipo, richiesta, eseguiti, email: mail(k), esito: 'Lavoro completato', lines: [], notes: '', showAmount: amount > 0, amount, pay, jobId: id, by: 'davide',
      sigTech: { v: firma(seme('andrea')), name: nome('andrea'), at: at(date, e) }, sigClient: sig ? { v: firma(20 + bolle.length), name: C[k][0], at: at(date, e, 5) } : null }, cl(k))); }
  });
  [['bj3', 'j3', 'marchi', W(-45), W(-34), 'davide', 'Installazione', 'Rifacimento completo del bagno: impianto idrico, rivestimenti, sanitari e box doccia', 1], ['bj7', 'j7', 'aurora', W(-41), W(-13), 'stefano', 'Altro', 'Ripristinati i frontalini, rasata e tinteggiata la facciata', 1], ['bj1', 'j1', 'neri', W(-18), W(-9), 'davide', 'Altro', 'Demolizioni, impianti e massetti', 1], ['bj2', 'j2', 'tigli', W(-9), W(-2), 'stefano', 'Altro', 'Ponteggio, rimozione tegole e posa isolante', 0]
  ].forEach(([id, jobId, k, from, date, by, tipo, eseguiti, sig], i) => bolle.push(Object.assign({ id, created: at(date, 17), date, from, start: '', end: '', tech: [by, ...jobs.find(j => j.id === jobId).crew].map(nome).join(', '), tipo, richiesta: jobs.find(j => j.id === jobId).title, eseguiti, email: mail(k), esito: i < 2 ? 'Lavoro completato' : 'Da completare', lines: [], notes: '', showAmount: false, amount: 0, pay: '', jobId, by,
    sigTech: { v: firma(seme(by)), name: nome(by), at: at(date, 17) }, sigClient: sig ? { v: firma(40 + i), name: C[k][0], at: at(date, 17, 10) } : null }, cl(k))));

  /* ---------- Materiali: [lavoro, data, articolo, marca, q.tà, unità, prezzo, fornitore] (marche inventate) ---------- */
  const F = ['Edilmarket', 'Termoidraulica Centro', 'Colorificio Arco'];
  [['j1', W(-16), 'Tubo multistrato 16 mm', 'Idrotek', 120, 'm', 1.9, 1], ['j1', W(-16), 'Raccordi e valvole', 'Idrotek', 1, 'set', 385, 1], ['j1', W(-12), 'Cavo e corrugato', 'Elettra', 1, 'set', 940, 0], ['j1', W(-9), 'Massetto pronto 25 kg', 'Cemix', 140, 'sacco', 6.8, 0], ['j1', W(-6), 'Gres porcellanato 60x60', 'Ceramiche Luna', 104, 'm²', 24.5, 0], ['j1', W(-6), 'Colla per piastrelle', 'Cemix', 26, 'sacco', 14.9, 0], ['j1', W(-3), 'Rivestimento bagno', 'Ceramiche Luna', 31, 'm²', 28, 0],
  ['j2', W(-8), 'Noleggio ponteggio', '', 1, 'pz', 4200, 0], ['j2', W(-5), 'Pannello isolante 12 cm', 'Isolpan', 270, 'm²', 18.4, 0], ['j2', W(-3), 'Guaina impermeabilizzante', 'Bitumax', 28, 'rotolo', 62, 0],
  ['j3', W(-43), 'Impianto idrico bagno', 'Idrotek', 1, 'set', 690, 1], ['j3', W(-39), 'Piastrelle bagno', 'Ceramiche Luna', 35, 'm²', 26, 0], ['j3', W(-36), 'Sanitari e rubinetteria', 'Bagno Più', 1, 'set', 1390, 1], ['j3', W(-35), 'Box doccia 80x120', 'Bagno Più', 1, 'pz', 540, 1],
  ['j5', W(-90), 'Rete elettrosaldata', '', 430, 'm²', 3.1, 0], ['j5', W(-85), 'Calcestruzzo', 'Cemix', 46, 'm³', 98, 0], ['j5', W(-78), 'Quarzo per pavimenti', 'Cemix', 84, 'sacco', 17.5, 0], ['j6', W(-63), 'Lastre in cartongesso', 'Gessopan', 210, 'm²', 6.4, 0], ['j6', W(-57), 'Gres negozio', 'Ceramiche Luna', 118, 'm²', 22, 0],
  ['j7', W(-39), 'Noleggio ponteggio', '', 1, 'pz', 3700, 0], ['j7', W(-33), 'Malta per ripristino', 'Cemix', 92, 'sacco', 19.8, 0], ['j7', W(-20), 'Pittura per facciate', 'Colorissima', 22, 'conf', 88, 2],
  ['s2', W(-79), 'Idropittura lavabile 14 l', 'Colorissima', 2, 'conf', 64, 2], ['s6', W(-36), 'Pluviale in rame', '', 9, 'm', 19, 0], ['s9', W(-15), 'Sifone e flessibili', 'Idrotek', 1, 'set', 24, 1], ['s11', W(-7), 'Vaso WC', 'Bagno Più', 1, 'pz', 155, 1], ['s12', W(-4), 'Asfalto a freddo 25 kg', '', 18, 'sacco', 12.5, 0], ['', W(-10), 'Dischi e punte (scorta)', '', 1, 'set', 138, 0]
  ].forEach(([jobId, date, name, brand, qty, unit, unitCost, f], i) => materials.push({ id: 'm' + i, jobId, date, name, brand, qty, unit, unitCost, supplier: F[f], notes: '' }));
  bolle.forEach(b => { b.lines = materials.filter(m => m.jobId === b.jobId && m.date <= b.date).map(m => ({ desc: m.name + (m.brand ? ' ' + m.brand : ''), qty: m.qty, unit: m.unit })); });
  [['Fughe grigio chiaro', 12, 'conf', 'Cemix', 'j1', 'Colore uguale al campione lasciato in cantiere'], ['Profili per angoli bagno', 8, 'pz', '', 'j1', ''], ['Tegole portoghesi', 3900, 'pz', '', 'j2', 'Consegna con la gru: chiamare il giorno prima'], ['Viti per lattoneria', 4, 'conf', '', 'j2', ''], ['Pannelli cappotto 14 cm', 250, 'm²', 'Isolpan', 'j4', 'Chiedere lo sconto per quantità'], ['Serratura di sicurezza', 1, 'pz', '', 's16', ''], ['Guanti da lavoro', 10, 'pz', '', '', ''], ['Silicone trasparente', 6, 'pz', '', '', '', 1]
  ].forEach(([text, qty, unit, brand, jobId, notes, done], i) => todo.push({ id: 't' + i, created: at(W(-3), 10, i), text, qty, unit, brand, jobId, notes, done: !!done }));

  /* ---------- Fatture: [id, cliente, data, stato, righe, collegamento] ---------- */
  const inv = (id, k, date, status, desc, gross, iva, o = {}) => {
    const [n, ad, c, az] = C[k], m = /^(.*) (\S+), (\d{5}) (.*) (\w\w)$/.exec(ad), nm = n.split(' ');
    fatture.push(Object.assign({ id, created: at(date, 18), tipoDoc: 'TD01', num: '', date, status, clTipo: c ? 'privato' : 'azienda', clNome: c ? nm[0] : '', clCognome: c ? nm.slice(1).join(' ') : '', clRagione: c ? '' : n, clPiva: c ? '' : piva(10 + az), clCf: c ? cf(c) : '', clVia: m[1], clCivico: m[2], clCap: m[3], clComune: m[4], clProv: m[5], clSdi: '0000000', clPec: c ? '' : mail(k),
      ivaDef: iva, lines: [{ desc, qty: 1, unit: '', price: Math.round(gross / (1 + iva / 100) * 100) / 100, iva }], bollo: false, pay: 'MP05', scadenza: D(Math.round((parseISO(date) - parseISO(T)) / DAY) + 30), causale: '', att: [], log: [{ t: 'Bozza creata', at: at(date, 18) }] }, o));
  };
  const paySt = { bozza: 1 };
  for (const j of jobs.filter(x => x.rate)) { const q = quotes.find(x => x.id === j.quoteId), k = Object.keys(C).find(x => C[x][0] === j.client), part = j.rate.map(r => r.pct ? Math.round(j.amount * r.pct) / 100 : 0), nm = { acconto: 'Acconto', sal: 'Stato avanzamento lavori', saldo: 'Saldo' };
    j.rate.forEach((r, i) => { const due = r.paidDate || r.due; if (due > T) return; const a = r.kind === 'saldo' ? Math.round((j.amount - part.reduce((x, y) => x + y, 0)) * 100) / 100 : part[i]; r.invId = 'f' + r.id;
      inv(r.invId, k, due, r.paid ? 'emessa' : 'commercialista', `${nm[r.kind]} ${j.title} come da preventivo n. ${q.id}#`, a, q.iva, { tipoDoc: r.kind === 'saldo' ? 'TD01' : 'TD02', jobId: j.id, rateId: r.id, quoteRef: q.id }); }); }
  for (const b of bolle.filter(x => x.amount && x.date < W(-1))) { const k = Object.keys(C).find(x => C[x][0] === b.client); const bz = !b.pay && b.date > W(-6); inv('f' + b.id, k, bz ? T : b.date, b.pay ? 'emessa' : bz ? 'bozza' : 'commercialista', `${b.tipo} del ${b.date.split('-').reverse().join('/')}: ${b.eseguiti}`, b.amount, C[k][2] ? '10' : '22', { bollaId: b.id, jobId: b.jobId }); }

  /* ---------- Numeri progressivi, anno per anno ---------- */
  const numera = (L, set) => { const n = {}; L.sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created).forEach(x => { const y = x.date.slice(0, 4); n[y] = (n[y] || 0) + 1; set(x, n[y], y); }); };
  numera(quotes, (q, n, y) => { q.number = `${y}/${n}`; }); numera(bolle, (b, n, y) => { b.number = `${y}/${n}`; jobs.find(j => j.id === b.jobId).bolla = b.number; });
  numera(fatture.filter(f => !paySt[f.status]), (f, n, y) => { f.num = String(n); f.prog = n; f.genAt = f.created; f.log.push({ t: `Generata (n. ${n}/${y})`, at: f.created }); });
  fatture.forEach(f => { if (f.quoteRef) { const q = quotes.find(x => x.id === f.quoteRef); f.lines[0].desc = f.lines[0].desc.replace(q.id + '#', q.number); delete f.quoteRef; } });

  /* ---------- Spese e altre entrate degli ultimi 6 mesi ---------- */
  for (let k = 5; k >= 0; k--) {
    const g = n => iso(new Date(now.getFullYear(), now.getMonth() - k, n)), add = (id, n, amount, category, desc, type = 'out') => { if (g(n) <= T) moves.push({ id: id + k, type, amount, category, desc, date: g(n) }); };
    add('v1', 3, 290 + k * 14, 'Carburante', 'Carburante furgoni'); add('v2', 10, 11800, 'Stipendi', 'Stipendi e contributi'); add('v3', 12, 210, 'Commercialista', 'Commercialista e buste paga'); add('v4', 15, 89, 'Telefono', 'Telefoni aziendali'); add('v5', 18, 265 + k * 9, 'Carburante', 'Carburante furgoni'); add('v6', 22, 160 + k * 12, 'Pranzo / trasferta', 'Pranzi squadra');
    if (k === 4) add('v7', 8, 1480, 'Assicurazione', 'Assicurazione furgone'); if (k === 2) add('v8', 16, 640, 'Furgone / manutenzione', 'Tagliando e gomme'); if (k === 1) add('v9', 6, 890, 'Attrezzatura', 'Nuova sega ad acqua'); if (k === 3) add('v0', 20, 350, 'Rimborso', 'Reso materiale al fornitore', 'in');
  }

  /* ---------- Manutenzioni ---------- */
  const mesi = (s, n) => { const d = parseISO(s); d.setMonth(d.getMonth() + n); return iso(d); };
  [['aurora', 'Pulizia e controllo gronde', 6, W(9), ''], ['tigli', 'Controllo tetto e linea vita', 12, D(18), 'Linea vita 24 m'], ['hotel', 'Controllo impermeabilizzazione terrazza', 12, D(-5), 'Terrazza 180 m²'], ['meca', 'Controllo pavimento industriale', 12, mesi(T, 7), '420 m² al quarzo'], ['studio', 'Tinteggiatura e ritocchi', 24, mesi(T, 14), '']
  ].forEach(([k, what, months, next, impianto], i) => manut.push(Object.assign({ id: 'mn' + i, created: at(D(-200)), what, months, next, impianto, matricola: '', notes: '', active: true, jobIds: [] }, cl(k))));

  /* ---------- Dichiarazioni di conformità ---------- */
  const biz = { name: DEMO_NAME, tipoSogg: 'societa', ragione: DEMO_NAME, piva: piva(1), cf: piva(1), regime: 'RF01', via: 'Via Esempio', civico: '1', cap: '20100', comune: 'Milano', prov: 'MI', address: 'Via Esempio 1, 20100 Milano (MI)', phone: tel(1), email: 'info@example.com', iban: 'IT00X0000000000000000000000', rate: 38, iva: '10', validity: 30, payment: '30% all\'accettazione, saldo a fine lavori', notes: 'Eventuali lavori non previsti nel presente preventivo saranno concordati e quotati a parte.', dcLettere: ['a', 'c', 'd', 'e'], dcLegale: nome('titolare'), dcRespTec: nome('titolare'), dcSettore: 'Impianti elettrici, di riscaldamento, idrici e gas (art. 1 D.M. 37/2008)' };
  const dc = (id, k, date, o) => dico.push(Object.assign({ id, created: at(date, 18), date, lettere: ['d'], tipoLav: 'nuovo', uso: 'civile', progetto: 'schema', committente: C[k][0], proprietario: C[k][0] + ', ' + C[k][1], via: C[k][1].replace(/ \S+,.*/, ''), civico: /(\S+),/.exec(C[k][1])[1], comune: /\d{5} (.*) \w\w$/.exec(C[k][1])[1], prov: C[k][1].slice(-2), schema: [], sigTech: null, sigDich: null, deposito: false, log: [{ t: 'Creata', at: at(date, 18) }] }, o));
  const fd = d => ({ v: firma(1), name: nome('titolare'), at: at(d, 18) });
  dc('d1', 'marchi', W(-33), { status: 'emessa', num: 1, bollaId: 'bj3', jobId: 'j3', issuedAt: at(W(-33), 18), snap: JSON.parse(JSON.stringify(biz)), sigTech: fd(W(-33)), sigDich: fd(W(-33)), descr: 'Rifacimento impianto idrico del bagno con allacciamento sanitari', materiali: [{ desc: 'Tubo multistrato 16 mm', marca: 'Idrotek', conf: 'Marcatura CE', qty: 40, unit: 'm' }] });
  dc('d2', 'neri', W(-10), { status: 'bozza', jobId: 'j1', descr: 'Rifacimento impianto idrico e sanitario dell\'appartamento', materiali: [{ desc: 'Tubo multistrato 16 mm', marca: 'Idrotek', conf: 'Marcatura CE', qty: 120, unit: 'm' }] });

  /* ---------- Foto (disegnate da demoPhotos), cronologia, cestino ---------- */
  const foto = (id, L) => { jobs.find(j => j.id === id).photos = L.map(([n, tag, note], i) => ({ id: 'demo' + n, tag, note, pdf: tag !== 'durante', at: at(W(-5), 10, i) })); };
  foto('j1', [[1, 'prima', 'Bagno prima dei lavori'], [2, 'durante', 'Impianto idrico'], [3, 'dopo', 'Pavimento del soggiorno']]); foto('j2', [[4, 'prima', 'Tetto da rifare'], [5, 'durante', 'Posa isolante']]);
  const H = (h, mid, act, kind, rec, t, ch) => log.push(Object.assign({ id: 'h' + log.length, at: Date.now() - h * 36e5, mid, who: nome(mid), act, kind, rec, t }, ch ? { ch } : {}));
  const bn = id => bolle.find(b => b.id === id), del = { id: 'bx', created: at(W(-3)), number: '', date: W(-3), start: '', end: '', client: C.longo[0], address: C.longo[1], phone: tel(111), tech: nome('andrea'), tipo: 'Sopralluogo', richiesta: 'Bolla fatta due volte per errore', eseguiti: '', lines: [], esito: 'Lavoro completato', amount: 0, pay: '', jobId: '', by: 'davide' };
  H(1.2, 'giulia', 'edit', 'jobs', 'j1', jobs.find(j => j.id === 'j1').title, [['Note', '', 'Chiavi dal portiere']]); H(3, 'davide', 'new', 'todo', 't0', 'Fughe grigio chiaro'); H(5, 'giulia', 'new', 'quotes', 'q11', 'Divisione locali studio'); H(22, 'davide', 'new', 'bolle', 'bs13', `Bolla n. ${bn('bs13').number} · ${bn('bs13').client}`);
  H(27, 'giulia', 'edit', 'quotes', 'q9', 'Rifacimento 6 bagni camere', [['Sconto', '', eur(1200)], ['Stato', 'Da inviare', 'Inviato']]); H(49, 'davide', 'del', 'bolle', 'bx', `Bolla · ${C.longo[0]}`); H(52, 'stefano', 'edit', 'jobs', 'j2', 'Rifacimento tetto condominio', [['Squadra', 'Ionut Popa, Paolo Greco', 'Ionut Popa, Matteo Villa, Paolo Greco']]); H(75, 'titolare', 'edit', 'quotes', 'q4', 'Cappotto termico villetta', [['Stato', 'Inviato', 'Accettato']]);
  trash.push({ kind: 'bolle', id: 'bx', at: Date.now() - 49 * 36e5, rec: Object.assign(del, { _del: { at: Date.now() - 49 * 36e5, by: nome('davide'), grp: 'gx' } }) });

  return { savedAt: Date.now(), jobs, quotes, bolle, fatture, materials, todo, moves, manut, dico, log, trash,
    settings: { trade: 'muratore', trialStart: Date.now(), hideInstall: true, lastBackup: Date.now() - 2 * DAY, dicoOn: true, biz, team: { roles: Object.entries(ROLE_DEFAULTS).map(([id, r]) => ({ id, name: r.name, p: Object.assign({}, r.p) })), members } } };
}

/** Immagini disegnate, al posto di foto vere: [colore, trama] */
async function demoPhotos() {
  const draw = { 1: ['#b9a88f', 60, 'Bagno prima'], 2: ['#8f9aa5', 0, 'Impianto idrico'], 3: ['#c9cdd2', 130, 'Pavimento posato'], 4: ['#a5583c', 34, 'Tetto prima'], 5: ['#e3c25a', 160, 'Isolante'] };
  await idbDel('data').catch(() => {});
  for (const [n, [col, step, txt]] of Object.entries(draw)) {
    const c = document.createElement('canvas'); c.width = 900; c.height = 675; const x = c.getContext('2d');
    x.fillStyle = col; x.fillRect(0, 0, 900, 675); x.strokeStyle = 'rgba(40,40,40,.35)'; x.lineWidth = 4;
    if (step) for (let y = 0, r = 0; y < 675; y += step, r++) for (let k = -step; k < 900; k += step * 1.6) { x.fillStyle = `rgba(255,255,255,${((r * 7 + Math.round(k)) % 5 + 5) % 5 * 0.045})`; const o = r % 2 ? step * 0.8 : 0; x.fillRect(k + o, y, step * 1.6, step); x.strokeRect(k + o, y, step * 1.6, step); }
    else for (const [col2, y] of [['#c0392b', 210], ['#2563a8', 290], ['#c0392b', 370]]) { x.strokeStyle = col2; x.lineWidth = 20; x.lineJoin = 'round'; x.beginPath(); x.moveTo(0, y); x.lineTo(420 + y / 3, y); x.lineTo(420 + y / 3, 675); x.stroke(); }
    x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 595, 900, 80); x.fillStyle = '#fff'; x.font = '600 34px sans-serif'; x.fillText(txt + ' · immagine di esempio', 28, 647);
    await idbSet('att:demo' + n, c.toDataURL('image/jpeg', 0.8)); await idbDel('th:demo' + n);
  }
}
function demoBanner() {
  return DEMO ? `<div class="trialbar"><span><b>Dimostrazione</b> · dati inventati</span><button class="link small" data-a="demoExit">Esci</button></div>` : '';
}
window.addEventListener('DOMContentLoaded', () => { A.demoOpen = demoOpen; });
if (DEMO) window.addEventListener('DOMContentLoaded', () => {
  A.demoExit = () => location.replace(location.pathname);
  demoPhotos().then(() => { if (!document.querySelector('.sheet-wrap, .ask-wrap')) render(); }).catch(() => {});
});
