/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
/* Impostazioni del servizio Firebase per account e sincronizzazione (vedi GUIDA-ACCOUNT.md).
   Si copiano da console.firebase.google.com → Impostazioni progetto → Le tue app → Configurazione SDK.
   Non sono segrete: dicono solo all'app quale progetto usare. La protezione dei dati è data
   dalle regole di sicurezza del database (ognuno legge e scrive solo i propri dati).
   Con null l'app funzionerebbe senza account (solo dati sul dispositivo, senza prova a tempo). */
/* PRO: progetto Firebase tutto suo (cantiere-in-tasca-pro), separato da quello dell'app per artigiani:
   i dati delle imprese non si mescolano mai con quelli degli artigiani. */
window.FB_CONFIG = {
  apiKey: 'AIzaSyCBjJTgvKUF85dbocnPC0e8dwimf-t-3UM',
  authDomain: 'cantiere-in-tasca-pro.firebaseapp.com',
  projectId: 'cantiere-in-tasca-pro',
  storageBucket: 'cantiere-in-tasca-pro.firebasestorage.app',
  messagingSenderId: '941625720522',
  appId: '1:941625720522:web:04a1177c294b3aa663be33'
};
/* Sull'indirizzo di Firebase (…web.app / …firebaseapp.com) la pagina di accesso con Google sta sullo stesso
   indirizzo dell'app: così funziona anche dall'icona sulla schermata Home dell'iPhone (che tiene separati i siti). */
if (/^cantiere-in-tasca-pro\.(web\.app|firebaseapp\.com)$/.test(location.hostname)) window.FB_CONFIG.authDomain = location.hostname;
if (typeof DEMO !== 'undefined' && DEMO) window.FB_CONFIG = null; // impresa dimostrativa: mai collegata al database
/* Solo per le prove sul computer (indirizzo localhost): simulatore di Firebase al posto del servizio vero. */
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('citpro.emu') && window.FB_CONFIG) {
  window.FB_CONFIG = { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-pro' };
  window.FB_EMU = true;
}
