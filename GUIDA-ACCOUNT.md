# Attivare "Account e sincronizzazione"

> **PRO, fase 1:** l'account è spento (vedi README). Questa guida servirà per la fase 2, quando ci sarà l'account aziendale (con regole del database nuove, per le imprese).

Serve una volta sola, circa 10 minuti, **dal computer**, con **l'account Google di chi gestisce l'app**
(meglio un account dedicato all'attività: lì staranno i dati di tutti gli utenti). È gratis: non serve inserire carte di credito.
Se a un certo punto la console propone un piano a pagamento ("Blaze") o una prova gratuita, **non accettare**: il piano gratuito ("Spark") basta.

## 1. Creare il progetto
1. Apri **console.firebase.google.com** ed entra con l'account Google del titolare.
2. Tocca **Crea un progetto** (o "Inizia con un progetto Firebase").
3. Nome: `cantiere-in-tasca` → Continua.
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
5. Apri la scheda **Regole**, cancella tutto e incolla esattamente questo, poi **Pubblica**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function mine(uid) { return request.auth != null && request.auth.uid == uid; }
    // Schede (lavori, fatture, dichiarazioni…): users/<utente>/items/<tipo>~<id>
    match /users/{uid}/items/{doc} {
      allow read: if mine(uid);
      allow create, update: if mine(uid)
        && doc.matches('^(settings|jobs|quotes|todo|bolle|fatture|materials|moves|manut|dico)~[A-Za-z0-9_-]{1,64}$')
        && request.resource.data.keys().hasOnly(['j', 'ts', 'del'])
        && request.resource.data.j is string && request.resource.data.j.size() < 1000000
        && request.resource.data.del is bool
        && request.resource.data.ts == request.time;
      allow delete: if false;
    }
    // Foto e file allegati, divisi in pezzi: users/<utente>/att/<id>_<n>
    match /users/{uid}/att/{doc} {
      allow read, delete: if mine(uid);
      allow create, update: if mine(uid)
        && doc.matches('^[A-Za-z0-9_-]{1,64}_[0-9]{1,4}$')
        && request.resource.data.keys().hasOnly(['d', 'n', 'i'])
        && request.resource.data.d is string && request.resource.data.d.size() <= 700000
        && request.resource.data.n is int && request.resource.data.n >= 1 && request.resource.data.n <= 400
        && request.resource.data.i is int && request.resource.data.i >= 0 && request.resource.data.i < request.resource.data.n;
    }
  }
}
```
(Le stesse regole sono nel file `firestore.rules`.)
Vuol dire: ognuno legge e scrive solo i propri dati, nessun altro può vederli; e si possono salvare solo le schede dell'app (niente file estranei, niente documenti giganti, niente date false), così nessuno può usare il database per altro.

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
   console.cloud.google.com → in alto scegli il progetto `cantiere-in-tasca` → **API e servizi → Credenziali** →
   apri **Browser key (auto created by Firebase)** → **Restrizioni dell'applicazione: Siti web** → aggiungi
   `https://parisottotanara-dev.github.io/*` e `https://cantiere-in-tasca.firebaseapp.com/*` → **Salva**.
   (Se un giorno l'app avrà un dominio suo, va aggiunto anche quello.)
3. **Domini autorizzati** (Authentication → Impostazioni → Domini autorizzati): lascia solo
   `parisottotanara-dev.github.io` e `cantiere-in-tasca.firebaseapp.com`; **togli `localhost`** se c'è.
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
