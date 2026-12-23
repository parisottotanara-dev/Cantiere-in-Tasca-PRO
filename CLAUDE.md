# Cantiere in Tasca PRO: istruzioni per Claude

## Chi e cosa
- Il titolare del progetto **non è un programmatore**: rispondi sempre in **italiano semplice**, senza gergo tecnico. Fai i passaggi tecnici da solo e dagli solo quelli che può fare lui (console, GitHub dal browser).
- App web (PWA) per **imprese edili con più persone**: titolare, amministrazione, responsabili di cantiere, operai.
- È nata come copia di **Cantiere in Tasca v10** (app per artigiani singoli, repo `parisottotanara-dev/Cantiere-in-tasca`, che ha una sua chat a parte: **non toccarla da qui**). Grafica e struttura devono restare identiche a quella.
- Online: https://parisottotanara-dev.github.io/Cantiere-in-Tasca-PRO/ (GitHub Pages dal branch `main`, cartella root, nessun workflow).
- **Dal 20/12 (v19) anche su Firebase Hosting**: https://cantiere-in-tasca-pro.web.app, pubblicato dal workflow `.github/workflows/firebase-hosting.yml` (segreto `FIREBASE_SERVICE_ACCOUNT`, GUIDA-ACCOUNT.md passo 10; senza segreto il workflow salta). Motivo: sull'iPhone dall'icona l'accesso con Google falliva ("missing initial state") perché app (github.io) e pagina di accesso (firebaseapp.com) erano su indirizzi diversi; su web.app `firebase-config.js` usa authDomain = indirizzo dell'app. `sw.js` non tocca `/__/`. Il controllo della pubblicazione con `actions/runs?per_page=1` ora può mostrare anche questo workflow: guarda il nome. Quando web.app funziona: il vecchio indirizzo github.io va fatto rimandare al nuovo (attenzione ai dati solo-sul-telefono, che restano legati al vecchio indirizzo).

