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

## Se qualcosa non va
- *"Questo indirizzo dell'app non è autorizzato"* → manca il passo 2.3 (dominio autorizzato).
- *"Questo tipo di accesso non è attivo"* → manca il passo 2.2.
- *"Il servizio online ha rifiutato i dati"* → le regole del passo 3.5 non sono pubblicate.
- "Accedi con Google" non si apre dall'app sulla schermata Home → usare "Accedi con email".
- Una copia dell'app su un altro sito dà errore di accesso → è giusto: è il passo 7.2 che funziona.
