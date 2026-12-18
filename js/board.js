"use strict";
window.CitadelBoard = function ({ $, C, ui, el, esc, suitIcon, portraitUrl, playerLabel }) {
  function tokenEl(game, i) {
    const p = game.party[i];
    const t = el('span', 'token' + (i === game.active ? ' active' : '') + (!p.alive ? ' fallen' : ''));
    t.style.backgroundImage = `url('${portraitUrl(i)}')`;
    t.dataset.i = i;
    t.classList.toggle('bloodied',p.hp<=1);
    t.title = playerLabel(i);
    return t;
  }

  function renderSlots(s) {
    [...$('slots').children].forEach((b, slot) => {
      const q = s.quests[slot];
      b.innerHTML = '';
      b.className = 'slot' + (!q ? ' empty' : '') + (ui.selectedSlot === slot ? ' selected' : '');
      if (!q) { b.disabled = true; b.setAttribute('aria-label', 'Empty quest frame'); return; }
      b.disabled = false;
      const def = C.questDef(q.id);
      const pct = Math.min(100, Math.round(q.progress / q.needed * 100));
      if (q.timer <= 2) b.classList.add('urgent');
      const mod = q.mod && C.MODS[q.mod];
      b.title = mod ? mod.name + ': ' + mod.text : '';
      b.innerHTML = `<span class="qname">${esc(def.name)}${mod ? ' <em class="qmod ' + q.mod + '">' + mod.name + '</em>' : ''}</span>` +
        `<span class="qmeta">${suitIcon(def.suit)}<span>${q.progress}/${q.needed}</span>` +
        `<span class="timer" title="rounds left">${q.timer} rd</span></span>` +
        `<span class="bar"><i style="width:${pct}%"></i></span>`;
      b.setAttribute('aria-label', `${def.name}: ${q.progress} of ${q.needed}, ${q.timer} rounds left`);
      const tk = el('div', 'tokens');
      s.party.forEach((p, i) => { if (p.loc === slot && p.alive && !p.exiled) tk.appendChild(tokenEl(s, i)); });
      b.appendChild(tk);
    });
    const cit = $('tokens-citadel');
    cit.innerHTML = '';
    s.party.forEach((p, i) => { if (p.loc === C.CITADEL && !p.exiled) cit.appendChild(tokenEl(s, i)); });
    $('citadelSpot').classList.toggle('here', s.party[s.active].loc === C.CITADEL);
  }


  function renderSiege(s) {
    const interval = C.siegeInterval(s);
    const next = interval - s.turn % interval;
    const el = $('reinforcements');
    el.textContent = interval && !s.over ? (next === 1 ? ' +1 next turn' : ' +1 in ' + next + ' turns') : '';
    el.parentElement.classList.toggle('breach', s.siege >= 9 || (interval > 0 && next === 1));
  }
  return { renderSlots, renderSiege };
};