## Come lavorare
- **Ogni aggiornamento**: aumenta insieme `version.txt`, `APP_VERSION` in `app.js` e `CACHE` in `sw.js` (`citpro-vN`). Vedi AGGIORNARE.md.
- Commit come `parisottotanara-dev`, con la stessa email dei commit precedenti (`git log -1 --format=%ae`). **Non scrivere l'email in nessun file.** Nessun nome di modello nei commit o nel codice.
- Si lavora e si pubblica direttamente su `main` (niente pull request). Push: `git -c push.negotiate=true push -q origin main`; un avviso "repository moved" o "push negotiation failed" non vuol dire che non sia andato. Controlla con `git ls-remote origin main`.
- Controllo della pubblicazione: `gh api "repos/parisottotanara-dev/Cantiere-in-Tasca-PRO/actions/runs?per_page=1" --jq '.workflow_runs[0] | "\(.head_sha[0:7]) \(.status) \(.conclusion)"'`.
- Dalla sandbox il sito pubblicato **non si apre** (proxy), e nemmeno `apis.google.com`: prova in locale con `python3 -m http.server 8805` e Playwright (già installato).
- **v22, sempre**: `node tests/dati_test.js http://localhost:8805/` → `56 OK, 0 KO` (ore di ognuno, cestino, fatture doppie, avviso backup, cambio del titolare; serve il simulatore).
- Prima di pubblicare: `node tests/pro_test.js http://localhost:8805/` → deve dire `51 OK, 0 KO`; se tocchi `sync.js` anche `tests/impresa_test.js` (29 OK), `tests/uscita_test.js` (9 OK: il titolare mette lavori, esce e rientra; chiesto dal titolare il 19/12 dopo che i lavori erano spariti), `tests/abilitazione_test.js` (25 OK), `tests/conferma_test.js` (16 OK) e `tests/impresa_severo_test.js` (50 OK: tutti i ruoli, senza rete, modifiche insieme, permessi cambiati, sicurezza; servono il simulatore); prima di una versione importante anche `tests/stress_test.js` (2 anni di un'impresa di 27 persone, 76 OK, ~2 minuti; se il simulatore è pieno di prove vecchie diventa lentissimo: riavvialo) (aggiorna/aggiungi prove quando cambi i permessi).
- Nomi delle memorie propri della PRO (stesso dominio delle altre app): `citpro.data.v1`, `citpro.where`, `citpro.me`, IndexedDB `cantiere-pro`, cache `citpro-…`. Non usare mai i nomi `cit.…` dell'app base.

## Com'è fatta
- JS senza framework: `db` globale, `save()`, `render()`, azioni nell'oggetto `A` richiamate con `data-a`/`data-id`, fogli con `openSheet()`, conferme con `askConfirm()`, testo sempre passato da `esc()`.
- `cestino.js` (dopo `app.js`): cestino.
- **`team.js`** (caricato prima di `app.js`): squadra e permessi.
  - Dati in `db.settings.team` = `{ roles: [{id, name, p:{area: livello}}], members: [{id, name, phone, email, role, active, p?: eccezioni}] }`. Il titolare (`role: 'titolare'`) vede e fa tutto.
  - Permessi a livelli in `PERM_AREAS` (vede, lavori, clienti, prezzi, preventivi, bolle, materiali, fatture, conti, manut, dico); ruoli di partenza in `ROLE_DEFAULTS` (tabella nel README).
  - Funzioni: `me()`, `isBoss()`, `lvl(area)`, `can(area, livello)`, `seePrices()`, `seeClient()`, `seeJob(j)`, `myJobs()`.
  - Lavori: `j.boss` (responsabile), `j.crew` (squadra), `j.by` (chi l'ha creato).
  - Fatture fuori dalla pagina Fatture (dalla rata di un lavoro, dalla bolla): pulsanti e domande solo con `can('fatture', 2)` (`rateInvOk`); `invForm` lo ricontrolla (v8: chi aveva "Incassi" creava fatture senza permesso).
  - Ogni tocco passa da `permGuard(azione, id)` (tabella `ACT_PERM`): **ogni nuova azione va aggiunta lì** se non deve essere per tutti.
  - "Vedi l'app come…": il titolare impersona una persona (salvato in localStorage `citpro.me`); banner giallo "Anteprima" con "Torna al titolare".
- I permessi sono applicati in: schede in basso, agenda, elenchi lavori/materiali/bolle/da ordinare, promemoria, pagina del lavoro, moduli (campi nascosti ma conservati), menu "+", riepilogo (per chi non è titolare diventa "Profilo").

## Stato e decisioni prese
- **Fase 1 (fatta)**: tutto sul telefono del titolare, account spento. **Fase 2**: account dell'impresa sul progetto Firebase della PRO (`cantiere-in-tasca-pro`), mai su quello dell'app base.
- Il responsabile di cantiere di base **non vede i preventivi** (contengono prezzi e lui di base i prezzi non li vede); il titolare può attivarli.
- La regola di sicurezza CSP nel `<meta>` di `index.html` (arrivata dalla v10 dell'app base) **bloccava l'accesso con Google**: tolta nella v2, come nell'app base (v11). Quando si riaccende l'account, l'accesso con Google va comunque fatto provare al titolare sul telefono.

## Regole del database per l'impresa (preparate, NON ancora pubblicate)
- **Deciso (14/12/2026): progetto Firebase separato** per la PRO (`cantiere-in-tasca-pro`, da creare dal titolare con GUIDA-ACCOUNT.md). `firestore.rules` contiene solo `companies/{cid}/…`; tutto il resto è chiuso. Non pubblicarle mai nel progetto `cantiere-in-tasca` dell'app base.
- `companies/{cid}` {name, owner}; `members/{uid}` {uid, mid (id in team.members), name, email, role, lv (permessi già calcolati ruolo+eccezioni), active, code}, scritti solo dal titolare.
- **Inviti con codice** (deciso dal titolare: link da mandare su WhatsApp): `invites/{code}` {mid, name, role, lv, exp}, codice casuale di 20-64 lettere/numeri, uno per persona, monouso, scade dopo 24 ore (le regole rifiutano exp oltre 25 ore). Chi ha il link entra con un invio unico (batch): crea `members/{suo uid}` copiando l'invito identico (+ `code`) e cancella l'invito. Nessuno può elencare i codici tranne il titolare.
- Schede: una raccolta per tipo `companies/{cid}/<tipo>/{id}` con {j, ts, del, crew, by}. `crew` = mid di responsabile/squadra/autore (o `'*'` = tutti); chi vede "solo i suoi lavori" scarica con `where('crew','array-contains-any',[mioMid,'*'])`.
- Prezzi e clienti in schede separate: `jobs_c` (cliente), `jobs_p` (importo, pagato, rate), `materials_p` (prezzo), `bolle_p` (importo).
- Prova: `tests/regole_test.js` con l'emulatore Firestore (istruzioni in testa al file) → 139 OK, 0 KO. L'emulatore non accetta `? :` nelle regole: usare `&&`/`||`.

## Account dell'impresa nell'app (`sync.js`, provato col simulatore)
- `sync.js` è SOLO per l'impresa (niente più `users/…`). Dopo l'accesso (Google o email): se c'è un invito lo accetta, altrimenti cerca l'impresa con `collectionGroup('members')`, altrimenti chiede "Crea l'impresa (sono il titolare)" o "Entra con l'invito" (incolla link/codice).
- Link d'invito: `…/#invito=<cid>.<codice>`; all'apertura si salva in localStorage `citpro.invite` e si toglie dall'indirizzo; il benvenuto mostra "Ti hanno invitato". Il titolare lo crea dalla pagina della persona ("Invita su WhatsApp" apre `wa.me/<telefono>?text=…`, oppure "Copia l'invito").
- Divisione delle schede: `CO_SPLIT` (jobs: c=client,phone; p=amount,paid,paidDate,payMethod,rate · materials: p=unitCost · bolle: p=amount,pay,showAmount). `crew` da `coCrew()`. Impronte su JSON con campi ordinati + crew. Se la stessa parte cambia su due telefoni si uniscono campo per campo (`syMerge3` con la "base" salvata in IndexedDB `cob:<cid>:<percorso>`).
- Le risposte di Firebase "dalla memoria" (`metadata.fromCache`, per esempio senza rete) si ignorano: senza questo un operaio che apriva l'app senza campo veniva buttato fuori e perdeva i dati (corretto nella v6). `syOnUser` aspetta di aver letto lo stato del telefono (`syStReady`).
- Arrivi (v7): titolare e amministrazione ("vede tutto") ascoltano solo le schede con `ts` maggiore dell'ultimo visto (`st.since`), elenco intero una volta a settimana (`st.full`); chi vede solo i suoi lavori scarica sempre il suo elenco (così se viene tolto da un lavoro sparisce subito). Gli elenchi si aprono uno alla volta. Prima ogni apertura rileggeva tutto: con 2 anni di dati ~10.000 letture a testa, oltre la quota gratuita (50.000/giorno).
- Invii (v7): schede nuove a gruppi di 100 (`coWriteBatch`); modifiche a schede già online con una transazione (`coWriteTx`) che legge la versione online e, se un altro l'ha appena cambiata, unisce campo per campo con `syMerge3` (prima due persone che salvavano nello stesso momento si cancellavano le modifiche).
- **Imprese abilitate (v9)**: `abilitate/{cid}` {nome, attiva?} scritte SOLO dal proprietario dell'app dalla console (regole: get per chi ha un accesso, niente list/write). L'id è il codice di attivazione e diventa l'id dell'impresa (`coCreate(u, name, code)`, campo `.ask [data-k]`). `enabled(cid)` è dentro `active()` e nella creazione di impresa, persone e inviti; `members/{uid}` resta leggibile (così una sospensione non cancella i dati dai telefoni). Sospesa → `attiva: false`, l'app mostra `CO_ERR['co/off']`. **v12**: il proprietario dell'app (`proprietari/{uid}`, creato da lui una volta dalla console) crea/sospende i codici dall'app (`admOpen`, card in `syncCard` se `SY.appOwner`); il link `#attiva=<codice>` lo scrive da solo in "Crea l'impresa" (localStorage `citpro.attiva`). Nelle prove col simulatore il codice si crea via REST con `Authorization: Bearer owner` (`abilita()`); prova dedicata `tests/abilitazione_test.js` (23 OK). v13: il proprietario senza impresa non deve scrivere il codice (se lo crea `coCreate`) e ha "Imprese clienti e codici" anche nella finestra di benvenuto.
- **Conferma dell'email (v10)**: chi crea un account con email e password riceve l'email di conferma (`sendEmailVerification`, in italiano); finché non tocca il link vede solo il foglio `.sy-verify` ("Ho confermato", "Mandami di nuovo l'email", "Esci") e non entra nell'impresa. I telefoni già collegati prima della v10 non vengono bloccati. Solo lato app: le regole del database non lo controllano. Nelle prove `tests/conferma_email.js` conferma l'email nel simulatore; prova dedicata `tests/conferma_test.js` (16 OK, anche "Password dimenticata?" sotto il campo password, v11).
- **Ore di ognuno (v22)**: `j.hrs = {idPersona: minuti}` (cantiere: `j.days[data].hrs`), cronometri in `j.timers`. `j.minutes`, `days[].min`, `j.timerStart` = ore di prima della v22, "senza nome", sempre comprese nel totale. Leggere con `jobMinutes`/`dayMin`/`myMin`, scrivere con `setMyMin`/`addMyMin`; mai scrivere `j.minutes` a mano (due telefoni si coprono). Ore degli altri: solo chi ha lavori 2 (`hrsFix`).
- **Cestino (v22, `cestino.js`)**: ogni eliminazione passa da `withTrash(() => …)`, altrimenti non si recupera. Online il segnaposto `del` conserva il contenuto in `j` (+ `_del` {at, by, grp, links}) per 30 giorni; lo svuota il telefono del titolare (`coTrashPurge`). Solo il titolare lo apre. Le singole foto tolte e le persone della squadra NON passano dal cestino.
- **Fatture emesse (v22)**: le cambia solo il titolare (regole + `coFrozen`/`invFrozen`). Le regole cercano `"status":"emessa"` nel testo della scheda: non rinominare il campo.
- **Cambio del titolare (v22)**: solo il proprietario dell'app, da "Imprese clienti e codici" → "Cambia titolare": `passaggi/{codice}`, link `#titolare=<codice>`, 48 ore, una volta; resta scritto chi e quando. Il vecchio titolare perde l'accesso (`coOwnerGone`).
- **Rientro (v16)**: il telefono ricorda l'ultima impresa dell'account (localStorage `citpro.lastco` {uid, cid}); `coFindLast` la ritrova leggendo `members/{uid}` prima della ricerca generale (prima, se la ricerca falliva, l'app proponeva "Crea l'impresa" e il titolare ne creava una nuova vuota: "lavori spariti"). Impresa sospesa: `SY.off` → avviso rosso `offBanner()` in cima a ogni pagina.
- Serve l'indice `members.uid` con ambito "Gruppo di raccolte" (GUIDA-ACCOUNT.md passo 9). Dalla v17, se manca, `coFind` lancia `co/noindex` e l'app avvisa invece di proporre "Crea l'impresa" (il 19/12 la ricerca falliva in produzione e nascevano imprese vuote).
- Permessi lato app in `coCanRead`/`coCanWrite` (copia delle regole): se cambi le regole cambia anche lì. Il titolare tiene aggiornati `members/{uid}` (nome, ruolo, lv, attivo) con `coSyncMembers()`; persona tolta o non attiva → sul suo telefono i dati vengono cancellati.
- Con l'account `me()` è la persona collegata (`coMid()`): "Vedi l'app come…" resta solo al titolare.
- Prova: avvia il simulatore (`firebase emulators:start --only auth,firestore --project demo-pro`, porte auth 9099 e firestore 8085, con `firestore.rules`), poi `node tests/impresa_test.js http://localhost:8805/` → 29 OK, 0 KO. In locale il simulatore si accende con localStorage `citpro.emu=1` (vedi fondo di `firebase-config.js`, vale solo su localhost). Il proxy blocca `wa.me` e `apis.google.com`: la prova finge wa.me e usa l'accesso con email.
- 16/12/2026: il titolare ha creato il progetto Firebase `cantiere-in-tasca-pro` (accesso Google + email, dominio github.io autorizzato, database eur3, regole pubblicate) e la configurazione è in `FB_CONFIG`. Restano da fare i passi di sicurezza 7 di GUIDA-ACCOUNT.md.

## Prossimi passi (da concordare col titolare)
1. **Account aziendale**: app, regole e progetto Firebase pronti; manca la prova vera su due telefoni (titolare = amico idraulico, operaio = il titolare del progetto).
2. Ore per persona (foglio presenze), approvate dal responsabile.
3. Registro "chi ha fatto cosa".
- Posizione degli operai: niente GPS automatico (Statuto dei lavoratori, art. 4); al massimo "sono arrivato" premuto da loro.

## In pausa (non riprendere se non lo chiede il titolare)
- Pagamenti, privacy e condizioni d'uso (venditore: il titolare come persona, senza P.IVA per ora; prezzo e durata non decisi).
- Spazio per le foto (piano Blaze di Firebase).
- Verifica del marchio.
