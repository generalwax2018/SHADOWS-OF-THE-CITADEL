"use strict";
window.CitadelDecisions = function ({ C, $, state, inquest, isTraitorMe, openModal, closeModal, suitIcon, esc, portraitUrl, dname, act, perform }) {
  function openAccuse() {
    const s = state();
    let pick = null;
    const sus = C.suspicion(s);
    let h = '<h2 id="modalTitle">Accuse a defender</h2><p>If you are right, the Traitor is cast out and a white sword is seated. ' +
      'If you are wrong, the accused loses their next turn and a black sword is seated.</p><p class="finding">' + inquest.verdict(s) + '</p><div class="pick">';
    s.party.forEach((p, i) => {
      if (!p.alive || p.exiled || i === s.active) return;
      h += `<button type="button" data-i="${i}"><div class="portrait"><img src="${portraitUrl(i)}" alt=""></div>${esc(dname(i))}<br><small>named ${sus[i]}/${s.rumors.length}</small></button>`;
    });
    h += '</div><div class="modal-actions"><button type="button" data-a="cancel">Cancel</button><button type="button" class="danger" data-a="ok" disabled>Accuse</button></div>';
    openModal(h);
    const card = $('modalCard');
    card.querySelectorAll('.pick button').forEach(b => b.onclick = () => {
      pick = +b.dataset.i;
      card.querySelectorAll('.pick button').forEach(x => x.classList.toggle('sel', x === b));
      card.querySelector('[data-a="ok"]').disabled = false;
    });
    card.querySelector('[data-a="cancel"]').onclick = closeModal;
    card.querySelector('[data-a="ok"]').onclick = () => { closeModal(); if (pick != null) act(() => perform('accuse', pick)); };
  }

  function openPlot() {
    const s = state();
    if (!isTraitorMe() || s.traitorRevealed || s.plot) return;
    let h = '<h2 id="modalTitle">Lay a plot</h2><p>Free, and no one sees you do it. The plot springs at the start of a later turn, ' +
      `within the next ${C.livingIdx(s).length}. A mission with no progress by then is spared and the blow falls elsewhere.</p><div class="pick plot-pick">`;
    s.quests.forEach((q, slot) => {
      if (!q) return;
      const def = C.questDef(q.id);
      h += `<button type="button" data-t="${slot}">${suitIcon(def.suit)}<b>${esc(def.name)}</b><small>${q.progress}/${q.needed} &middot; ${q.timer} rd</small></button>`;
    });
    h += `<button type="button" data-t="${C.CITADEL}"><b>Open a postern</b><small>+1 siege engine</small></button>`;
    h += '</div><div class="modal-actions"><button type="button" data-a="cancel">Cancel</button></div>';
    openModal(h);
    const box = $('modalCard');
    box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { closeModal(); act(() => perform('sabotageAction', +b.dataset.t)); });
    box.querySelector('[data-a="cancel"]').onclick = closeModal;
  }

  return { openAccuse, openPlot };
};
