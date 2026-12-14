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

  // ---------- Nascita dell'impresa ----------
  await t('chi ha email non verificata non apre un\'impresa', assertFails(setDoc(doc(nonVerif, 'companies/zz'), { name: 'A', owner: 'uNV', created: serverTimestamp() })));
  await t('non si apre un\'impresa a nome di un altro', assertFails(setDoc(doc(estraneo, 'companies/zz'), { name: 'A', owner: 'uBoss', created: serverTimestamp() })));
  {
    const b = writeBatch(boss);
    b.set(doc(boss, 'companies', C), { name: 'Edil Rossi', owner: 'uBoss', created: serverTimestamp() });
    b.set(doc(boss, 'companies', C, 'members', 'uBoss'), { uid: 'uBoss', mid: 'titolare', name: 'Titolare', email: 'boss@x.it', role: 'titolare', lv: {}, active: true });
    await t('il titolare apre l\'impresa e si registra in un colpo solo', assertSucceeds(b.commit()));
  }
  await t('nessuno ruba l\'impresa cambiando il titolare', assertFails(updateDoc(doc(boss, 'companies', C), { owner: 'uX' })));
  await t('un estraneo non si autoregistra come titolare', assertFails(setDoc(doc(estraneo, 'companies', C, 'members', 'uX'), { uid: 'uX', mid: 'titolare', name: 'X', email: 'x@x.it', role: 'titolare', lv: {}, active: true })));

  // ---------- Inviti ----------
  const inv = (mid, name, email, role, lv) => ({ mid, name, email, role, lv });
  await t('il titolare invita l\'amministrazione', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', 'amm@x.it'), inv('amm', 'Giulia', 'amm@x.it', 'amministrazione', LV.amm))));
  await t('il titolare invita il responsabile', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', 'capo@x.it'), inv('capo', 'Marco', 'capo@x.it', 'capocantiere', LV.capo))));
  await t('il titolare invita l\'operaio', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', 'op@x.it'), inv('op1', 'Luca', 'op@x.it', 'operaio', LV.op))));
  await t('il titolare invita un secondo operaio', assertSucceeds(setDoc(doc(boss, 'companies', C, 'invites', 'op2@x.it'), inv('op2', 'Paolo', 'op2@x.it', 'operaio', LV.op))));
  await t('l\'operaio non si fa inviti da solo', assertFails(setDoc(doc(op, 'companies', C, 'invites', 'x@x.it'), inv('x', 'X', 'x@x.it', 'operaio', LV.amm))));
  await t('l\'invitato trova il suo invito', assertSucceeds(getDocs(query(collectionGroup(op, 'invites'), where('email', '==', 'op@x.it')))));
  await t('non si leggono gli inviti degli altri', assertFails(getDocs(query(collectionGroup(op, 'invites'), where('email', '==', 'amm@x.it')))));
  await t('l\'operaio non accetta con più permessi di quelli dati', assertFails(setDoc(doc(op, 'companies', C, 'members', 'uOp'), { uid: 'uOp', mid: 'op1', name: 'Luca', email: 'op@x.it', role: 'operaio', lv: LV.amm, active: true })));
  await t('un estraneo non entra senza invito', assertFails(setDoc(doc(estraneo, 'companies', C, 'members', 'uX'), { uid: 'uX', mid: 'op1', name: 'Luca', email: 'x@x.it', role: 'operaio', lv: LV.op, active: true })));
  for (const [db, uid, mid, name, email, role, lv] of [[amm, 'uAmm', 'amm', 'Giulia', 'amm@x.it', 'amministrazione', LV.amm], [capo, 'uCapo', 'capo', 'Marco', 'capo@x.it', 'capocantiere', LV.capo], [op, 'uOp', 'op1', 'Luca', 'op@x.it', 'operaio', LV.op], [op2, 'uOp2', 'op2', 'Paolo', 'op2@x.it', 'operaio', LV.op]]) {
    await t(`${name} accetta l'invito`, assertSucceeds(setDoc(doc(db, 'companies', C, 'members', uid), { uid, mid, name, email, role, lv, active: true })));
    await t(`${name} toglie l'invito usato`, assertSucceeds(deleteDoc(doc(db, 'companies', C, 'invites', email))));
  }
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
  await t('l\'impresa non tocca i dati dell\'app per artigiani', assertFails(getDoc(doc(boss, 'users/uAltro/items/jobs~1'))));
  await t('l\'app per artigiani funziona come prima', assertSucceeds(setDoc(doc(estraneo, 'users/uX/items/jobs~1'), { j: '{}', ts: serverTimestamp(), del: false })));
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
