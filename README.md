# Cantiere in Tasca PRO

Versione di Cantiere in Tasca per **imprese con più persone**: titolare, amministrazione, responsabili di cantiere e operai. Stessa grafica e stessa struttura dell'app per artigiani singoli (agenda, lavori, preventivi, bolle firmate, fatture elettroniche, materiali, contabilità, riepiloghi), più **squadra e permessi**.
Web app (PWA): si apre dal link e si aggiunge alla schermata Home (Safari → Condividi → "Aggiungi alla schermata Home").

## Squadra e permessi (file `team.js`)
- **Titolare**: vede e fa tutto, ed è l'unico che gestisce persone, ruoli e permessi, dati dell'impresa, backup e "Cancella tutto". Account → **Permessi**.
- **Ruoli di partenza** (modificabili, e se ne possono creare di nuovi, es. Magazziniere):

| Permesso | Amministrazione | Resp. di cantiere | Operaio |
|---|---|---|---|
| Quali lavori vede | tutti | solo i suoi | solo i suoi |
| Lavori e cantieri | solo guardare | crea, modifica, organizza | segna ore, foto, attività, materiali |
| Dati dei clienti | sì | sì | solo indirizzo del cantiere |
| Prezzi, costi e guadagni | sì | no | no |
| Preventivi (con i prezzi) | crea e invia | no | no |
| Bolle di lavoro | solo guardare | tutto | no |
| Materiali | ordina e registra | ordina e registra | chiede (lista da ordinare) |
| Fatture | crea, invia, registra | no | no |
| Incassi, spese e riepilogo | segna incassi e spese | no | no |
| Manutenzioni periodiche | gestisce | solo guardare | no |
| Dichiarazioni di conformità | solo guardare | compila | no |

- **Eccezioni**: per la singola persona il titolare può cambiare qualche permesso rispetto al suo ruolo ("Come il ruolo" = segue il ruolo).
- **Lavori "suoi"**: ogni lavoro ha un responsabile (`boss`), una squadra (`crew`) e chi l'ha creato (`by`). Chi vede "solo i suoi lavori" vede questi (in agenda, elenco lavori, materiali, bolle, lista da ordinare, promemoria).
- **Persona disattivata**: non può più usare l'app, ma tutto quello che ha fatto resta.
- Ogni pulsante passa da `permGuard()` (in `team.js`, tabella `ACT_PERM`): anche forzando, un'azione non permessa viene bloccata.

### Fase 1 (adesso)
Tutto sta sul dispositivo del titolare, **senza account** (così i dati della PRO non si mescolano con quelli dell'app per artigiani, che usa lo stesso servizio Firebase). Con **"Vedi l'app come…"** (dentro ogni persona) il titolare vede l'app esattamente come la vedrà quella persona.

### Fase 2 (da fare)
Account aziendale: dati dell'impresa condivisi in `companies/{id}/…`, inviti via email, ognuno entra dal suo telefono con il suo accesso, e le **regole del database** fanno rispettare i permessi anche dal server (per esempio i prezzi tenuti in documenti a parte che l'operaio non può leggere). Poi: ore per persona (foglio presenze), approvazione delle ore da parte del responsabile, registro "chi ha fatto cosa".

## Primo avvio
1. **Che lavoro fai?** Si sceglie il mestiere: l'app prende i suoi colori, gli esempi nei moduli, i tipi di intervento della bolla, le unità di misura e gli articoli suggeriti. Si cambia da Account → "Mestiere".
2. **Inizia**: nella fase 1 non c'è account (vedi sopra).

## Foto dei lavori
Nella pagina del lavoro e della bolla: **+ Prima**, **+ Durante**, **+ Dopo** (fotocamera o galleria, anche più foto insieme). Ogni foto ha una nota facoltativa e l'opzione "Nel PDF" (di base sì per Prima e Dopo). Le foto con "Nel PDF" finiscono in fondo al PDF della bolla ("Documentazione fotografica") e quindi anche nel pacchetto ZIP della fattura. Lavoro e bolla collegati condividono le stesse foto. Le foto sono comprese nel backup e nella sincronizzazione (per ora nello spazio gratuito di Firestore, a pezzi come gli allegati delle fatture).

