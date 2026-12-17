/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* ================= Mestieri =================
   Il mestiere scelto (db.settings.trade) decide:
   - il colore dell'app (chiaro e scuro);
   - gli esempi nei campi, i tipi di intervento della bolla, le unità di misura in più,
     gli articoli suggeriti tra i materiali.
   Le funzioni sono le stesse per tutti. */
const TRADE_BASE_TIPI = ['Riparazione', 'Manutenzione', 'Installazione', 'Sostituzione', 'Pronto intervento', 'Sopralluogo'];
const TRADES = [
  { id: 'idraulico', name: 'Idraulico', icon: '🔧', color: '#0b63ce',
    ex: { job: 'Perdita sotto lavello', mat: 'Raccordo a T 1/2"', brand: 'Grohe, Caleffi…', req: 'Perdita d\'acqua sotto il lavello della cucina', done: 'Sostituito sifone e flessibili, verificata la tenuta, pulizia finale', note: 'Impianto datato, consigliata sostituzione della caldaia', qTitle: 'Rifacimento impianto bagno', qLine: 'miscelatore lavabo Grohe', inv: 'Manodopera idraulico', biz: 'Mario Rossi Idraulica' },
    tipi: ['Disostruzione', 'Ricerca perdite'], units: [], items: ['Raccordo a T 1/2"', 'Rubinetto a sfera 3/4"', 'Flessibile inox 30 cm', 'Sifone lavello', 'Miscelatore lavabo', 'Teflon', 'Tubo multistrato 16 mm'] },
  { id: 'elettricista', name: 'Elettricista', icon: '⚡', color: '#a87300',
    ex: { job: 'Salta la corrente in cucina', mat: 'Interruttore magnetotermico 16A', brand: 'BTicino, Vimar, ABB…', req: 'Scatta il salvavita quando si accende il forno', done: 'Individuata dispersione sulla linea cucina, sostituito il differenziale, verificato l\'impianto', note: 'Bagno senza messa a terra: consigliato adeguamento', qTitle: 'Rifacimento impianto elettrico appartamento', qLine: 'punto luce completo di frutto', inv: 'Manodopera elettricista', biz: 'Mario Rossi Impianti Elettrici' },
    tipi: ['Ricerca guasto', 'Adeguamento impianto', 'Verifica impianto'], units: ['punto'], items: ['Interruttore magnetotermico 16A', 'Differenziale 25A 30mA', 'Cavo FS17 2,5 mm²', 'Corrugato 20 mm', 'Presa schuko', 'Scatola 503', 'Lampada LED E27'] },
  { id: 'muratore', name: 'Muratore / Impresa edile', icon: '🧱', color: '#b3401b',
    ex: { job: 'Crepa sul muro esterno', mat: 'Cemento Portland 25 kg', brand: 'Mapei, Kerakoll, Fassa…', req: 'Crepa sul muro esterno e infiltrazioni in cantina', done: 'Demolito l\'intonaco ammalorato, ripristinato con malta strutturale, rasatura e pulizia', note: 'Umidità di risalita: consigliato intervento di deumidificazione', qTitle: 'Ristrutturazione bagno', qLine: 'demolizione pavimento e massetto', inv: 'Opere murarie', biz: 'Mario Rossi Edilizia' },
    tipi: ['Ristrutturazione', 'Demolizione', 'Opere murarie'], units: ['m²', 'm³', 'sacco', 'q'], items: ['Cemento Portland 25 kg', 'Sabbia', 'Malta premiscelata', 'Mattoni forati', 'Rete elettrosaldata', 'Intonaco premiscelato'] },
  { id: 'imbianchino', name: 'Imbianchino / Decoratore', icon: '🎨', color: '#7c3aed',
    ex: { job: 'Tinteggiatura soggiorno', mat: 'Idropittura lavabile bianca 14 l', brand: 'Sikkens, San Marco, Boero…', req: 'Pareti annerite e muffa nell\'angolo della camera', done: 'Trattamento antimuffa, stuccatura delle crepe, due mani di idropittura traspirante', note: 'Muffa da condensa: consigliato arieggiare e pittura termica', qTitle: 'Tinteggiatura appartamento 80 m²', qLine: 'tinteggiatura pareti e soffitti, due mani', inv: 'Opere di tinteggiatura', biz: 'Mario Rossi Decorazioni' },
    tipi: ['Tinteggiatura', 'Trattamento antimuffa', 'Verniciatura', 'Decorazione'], units: ['m²'], items: ['Idropittura lavabile 14 l', 'Fissativo', 'Stucco in polvere', 'Nastro carta', 'Telo di protezione', 'Rullo 23 cm'] },
  { id: 'piastrellista', name: 'Piastrellista / Pavimentista', icon: '🔳', color: '#be185d',
    ex: { job: 'Posa pavimento cucina', mat: 'Gres porcellanato 60x60', brand: 'Marazzi, Mapei, Kerakoll…', req: 'Piastrelle del bagno rotte e sollevate', done: 'Rimosse le piastrelle danneggiate, rifatto il sottofondo, posa e stuccatura', note: 'Lasciate al cliente le piastrelle di scorta', qTitle: 'Posa pavimento in gres 40 m²', qLine: 'posa gres porcellanato 60x60', inv: 'Posa pavimenti e rivestimenti', biz: 'Mario Rossi Pavimenti' },
    tipi: ['Posa', 'Rifacimento', 'Stuccatura', 'Levigatura'], units: ['m²'], items: ['Gres porcellanato 60x60', 'Colla C2TE 25 kg', 'Stucco epossidico', 'Distanziatori 2 mm', 'Profilo angolare', 'Livellanti'] },
  { id: 'cartongessista', name: 'Cartongessista / Controsoffitti', icon: '📐', color: '#52607a',
    ex: { job: 'Controsoffitto corridoio', mat: 'Lastra cartongesso 120x200 sp. 12,5', brand: 'Knauf, Siniat, Gyproc…', req: 'Creare una parete divisoria in camera', done: 'Montata la struttura metallica, posa doppia lastra, stuccatura e rasatura dei giunti', note: 'Predisposti i passaggi per l\'impianto elettrico', qTitle: 'Parete divisoria e controsoffitto', qLine: 'parete in cartongesso doppia lastra', inv: 'Opere in cartongesso', biz: 'Mario Rossi Cartongessi' },
    tipi: ['Parete divisoria', 'Controsoffitto', 'Contropareti', 'Rasatura'], units: ['m²'], items: ['Lastra cartongesso 12,5 mm', 'Guida 75 mm', 'Montante 75 mm', 'Viti autoperforanti', 'Nastro per giunti', 'Lana minerale'] },
  { id: 'termotecnico', name: 'Termotecnico (caldaie e clima)', icon: '🔥', color: '#e2560a',
    ex: { job: 'Caldaia in blocco', mat: 'Valvola a 3 vie', brand: 'Vaillant, Baxi, Daikin…', req: 'La caldaia va in blocco e non scalda l\'acqua', done: 'Pulizia scambiatore, sostituito sensore di temperatura, analisi fumi e prova di funzionamento', note: 'Prossima manutenzione della caldaia entro 12 mesi', qTitle: 'Sostituzione caldaia a condensazione', qLine: 'caldaia a condensazione 24 kW', inv: 'Manodopera termotecnico', biz: 'Mario Rossi Termoidraulica' },
    tipi: ['Manutenzione caldaia', 'Analisi fumi', 'Installazione climatizzatore', 'Ricarica gas'], units: [], items: ['Valvola a 3 vie', 'Vaso di espansione 8 l', 'Termostato ambiente', 'Kit scarico fumi', 'Gas R32', 'Defangatore magnetico'] },
  { id: 'serramentista', name: 'Serramentista / Infissi', icon: '🪟', color: '#0e7490',
    ex: { job: 'Finestra che non chiude', mat: 'Maniglia per finestra anta-ribalta', brand: 'Schüco, Finstral, Maico…', req: 'La portafinestra del soggiorno non chiude bene', done: 'Regolata la ferramenta, sostituite guarnizioni e maniglia, verificata la chiusura', note: 'Vetri singoli: consigliata sostituzione con vetrocamera', qTitle: 'Sostituzione finestre in PVC', qLine: 'finestra in PVC 2 ante 120x140', inv: 'Posa serramenti', biz: 'Mario Rossi Serramenti' },
    tipi: ['Posa serramenti', 'Regolazione', 'Tapparelle', 'Zanzariere'], units: ['m²'], items: ['Maniglia anta-ribalta', 'Guarnizione', 'Cinghia tapparella', 'Silicone neutro', 'Schiuma poliuretanica', 'Zanzariera'] },
  { id: 'fabbro', name: 'Fabbro / Carpenteria metallica', icon: '⚒️', color: '#44474f',
    ex: { job: 'Cancello che si blocca', mat: 'Profilato in ferro 40x40', brand: 'Cisa, Came, Iseo…', req: 'Serratura del portone bloccata', done: 'Aperta la porta senza danni, sostituito il cilindro, consegnate 5 chiavi', note: 'Consigliato cilindro di sicurezza antibumping', qTitle: 'Ringhiera balcone in ferro', qLine: 'ringhiera in ferro zincato verniciato', inv: 'Opere di carpenteria metallica', biz: 'Mario Rossi Fabbro' },
    tipi: ['Apertura porte', 'Saldatura', 'Cancelli', 'Ringhiere e inferriate'], units: ['m'], items: ['Cilindro europeo', 'Profilato 40x40', 'Lamiera zincata', 'Elettrodi', 'Disco da taglio', 'Antiruggine'] },
  { id: 'falegname', name: 'Falegname / Carpenteria in legno', icon: '🪚', color: '#93582b',
    ex: { job: 'Porta interna da sistemare', mat: 'Pannello multistrato 18 mm', brand: 'Blum, Hettich, Salice…', req: 'Le ante dell\'armadio non chiudono', done: 'Sostituite le cerniere, regolate le ante, trattamento del legno', note: 'Porta d\'ingresso da riverniciare', qTitle: 'Armadio su misura in camera', qLine: 'armadio a 4 ante in laminato', inv: 'Opere di falegnameria', biz: 'Mario Rossi Falegnameria' },
    tipi: ['Su misura', 'Restauro', 'Posa porte', 'Parquet'], units: ['m²'], items: ['Pannello multistrato 18 mm', 'Cerniera a scomparsa', 'Guide cassetto', 'Colla vinilica', 'Impregnante', 'Viti per legno'] },
  { id: 'lattoniere', name: 'Lattoniere / Tetti e coperture', icon: '🏠', color: '#a5620c',
    ex: { job: 'Infiltrazione dal tetto', mat: 'Grondaia in rame Ø 125', brand: 'Onduline, Riwega, Tegola Canadese…', req: 'Macchia d\'acqua sul soffitto dopo la pioggia', done: 'Sostituite le tegole rotte, rifatta la scossalina e sigillato il camino', note: 'Grondaie da pulire prima dell\'inverno', qTitle: 'Rifacimento copertura con isolamento', qLine: 'fornitura e posa grondaia in rame', inv: 'Opere di lattoneria', biz: 'Mario Rossi Coperture' },
    tipi: ['Infiltrazioni', 'Grondaie e pluviali', 'Rifacimento tetto', 'Linee vita'], units: ['m²'], items: ['Grondaia Ø 125', 'Pluviale Ø 80', 'Tegole', 'Guaina bituminosa', 'Scossalina', 'Sigillante'] },
  { id: 'isolamenti', name: 'Isolamenti, cappotto e impermeabilizzazioni', icon: '🧤', color: '#4d7c0f',
    ex: { job: 'Cappotto facciata nord', mat: 'Pannello EPS grafite 10 cm', brand: 'Mapei, Index, Röfix…', req: 'Infiltrazioni dal terrazzo nell\'appartamento sotto', done: 'Rimossa la vecchia guaina, posata nuova membrana bituminosa con protezione', note: 'Pendenze del terrazzo insufficienti', qTitle: 'Isolamento a cappotto 120 m²', qLine: 'cappotto EPS 10 cm con rasatura e finitura', inv: 'Opere di isolamento', biz: 'Mario Rossi Isolamenti' },
    tipi: ['Cappotto termico', 'Impermeabilizzazione', 'Isolamento sottotetto'], units: ['m²'], items: ['Pannello EPS grafite 10 cm', 'Collante-rasante', 'Rete in fibra di vetro', 'Tasselli', 'Membrana bituminosa', 'Primer'] },
  { id: 'fotovoltaico', name: 'Impianti fotovoltaici e solari', icon: '☀️', color: '#0f8f80',
    ex: { job: 'Impianto 6 kW villetta', mat: 'Modulo fotovoltaico 430 W', brand: 'Huawei, Fronius, SunPower…', req: 'L\'inverter segnala un errore e non produce', done: 'Riavviato e aggiornato l\'inverter, verificate le stringhe, pulizia dei moduli', note: 'Produzione ridotta: consigliato lavaggio annuale dei moduli', qTitle: 'Impianto fotovoltaico 6 kWp con accumulo', qLine: 'modulo fotovoltaico 430 W', inv: 'Installazione impianto fotovoltaico', biz: 'Mario Rossi Energia' },
    tipi: ['Manutenzione impianto', 'Pulizia moduli', 'Batterie di accumulo'], units: ['kW'], items: ['Modulo fotovoltaico 430 W', 'Inverter ibrido 6 kW', 'Batteria 5 kWh', 'Cavo solare 6 mm²', 'Connettori MC4', 'Staffe per tetto'] },
  { id: 'antennista', name: 'Antennista / Allarmi e videosorveglianza', icon: '📡', color: '#4338ca',
    ex: { job: 'Antenna che non prende', mat: 'Telecamera IP 4 MP', brand: 'Fracarro, Hikvision, Ajax…', req: 'Mancano alcuni canali sulla TV', done: 'Riorientata l\'antenna, sostituito l\'amplificatore, verificato il segnale su tutte le prese', note: 'Allarme senza batteria di riserva', qTitle: 'Videosorveglianza con 4 telecamere', qLine: 'telecamera IP da esterno', inv: 'Manodopera antennista', biz: 'Mario Rossi Impianti' },
    tipi: ['Puntamento antenna', 'Allarme', 'Videosorveglianza', 'Citofonia'], units: [], items: ['Antenna UHF', 'Amplificatore da palo', 'Cavo coassiale', 'Telecamera IP 4 MP', 'Sensore volumetrico', 'Batteria 12V 7Ah'] },
  { id: 'spurghi', name: 'Spurghi e fognature', icon: '🚛', color: '#6d4c41',
    ex: { job: 'Scarico intasato condominio', mat: 'Tubo in PVC Ø 125', brand: 'Redi, Valsir…', req: 'Scarichi lenti e cattivi odori in cantina', done: 'Disostruzione con canal-jet, videoispezione della colonna, pulizia del pozzetto', note: 'Radici nella tubazione: consigliato risanamento', qTitle: 'Svuotamento fossa biologica', qLine: 'spurgo fossa biologica', inv: 'Servizio di spurgo', biz: 'Mario Rossi Spurghi' },
    tipi: ['Disostruzione', 'Videoispezione', 'Svuotamento fosse', 'Pulizia pozzetti'], units: ['m³', 'h'], items: ['Tubo PVC Ø 125', 'Curva PVC Ø 125', 'Chiusino', 'Sifone Firenze', 'Prodotto enzimatico'] },
  { id: 'altro', name: 'Altro mestiere', icon: '🛠️', color: '#5b6472',
    ex: { job: 'Intervento a domicilio', mat: 'Nome dell\'articolo', brand: 'Marca', req: 'Cosa ha chiesto il cliente', done: 'Cosa è stato fatto', note: 'Osservazioni', qTitle: 'Lavori di manutenzione', qLine: 'descrizione della voce', inv: 'Manodopera', biz: 'Mario Rossi' },
    tipi: [], units: ['m²'], items: [] }
];
const TRADE_DEFAULT = TRADES.find(t => t.id === 'altro');
const TR = () => TRADES.find(t => t.id === (db.settings && db.settings.trade)) || TRADE_DEFAULT;
/** Esempio per un campo, già pronto per un attributo HTML */
const ex = k => esc('Es. ' + (TR().ex[k] || TRADE_DEFAULT.ex[k]));
const exRaw = k => TR().ex[k] || TRADE_DEFAULT.ex[k];
/** Unità: quelle di base + quelle del mestiere (+ quella già salvata, se diversa) */
function tradeUnits(base, cur) {
  const u = base.slice();
  TR().units.forEach(x => { if (!u.includes(x)) u.splice(1, 0, x); });
  if (cur && !u.includes(cur)) u.push(cur);
  return u;
}
/** Tipi di intervento della bolla */
function tradeTipi(cur) {
  const t = TRADE_BASE_TIPI.concat(TR().tipi.filter(x => !TRADE_BASE_TIPI.includes(x)), ['Altro']);
  if (cur && !t.includes(cur)) t.splice(t.length - 1, 0, cur);
  return t;
}
const tradeItems = () => TR().items;

