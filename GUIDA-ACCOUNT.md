# Attivare "Account e sincronizzazione"

> **PRO:** l'account è ancora spento (vedi README). La PRO usa un **progetto Firebase tutto suo**, separato da quello dell'app per artigiani (deciso il 14/12/2026): così i dati delle imprese e quelli degli artigiani non si mescolano mai, e un errore da una parte non blocca l'altra. Si può usare lo stesso account Google.

Serve una volta sola, circa 10 minuti, **dal computer**, con **l'account Google di chi gestisce l'app**
(meglio un account dedicato all'attività: lì staranno i dati di tutti gli utenti). È gratis: non serve inserire carte di credito.
Se a un certo punto la console propone un piano a pagamento ("Blaze") o una prova gratuita, **non accettare**: il piano gratuito ("Spark") basta.

## 1. Creare il progetto
1. Apri **console.firebase.google.com** ed entra con l'account Google del titolare.
2. Tocca **Crea un progetto** (o "Inizia con un progetto Firebase").
3. Nome: `cantiere-in-tasca-pro` → Continua. (**Non** usare il progetto `cantiere-in-tasca`, che è quello dell'app per artigiani.)
4. Gemini e **Google Analytics: disattivali** (non servono) → **Crea progetto** → Continua.

## 2. Accesso con email e con Google
1. Nel menu a sinistra: **Crea (Build) → Authentication → Inizia**.
2. Scheda **Metodo di accesso**:
   - **Email/password** → attiva **solo il primo interruttore** (non "Link via email") → Salva.
   - **Aggiungi un nuovo provider → Google** → Attiva → scegli l'email di assistenza (la sua) → Salva.
3. Scheda **Impostazioni → Domini autorizzati → Aggiungi dominio** e scrivi:
   `parisottotanara-dev.github.io` → Aggiungi.

## 3. Il database
1. Menu a sinistra: **Crea (Build) → Firestore Database → Crea database**.
2. Se chiede l'edizione, lascia **Standard**.
3. Posizione: **eur3 (Europe)**. Attenzione: non si può cambiare dopo.
4. Scegli **Avvia in modalità di produzione** → Crea.
5. Apri la scheda **Regole**, cancella tutto e incolla **tutto il contenuto del file `firestore.rules`**
   (su GitHub: apri il file, tasto "Copia" in alto a destra), poi **Pubblica**.
Vuol dire: ogni impresa vede solo i suoi dati; dentro l'impresa ognuno legge e scrive solo quello che il titolare gli permette (per esempio l'operaio non può leggere prezzi e clienti, nemmeno "smontando" l'app); e si possono salvare solo le schede dell'app, così nessuno può usare il database per altro.

## 4. Collegare l'app
1. In alto a sinistra, ingranaggio ⚙️ → **Impostazioni progetto**.
2. In fondo, **Le tue app** → tocca l'icona **`</>`** (Web).
3. Nome: `Cantiere in Tasca` → **non** spuntare Firebase Hosting → **Registra app**.
4. Compare un riquadro con `const firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ..., ... }`.
   **Copia quel riquadro e mandalo** (non è segreto: dice solo all'app quale progetto usare).
   Va inserito nel file `firebase-config.js` al posto di `null`:
   ```js
   window.FB_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };
   ```
   Poi si aumenta il numero di versione (vedi AGGIORNARE.md) e l'app si aggiorna da sola sui telefoni.

## 5. Primo accesso
1. Al primo avvio dell'app: scegli il mestiere → **Continua con Google** (oppure "Continua con email" → "Crea un nuovo account").
2. Sugli altri dispositivi: stesso account → **Entra**. I dati arrivano da soli.

## 6. Nuovi utenti
Essendo un prodotto per tanti artigiani, la creazione di nuovi account **deve restare attiva**
(Authentication → Impostazioni → Azioni utente → "Attiva creazione (registrazione)" spuntato).
Le regole del passo 3 fanno sì che ognuno veda solo i propri dati.

## 7. Sicurezza (una volta sola, poi basta)
Il codice di un'app web si può sempre scaricare: la protezione vera sta qui, nei servizi.
1. **Regole del database**: se le avevi già pubblicate prima di dicembre 2026, ripubblica quelle del passo 3.5 (sono più severe).
2. **Chiave limitata al tuo sito** (così una copia dell'app messa su un altro sito non può usare il tuo database):
   console.cloud.google.com → in alto scegli il progetto `cantiere-in-tasca-pro` → **API e servizi → Credenziali** →
   apri **Browser key (auto created by Firebase)** → **Restrizioni dell'applicazione: Siti web** → aggiungi
   `https://parisottotanara-dev.github.io/*` e `https://cantiere-in-tasca-pro.firebaseapp.com/*` → **Salva**.
   (Se un giorno l'app avrà un dominio suo, va aggiunto anche quello.)
3. **Domini autorizzati** (Authentication → Impostazioni → Domini autorizzati): lascia solo
   `parisottotanara-dev.github.io` e `cantiere-in-tasca-pro.firebaseapp.com`; **togli `localhost`** se c'è.
4. **Password** (Authentication → Impostazioni → Criteri per le password): lunghezza minima **8**, richiedi
   **lettere e numeri** → Salva. Nella stessa pagina lascia attiva la **Protezione dall'enumerazione delle email**.
5. **Verifica in due passaggi** sull'account Google del titolare (myaccount.google.com → Sicurezza) e
   sull'account GitHub (github.com → Settings → Password and authentication → Two-factor authentication).
   Chi entra in uno di questi due account può cambiare l'app o vedere i dati: sono le vere chiavi di casa.
6. Se un giorno passi al piano a pagamento (Blaze): **Fatturazione → Budget e avvisi** → avviso a 5 €.

## 8. Imprese abilitate (codice di attivazione)
Dalla versione 9 un'impresa si può aprire solo con un **codice di attivazione** che dai tu. Chi copia l'app
o la usa senza il tuo permesso non può creare un'impresa sul tuo database, e puoi **sospendere** un'impresa
(per esempio se non paga) senza cancellarle i dati. Tutto si fa da **console.firebase.google.com** → progetto
`cantiere-in-tasca-pro` → **Firestore Database → Dati**.

**Il modo comodo: i codici dall'app (versione 12)**
Una volta sola, dal computer:
1. **Authentication → Utenti**: trova la riga con l'email con cui entri nell'app e copia il suo **UID utente**.
2. **Firestore Database → Dati → + Avvia raccolta** → ID raccolta `proprietari` → Avanti → ID documento: incolla
   l'UID → campo `nome` (string) = il tuo nome → Salva.
3. **Regole**: incolla il nuovo `firestore.rules` → **Pubblica**.
Da quel momento nell'app (Riepilogo o Profilo → **Imprese clienti e codici**) crei un codice per ogni cliente,
glielo mandi su WhatsApp con un link che lo scrive già da solo, e puoi sospendere o riattivare un'impresa.
Quello che segue (codici dalla console) resta valido come riserva.

**La prima volta (prima di pubblicare le regole nuove!)**
1. Apri la raccolta **companies**: a sinistra c'è un codice lungo per ogni impresa già aperta (per esempio quella
   dell'amico idraulico). Copialo (tieni premuto o seleziona e copia).
2. Torna alla radice e tocca **+ Avvia raccolta** → ID raccolta: `abilitate` → Avanti.
3. ID documento: **incolla quel codice**. Campo: `nome`, tipo *string*, valore: il nome dell'impresa → **Salva**.
   (Ripeti dal punto 3 con "+ Aggiungi documento" se le imprese già aperte sono più di una.)
4. **Regole** → cancella tutto, incolla il contenuto del file `firestore.rules` → **Pubblica**.
   Se dimentichi i punti 1-3, l'impresa già aperta si ferma finché non la abiliti (i dati non si perdono).

**Nuova impresa**
1. Raccolta `abilitate` → **+ Aggiungi documento** → tocca **ID automatico** (crea un codice lungo a caso).
2. Campo `nome` (string) = nome dell'impresa → **Salva**.
3. Copia l'ID del documento e mandalo al titolare dell'impresa con l'indirizzo dell'app: al primo accesso, in
   "Crea l'impresa", scrive il nome e il **codice di attivazione**. Il codice vale per una sola impresa.

**Sospendere / riattivare**
- Apri il documento dell'impresa in `abilitate` → **+ Aggiungi campo** → `attiva`, tipo *boolean*, `false` → Salva.
  L'app di tutta la squadra mostra "Questa impresa non è abilitata"; i dati restano su telefoni e database.
- Per riattivarla metti `attiva` a `true` (o cancella il campo). Cancellare il documento = impresa sospesa.

L'app funziona sempre anche **senza account** (dati solo sul telefono): il codice serve per l'account dell'impresa.

**Cambiare il titolare di un'impresa (versione 22)**
Serve se un titolare perde il suo account o cede l'impresa. Puoi farlo solo tu, dall'app: **Imprese clienti e codici** →
sull'impresa **Cambia titolare**. Prima telefona al titolare che conosci e accertati che la richiesta sia vera: chi apre
il link vede tutti i dati. Il link vale una volta sola, per 48 ore; dopo, nella stessa pagina leggi quando è stato usato e
con quale email. Funziona solo dopo aver ripubblicato le regole (`firestore.rules`) della versione 22.

## 9. Indice per ritrovare l'impresa (obbligatorio)
Serve perché, entrando da un telefono nuovo, l'app trovi l'impresa di cui fai parte. Senza, l'app avvisa
"Non riesco a cercare la tua impresa".
**Firestore Database → Indici → scheda "Campo singolo"** (o "Esenzioni") → **Aggiungi esenzione**:
- ID raccolta: `members` (tutto minuscolo) · Percorso campo: `uid` (tutto minuscolo)
- Ambito: **Gruppo di raccolte** · spunta **Crescente** → **Salva**. Diventa pronto in qualche minuto.

## 10. App su Firebase Hosting (accesso con Google dall'icona dell'iPhone)
Sull'iPhone, dall'icona sulla schermata Home, l'accesso con Google funziona solo se l'app e la pagina di accesso
stanno sullo stesso indirizzo. Per questo l'app viene pubblicata anche su **https://cantiere-in-tasca-pro.web.app**
(gratis), in automatico a ogni aggiornamento. Da fare **una volta sola, dal computer**:
1. **console.firebase.google.com** → progetto → menu a sinistra **Hosting** → **Inizia** → tocca Avanti fino alla fine
   (i comandi che mostra NON servono) → **Continua alla console**.
2. **console.cloud.google.com/iam-admin/serviceaccounts?project=cantiere-in-tasca-pro** → **+ Crea account di servizio**
   → nome `pubblica-app` → **Crea e continua** → Ruolo: **Amministratore Firebase Hosting** → **Continua** → **Fine**.
   Poi tocca l'account appena creato → scheda **Chiavi** → **Aggiungi chiave → Crea nuova chiave → JSON → Crea**:
   si scarica un file. **È una chiave segreta: non mandarla a nessuno, nemmeno in chat.**
3. **github.com/parisottotanara-dev/Cantiere-in-Tasca-PRO/settings/secrets/actions/new** → Name: `FIREBASE_SERVICE_ACCOUNT`
   → Secret: apri il file scaricato con Blocco note (o TextEdit), copia **tutto** e incollalo → **Add secret**.
   Poi cancella il file dal computer.
4. **console.cloud.google.com/apis/credentials?project=cantiere-in-tasca-pro** → sotto "ID client OAuth 2.0" apri
   **Web client (auto created by Google Service)** → in **Origini JavaScript autorizzate** aggiungi
   `https://cantiere-in-tasca-pro.web.app` → in **URI di reindirizzamento autorizzati** aggiungi
   `https://cantiere-in-tasca-pro.web.app/__/auth/handler` → **Salva**.
5. Nella stessa pagina apri **Browser key (auto created by Firebase)** → Siti web → aggiungi
   `https://cantiere-in-tasca-pro.web.app/*` → **Salva**.

## Se qualcosa non va
- *"Questo indirizzo dell'app non è autorizzato"* → manca il passo 2.3 (dominio autorizzato).
- *"Questo tipo di accesso non è attivo"* → manca il passo 2.2.
- *"Il servizio online ha rifiutato i dati"* → le regole del passo 3.5 non sono pubblicate.
- *"Questa impresa non è abilitata"* / *"Il codice di attivazione non è giusto"* → passo 8.
- "Accedi con Google" non si apre dall'app sulla schermata Home → usare "Accedi con email".
- Una copia dell'app su un altro sito dà errore di accesso → è giusto: è il passo 7.2 che funziona.