## Cantieri di più giorni e pagamenti a rate
- Nel lavoro: **"Lavoro di più giorni (cantiere)"** con inizio e fine prevista. In agenda compare da lunedì a venerdì; nella pagina del lavoro ogni giornata ha ore e nota, si possono togliere giorni (pioggia, fermo) o aggiungerne (un sabato). Il cronometro segna le ore sulla giornata di oggi.
- Più bolle sullo stesso cantiere (una per SAL o per la fine): ogni bolla riassume le giornate del suo periodo, con le ore.
- **Pagamenti a rate**: acconto e saldo (più eventuali SAL), in % dell'importo o in euro, con data prevista. Il saldo è quello che resta. Le rate da incassare compaiono in Agenda il giorno previsto e in Contabilità.
- Quando una rata è incassata l'app propone la fattura: **fattura d'acconto (TD02)** per acconto e SAL, **fattura di saldo (TD01)** per la parte che resta, con il riferimento alle fatture d'acconto (DatiFattureCollegate).
- Il totale di ogni fattura è uguale al centesimo all'importo della rata: quando lo scorporo dell'IVA non torna (succede con circa una cifra su dieci) l'app aggiunge l'**arrotondamento** di 1 centesimo (campo Arrotondamento della FatturaPA, riga "Arrotondamento" nel PDF). Se poi si cambiano le righe, l'arrotondamento sparisce da solo.

## Manutenzioni periodiche
- Quando completi un lavoro l'app chiede se è **da ripetere** (6 mesi, 1 anno, 2 anni, altro): nasce una manutenzione con cliente, cosa fare, impianto e matricola. Si aggiungono anche a mano (Lavori → Manutenzioni periodiche → +).
- In Agenda l'avviso **"Manutenzioni da fissare"** arriva 30 giorni prima (15 o 60 da Account → Mestiere).
- Dalla manutenzione: Chiama, WhatsApp con il messaggio già scritto (se nel campo ci sono due numeri, es. "333 1234567 / 02 7654321", usa il cellulare; i numeri esteri con + o 00 restano esteri), **Fissa appuntamento** (crea il lavoro), Rimanda di 1 mese, Non la vuole più / Riattiva. Quando il lavoro fissato è completato la scadenza passa al giro successivo; sotto c'è lo storico degli interventi.

## Dichiarazione di conformità (D.M. 37/2008)
- Per chi fa impianti (idraulico, elettricista, termotecnico, antennista, fotovoltaico, fabbro, lattoniere, isolamenti, altro); per gli altri mestieri si accende da Account → "Mestiere".
- **Dati dell'impresa una volta sola** (Account → Mestiere): registro imprese e/o albo artigiani, responsabile tecnico, lettere abilitate (art. 1, a–g), settore, **timbro** (foto) e **visura camerale** o certificato dei requisiti (PDF o foto).
- Si crea dalla pagina della **bolla** o del **lavoro** ("📋 Dichiarazione di conformità": committente, indirizzo, descrizione e materiali già compilati), oppure da Lavori → Dichiarazioni → +.
- Nella dichiarazione: tipo di impianto (lettere), nuovo/trasformazione/ampliamento/manutenzione straordinaria/altro, tipo di gas o potenza impegnabile, norma tecnica, luogo, proprietario, uso dell'edificio, progetto (schema del responsabile tecnico o progetto di un professionista con file allegato), **relazione dei materiali** (marca e modello, conformità), **schema disegnato col dito** (con scritte) o in foto, firme del responsabile tecnico e del dichiarante (anche le firme predefinite).
- **Controlli** come per le fatture: non si emette se manca qualcosa. All'emissione prende il numero (1/2026, 2/2026…) e si blocca; i dati dell'impresa vengono "fotografati". Per correggerla: "Correggi con una nuova dichiarazione", che riporta "Sostituisce la dichiarazione n. …".
- **Un solo PDF** sul modello dell'Allegato I: dichiarazione, legenda, relazione dei materiali, schemi, progetto e visura (i PDF allegati vengono uniti in fondo).
- I PDF allegati vengono controllati al caricamento: un PDF rovinato o protetto da password viene rifiutato subito (non si potrebbe unire), con il consiglio di caricarne una foto. Se nei testi ci sono caratteri che il PDF non sa stampare (ideogrammi, emoji) compare un avviso; i simboli tecnici (≥ ≤ ⌀ Ω…) vengono scritti in lettere.
- Se due telefoni senza rete emettono dichiarazioni con lo stesso numero, la pagina avvisa "Numero doppio" e si corregge una delle due con una nuova dichiarazione.
- Promemoria per il **deposito in Comune** entro 30 giorni (art. 11), quando serve: elenco "Da depositare" e avviso in Agenda.
- Avviso nell'app: la responsabilità resta dell'impresa; consigliato far controllare un esempio da CNA/Confartigianato.

