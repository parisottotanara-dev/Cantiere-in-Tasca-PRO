// Prova delle regole del database (firestore.rules) con l'emulatore di Firebase.
// Serve: Java, e in una cartella a parte `npm i firebase-tools @firebase/rules-unit-testing firebase`.
// Avvio (da quella cartella):
//   npx firebase emulators:exec --only firestore --project demo-citpro "node <percorso>/tests/regole_test.js <percorso>/firestore.rules"
const fs = require('fs');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, collectionGroup, query, where, serverTimestamp, writeBatch } = require('firebase/firestore');

const res = []; let n = 0;
async function t(name, p) {
  n++;
  try { await p; res.push(true); console.log('OK ', name); }
  catch (e) { res.push(false); console.log('KO ', name, (e && e.message || e).toString().slice(0, 160)); }
}
const C = 'impresa1';
const item = (j, crew, by, del = false) => ({ j: JSON.stringify(j), ts: serverTimestamp(), del, crew, by });
const LV = {
  amm: { vede: 1, lavori: 0, clienti: 1, prezzi: 1, preventivi: 3, bolle: 1, materiali: 2, fatture: 2, conti: 2, manut: 2, dico: 1 },
  capo: { vede: 0, lavori: 2, clienti: 1, prezzi: 0, preventivi: 0, bolle: 3, materiali: 2, fatture: 0, conti: 0, manut: 1, dico: 2 },
  op: { vede: 0, lavori: 1, clienti: 0, prezzi: 0, preventivi: 0, bolle: 0, materiali: 1, fatture: 0, conti: 0, manut: 0, dico: 0 }
};

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-citpro',
    firestore: { rules: fs.readFileSync(process.argv[2], 'utf8'), host: '127.0.0.1', port: 8080 }
  });
  const who = (uid, email, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
  const boss = who('uBoss', 'boss@x.it'), amm = who('uAmm', 'amm@x.it'), capo = who('uCapo', 'capo@x.it'),
    op = who('uOp', 'op@x.it'), op2 = who('uOp2', 'op2@x.it'), estraneo = who('uX', 'x@x.it'), anon = env.unauthenticatedContext().firestore(),
    nonVerif = who('uNV', 'nv@x.it', false);

  // ---------- Imprese abilitate dal proprietario dell'app (dalla console) ----------
  const abil = (cid, x = { nome: 'prova' }) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'abilitate', cid), x));
  await abil(C); await abil('zz');
  await t('senza codice di attivazione non si apre un\'impresa', assertFails(setDoc(doc(estraneo, 'companies/NonAbilitata12345678'), { name: 'A', owner: 'uX', created: serverTimestamp() })));
  await t('nessuno si abilita da solo', assertFails(setDoc(doc(estraneo, 'abilitate/Furbo1234567890123'), { nome: 'x' })));
  await t('nessuno vede l\'elenco delle imprese abilitate', assertFails(getDocs(collection(estraneo, 'abilitate'))));
  await t('chi conosce il codice vede se è abilitata', assertSucceeds(getDoc(doc(estraneo, 'abilitate', C))));
  await t('senza accesso non si legge neanche quello', assertFails(getDoc(doc(anon, 'abilitate', C))));
  // il proprietario dell'app crea i codici dall'app
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'proprietari', 'uProp'), { nome: 'proprietario' }));
  const prop = who('uProp', 'prop@x.it');
  await t('nessuno si fa proprietario da solo', assertFails(setDoc(doc(estraneo, 'proprietari/uX'), { nome: 'x' })));
  await t('il proprietario si riconosce', assertSucceeds(getDoc(doc(prop, 'proprietari/uProp'))));
  await t('un altro non legge la scheda del proprietario', assertFails(getDoc(doc(estraneo, 'proprietari/uProp'))));
  await t('il proprietario crea un codice', assertSucceeds(setDoc(doc(prop, 'abilitate/CodiceDalProprietario123'), { nome: 'Edil Neri', attiva: true, creato: serverTimestamp() })));
  await t('il proprietario vede l\'elenco dei codici', assertSucceeds(getDocs(collection(prop, 'abilitate'))));
  await t('il proprietario sospende un\'impresa', assertSucceeds(setDoc(doc(prop, 'abilitate/CodiceDalProprietario123'), { attiva: false }, { merge: true })));
  await t('niente codici corti (facili da indovinare)', assertFails(setDoc(doc(prop, 'abilitate/corto1'), { nome: 'x' })));
  await t('niente campi strani nel codice', assertFails(setDoc(doc(prop, 'abilitate/CodiceDalProprietario456'), { nome: 'x', owner: 'uX' })));
  await t('il proprietario non cancella i codici', assertFails(deleteDoc(doc(prop, 'abilitate/CodiceDalProprietario123'))));
  await t('un titolare qualsiasi non crea codici', assertFails(setDoc(doc(boss, 'abilitate/CodiceDelTitolare1234567'), { nome: 'x' })));

  // ---------- Nascita dell'impresa ----------
  await t('non si apre un\'impresa a nome di un altro', assertFails(setDoc(doc(estraneo, 'companies/zz'), { name: 'A', owner: 'uBoss', created: serverTimestamp() })));
  {
    const b = writeBatch(boss);
    b.set(doc(boss, 'companies', C), { name: 'Edil Rossi', owner: 'uBoss', created: serverTimestamp() });
    b.set(doc(boss, 'companies', C, 'members', 'uBoss'), { uid: 'uBoss', mid: 'titolare', name: 'Titolare', email: 'boss@x.it', role: 'titolare', lv: {}, active: true, code: '' });
    await t('il titolare apre l\'impresa e si registra in un colpo solo', assertSucceeds(b.commit()));
  }
  await t('nessuno ruba l\'impresa cambiando il titolare', assertFails(updateDoc(doc(boss, 'companies', C), { owner: 'uX' })));
  await t('un estraneo non si autoregistra come titolare', assertFails(setDoc(doc(estraneo, 'companies', C, 'members', 'uX'), { uid: 'uX', mid: 'titolare', name: 'X', email: 'x@x.it', role: 'titolare', lv: {}, active: true, code: '' })));

  // ---------- Inviti con codice (link su WhatsApp) ----------
  const { Timestamp } = require('firebase/firestore');
  const fra7 = Timestamp.fromMillis(Date.now() + 864e5), ieri = Timestamp.fromMillis(Date.now() - 864e5);
  const inv = (mid, name, role, lv, exp = fra7) => ({ mid, name, role, lv, exp });
  const K = { amm: 'AmmCodiceSegreto12345', capo: 'CapoCodiceSegreto1234', op: 'OpCodiceSegreto123456', op2: 'Op2CodiceSegreto12345', vecchio: 'VecchioCodiceScaduto1' };
  await t('il titolare crea il codice per l\'amministrazione', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', K.amm), inv('amm', 'Giulia', 'amministrazione', LV.amm))));
  await t('il titolare crea il codice per il responsabile', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', K.capo), inv('capo', 'Marco', 'capocantiere', LV.capo))));
  await t('il titolare crea il codice per l\'operaio', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', K.op), inv('op1', 'Luca', 'operaio', LV.op))));
  await t('il titolare crea il codice per un secondo operaio', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', K.op2), inv('op2', 'Paolo', 'operaio', LV.op))));
  await t('il titolare crea un codice già scaduto (prova)', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', K.vecchio), inv('op3', 'Ugo', 'operaio', LV.op, ieri))));
  await t('codici che durano più di un giorno rifiutati', assertFails(setDoc(doc(boss, 'companies', C, 'invites', 'SettimanaCodice123456'), inv('op3', 'Ugo', 'operaio', LV.op, Timestamp.fromMillis(Date.now() + 7 * 864e5)))));
  await t('codici corti (facili da indovinare) rifiutati', assertFails(setDoc(doc(boss, 'companies', C, 'invites', 'abc123'), inv('op3', 'Ugo', 'operaio', LV.op))));
  await t('nessun codice per diventare titolare', assertFails(setDoc(doc(boss, 'companies', C, 'invites', 'TitolareCodice1234567'), inv('titolare', 'X', 'titolare', {}))));
  await t('l\'operaio non si crea codici da solo', assertFails(setDoc(doc(op, 'companies', C, 'invites', 'FalsoCodice123456789'), inv('x', 'X', 'operaio', LV.amm))));
  await t('chi ha il link apre l\'invito', assertSucceeds(getDoc(doc(op, 'companies', C, 'invites', K.op))));
  await t('nessuno vede l\'elenco dei codici', assertFails(getDocs(collection(estraneo, 'companies', C, 'invites'))));
  const join = (db, uid, code, mid, name, role, lv, email = '') => {
    const b = writeBatch(db);
    b.set(doc(db, 'companies', C, 'members', uid), { uid, mid, name, email, role, lv, active: true, code });
    b.delete(doc(db, 'companies', C, 'invites', code));
    return b.commit();
  };
  await t('l\'operaio non entra con più permessi di quelli dati', assertFails(join(op, 'uOp', K.op, 'op1', 'Luca', 'operaio', LV.amm)));
  await t('non si entra senza cancellare il codice (così non si riusa)', assertFails(setDoc(doc(op, 'companies', C, 'members', 'uOp'), { uid: 'uOp', mid: 'op1', name: 'Luca', email: '', role: 'operaio', lv: LV.op, active: true, code: K.op })));
  await t('non si entra con un codice inventato', assertFails(join(estraneo, 'uX', 'CodiceInventato123456', 'op1', 'Luca', 'operaio', LV.op)));
  await t('non si entra con un codice scaduto', assertFails(join(estraneo, 'uX', K.vecchio, 'op3', 'Ugo', 'operaio', LV.op)));
  await t('un estraneo non cancella i codici', assertFails(deleteDoc(doc(estraneo, 'companies', C, 'invites', K.op2))));
  for (const [db, uid, code, mid, name, role, lv] of [[amm, 'uAmm', K.amm, 'amm', 'Giulia', 'amministrazione', LV.amm], [capo, 'uCapo', K.capo, 'capo', 'Marco', 'capocantiere', LV.capo], [op, 'uOp', K.op, 'op1', 'Luca', 'operaio', LV.op], [op2, 'uOp2', K.op2, 'op2', 'Paolo', 'operaio', LV.op]]) {
    await t(`${name} entra con il suo codice`, assertSucceeds(join(db, uid, code, mid, name, role, lv)));
  }
  await t('lo stesso codice non vale una seconda volta', assertFails(join(estraneo, 'uX', K.op, 'op1', 'Luca', 'operaio', LV.op)));
  await t('chi ha email non verificata può comunque aprire un\'impresa', assertSucceeds(setDoc(doc(nonVerif, 'companies/zz'), { name: 'A', owner: 'uNV', created: serverTimestamp() })));
  await t('all\'accesso ognuno trova la sua impresa', assertSucceeds(getDocs(query(collectionGroup(op, 'members'), where('uid', '==', 'uOp')))));
  await t('l\'operaio non si alza i permessi', assertFails(updateDoc(doc(op, 'companies', C, 'members', 'uOp'), { lv: LV.amm })));
  await t('l\'operaio non vede i permessi degli altri', assertFails(getDoc(doc(op, 'companies', C, 'members', 'uAmm'))));

  // ---------- Lavori ----------
  const J = p => doc(boss, 'companies', C, p);
  await t('il titolare crea un lavoro con Marco e Luca', assertSucceeds(setDoc(J('jobs/j1'), item({ title: 'Bagno' }, ['capo', 'op1'], 'uBoss'))));
  await t('...con i dati del cliente a parte', assertSucceeds(setDoc(J('jobs_c/j1'), item({ client: 'Bianchi' }, ['capo', 'op1'], 'uBoss'))));
  await t('...e i prezzi a parte', assertSucceeds(setDoc(J('jobs_p/j1'), item({ amount: 5000 }, ['capo', 'op1'], 'uBoss'))));
  await t('il titolare crea un lavoro senza operai', assertSucceeds(setDoc(J('jobs/j2'), item({ title: 'Cucina' }, [], 'uBoss'))));
  await t('l\'operaio vede il suo lavoro', assertSucceeds(getDoc(doc(op, 'companies', C, 'jobs/j1'))));
  await t('l\'operaio non vede un lavoro dove non è', assertFails(getDoc(doc(op, 'companies', C, 'jobs/j2'))));
  await t('l\'operaio scarica solo i suoi lavori', assertSucceeds(getDocs(query(collection(op, 'companies', C, 'jobs'), where('crew', 'array-contains-any', ['op1', '*'])))));
  await t('l\'operaio non scarica tutti i lavori', assertFails(getDocs(collection(op, 'companies', C, 'jobs'))));
  await t('l\'operaio non vede i prezzi', assertFails(getDoc(doc(op, 'companies', C, 'jobs_p/j1'))));
  await t('l\'operaio non vede il cliente', assertFails(getDoc(doc(op, 'companies', C, 'jobs_c/j1'))));
  await t('il responsabile vede il cliente del suo lavoro', assertSucceeds(getDoc(doc(capo, 'companies', C, 'jobs_c/j1'))));
  await t('il responsabile non vede i prezzi', assertFails(getDoc(doc(capo, 'companies', C, 'jobs_p/j1'))));
  await t('l\'amministrazione scarica tutti i lavori', assertSucceeds(getDocs(collection(amm, 'companies', C, 'jobs'))));
  await t('l\'amministrazione vede i prezzi', assertSucceeds(getDoc(doc(amm, 'companies', C, 'jobs_p/j1'))));
  await t('l\'amministrazione segna il lavoro pagato', assertSucceeds(setDoc(doc(amm, 'companies', C, 'jobs_p/j1'), item({ amount: 5000, paid: true }, ['capo', 'op1'], 'uBoss'))));
  await t('l\'amministrazione non modifica il lavoro', assertFails(setDoc(doc(amm, 'companies', C, 'jobs/j1'), item({ title: 'X' }, ['capo', 'op1'], 'uBoss'))));
  await t('l\'operaio segna le ore sul suo lavoro', assertSucceeds(setDoc(doc(op, 'companies', C, 'jobs/j1'), item({ title: 'Bagno', min: 60 }, ['capo', 'op1'], 'uBoss'))));
  await t('l\'operaio non si aggiunge a un altro lavoro', assertFails(setDoc(doc(op, 'companies', C, 'jobs/j2'), item({ title: 'Cucina' }, ['op1'], 'uBoss'))));
  await t('l\'operaio non cambia la squadra', assertFails(setDoc(doc(op, 'companies', C, 'jobs/j1'), item({ title: 'Bagno' }, ['capo', 'op1', 'op2'], 'uBoss'))));
  await t('l\'operaio non crea lavori', assertFails(setDoc(doc(op, 'companies', C, 'jobs/j3'), item({ title: 'Nuovo' }, ['op1'], 'uOp'))));
  await t('l\'operaio non elimina lavori', assertFails(setDoc(doc(op, 'companies', C, 'jobs/j1'), item({}, ['capo', 'op1'], 'uBoss', true))));
  await t('l\'operaio non firma a nome di un altro', assertFails(setDoc(doc(op, 'companies', C, 'jobs/j1'), item({ title: 'Bagno' }, ['capo', 'op1'], 'uOp'))));
  await t('il responsabile crea un lavoro suo', assertSucceeds(setDoc(doc(capo, 'companies', C, 'jobs/j4'), item({ title: 'Tetto' }, ['capo'], 'uCapo'))));
  await t('il responsabile non crea lavori che poi non vedrebbe', assertFails(setDoc(doc(capo, 'companies', C, 'jobs/j5'), item({ title: 'X' }, ['op1'], 'uCapo'))));
  await t('il responsabile non mette i prezzi', assertFails(setDoc(doc(capo, 'companies', C, 'jobs_p/j4'), item({ amount: 1 }, ['capo'], 'uCapo'))));
  await t('nessuno cancella davvero una scheda', assertFails(deleteDoc(J('jobs/j1'))));
  await t('il secondo operaio non vede il lavoro del primo', assertFails(getDoc(doc(op2, 'companies', C, 'jobs/j1'))));

  // ---------- Materiali, da ordinare, bolle ----------
  await t('l\'operaio segna un materiale usato', assertSucceeds(setDoc(doc(op, 'companies', C, 'materials/m1'), item({ name: 'Tubo', qty: 3 }, ['capo', 'op1'], 'uOp'))));
  await t('l\'operaio non mette il prezzo del materiale', assertFails(setDoc(doc(op, 'companies', C, 'materials_p/m1'), item({ unitCost: 2 }, ['capo', 'op1'], 'uOp'))));
  await t('l\'amministrazione mette il prezzo', assertSucceeds(setDoc(doc(amm, 'companies', C, 'materials_p/m1'), item({ unitCost: 2 }, ['capo', 'op1'], 'uAmm'))));
  await t('l\'operaio non legge il prezzo', assertFails(getDoc(doc(op, 'companies', C, 'materials_p/m1'))));
  await t('l\'operaio chiede del materiale per tutti', assertSucceeds(setDoc(doc(op, 'companies', C, 'todo/t1'), item({ text: 'Silicone' }, ['*'], 'uOp'))));
  await t('il secondo operaio vede le richieste per tutti', assertSucceeds(getDoc(doc(op2, 'companies', C, 'todo/t1'))));
  await t('il responsabile compila la bolla del suo lavoro', assertSucceeds(setDoc(doc(capo, 'companies', C, 'bolle/b1'), item({ n: 1 }, ['capo', 'op1'], 'uCapo'))));
  await t('l\'operaio non vede le bolle', assertFails(getDoc(doc(op, 'companies', C, 'bolle/b1'))));
  await t('l\'amministrazione guarda la bolla', assertSucceeds(getDoc(doc(amm, 'companies', C, 'bolle/b1'))));
  await t('l\'amministrazione non elimina la bolla', assertFails(setDoc(doc(amm, 'companies', C, 'bolle/b1'), item({}, ['capo', 'op1'], 'uCapo', true))));
  await t('il responsabile elimina la bolla', assertSucceeds(setDoc(doc(capo, 'companies', C, 'bolle/b1'), item({}, ['capo', 'op1'], 'uCapo', true))));

  // ---------- Preventivi, fatture, conti, impostazioni ----------
  await t('l\'amministrazione fa un preventivo', assertSucceeds(setDoc(doc(amm, 'companies', C, 'quotes/q1'), item({ total: 900 }, [], 'uAmm'))));
  await t('il responsabile non vede i preventivi', assertFails(getDoc(doc(capo, 'companies', C, 'quotes/q1'))));
  await t('l\'operaio non vede i preventivi', assertFails(getDocs(collection(op, 'companies', C, 'quotes'))));
  await t('l\'amministrazione fa una fattura', assertSucceeds(setDoc(doc(amm, 'companies', C, 'fatture/f1'), item({ n: 1 }, [], 'uAmm'))));
  await t('il responsabile non vede le fatture', assertFails(getDocs(collection(capo, 'companies', C, 'fatture'))));
  await t('l\'operaio non vede incassi e spese', assertFails(getDocs(collection(op, 'companies', C, 'moves'))));
  await t('il titolare salva la squadra e l\'intestazione', assertSucceeds(setDoc(J('settings/team'), item({ members: [] }, ['*'], 'uBoss'))));
  await t('tutti leggono la squadra', assertSucceeds(getDoc(doc(op, 'companies', C, 'settings/team'))));
  await t('solo il titolare la cambia', assertFails(setDoc(doc(amm, 'companies', C, 'settings/team'), item({ members: [] }, ['*'], 'uBoss'))));
  await t('tipi di scheda sconosciuti rifiutati', assertFails(setDoc(J('robaacaso/x'), item({}, ['*'], 'uBoss'))));
  await t('campi estranei rifiutati', assertFails(setDoc(J('jobs/j9'), { ...item({}, [], 'uBoss'), extra: 1 })));

  // ---------- Foto ----------
  await t('l\'operaio carica una foto', assertSucceeds(setDoc(doc(op, 'companies', C, 'att/ph1_0'), { d: 'xxx', n: 1, i: 0, by: 'uOp' })));
  await t('un collega la apre conoscendone il nome', assertSucceeds(getDoc(doc(op2, 'companies', C, 'att/ph1_0'))));
  await t('l\'operaio non scarica tutte le foto dell\'impresa', assertFails(getDocs(collection(op, 'companies', C, 'att'))));
  await t('un collega non cancella la foto di un altro', assertFails(deleteDoc(doc(op2, 'companies', C, 'att/ph1_0'))));

  // ---------- Separazione e sospensione ----------
  await t('un estraneo non vede niente dell\'impresa', assertFails(getDoc(doc(estraneo, 'companies', C, 'jobs/j1'))));
  await t('un estraneo non vede l\'impresa', assertFails(getDoc(doc(estraneo, 'companies', C))));
  await t('senza accesso non si vede niente', assertFails(getDoc(doc(anon, 'companies', C, 'settings/team'))));
  await t('fuori dalle imprese è tutto chiuso', assertFails(setDoc(doc(estraneo, 'users/uX/items/jobs~1'), { j: '{}', ts: serverTimestamp(), del: false })));
  // ---------- Impresa sospesa dal proprietario dell'app ----------
  await abil(C, { nome: 'prova', attiva: false });
  await t('impresa sospesa: il titolare non vede i lavori', assertFails(getDoc(doc(boss, 'companies', C, 'jobs/j1'))));
  await t('impresa sospesa: l\'operaio non vede i lavori', assertFails(getDoc(doc(op, 'companies', C, 'jobs/j1'))));
  await t('impresa sospesa: niente nuovi inviti', assertFails(setDoc(doc(boss, 'companies', C, 'invites', 'SospesaCodice12345678'), inv('op3', 'Ugo', 'operaio', LV.op))));
  await t('impresa sospesa: la persona legge ancora la sua scheda (non le cancella i dati dal telefono)', assertSucceeds(getDoc(doc(op, 'companies', C, 'members', 'uOp'))));
  await abil(C);
  await t('riabilitata: il titolare rivede i lavori', assertSucceeds(getDoc(doc(boss, 'companies', C, 'jobs/j1'))));
  await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'abilitate', C)));
  await t('abilitazione cancellata: non si vede più niente', assertFails(getDoc(doc(boss, 'companies', C, 'jobs/j1'))));
  await abil(C);

  // ---------- v23: foto degli altri, fatture emesse, cambio del titolare ----------
  await t('un collega non sostituisce la foto di un altro', assertFails(setDoc(doc(op2, 'companies', C, 'att/ph1_0'), { d: 'zzz', n: 1, i: 0, by: 'uOp' })));
  await t('nemmeno il titolare la sostituisce di nascosto', assertFails(setDoc(doc(boss, 'companies', C, 'att/ph1_0'), { d: 'zzz', n: 1, i: 0, by: 'uOp' })));
  await t('chi l\'ha messa la può ricaricare', assertSucceeds(setDoc(doc(op, 'companies', C, 'att/ph1_0'), { d: 'yyy', n: 1, i: 0, by: 'uOp' })));
  const fatt = (st, del) => item({ causale: 'riga\ndue', id: 'f9', status: st }, ['*'], 'uAmm', del);
  await t('fattura al commercialista', assertSucceeds(setDoc(doc(amm, 'companies', C, 'fatture/f9'), fatt('commercialista'))));
  await t('l\'amministrazione la segna emessa', assertSucceeds(setDoc(doc(amm, 'companies', C, 'fatture/f9'), fatt('emessa'))));
  await t('emessa: l\'amministrazione non la cambia più', assertFails(setDoc(doc(amm, 'companies', C, 'fatture/f9'), fatt('bozza'))));
  await t('emessa: l\'amministrazione non la elimina', assertFails(setDoc(doc(amm, 'companies', C, 'fatture/f9'), fatt('emessa', true))));
  const sp = (mid, x = {}, by = 'uAmm', del) => item(Object.assign({ at: 1766680000000, id: 's1', inv: 'f9', mid, on: true, who: 'Giulia "Giù"' }, x), ['*'], by, del), cons = (d, id) => doc(d, 'companies', C, 'cons', id);
  await t('spunta conservazione: l\'amministrazione la mette a suo nome', assertSucceeds(setDoc(cons(amm, 's1'), sp('amm'))));
  await t('spunta: rimandarla uguale non è un errore', assertSucceeds(setDoc(cons(amm, 's1'), sp('amm'))));
  await t('spunta: non a nome di un altro', assertFails(setDoc(cons(amm, 's2'), sp('titolare'))));
  await t('spunta: nemmeno con il nome ripetuto o nascosto', assertFails(setDoc(cons(amm, 's2'), sp('titolare', { who: 'x","mid":"amm' }))));
  await t('spunta: chi l\'ha messa non la cambia', assertFails(setDoc(cons(amm, 's1'), sp('amm', { on: false }))));
  await t('spunta: chi l\'ha messa non la cancella', assertFails(setDoc(cons(amm, 's1'), sp('amm', {}, 'uAmm', true))));
  await t('spunta tolta: è una riga nuova', assertSucceeds(setDoc(cons(amm, 's3'), sp('amm', { id: 's3', on: false }))));
  await t('spunta: responsabile e operaio non la mettono', Promise.all([assertFails(setDoc(cons(capo, 's4'), sp('capo', {}, 'uCapo'))), assertFails(setDoc(cons(op, 's4'), sp('op1', {}, 'uOp')))]));
  await t('spunta: responsabile non la legge', assertFails(getDoc(cons(capo, 's1'))));
  await t('spunta: il titolare la mette e la legge', Promise.all([assertSucceeds(setDoc(cons(boss, 's5'), sp('titolare', { id: 's5' }, 'uBoss'))), assertSucceeds(getDoc(cons(boss, 's1')))]));
  // ---------- v30: scadenza della chiave, uso, pagamenti ----------
  {
    const PP = 'CodiceDalProprietario789', TT = d => Timestamp.fromMillis(Date.now() + d * 864e5), uso = d => doc(d, 'uso', C), pag = (d, id) => doc(d, 'pagamenti', id);
    const pg = (x = {}) => ({ cid: C, nome: 'Edil Rossi', che: 'PRO 5, un anno', eur: 290, il: TT(0), ts: serverTimestamp(), ...x });
    await t('gestione: chiave annuale con scadenza', assertSucceeds(setDoc(doc(prop, 'abilitate', PP), { nome: 'E', attiva: true, creato: serverTimestamp(), tipo: 'anno', piano: 'PRO 5', persone: 5, fine: TT(365) })));
    await t('gestione: tipo o scadenza sbagliati rifiutati', Promise.all([assertFails(updateDoc(doc(prop, 'abilitate', PP), { tipo: 'mese' })), assertFails(updateDoc(doc(prop, 'abilitate', PP), { fine: 'mai' }))]));
    await t('il titolare non si allunga la scadenza', assertFails(updateDoc(doc(boss, 'abilitate', C), { fine: TT(999) })));
    const nota = id => setDoc(doc(boss, 'companies', C, 'todo', id), item({ id }, ['*'], 'uBoss'));
    await abil(C, { nome: 'prova', fine: TT(-15.5) }); await t('scaduta da 15 giorni: si scrive ancora', assertSucceeds(nota('lic1')));
    await abil(C, { nome: 'prova', fine: TT(-17) });
    await t('scaduta da 17 giorni: non si scrive più', Promise.all([assertFails(nota('lic2')), assertFails(setDoc(doc(boss, 'companies', C, 'att', 'lic_0'), { d: 'x', n: 1, i: 0, by: 'uBoss' })), assertFails(setDoc(doc(boss, 'companies', C, 'invites', 'ScadutaCodice1234567'), inv('op9', 'U', 'operaio', LV.op)))]));
    await t('scaduta: si legge ancora tutto', Promise.all([assertSucceeds(getDoc(doc(boss, 'companies', C, 'todo', 'lic1'))), assertSucceeds(getDocs(collection(boss, 'companies', C, 'jobs')))]));
    await abil(C); await t('rinnovata: si riprende a scrivere', assertSucceeds(nota('lic2')));
    await t('uso: una persona segna solo il giorno', Promise.all([assertSucceeds(setDoc(uso(op), { ultimo: serverTimestamp() }, { merge: true }))]));
    await t('uso: non può scrivere quante persone sono', assertFails(setDoc(uso(op), { ultimo: serverTimestamp(), persone: 1, titolare: 'x', email: 'op@x.it' }, { merge: true })));
    await t('uso: il titolare scrive anche quante persone', assertSucceeds(setDoc(uso(boss), { ultimo: serverTimestamp(), persone: 3, titolare: 'Titolare', email: 'boss@x.it' }, { merge: true })));
    await t('uso: il titolare scrive anche lo spazio, solo come numeri', assertSucceeds(setDoc(uso(boss), { ultimo: serverTimestamp(), persone: 3, titolare: 'Titolare', email: 'boss@x.it', byte: 5000000, foto: 12 }, { merge: true })).then(() => Promise.all([assertFails(setDoc(uso(boss), { ultimo: serverTimestamp(), persone: 3, titolare: 'T', email: 'boss@x.it', byte: 'x' }, { merge: true })), assertFails(setDoc(uso(boss), { ultimo: serverTimestamp(), persone: 3, titolare: 'T', email: 'boss@x.it', byte: -1 }, { merge: true })), assertFails(setDoc(uso(op), { ultimo: serverTimestamp(), byte: 1 }, { merge: true }))])));
const ana = (d, id = C) => doc(d, 'anagrafiche', id), an = o => ({ ragione: 'Edil Srl', piva: '01234567890', gb: 0.5, ts: serverTimestamp(), ...o });
await t('anagrafiche: le scrive, legge e cancella solo il proprietario dell\'app', assertSucceeds(setDoc(ana(prop), an())).then(() => assertSucceeds(getDocs(collection(prop, 'anagrafiche')))).then(() => Promise.all([assertFails(getDoc(ana(boss))), assertFails(getDocs(collection(boss, 'anagrafiche'))), assertFails(setDoc(ana(boss), an())), assertFails(getDoc(ana(op)))])));
await t('anagrafiche: campi strani o impresa inesistente rifiutati', Promise.all([assertFails(setDoc(ana(prop), an({ x: 1 }))), assertFails(setDoc(ana(prop), an({ gb: 0 }))), assertFails(setDoc(ana(prop), an({ note: 5 }))), assertFails(setDoc(ana(prop, 'nonesiste'), an()))]).then(() => assertSucceeds(deleteDoc(ana(prop)))));
await t('uso: poi la persona segna ancora il giorno', assertSucceeds(setDoc(uso(op), { ultimo: serverTimestamp() }, { merge: true })));
    await t('uso: email falsa, giorno falso ed estranei rifiutati', Promise.all([assertFails(setDoc(uso(boss), { ultimo: serverTimestamp(), persone: 3, titolare: 'T', email: 'z@x.it' })), assertFails(setDoc(uso(op), { ultimo: TT(-3) }, { merge: true })), assertFails(setDoc(uso(estraneo), { ultimo: serverTimestamp() }, { merge: true }))]));
    await t('uso: lo legge solo il proprietario dell\'app', Promise.all([assertSucceeds(getDocs(collection(prop, 'uso'))), assertFails(getDoc(uso(boss))), assertFails(getDocs(collection(boss, 'uso')))]));
    await t('pagamenti: li segna, legge e cancella solo il proprietario dell\'app', assertSucceeds(setDoc(pag(prop, 'p1'), pg()).then(() => getDocs(collection(prop, 'pagamenti'))).then(() => setDoc(pag(prop, 'p2'), pg())).then(() => deleteDoc(pag(prop, 'p2')))));
    await t('pagamenti: il titolare non li vede e non li scrive', Promise.all([assertFails(getDoc(pag(boss, 'p1'))), assertFails(getDocs(collection(boss, 'pagamenti'))), assertFails(setDoc(pag(boss, 'p3'), pg()))]));
    await t('pagamenti: importo o impresa sbagliati, modifiche: rifiutati', Promise.all([assertFails(setDoc(pag(prop, 'p4'), pg({ eur: 0 }))), assertFails(setDoc(pag(prop, 'p5'), pg({ cid: 'nonesiste' }))), assertFails(updateDoc(pag(prop, 'p1'), { eur: 1 }))]));
    await t('il proprietario dell\'app vede l\'elenco delle imprese', assertSucceeds(getDocs(collection(prop, 'companies'))));
    await t('ma non lavori, clienti, persone, foto e cronologia', Promise.all([...['jobs', 'jobs_c', 'members', 'att', 'log', 'todo'].map(k => assertFails(getDocs(collection(prop, 'companies', C, k)))), assertFails(getDoc(doc(prop, 'companies', C, 'jobs/j1')))]));
    await t('gli altri non vedono l\'elenco delle imprese', Promise.all([assertFails(getDocs(collection(boss, 'companies'))), assertFails(getDocs(collection(estraneo, 'companies')))]));
  }
  // ---------- v29: termini accettati ----------
  const acc = (uid, email, x = {}) => ({ uid, versione: '2026-12-28', email, at: Date.now(), ts: serverTimestamp(), ...x }), ac = (d, id) => doc(d, 'accettazioni', id);
  await t('termini: ognuno accetta per sé', assertSucceeds(setDoc(ac(op, 'uOp_2026-12-28'), acc('uOp', 'op@x.it'))));
  await t('termini: non a nome di un altro', Promise.all([assertFails(setDoc(ac(op, 'uAmm_2026-12-28'), acc('uAmm', 'amm@x.it'))), assertFails(setDoc(ac(amm, 'uAmm_2026-12-28'), acc('uOp', 'amm@x.it')))]));
  await t('termini: email falsa, data falsa o versione diversa rifiutate', Promise.all([assertFails(setDoc(ac(amm, 'uAmm_2026-12-28'), acc('uAmm', 'x@x.it'))), assertFails(setDoc(ac(amm, 'uAmm_2026-12-28'), acc('uAmm', 'amm@x.it', { ts: Timestamp.fromMillis(1) }))), assertFails(setDoc(ac(amm, 'uAmm_2026-12-28'), acc('uAmm', 'amm@x.it', { versione: '2027-01-01' })))]));
  await t('termini: la ricevuta non si cambia e non si cancella', Promise.all([assertFails(setDoc(ac(op, 'uOp_2026-12-28'), acc('uOp', 'op@x.it'))), assertFails(deleteDoc(ac(op, 'uOp_2026-12-28'))), assertFails(deleteDoc(ac(prop, 'uOp_2026-12-28')))]));
  await t('termini: ognuno rilegge la propria, e anche se non c\'è', Promise.all([assertSucceeds(getDoc(ac(op, 'uOp_2026-12-28'))), assertSucceeds(getDoc(ac(capo, 'uCapo_2026-12-28')))]));
  await t('termini: nessuno legge quelle degli altri, nemmeno il titolare', Promise.all([assertFails(getDoc(ac(boss, 'uOp_2026-12-28'))), assertFails(getDocs(collection(boss, 'accettazioni'))), assertFails(getDoc(ac(anon, 'uOp_2026-12-28')))]));
  await t('termini: il proprietario dell\'app vede chi ha accettato', assertSucceeds(getDocs(collection(prop, 'accettazioni'))));
  // ---------- v26: cronologia ----------
  const riga = (mid, by, x = {}, extra = {}) => ({ j: JSON.stringify(Object.assign({ mid, id: 'l1', at: 1766680000000, who: 'Giù "x"', act: 'del', kind: 'bolle', rec: 'b1', t: 'N. 1\nriga' }, x)), ts: serverTimestamp(), del: false, crew: [], by, ...extra }), lg = (d, id) => doc(d, 'companies', C, 'log', id);
  await t('cronologia: l\'operaio aggiunge una riga a suo nome', assertSucceeds(setDoc(lg(op, 'l1'), riga('op1', 'uOp'))));
  await t('cronologia: rimandarla uguale non è un errore', assertSucceeds(setDoc(lg(op, 'l1'), riga('op1', 'uOp'))));
  await t('cronologia: anche amministrazione, responsabile e titolare', Promise.all([assertSucceeds(setDoc(lg(amm, 'l2'), riga('amm', 'uAmm'))), assertSucceeds(setDoc(lg(capo, 'l3'), riga('capo', 'uCapo'))), assertSucceeds(setDoc(lg(boss, 'l4'), riga('titolare', 'uBoss')))]));
  await t('cronologia: non a nome di un altro', assertFails(setDoc(lg(op, 'l5'), riga('capo', 'uOp'))));
  await t('cronologia: non a nome del titolare', assertFails(setDoc(lg(op, 'l5'), riga('titolare', 'uOp'))));
  await t('cronologia: nemmeno il titolare a nome di un altro', assertFails(setDoc(lg(boss, 'l5'), riga('op1', 'uBoss'))));
  await t('cronologia: non con l\'accesso di un altro', assertFails(setDoc(lg(op, 'l5'), riga('op1', 'uCapo'))));
  await t('cronologia: chi l\'ha scritta non la cambia', assertFails(setDoc(lg(op, 'l1'), riga('op1', 'uOp', { t: 'altro' }))));
  await t('cronologia: il titolare non la cambia', assertFails(setDoc(lg(boss, 'l1'), riga('titolare', 'uOp'))));
  await t('cronologia: nessuno la segna eliminata', Promise.all([assertFails(setDoc(lg(op, 'l1'), riga('op1', 'uOp', {}, { del: true }))), assertFails(setDoc(lg(boss, 'l4'), riga('titolare', 'uBoss', {}, { del: true })))]));
  await t('cronologia: la legge il titolare', Promise.all([assertSucceeds(getDoc(lg(boss, 'l1'))), assertSucceeds(getDocs(collection(boss, 'companies', C, 'log')))]));
  await t('cronologia: gli altri no, nemmeno la propria riga', Promise.all([assertFails(getDoc(lg(op, 'l1'))), assertFails(getDocs(collection(amm, 'companies', C, 'log'))), assertFails(getDocs(collection(capo, 'companies', C, 'log'))), assertFails(getDoc(lg(estraneo, 'l1')))]));
  await t('cronologia: un estraneo non scrive', assertFails(setDoc(lg(estraneo, 'l6'), riga('op1', 'uX'))));
  await t('cronologia: una riga recente non si cancella', Promise.all([assertFails(deleteDoc(lg(boss, 'l1'))), assertFails(deleteDoc(lg(op, 'l1')))]));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'companies', C, 'log', 'quasi'), { j: '{}', ts: Timestamp.fromMillis(Date.now() - 29 * 864e5), del: false, crew: [], by: 'uOp' }));
  await t('cronologia: a 29 giorni non si cancella ancora', assertFails(deleteDoc(lg(boss, 'quasi'))));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'companies', C, 'log', 'vecchia'), { j: '{}', ts: Timestamp.fromMillis(Date.now() - 31 * 864e5), del: false, crew: [], by: 'uOp' }));
  await t('cronologia: dopo 30 giorni la toglie solo il titolare', assertFails(deleteDoc(lg(op, 'vecchia'))).then(() => assertSucceeds(deleteDoc(lg(boss, 'vecchia')))));
  await t('emessa: il titolare può', assertSucceeds(setDoc(doc(boss, 'companies', C, 'fatture/f9'), fatt('emessa'))));
  {
    const P = 'PassaggioSegreto123456789', pd = (cid, h = 48) => ({ cid, nome: 'Edil Rossi', exp: Timestamp.fromMillis(Date.now() + h * 36e5) });
    const claim = (d, u, code, email) => { const b = writeBatch(d); b.update(doc(d, 'companies', C), { owner: u, pass: code }); b.set(doc(d, 'companies', C, 'members', u), { uid: u, mid: 'titolare', name: 'N', email, role: 'titolare', lv: {}, active: true, code: '' }); b.update(doc(d, 'passaggi', code), { usato: serverTimestamp(), da: u, email }); return b.commit(); };
    await t('il titolare non si crea da solo un codice di passaggio', assertFails(setDoc(doc(boss, 'passaggi', P), pd(C))));
    await t('l\'amministrazione nemmeno', assertFails(setDoc(doc(amm, 'passaggi', P), pd(C))));
    await t('codice inventato: non si diventa titolare', assertFails(claim(estraneo, 'uX', P, 'x@x.it')));
    await t('codice troppo lungo nel tempo rifiutato', assertFails(setDoc(doc(prop, 'passaggi', P), pd(C, 100))));
    await t('il proprietario dell\'app crea il codice', assertSucceeds(setDoc(doc(prop, 'passaggi', P), pd(C))));
    await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'passaggi', 'ScadutoSegreto1234567890'), pd(C, -1)); await setDoc(doc(c.firestore(), 'passaggi', 'AltraImpresa12345678901'), pd('zz')); });
    await t('codice scaduto rifiutato', assertFails(claim(estraneo, 'uX', 'ScadutoSegreto1234567890', 'x@x.it')));
    await t('codice di un\'altra impresa rifiutato', assertFails(claim(estraneo, 'uX', 'AltraImpresa12345678901', 'x@x.it')));
    await t('non si prende l\'impresa senza lasciare la ricevuta', assertFails(updateDoc(doc(estraneo, 'companies', C), { owner: 'uX', pass: P })));
    await t('non si passa l\'impresa a nome di un altro', assertFails(updateDoc(doc(estraneo, 'companies', C), { owner: 'uAmm', pass: P })));
    await t('un estraneo non vede l\'elenco dei passaggi', assertFails(getDocs(collection(estraneo, 'passaggi'))));
    await t('email falsa nella ricevuta rifiutata', assertFails(claim(amm, 'uAmm', P, 'finta@x.it')));
    await t('chi ha il codice diventa titolare (era in amministrazione)', assertSucceeds(claim(amm, 'uAmm', P, 'amm@x.it')));
    await t('il codice non si riusa', assertFails(claim(estraneo, 'uX', P, 'x@x.it')));
    await t('il vecchio titolare non comanda più', assertFails(updateDoc(doc(boss, 'companies', C), { name: 'Mia' })));
    await t('il vecchio titolare non vede più le persone', assertFails(getDocs(collection(boss, 'companies', C, 'members'))));
    await t('il nuovo titolare toglie il vecchio', assertSucceeds(deleteDoc(doc(amm, 'companies', C, 'members', 'uBoss'))));
    await t('il vecchio titolare non legge più niente', assertFails(getDoc(doc(boss, 'companies', C, 'settings/main'))));
    await t('la ricevuta non si cancella', assertFails(deleteDoc(doc(prop, 'passaggi', P))));
    await t('il proprietario dell\'app vede chi è il nuovo titolare', assertSucceeds(getDoc(doc(prop, 'passaggi', P)).then(d => { if (d.data().email !== 'amm@x.it') throw new Error('email'); })));
    await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await updateDoc(doc(f, 'companies', C), { owner: 'uBoss' }); await setDoc(doc(f, 'companies', C, 'members', 'uBoss'), { uid: 'uBoss', mid: 'titolare', name: 'T', email: '', role: 'titolare', lv: {}, active: true, code: '' }); });
  }

  await t('il titolare sospende l\'operaio', assertSucceeds(updateDoc(doc(boss, 'companies', C, 'members', 'uOp'), { active: false })));
  await t('l\'operaio sospeso non vede più niente', assertFails(getDoc(doc(op, 'companies', C, 'jobs/j1'))));
  await t('il titolare toglie il secondo operaio', assertSucceeds(deleteDoc(doc(boss, 'companies', C, 'members', 'uOp2'))));
  await t('chi è stato tolto non vede più niente', assertFails(getDoc(doc(op2, 'companies', C, 'todo/t1'))));
  await t('il titolare non toglie sé stesso', assertFails(deleteDoc(doc(boss, 'companies', C, 'members', 'uBoss'))));

  await env.cleanup();
  const k = res.filter(x => !x).length;
  console.log(`\n${res.length - k} OK, ${k} KO`);
  process.exit(k ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
