// Nel simulatore conferma l'email di un account nuovo (come se la persona toccasse il link nell'email),
// poi tocca "Ho confermato" nell'app e accetta i termini (v29; per fermarsi prima: conferma(p, email, true)).
const AUTH = 'http://127.0.0.1:9099';
module.exports = async function conferma(p, email, senzaTermini) {
  await p.waitForSelector('.sy-verify [data-ok]', { timeout: 30000 });
  let code;
  for (let i = 0; i < 40 && !code; i++) {
    const r = await (await fetch(`${AUTH}/emulator/v1/projects/demo-pro/oobCodes`)).json();
    const c = (r.oobCodes || []).filter(x => x.requestType === 'VERIFY_EMAIL' && x.email === email.toLowerCase()).pop();
    if (c) code = c.oobCode; else await new Promise(r => setTimeout(r, 250));
  }
  if (!code) throw new Error('email di conferma non arrivata per ' + email);
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:update?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: code }) });
  if (!r.ok) throw new Error('conferma rifiutata: ' + (await r.text()));
  await p.click('.sy-verify [data-ok]');
  await p.waitForSelector('.sy-verify', { state: 'detached', timeout: 20000 });
  if (senzaTermini) return;
  await p.waitForSelector('.sy-terms [data-c]', { timeout: 30000 }); await p.check('.sy-terms [data-c]'); await p.click('.sy-terms [data-ok]');
};