## Schermata iniziale
L'app si apre su **Inizio**: 6 blocchi (Agenda, Lavori, Preventivi, Bolle, Contabilità, Materiali), ognuno con scritto quanto c'è da fare. Ognuno vede solo i blocchi permessi dal suo ruolo. Sotto c'è il Riepilogo (per chi vede i conti), in alto a destra l'Account; in basso il pulsante "Inizio" riporta ai blocchi.

## File principali
- `home.js` — schermata iniziale con i 6 blocchi.
- `trades.js` — i 16 mestieri (colori, esempi, tipi di intervento, unità, articoli).
- `welcome.js` — benvenuto, prova gratuita, blocco a prova finita.
- `photos.js` — foto prima/durante/dopo di lavori e bolle.
- `manut.js` — manutenzioni periodiche.
- `dico.js` — dichiarazione di conformità (modulo, schema col dito, PDF Allegato I).
- `cantieri.js` — giornate dei cantieri, pagamenti a rate, fatture d'acconto e di saldo.
- `sync.js` + `firebase-config.js` — account e sincronizzazione (vedi GUIDA-ACCOUNT.md). Se la stessa scheda viene cambiata su due dispositivi (uno senza rete), le modifiche vengono unite campo per campo (es. le foto aggiunte su uno e le note scritte sull'altro restano tutte e due); una dichiarazione emessa o una fattura con il numero vince sempre su una bozza.
- `app.js`, `preventivi.js`, `bolle.js`, `fatture.js`, `promemoria.js`, `dacomprare.js` — le funzioni dell'app.

## Librerie
- [jsPDF](https://github.com/parallax/jsPDF) 4.2.1 (licenza MIT, in `vendor/`) per i PDF.
- [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 (licenza MIT, in `vendor/`) per unire al PDF della dichiarazione la visura e il progetto in PDF.
- [Firebase JS SDK](https://github.com/firebase/firebase-js-sdk) 11.10.0 (licenza Apache 2.0, in `vendor/`) per account e sincronizzazione.

## Sicurezza
- **Imprese abilitate** (v9): l'account dell'impresa si apre solo con un codice di attivazione dato dal proprietario dell'app (raccolta `abilitate` nel database, vedi GUIDA-ACCOUNT.md passo 8); un'impresa si può sospendere.
- **Copyright**: vedi `LICENSE` (tutti i diritti riservati). Il codice di un'app web si può sempre scaricare dal browser; la protezione vera è nei servizi (vedi GUIDA-ACCOUNT.md, passo 7).
- **Dati**: ognuno vede solo i propri (regole in `firestore.rules`, che accettano solo le schede dell'app). Uscendo dall'account i dati vengono tolti dal dispositivo.
- **Nella pagina**: tutto il testo scritto dagli utenti passa da `esc()`, quindi un testo con dentro del codice non viene mai eseguito; l'app non si apre dentro pagine di altri siti; i moduli non inviano nulla. La regola CSP nel `<meta>` di `index.html` è stata tolta (v2) perché bloccava l'accesso con Google, come nell'app base (v11).
- **Backup**: un file di backup modificato per infilare codice viene rifiutato; gli allegati che sono pagine web vengono lasciati fuori. Lo stesso controllo vale per i dati che arrivano dalla sincronizzazione.
- **Password**: per i nuovi account almeno 8 caratteri con lettere e numeri.

