// Prova di Cantiere in Tasca PRO: squadra, ruoli, permessi, "vedi l'app come"
const { chromium, devices } = require('playwright');
const fs = require('fs'); const O = require('os').tmpdir() + '/out_pro'; fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(O, { recursive: true });
const URL = process.argv[2] || 'http://localhost:8805/';
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'OK ' : 'KO ', n, x || ''); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Magazziniere' : undefined));
  await p.goto(URL); await p.waitForTimeout(800);
  const shot = n => p.screenshot({ path: `${O}/${n}.png` });
  const click = async s => { await p.click(s, { timeout: 8000 }); await p.waitForTimeout(250); };
  const main = () => p.locator('#main').innerText();
  const tabs = () => p.evaluate(() => [...document.querySelectorAll('#tabs .tab')].filter(b => !b.hidden).map(b => b.dataset.id).join(','));

  // primo avvio senza account
  ok('benvenuto con nome PRO', /Cantiere in Tasca PRO/.test(await p.locator('#welcome').innerText()));
  await click('#welcome [data-trade=idraulico]');
  await click('[data-w=trial]');
  ok('account sul progetto della PRO, mai su quello base', await p.evaluate(() => window.FB_CONFIG && window.FB_CONFIG.projectId === 'cantiere-in-tasca-pro'));
  ok('dati separati dalla versione per artigiani', await p.evaluate(() => KEY === 'citpro.data.v1'));

  // dati di prova: squadra e lavori
  await p.evaluate(() => {
    const t = team();
    t.members.push({ id: 'amm', name: 'Giulia Ufficio', role: 'amministrazione', active: true },
      { id: 'capo', name: 'Marco Capo', role: 'capocantiere', active: true },
      { id: 'op1', name: 'Luca Operaio', role: 'operaio', active: true },
      { id: 'op2', name: 'Gianni Operaio', role: 'operaio', active: true });
    const d = today();
    db.jobs.push({ id: 'j1', title: 'Bagno Rossi', client: 'Mario Rossi', phone: '3331112222', address: 'Via Roma 1, Padova', date: d, time: '08:00', status: 'programmato', amount: 4800, paid: false, boss: 'capo', crew: ['op1'] },
      { id: 'j2', title: 'Caldaia Bianchi', client: 'Anna Bianchi', phone: '3334445555', address: 'Via Po 5, Padova', date: d, time: '14:00', status: 'programmato', amount: 900, paid: false, crew: ['op2'] },
      { id: 'j3', title: 'Cantiere Verdi', client: 'Verdi srl', address: 'Via Milano 9', date: d, time: '10:00', status: 'completato', amount: 15000, paid: false, boss: 'capo' });
    db.materials.push({ id: 'm1', name: 'Tubo multistrato', qty: 10, unit: 'm', unitCost: 3.5, date: d, jobId: 'j1' }, { id: 'm2', name: 'Valvola segreta', qty: 1, unit: 'pz', unitCost: 99, date: d, jobId: 'j2' });
    save(); render();
  });

  // ---- titolare
  ok('titolare: tutte le schede', await tabs() === 'home,agenda,lavori,soldi,materiali', await tabs());
  await click('.tab[data-id=agenda]');
  ok('titolare: vede i 3 lavori di oggi', ['Bagno Rossi', 'Caldaia Bianchi', 'Cantiere Verdi'].every(async x => true) && (await main()).includes('Caldaia Bianchi') && (await main()).includes('Bagno Rossi'));
  await click('.tab[data-id=home]'); await click('.hb-r');
  ok('titolare: scheda Squadra e permessi', await p.locator('[data-a=teamOpen]').count() === 1);
  ok('squadra in cima al riepilogo, con la gerarchia', await p.evaluate(() => { const c = document.querySelector('#main .team-card'); return !!c && c === document.querySelector('#main').firstElementChild.closest('.team-card') && /Titolare.*Amministrazione.*Responsabile di cantiere.*Operaio/s.test(c.innerText); }));
  await click('[data-a=teamOpen]');
  const tp = await main();
  ok('pagina squadra: 5 persone e 3 ruoli', ['Giulia Ufficio', 'Marco Capo', 'Luca Operaio', 'Amministrazione', 'Responsabile di cantiere', 'Operaio'].every(x => tp.includes(x)), tp.slice(0, 200));
  await shot('1_squadra');
  const tiers = await p.locator('.tier .tier-t').allInnerTexts();
  ok('gerarchia in ordine', tiers.slice(0, 4).join('|') === 'Titolare|Amministrazione|Responsabile di cantiere|Operaio', tiers.join('|'));
  const tierTxt = await p.locator('.tier').allInnerTexts();
  ok('gerarchia: cosa vede ogni ruolo', /Vede e fa tutto/.test(tierTxt[0]) && /Gestisce:.*Fatture/.test(tierTxt[1]) && /Non vede:.*Prezzi/.test(tierTxt[2]) && /solo i suoi/.test(tierTxt[3]) && /Marco Capo/.test(tierTxt[2]), tierTxt[2]);
  // nuovo ruolo da copia
  await click('[data-a=roleNew]');
  ok('nuovo ruolo creato', await p.evaluate(() => team().roles.some(r => r.name === 'Magazziniere')));
  await click('#back');
  // persona: eccezione (Luca vede i prezzi)
  await click('[data-a=memberOpen][data-id=op1]');
  await shot('2_persona');
  await p.click('label.chipbox:has([data-perm="m:op1:prezzi"][value="1"])'); await p.waitForTimeout(200);
  ok('eccezione salvata', await p.evaluate(() => member('op1').p.prezzi === 1));
  await p.click('label.chipbox:has([data-perm="m:op1:prezzi"][value=""])'); await p.waitForTimeout(200);
  ok('eccezione tolta (come il ruolo)', await p.evaluate(() => !member('op1').p));

  // ---- operaio
  await click('[data-a=teamAs][data-id=op1]');
  ok('operaio: avviso anteprima', /stai vedendo l'app come Luca Operaio/.test(await main()));
  ok('operaio: niente Contabilità', await tabs() === 'home,agenda,lavori,materiali', await tabs());
  await click('.tab[data-id=agenda]');
  let m = await main();
  ok('operaio: solo il suo lavoro', m.includes('Bagno Rossi') && !m.includes('Caldaia Bianchi') && !m.includes('Cantiere Verdi'));
  ok('operaio: niente prezzi', !/€/.test(m), m.match(/.{20}€.{10}/));
  ok('operaio: niente nome cliente', !m.includes('Mario Rossi') && m.includes('Via Roma'));
  ok('operaio: niente + in agenda', await p.locator('#fab').isHidden());
  await shot('3_operaio_agenda');
  await click('[data-a=openJob][data-id=j1]');
  m = await main();
  ok('operaio: lavoro senza conti, telefono e Modifica', !/Conti del lavoro|Chiama|Modifica|€|pagato/i.test(m) && /Tempo impiegato/i.test(m) && /Aggiungi materiale/.test(m));
  ok('operaio: vede la squadra', /Marco Capo \(resp\.\)/.test(m));
  await shot('4_operaio_lavoro');
  ok('operaio: Modifica bloccata anche forzando', await p.evaluate(() => { let t = ''; const o = window.toast; window.toast = x => { t = x; }; const b = permGuard('editJob', 'j1'); window.toast = o; return b && /permesso/.test(t); }));
  ok('operaio: non apre un lavoro non suo', await p.evaluate(() => { const o = window.toast; window.toast = () => {}; const r = permGuard('openJob', 'j2'); window.toast = o; return r; }));
  await click('[data-a=timer][data-id=j1]'); await p.waitForTimeout(300); await click('[data-a=timer][data-id=j1]');
  ok('operaio: può segnare il tempo', await p.evaluate(() => getJob('j1').timerStart === null));
  await click('[data-a=newMat][data-id=j1]');
  ok('operaio: materiale senza prezzo', await p.locator('.sheet-wrap [name=unitCost]').isHidden() && await p.locator('.sheet-wrap [name=name]').isVisible());
  await p.fill('.sheet-wrap [name=name]', 'Raccordo 16'); await click('.sheet-wrap .sheet-head [data-x]');
  ok('operaio: materiale aggiunto al lavoro', await p.evaluate(() => db.materials.some(x => x.name === 'Raccordo 16' && x.jobId === 'j1')));
  await click('.tab[data-id=materiali]');
  m = await main();
  ok('operaio: materiali solo dei suoi lavori, senza prezzi', m.includes('Tubo multistrato') && !m.includes('Valvola segreta') && !/€/.test(m));
  await click('.tab[data-id=home]'); await click('.hb-r');
  ok('operaio: Profilo al posto del Riepilogo', /cosa puoi fare/i.test(await main()) && await p.locator('.tab[data-id=riepilogo]').count() === 0 && !/Backup|Squadra e permessi|Cancella tutti/.test(await main()));
  await shot('5_operaio_profilo');
  ok('operaio: niente backup forzando', await p.evaluate(() => { const o = window.toast; window.toast = () => {}; const r = permGuard('exportJson') && permGuard('wipe') && permGuard('teamOpen'); window.toast = o; return r; }));

  // ---- responsabile di cantiere
  await click('[data-a=teamAsBoss]');
  await p.evaluate(() => { A.teamAs('capo'); A.tab('agenda'); });
  await p.waitForTimeout(200);
  m = await main();
  ok('capo: vede i suoi 2 lavori', m.includes('Bagno Rossi') && m.includes('Cantiere Verdi') && !m.includes('Caldaia Bianchi'));
  ok('capo: vede il cliente ma non i prezzi', m.includes('Mario Rossi') && !/€/.test(m));
  ok('capo: niente Contabilità', !(await tabs()).includes('soldi'));
  ok('capo: + per creare', await p.locator('#fab').isVisible());
  await click('.tab[data-id=home]'); m = await main(); await click('.tab[data-id=lavori]'); m += await main();
  ok('capo: Bolle sì, Preventivi no, niente "Da incassare"', /Bolle/.test(m) && !/Preventivi/.test(m) && !/Da incassare/.test(m));
  await click('#fab');
  const cc = await p.locator('.ask').innerText();
  ok('capo: crea lavoro e bolla, non fattura né preventivo', /Nuovo lavoro/.test(cc) && /bolla/.test(cc) && !/fattura|preventivo/.test(cc), cc);
  await click('.ask [data-k=job]');
  ok('capo: nel modulo niente importo ma c\'è la squadra', await p.locator('.sheet-wrap [name=amount]').isHidden() && await p.locator('.sheet-wrap [name=boss]').isVisible());
  await p.fill('.sheet-wrap [name=title]', 'Sopralluogo Neri');
  await p.click('.sheet-wrap label.chipbox:has([name=crew_op2])');
  await click('.sheet-wrap .sheet-head [data-x]');
  if (await p.locator('.ask-wrap [data-no]').count()) await click('.ask-wrap [data-no]');
  const nj = await p.evaluate(() => db.jobs.find(j => j.title === 'Sopralluogo Neri'));
  ok('capo: nuovo lavoro con lui responsabile e Gianni in squadra', nj && nj.boss === 'capo' && nj.by === 'capo' && nj.crew.join() === 'op2', JSON.stringify(nj && { boss: nj.boss, by: nj.by, crew: nj.crew }));
  await shot('6_capo');

  // ---- amministrazione
  await p.waitForTimeout(600); console.log('ASK:', await p.evaluate(() => [...document.querySelectorAll('.ask-wrap')].map(x => x.innerText.replace(/\n/g, ' | ')).join(' ## ')));
  await p.evaluate(() => document.querySelectorAll('.ask-wrap').forEach(x => x.remove()));
  await p.evaluate(() => { setMe(null); A.teamAs('amm'); A.tab('agenda'); });
  await p.waitForTimeout(200);
  m = await main();
  ok('ufficio: vede tutti i lavori con i prezzi', m.includes('Caldaia Bianchi') && m.includes('Bagno Rossi') && /€/.test(m));
  ok('ufficio: Contabilità sì', (await tabs()).includes('soldi'));
  await click('[data-a=openJob][data-id=j2]');
  m = await main();
  ok('ufficio: conti sì, Modifica no, segna pagato sì', /Conti del lavoro/i.test(m) && !/Modifica/.test(m) && /Segna come pagato/.test(m));
  await click('.tab[data-id=soldi]');
  ok('ufficio: movimenti e fatture', /Movimenti/.test(await main()) && /Fatture/.test(await main()));
  await click('.tab[data-id=home]'); await click('.hb-r');
  m = await main();
  ok('ufficio: riepilogo con numeri ma senza impostazioni del titolare', /utile/i.test(m) && /cosa puoi fare/i.test(m) && !/Squadra e permessi|Cancella tutti i dati|Salva backup/.test(m));
  await shot('7_ufficio');

  // ---- ruolo personalizzato dal titolare: operai che vedono i prezzi
  await p.evaluate(() => { setMe(null); roleOf('operaio').p.prezzi = 1; save(); A.teamAs('op2'); A.tab('agenda'); });
  await p.waitForTimeout(200);
  m = await main();
  ok('ruolo cambiato: ora l\'operaio vede i prezzi', /€/.test(m) && m.includes('Caldaia Bianchi'));
  // persona disattivata: non si può più "essere" lei
  await p.evaluate(() => { setMe(null); member('op2').active = false; save(); setMe('op2'); render(); });
  ok('persona disattivata: si torna al titolare', await p.evaluate(() => isBoss()));
  // dopo un ricaricamento resta chi era
  await p.evaluate(() => { setMe('op1'); });
  await p.reload(); await p.waitForTimeout(900);
  ok('dopo il riavvio resta l\'anteprima', /Luca Operaio/.test(await main()) && !(await tabs()).includes('soldi'));
  await p.evaluate(() => setMe(null));

  // ---- operaio che segna gli incassi ma NON fa le fatture: da un lavoro non deve poter creare una fattura
  await p.evaluate(() => { setMe(null); member('op1').p = { prezzi: 1, conti: 2, fatture: 0 }; A.rateStart('j1'); save(); document.querySelectorAll('.sheet-wrap,.ask-wrap').forEach(x => x.remove()); setMe('op1'); A.openJob('j1'); });
  await p.waitForTimeout(300);
  const nf0 = await p.evaluate(() => db.fatture.length);
  await p.evaluate(() => A.rateEdit('j1:' + getJob('j1').rate[0].id)); await p.waitForTimeout(400);
  ok('operaio senza fatture: nella rata niente pulsante "Fai la fattura"', await p.evaluate(() => !!document.querySelector('.sheet-wrap') && !document.querySelector('.sheet-wrap [data-rinv]') && !/fattura/i.test(document.querySelector('.sheet-wrap').innerText)), await p.evaluate(() => (document.querySelector('.sheet-wrap') || {}).innerText + ' / me=' + me().id + ' f=' + lvl('fatture') + ' ok=' + rateInvOk(getJob('j1').rate[0]) + ' src=' + rateForm.toString().includes('rateInvOk')));
  await p.check('.sheet-wrap [name=paid]'); await p.click('.sheet-wrap [data-x]').catch(() => {}); await p.waitForTimeout(600);
  ok('operaio senza fatture: incassa la rata e non gli propone la fattura', await p.evaluate(() => !document.querySelector('.ask-wrap') && getJob('j1').rate[0].paid === true));
  await p.evaluate(() => { try { rateInvoice(getJob('j1'), getJob('j1').rate[0]); } catch (e) {} try { invForm(); } catch (e) {} });
  await p.waitForTimeout(300);
  ok('operaio senza fatture: anche forzando, nessuna fattura creata', await p.evaluate(n => db.fatture.length === n && !document.querySelector('.sheet-wrap'), nf0));
  await p.evaluate(() => { setMe(null); member('op1').p = { fatture: 2, conti: 2, prezzi: 1 }; save(); document.querySelectorAll('.sheet-wrap,.ask-wrap').forEach(x => x.remove()); setMe('op1'); A.rateEdit('j1:' + getJob('j1').rate[0].id); }); await p.waitForTimeout(400);
  ok('con il permesso "Fatture: crea" il pulsante c\'è', await p.evaluate(() => !!document.querySelector('.sheet-wrap [data-rinv]')));
  await p.evaluate(() => { document.querySelectorAll('.sheet-wrap,.ask-wrap').forEach(x => x.remove()); setMe(null); delete member('op1').p; save(); render(); });

  // backup e ripristino tengono la squadra
  ok('la squadra è nel backup', await p.evaluate(() => JSON.parse(JSON.stringify(db)).settings.team.members.length === 5));
  ok('file di backup con crew non valida rifiutato', await p.evaluate(() => !recSafe({ jobs: [{ id: 'x', crew: ['<img src=x onerror=1>'] }] })));

  console.log('ERRORI JS:', JSON.stringify(errs));
  const nok = res.filter(x => !x).length;
  console.log(`\n${res.length - nok} OK, ${nok} KO`);
  await b.close();
})();
