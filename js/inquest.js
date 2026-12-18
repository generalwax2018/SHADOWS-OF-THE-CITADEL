"use strict";
// Public testimony and deeds. Plot timing is shown only after the game.
window.CitadelInquest = function ({ C, esc, dname }) {
  const names = seats => seats.map(i => esc(dname(i))).join(' · ');

  function verdict(s) {
    if (s.traitorRevealed) return 'Unmasked · ' + esc(dname(s.traitor));
    const pool = C.suspects(s);
    if (!pool.length) return 'Awaiting witnesses';
    const alone = pool.length === 1;
    return (alone ? 'Only possible suspect' : 'Still under suspicion') + ' · ' + names(pool) +
      (alone && pool[0] === s.active ? ' (another defender must accuse)' : '');
  }

  function testimony(s, k) {
    const r = s.rumors[k], incident = s.incidents?.[k];
    const heading = incident ? `Turn ${incident.turn} · ${esc(incident.blow)}` : 'Report ' + (k + 1);
    // The two witnesses disagree on the last figure. Neither is privileged.
    const accounts = r.length === 1 ? 'Both witnesses saw ' + names(r) :
      `<span>Watchman</span> ${names(r.slice(0, -1))}<br><span>Ferryman</span> ${names(r.slice(1))}`;
    return `<div class="deposition"><b>${heading}</b>${accounts}</div>`;
  }

  function rumors(s) {
    const tally = C.suspicion(s), pool = C.suspects(s);
    const list = s.party.map((_, i) => i).filter(i => tally[i]).sort((a,b) => tally[b] - tally[a]);
    const evidence = s.rumors.length ?
      '<p>Combine both accounts for each attack. The Traitor appears in every combined list.</p>' +
      '<div class="tally">' + list.map(i => `<span class="${pool.includes(i) ? 'hot' : ''}">${esc(dname(i))} ${tally[i]}/${s.rumors.length}${s.cleared?.includes(i) ? ' · cleared' : ''}</span>`).join('') + '</div>' +
      s.rumors.map((_, k) => testimony(s, k)).reverse().join('') :
      '<p>After sabotage, compare the two witness accounts here.</p>';
    const deeds = (s.deeds || []).slice().reverse().map(d =>
      `<div class="rumor">T${d.turn} · <b>${esc(dname(d.actor))}</b> · ${esc(d.text)}</div>`).join('');
    return '<b class="finding">' + verdict(s) + '</b>' + evidence +
      (deeds ? '<h3>Roll of honour</h3><p>Even the Traitor can earn a place here.</p>' + deeds : '');
  }

  function oathLine(s, i) {
    const o = C.oath(s, i);
    if (!o) return '';
    return `<div class="oath${o.done ? ' kept' : ''}"><b>${o.done ? 'Oath kept' : o.title}</b> · ${o.text} (${o.value}/${o.goal}${o.needsFeat ? ', feat pending' : ''})<i style="width:${Math.min(100,100*o.value/o.goal)}%"></i></div>`;
  }

  function reveal(s) {
    if (!s.over) return '';
    const events = (s.deeds || []).filter(d => d.actor === s.traitor).map(d => ({ turn: d.turn, text: esc(d.text) }));
    s.rumors.forEach((r, k) => {
      const e = s.incidents?.[k];
      if (!e) return;
      if (e.laid) events.push({ turn: e.laid, text: 'Laid plot #' + (k + 1) });
      events.push({ turn: e.turn, text: (e.laid ? 'Plot' : 'Treachery') + ' #' + (k + 1) +
        ' · ' + esc(e.blow) + '<small>Witnesses named ' + names(r) + '</small>' });
    });
    (s.accusations || []).forEach(a => events.push({
      turn: a.turn, text: esc(dname(a.actor)) + ' accused ' + esc(dname(a.target)) +
        (a.correct ? ' · the Traitor was exiled' : ' · innocent, one black sword')
    }));
    if (s.plot) events.push({turn: s.plot.laid || s.turn, text: 'A plot never sprang'});
    const history = events.sort((a,b) => a.turn - b.turn).map(e =>
      `<li><b>T${e.turn}</b><div>${e.text}</div></li>`).join('');
    return (history ? '<h3>Behind the mask · ' + esc(dname(s.traitor)) + '</h3><ol class="inquest">' + history + '</ol>' : '') +
      (s.oaths ? '<details class="pledges"><summary>Personal oaths · ' +
        s.party.filter((_,i) => C.oath(s,i)?.done).length + ' of ' + s.party.length + ' kept</summary>' +
        s.party.map((_,i) => '<b>' + esc(dname(i)) + '</b>' + oathLine(s,i)).join('') + '</details>' : '');
  }
  return { verdict, rumors, oathLine, reveal };
};