/* ---------- Colori ---------- */
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function lum([r, g, b]) { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mixHex = (h, w, p) => { const a = hexRgb(h), b = hexRgb(w); return '#' + a.map((v, i) => Math.round(v * p + b[i] * (1 - p)).toString(16).padStart(2, '0')).join(''); };
/** Testo leggibile sopra il colore (bianco, oppure quasi nero sui colori chiari come il giallo) */
const onColor = h => contrast(hexRgb(h), [255, 255, 255]) >= 3 ? '#ffffff' : '#17140a';
let themeApplied = '';
function applyTheme(force) {
  const t = TR();
  if (!force && themeApplied === t.id) return;
  themeApplied = t.id;
  const light = t.color, dark = mixHex(t.color, '#ffffff', .62);
  const css = `:root{--accent:${light};--accent-soft:${mixHex(light, '#ffffff', .12)};--on-accent:${onColor(light)}}
@media (prefers-color-scheme:dark){:root{--accent:${dark};--accent-soft:${mixHex(dark, '#1a1d23', .2)};--on-accent:${onColor(dark)}}}`;
  let el = document.getElementById('tradeTheme');
  if (!el) { el = document.createElement('style'); el.id = 'tradeTheme'; document.head.appendChild(el); }
  el.textContent = css;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = light;
}
applyTheme(true);

/* ---------- Scelta del mestiere (benvenuto e Riepilogo) ---------- */
const tradeGrid = sel => `<div class="trades">${TRADES.map(t => `<button type="button" class="trade${t.id === sel ? ' on' : ''}" data-trade="${t.id}" style="--tc:${t.color}">
  <span class="ti">${t.icon}</span><span class="tn">${esc(t.name)}</span></button>`).join('')}</div>`;
function setTrade(id) {
  if (!TRADES.some(t => t.id === id)) return;
  db.settings.trade = id; applyTheme(); save();
}
/** Cambio del mestiere dal Riepilogo */
function tradePicker() {
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="Il tuo mestiere">
    <div class="sheet-head"><span></span><strong>Il tuo mestiere</strong><button type="button" class="link bold" data-x>Chiudi</button></div>
    <div class="sheet-body"><p class="small muted" style="margin:0 0 12px">Cambia i colori dell'app e gli esempi nei moduli. I tuoi dati non cambiano.</p>${tradeGrid(db.settings.trade)}</div></div>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  const close = () => { el.remove(); document.body.style.overflow = ''; render(); };
  el.querySelector('[data-x]').onclick = close;
  el.addEventListener('click', e => {
    if (e.target === el) return close();
    const b = e.target.closest('[data-trade]'); if (!b) return;
    setTrade(b.dataset.trade); toast(TR().icon + ' ' + TR().name); close();
  });
}
const tradeCard = () => `<div class="sec">Il tuo mestiere</div>
  <div class="card"><div class="kv"><span>${TR().icon} ${esc(db.settings.trade ? TR().name : 'Non scelto')}</span><button class="link" data-a="tradePick">Cambia</button></div>
  <div class="small muted">Decide i colori dell'app e gli esempi nei moduli.</div></div>`;
Object.assign(A, { tradePick: () => tradePicker() });
