// The board shows the recent path. The ledger keeps every public event.
window.CitadelPath = function ({ C, $, esc, openModal, closeModal, info, art, tone, state }) {
  const paintings = {
    siege1:'shadow/siege1', siege2:'quest-walls', hand:'shadow/hand', sabotage:'shadow/hand',
    wound:'quest-pass', gate:'art/gates', dread:'ui/defeat', whisper:'ui/traitor',
    famine:'art/archives', eclipse:'art/sea', calm:'art/mountains', omen:'art/beacons',
    dispelled:'feats/dispel', wave:'shadow/siege1', sortie:'feats/relief', warcry:'feats/warcry'
  };
  function picture(t) {
    const q = t.quest && C.questDef(t.quest);
    const path = C.SUITS.includes(t.type) ? 'cards/' + t.type :
      q ? q.img || 'art/' + q.id : paintings[t.type] || 'ui/defeat';
    return art.byType[t.type] || window.CitadelMissions.versioned('assets/' + path + '.webp');
  }
  const name = t => (info(t.type) || [t.type])[0];
  const effect = t => t.effect || 'View report';
  const text = t => t.detail || (info(t.type) || [null,''])[1];
  const when = t => 'Round ' + t.r + (t.turn ? ' · Turn ' + t.turn : '');
  const mood = t => t.effect === 'Betrayal' ? 'ruin' : tone[t.type] || 'warn';
  const ledger = $('pathBook');
  const box = $('trail');
  let previous = '', atEnd = true;
  box.addEventListener('scroll', () => { atEnd = box.scrollWidth - box.clientWidth - box.scrollLeft < 4; }, {passive:true});
  if (window.ResizeObserver) new ResizeObserver(() => {
    if (atEnd) box.scrollLeft = box.scrollWidth;
  }).observe(box);
  function inspect(index, source) {
    const items = state().trail || [];
    const t = items[index];
    if (!t) return;
    openModal(`<div class="entry-art"><img src="${esc(picture(t))}" alt=""><small>${esc(when(t))}</small>
      <h2 id="modalTitle">${esc(name(t))}</h2></div>
      <h3>${esc(effect(t))}</h3><p>${esc(text(t))}</p>
      <div class="entry-nav"><button data-step="-1" ${index ? '' : 'disabled'}>Earlier</button>
      <span>${index+1} of ${items.length}</span>
      <button data-step="1" ${index+1 === items.length ? 'disabled' : ''}>Later</button></div>
      <div class="modal-actions"><button data-close class="primary">Back to board</button></div>`,
      () => (source.isConnected ? source : ledger).focus({ preventScroll:true }));
    const card = $('modalCard');
    card.querySelectorAll('[data-step]').forEach(b => b.onclick = () => inspect(index + Number(b.dataset.step),source));
    card.querySelector('[data-close]').onclick = closeModal;
    card.querySelector('[data-close]').focus({preventScroll:true});
  }
  ledger.onclick = () => inspect((state().trail || []).length - 1, ledger);
  function render(s, ui) {
    const all = s.trail || [], offset = Math.max(0,all.length-24), recent = all.slice(offset);
    const key = JSON.stringify([recent,offset,s.siege,s.over?.win,Object.keys(art.byType)]);
    if (key === previous && ui.trailLen != null) return;
    previous = key;
    const known = ui.trailLen ?? all.length;
    const following = all.length !== known || ui.trailLen == null;
    const scroll = box.scrollLeft;
    const focus = box.contains(document.activeElement) ? document.activeElement.dataset.entry : null;
    ledger.disabled = !all.length;
    ledger.title = 'Inspect the latest event and browse the complete history';
    ledger.querySelector('small').textContent = all.length ? 'Review ' + all.length + (all.length === 1 ? ' event' : ' events') : 'No events yet';
    box.replaceChildren();
    recent.forEach((t,k) => {
      const index = offset+k;
      const last = index === all.length-1;
      const node = document.createElement('div');
      node.setAttribute('role','listitem');
      node.className = 'tchip ' + mood(t) + (last ? ' last' : '') + (index >= known ? ' fresh' : '');
      node.classList.toggle('linked',!!t.turn && t.turn===recent[k+1]?.turn);
      node.classList.toggle('betrayal',t.effect==='Betrayal');
      node.classList.toggle('ruined',t.type==='failed');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.entry = index;
      b.title = when(t) + ' · ' + text(t);
      b.setAttribute('aria-label', when(t) + '. ' + name(t) + '. ' + effect(t) + '. Inspect event');
      const own = !!art.byType[t.type];
      b.innerHTML = `<img class="${own ? 'tchip-art' : 'path-paint'}" src="${esc(picture(t))}" alt="">
        <span><small>${last ? 'Latest · ' : ''}R${esc(t.r)}${t.turn ? '  T'+esc(t.turn) : ''}</small>
        <b>${esc(t.effect==='Betrayal'?'Sword broken':name(t))}</b><em>${esc(effect(t))}</em></span>`;
      b.onclick = () => inspect(index,b);
      node.appendChild(b);
      box.appendChild(node);
    });
    const route = document.createElement('div');
    route.className='path-route';
    route.setAttribute('aria-hidden','true');
    route.style.setProperty('--advance', (s.siege / C.SIEGE_MAX * 100) + '%');
    route.innerHTML='<i></i>';
    box.appendChild(route);
    const end = document.createElement('div');
    end.className = 'tchip citadel';
    end.setAttribute('role','listitem');
    end.innerHTML = `<b>${s.over ? (s.over.win ? 'Held' : 'Fallen') : 'Citadel'}</b><span>${s.siege}/12 siege</span>`;
    box.appendChild(end);
    ui.trailLen = all.length;
    if (following) atEnd = true;
    box.scrollLeft = atEnd ? box.scrollWidth : scroll;
    if (focus != null) box.querySelector('[data-entry="'+focus+'"]')?.focus({preventScroll:true});
  }
  return {render, picture};
};
