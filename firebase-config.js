/* Impostazioni del servizio Firebase per account e sincronizzazione (vedi GUIDA-ACCOUNT.md).
   Si copiano da console.firebase.google.com → Impostazioni progetto → Le tue app → Configurazione SDK.
   Non sono segrete: dicono solo all'app quale progetto usare. La protezione dei dati è data
   dalle regole di sicurezza del database (ognuno legge e scrive solo i propri dati).
   Con null l'app funzionerebbe senza account (solo dati sul dispositivo, senza prova a tempo). */
window.FB_CONFIG_BASE = {
  apiKey: 'AIzaSyATx1R0L_ttx4qduizgaooKv7i5uqlaAWU',
  authDomain: 'cantiere-in-tasca.firebaseapp.com',
  projectId: 'cantiere-in-tasca',
  storageBucket: 'cantiere-in-tasca.firebasestorage.app',
  messagingSenderId: '512025804553',
  appId: '1:512025804553:web:b0480987f006cca9a15dd8'
};
/* PRO, prima fase: niente account finché non c'è l'account aziendale (dati dell'azienda condivisi tra
   titolare, ufficio, capicantiere e operai). Così i dati della PRO non finiscono mai in quelli
   dell'app per artigiani singoli, che usa lo stesso servizio. */
window.FB_CONFIG = null;
/* Solo per le prove sul computer (indirizzo localhost): simulatore di Firebase al posto del servizio vero. */
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('citpro.emu')) {
  window.FB_CONFIG = { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-pro' };
  window.FB_EMU = true;
}
