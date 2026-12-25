/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
'use strict';
/* ================= Ore del mese =================
   Il totale delle ore di ogni persona su tutti i cantieri, mese per mese (pagina S.page = 'hours' o 'hours:<idPersona>').
   - Le vede di tutti il titolare e chi vede tutti i lavori e gestisce conti o lavori (di base l'amministrazione);
     gli altri vedono solo le proprie.
   - Ogni ora conta nel giorno in cui è stata fatta: giornata del cantiere (j.days) o j.hd per i lavori di un giorno (hrsDays).
   - Le ore di prima della v23 non hanno una persona: riga "Senza nome" (NO_ONE). */
const NO_ONE = '-';
const seeAllHours = () => isBoss() || (can('vede') && (can('conti') || can('lavori', 2)));
const hoursName = id => id === NO_ONE ? 'Senza nome' : personName(id);
const hoursMonth = () => { const n = new Date(); return S.hy == null ? [n.getFullYear(), n.getMonth()] : [S.hy, S.hm]; };

/** Righe { who, date, job, min } di un mese ('2026-12'), solo quelle che chi usa l'app può vedere */
function hoursRows(month) {
  const out = [], all = seeAllHours(), mine = me().id, solo = soloTeam();
  const add = (who, date, job, min) => { if (min > 0 && String(date).startsWith(month) && (all || who === mine)) out.push({ who, date, job, min }); };
  for (const j of db.jobs) {
    if (isMulti(j)) {
      for (const [s, d] of Object.entries(j.days || {})) {
        for (const [id, v] of Object.entries(d.hrs || {})) add(id, s, j, +v || 0);
        add(solo ? mine : NO_ONE, s, j, +d.min || 0);
      }
    } else {
      const ids = new Set(Object.keys(j.hrs || {})); if (solo) ids.add(mine);
      for (const id of ids) for (const [s, v] of Object.entries(hrsDays(j, id))) add(id, s, j, v);
      if (!solo) add(NO_ONE, j.date, j, +j.minutes || 0);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.job.title || '').localeCompare(b.job.title || '', 'it'));
}
const hoursDays = rows => new Set(rows.map(r => r.date)).size;
const daysTxt = n => `${n} giorn${n === 1 ? 'o' : 'i'}`;

function viewHours(who) {
  const all = seeAllHours(), [y, m] = hoursMonth(), rows = hoursRows(`${y}-${pad(m + 1)}`);
  if (!all) who = me().id;
  const nav = monthNav(`${MONTHS[m]} ${y}`, 'hoursPrev', 'hoursNext', 'hoursToday');
  const list = who ? rows.filter(r => r.who === who) : rows;
  const running = db.jobs.some(j => j.timerStart || Object.keys(j.timers || {}).some(id => !who || id === who));
  const foot = `${running ? '<p class="muted small" style="margin:0 4px 10px">C\'è un cronometro acceso: quel tempo si aggiunge quando viene fermato.</p>' : ''}
    ${list.length ? '<button class="btn full" data-a="hoursCsv">Esporta per Excel (CSV)</button>' : ''}`;
  if (who) {
    const byDay = new Map(); for (const r of list) { if (!byDay.has(r.date)) byDay.set(r.date, []); byDay.get(r.date).push(r); }
    return {
      title: all ? hoursName(who) : 'Le mie ore',
      html: `${nav}<div class="card"><h3>Ore del mese</h3><div class="big">${fmtMin(sum(list.map(r => r.min)))}</div><div class="muted small">${daysTxt(byDay.size)} con ore segnate</div></div>
      ${[...byDay].map(([s, rs]) => `<div class="sec">${esc(fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long' }))} · ${fmtMin(sum(rs.map(r => r.min)))}</div>
        <div class="list">${rs.map(r => `<button class="item" data-a="openJob" data-id="${r.job.id}"><div class="main"><div class="t">${esc(r.job.title || 'Lavoro')}</div>${r.job.address ? `<div class="s">${esc(r.job.address)}</div>` : ''}</div><div class="r">${fmtMin(r.min)}</div></button>`).join('')}</div>`).join('')
        || '<div class="list"><div class="empty">Nessuna ora segnata in questo mese.</div></div>'}
      ${foot}`
    };
  }
  // chi è in squadra c'è sempre, anche a zero: così si vede chi non ha segnato niente
  const ids = [...new Set([...activeMembers().map(x => x.id), ...rows.map(r => r.who)])];
  const people = ids.map(id => { const rs = rows.filter(r => r.who === id); return { id, min: sum(rs.map(r => r.min)), days: hoursDays(rs), jobs: new Set(rs.map(r => r.job.id)).size }; })
    .sort((a, b) => (a.id === NO_ONE) - (b.id === NO_ONE) || b.min - a.min || hoursName(a.id).localeCompare(hoursName(b.id), 'it'));
  return {
    title: 'Ore del mese',
    html: `${nav}<div class="card"><h3>Tutta la squadra</h3><div class="big">${fmtMin(sum(rows.map(r => r.min)))}</div></div>
    <div class="list">${people.map(p => `<button class="item" data-a="hoursWho" data-id="${esc(p.id)}"><div class="main"><div class="t">${esc(hoursName(p.id))}</div>
      <div class="s">${p.min ? `${daysTxt(p.days)} · ${p.jobs} lavor${p.jobs === 1 ? 'o' : 'i'}` : 'Nessuna ora segnata'}</div></div><div class="r">${p.min ? fmtMin(p.min) : '0 h'}</div></button>`).join('')}</div>
    <p class="muted small" style="margin:-6px 4px 14px">Tocca una persona per vedere giorno per giorno dove ha lavorato.${people.some(p => p.id === NO_ONE) ? ' "Senza nome" sono le ore segnate prima che l\'app registrasse di chi erano.' : ''}</p>
    ${foot}`
  };
}
const hoursBtn = () => `<button class="btn full" data-a="hoursOpen" style="margin:0 0 14px">🕒 ${seeAllHours() ? 'Ore del mese di ogni persona' : 'Le mie ore del mese'}</button>`;

Object.assign(A, {
  hoursOpen: () => { S.hy = null; go({ page: 'hours' }); },
  hoursWho: id => go({ page: 'hours:' + id }),
  hoursPrev: () => { [S.hy, S.hm] = shiftMonth(...hoursMonth(), -1); render(); },
  hoursNext: () => { [S.hy, S.hm] = shiftMonth(...hoursMonth(), 1); render(); },
  hoursToday: () => { S.hy = null; render(); },
  hoursCsv: () => {
    const [y, m] = hoursMonth(), month = `${y}-${pad(m + 1)}`, who = String(S.page).split(':')[1];
    const list = hoursRows(month).filter(r => !who || r.who === who).sort((a, b) => hoursName(a.who).localeCompare(hoursName(b.who), 'it') || a.date.localeCompare(b.date));
    const rows = [['Persona', 'Data', 'Lavoro', 'Ore'], ...list.map(r => [hoursName(r.who), r.date.split('-').reverse().join('/'), r.job.title || 'Lavoro', (r.min / 60).toFixed(2).replace('.', ',')])];
    shareFile(`ore-${month}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n'), 'text/csv');
  }
});
