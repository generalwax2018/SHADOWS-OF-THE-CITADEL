/* Shadows of the Citadel - UI. Renders engine state; never changes rules. */
(function () {
  'use strict';
  const C = window.Citadel;
  const SAVE_KEY = 'citadel-save-v1';
  const $ = id => document.getElementById(id);

  const Snd = window.CitadelSound || { play() {}, unlock() {}, setAmbience() {}, setMuted() {}, isMuted: () => true, supported: () => false };
  let reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);   // the Motion setting can change this

  let game = null;
  let online = null;          // { role: 'host'|'guest', seat, session, names } while playing online
  const ui = { undo: [], selectedSlot: null, picked: [], shownLog: 0, setup: { size: 5, difficulty: 'normal' }, prev: null, endShown: false };

  // ---------- settings (remembered in this browser) ----------
  const SETTINGS_KEY = 'citadel-settings-v1';
  const SET_DEFAULTS = { volume: 0.7, ambience: true, motion: 'system', text: 'normal', autoView: false, cb: false, muster: true, board: 'fit', detail: 'auto' };
  const SET = Object.assign({}, SET_DEFAULTS);
  try { Object.assign(SET, JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}); } catch (e) { /* storage blocked or damaged: use defaults */ }
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SET)); } catch (e) { /* ignore */ } }
  function applySettings() {
    Snd.setVolume(SET.volume);
    Snd.setAmbienceOn(SET.ambience);
    const system = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    reduced = SET.motion === 'reduce' ? true : SET.motion === 'full' ? false : system;
    const html = document.documentElement;
    html.classList.toggle('reduce-motion', reduced);
    html.classList.toggle('full-motion', SET.motion === 'full');
    html.classList.toggle('large-text', SET.text === 'large');
    html.classList.toggle('cb', !!SET.cb);
    html.classList.toggle('board-large', SET.board === 'large');
    if (window.CitadelFx && window.CitadelFx.setReduced) window.CitadelFx.setReduced(reduced);
    if (window.CitadelAmbience) window.CitadelAmbience.setReduced(reduced);
    if (reduced) document.querySelectorAll('.traveller,.played-card').forEach(node => node.remove());
    if (game && weather.kind) startRain();
    window.CitadelDepth.configure(SET.detail,reduced);
    ui.autoExp = !!SET.autoView;
  }
  // ---------- crash guard ----------
  // An unexpected error must never leave the player with a frozen board and no explanation. The game state is autosaved
  // after every action, so a reload resumes where they were. Errors are also collected in window.__citadelErrors for tests.
  window.__citadelErrors = [];
  let crashShown = false;
  function reportError(err) {
    window.__citadelErrors.push(String(err && err.message || err));
    try { console.error(err); } catch (e) { /* ignore */ }
    if (crashShown) return;
    crashShown = true;
    const bar = el('div', 'crash', '<span>Something went wrong. Your game is saved. If the board looks wrong, reload to continue.</span>' +
      '<button type="button" data-a="reload">Reload</button><button type="button" class="ghost" data-a="dismiss">Dismiss</button>');
    bar.setAttribute('role', 'alert');
    bar.querySelector('[data-a="reload"]').onclick = () => location.reload();
    bar.querySelector('[data-a="dismiss"]').onclick = () => { bar.remove(); crashShown = false; };
    document.body.appendChild(bar);
  }
  // "ResizeObserver loop ..." is a harmless browser notice (a resize callback changed layout, so the rest is delivered
  // next frame), not a script error, so it must not raise the crash bar.
  const BENIGN = /ResizeObserver loop/;
  window.addEventListener('error', e => { if (e instanceof ErrorEvent && !BENIGN.test(String(e.message || ''))) reportError(e.error || e.message); });
  window.addEventListener('unhandledrejection', e => reportError(e.reason));
  // ---------- helpers ----------
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function dname(i) { return C.defenderDef(game.party[i].id).name; }
  function portraitUrl(i) { return `assets/${C.defenderDef(game.party[i].id).img}.webp`; }

  const ICONS = {
    blade:  '<svg viewBox="0 0 24 24"><path d="M19.5 2.5 21.5 4.5 11 15 9 13z"/><path d="M8 14l2 2-3.5 3.5a1.4 1.4 0 0 1-2-2z"/><path d="M12.5 16.5l1 1-2 2-1-1z"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 2.5 20 5.5V12c0 5-3.6 8.4-8 9.8C7.6 20.400 4 17 4 12V5.500z"/></svg>',
    scroll: '<svg viewBox="0 0 24 24"><path d="M7 3h11a2 2 0 0 1 2 2v1H9v11a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2v-2h3z"/><path d="M9 8h11v10a3 3 0 0 1-3 3H8.800A4 4 0 0 0 9 19.500z"/></svg>',
    boot:   '<svg viewBox="0 0 24 24"><path d="M8 3h6v8l6 3v6H5v-5l3-2z"/></svg>'
  };
  function suitIcon(suit) { return `<span class="suit-ico suit-${suit}">${ICONS[suit]}</span>`; }

  // ---------- save / load ----------
  function save() {
    if (ui.preview || online) return;  // the backdrop game and online games are never autosaved
    try {
      if (game && !game.over) localStorage.setItem(SAVE_KEY, JSON.stringify(game));
      else localStorage.removeItem(SAVE_KEY);
    } catch (e) { /* storage may be blocked; the game still works */ }
  }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const g = JSON.parse(raw);
      return g && g.version === 1 && Array.isArray(g.party) ? g : null;
    } catch (e) { return null; }
  }

  // Reference grid [centre X, centre Y, width, height] in 1180 × 664.
  // Use one column for the cards and the compact board's click targets.
  const mounts = Array.from({length:C.SLOTS}, (_,i)=>[605,155+71*i,160,63]);
  // Nine inset rings follow the curve. The reserve line is on open ground, clear of the throwing arms.
  const batteries = [[506,180,24,15],[501,200,26,16],[482,217,28,17],
                     [475,238,30,18],[437,267,33,21],[387,288,34,21],
                     [347,306,35,22],[311,321,36,22],[244,297,36,22],
                     [380,329,35,21],[427,307,33,21],[467,281,31,20]];
  function positions(node, [x,y,width,height]) {
    node.style.setProperty('--x',x/11.8+'%');
    node.style.setProperty('--y',y/6.64+'%');
    node.style.setProperty('--w',width/11.8+'%');
    node.style.setProperty('--h',height/6.64+'%');
  }
  function buildStatic() {
    const row = $('siegeRow');
    row.innerHTML = '';
    $('batteryLights').replaceChildren();
    for (let i=0;i<C.SIEGE_MAX;i++) {
      const mark=el('span','siege-dot');
      positions(mark,batteries[i]);
      row.appendChild(mark);
      $('batteryLights').appendChild(el('i'));
    }

    window.CitadelTable.build(C.SEATS);
    $('studyWheel').onclick=()=>{
      if (!ui.endTimer) window.CitadelDepth.inspect(openModal,closeModal);
    };

    const slots = $('slots');
    slots.innerHTML = '';
    for (let i=0; i<C.SLOTS; i++) {
      const b = el('button', 'slot');
      b.type = 'button';
      positions(b,mounts[i]);
      b.dataset.slot = i;
      b.addEventListener('click', () => onSlot(i));
      slots.appendChild(b);
    }
    const cit = $('citadelSpot');
    cit.onclick = () => { ui.selectedSlot = null; render(); };
    cit.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cit.click(); } };
  }

  // ---------- path of destruction + card flights ----------
  const TRAIL_TONE = { dispelled:'calm', calm:'calm', omen:'calm', eclipse:'ruin', siege1:'ruin', siege2:'ruin',
    gate:'ruin', failed:'ruin', wave:'ruin', sabotage:'ruin', complete:'aid', sortie:'aid', warcry:'aid',
    blade:'aid', boot:'aid', shield:'aid', scroll:'aid' };
  const EVENTS = { failed:'Quest lost', complete:'Quest won', sabotage:'Sabotage', wave:'Reinforcements',
    sortie:'Sortie', warcry:'Blood and Fire' };
  const trailName = t => SHADOW_INFO[t] || [EVENTS[t] || C.POWERS[t]?.name || t,''];
  function renderTrail(s) { historyPath.render(s,ui); }

  // A card-back ghost flies between two screen rects, then is removed. Returns the animation (or null).
  function fly(from, to, ms, delay, cls, then) {
    if (reduced || ui.fast || !from || !to || !document.body.animate) { if (then) then(); return null; }
    const g = el('div', 'fly-ghost ' + (cls || ''));
    g.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px`;
    document.body.appendChild(g);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const k = from.width / Math.max(1, to.width);
    const a = g.animate([
      { transform: `translate(${dx}px, ${dy}px) rotate(-18deg) scale(${k})`, opacity: 0 },
      { opacity: 1, offset: .15 },
      { transform: `translate(${dx * .35}px, ${dy * .35 - 40}px) rotate(8deg) scale(${(1 + k) / 2 + .08})`, opacity: 1, offset: .6 },
      { transform: 'translate(0, 0) rotate(0) scale(1)', opacity: 1 }
    ], { duration: ms, delay: delay || 0, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' });
    const done = () => { g.remove(); if (then) then(); };
    a.onfinish = done; a.oncancel = done;
    return a;
  }
  // ---------- effects: sound + animation, driven by what changed between two states ----------
  // Because effects come from state diffs, they work the same offline, as host, and as an online guest.
  const SHADOW_INFO = {
    siege1: ['Siege Engine', 'Another engine rolls up to the walls.'], siege2: ['Full Assault', 'Two engines hit the walls at once.'],
    dread: ['Dread', 'Every quest deadline shortens.'], wound: ['Arrow Storm', 'A defender is wounded.'],
    whisper: ['Whisper', 'A card is stolen from the active hand.'], gate: ['The Gate Opens', 'A black sword is seated.'],
    calm: ['Calm', 'Nothing stirs. For now.'], dispelled: ['Unmade', 'A Shadow card came to nothing.'], omen: ['Fair Omen', 'The active defender draws two cards.'], famine: ['Famine', 'Every defender discards a card.'], eclipse: ['Eclipse', 'The furthest-along mission loses 2 progress.'], hand: ['Treachery', 'The Traitor strikes from within.']
  };

  function snapshot(s) {
    return {
      white: C.count(s, 'white'), black: C.count(s, 'black'), siege: s.siege, round: s.round, turn: s.turn, active: s.active,
      over: !!s.over, win: !!(s.over && s.over.win), revealed: !!s.traitorRevealed, rumors: s.rumors.length,
      locations: s.party.map(p => p.loc),
      hp: s.party.map(p => p.hp), alive: s.party.map(p => p.alive && !p.exiled),
      seats: s.seats.slice(), quests: s.quests.map(q => q ? { id: q.id, progress: q.progress, needed: q.needed } : null),
      hand: s.party[s.active] ? s.party[s.active].hand.map(c => c.id) : [], handTotal: s.party.reduce((n, p) => n + p.hand.length, 0),
      kept: s.party.map((_,i) => !!C.oath(s,i)?.done),
      weather: s.over?.win ? 0 : s.over || s.siege >= 8 || C.count(s,'black') >= 4 ? 2 : s.siege >= 4 || C.count(s,'black') >= 2 ? 1 : 0, shadow: s.lastShadow
    };
  }

  // On wide boards the old quest slots are hidden behind the mission list.
  // Travel above the clipped cards, from one visible portrait to the other.
  function captureTokens() {
    const nodes = document.querySelectorAll('#tokens-citadel .token[data-i], #slots .token[data-i], #boardMissions .mc:not(.leaving) .mc-token[data-i]');
    const positions = new Map();
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      if (rect.width && rect.height) positions.set(+node.dataset.i, rect);
    }
    return positions;
  }
  function flipTokens(before) {
    if (reduced || ui.fast || !before || !document.body.animate) return;
    for (const [i, now] of captureTokens()) {
      const old = before.get(i);
      if (!old || ui.prev.locations[i] === game.party[i].loc) continue;
      const x = r => r.left + r.width/2, y = r => r.top + r.height/2;
      const size = Math.max(old.width,now.width,26);
      const token = el('span','traveller');
      token.setAttribute('aria-hidden','true');
      Object.assign(token.style, { width:size+'px', height:size+'px', backgroundImage:`url('${portraitUrl(i)}')` });
      document.body.appendChild(token);
      const pose = (u,v,k) => `translate(${u-size/2}px, ${v-size/2}px) scale(${k})`;
      const flight = token.animate([
        {transform:pose(x(old),y(old),old.width/size)},
        {transform:pose((x(old)+x(now))/2,(y(old)+y(now))/2-22,1.12),offset:.48},
        {transform:pose(x(now),y(now),now.width/size)}
      ], {duration:580,easing:'cubic-bezier(.3,.05,.26,1)'});
      flight.onfinish = flight.oncancel = () => token.remove();
    }
  }

  function retrigger(node, cls, ms) {
    if (reduced || !node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), ms || 700);
  }

  function slotRect(slot) {
    const b = $('slots').children[slot];
    const st = $('stage').getBoundingClientRect();
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left - st.left + r.width / 2, y: r.top - st.top + r.height / 2 };
  }

  function showBanner(text, mine) {
    const b = $('banner');
    b.textContent = text;
    b.className = 'banner show' + (mine ? ' mine' : '');
    clearTimeout(showBanner.t);
    showBanner.t = setTimeout(() => { b.className = 'banner'; }, 1700);
  }

  function showShadow(type) {
    const event = game.trail?.findLast(t=>t.turn===game.turn && (t.type===type || t.type==='dispelled'));
    if (event?.type==='dispelled') type='dispelled';
    const info = SHADOW_INFO[type];
    if (!info) return;
    const box = $('shadowReveal');
    const url = historyPath.picture({type});
    box.innerHTML = `<div class="drawn"><img src="${url}" alt=""><span><b>${esc(info[0])}</b> · ${esc(event?.effect || info[1])}</span></div>`;
    box.className = 'shadow-reveal show';
    clearTimeout(showShadow.t);
    showShadow.t = setTimeout(() => { box.className = 'shadow-reveal'; }, 2300);
  }

  function runEffects(prev, cur) {
    const s = game;
    let played = false;
    const sfx = n => { played = true; Snd.play(n); };

    const viewer = online ? online.seat : s.active;
    if (!reduced && !ui.fast && document.body.animate) {
      const signal = (node, color) => node?.animate([
        { boxShadow: 'inset 0 0 0 1px ' + color, backgroundColor: color + '44' },
        { boxShadow: 'inset 0 0 0 1px transparent' }
      ], { duration: 1150, easing: 'ease-out' });
      if (cur.kept[viewer] && !prev.kept[viewer]) signal(document.querySelector('.oath.kept'), '#90c596');
      if (cur.rumors > prev.rumors) signal(document.querySelector('[data-tab="rumors"]'), '#e8b06c');
      const interval = C.siegeInterval(s);
      if (interval && cur.turn !== prev.turn && (cur.turn + 1) % interval === 0)
        signal($('siege').parentElement, '#ed8259');
    }
    if (cur.turn !== prev.turn) {
      const mineNow = !online || cur.active === online.seat;
      const p = s.party[cur.active];
      showBanner(online ? (mineNow ? 'Your turn' : `${playerLabel(cur.active)}'s turn`) : `${C.defenderDef(p.id).name}'s turn`, online && mineNow);
      Snd.play('turn');
      if (cur.shadow) {
        showShadow(cur.shadow);
        Snd.play('shadow');
      }
    }

    if (cur.kept[viewer] && !prev.kept[viewer] && !cur.over) {
      chronicle({type:'oath',tone:'win',title:'Oath kept',text:C.oath(s,viewer).title,img:'assets/'+C.defenderDef(s.party[viewer].id).img+'.webp'});
    }
    if (!cur.over && stakes(prev)!==stakes(cur) && stakes(cur)) sfx('vigil');
    // outcomes, most dramatic first
    if (cur.over && !prev.over) { sfx(cur.win ? 'win' : 'lose'); }
    if (cur.black > prev.black) { sfx('black'); retrigger($('stage'), 'shake', 500); }
    if (cur.white > prev.white) { sfx('white'); }
    if ((cur.white>prev.white || cur.black>prev.black) && !reduced && !ui.fast && SET.detail!=='classic') Snd.play('seat');
    if (cur.siege > prev.siege) { setTimeout(() => Snd.play('siege'), played ? 220 : 0); played = true; }
    if (cur.alive.some((a, i) => prev.alive[i] && !a)) { setTimeout(() => Snd.play('fall'), 120); played = true; retrigger($('hurt'), 'on', 700); }
    else if (cur.hp.some((h, i) => h < prev.hp[i])) { setTimeout(() => Snd.play('wound'), 60); played = true; retrigger($('hurt'), 'on', 600); }
    if (cur.revealed && !prev.revealed) { setTimeout(() => Snd.play('exile'), 150); played = true; }
    if (cur.weather === 2 && prev.weather < 2) setTimeout(() => Snd.play('thunder'), 300);

    // quests: progress sparkle, completion burst
    cur.quests.forEach((q, slot) => {
      const pq = prev.quests[slot];
      const node = $('slots').children[slot];
      if (!q) return;
      if (pq && pq.id === q.id && q.progress > pq.progress) { retrigger(node, 'gain', 800); if (!played) { Snd.play('progress'); played = true; } }
      if (pq && pq.id !== q.id && cur.white > prev.white) burstAt(slotRect(slot));
    });

    // newly seated swords / ignited siege dots
    [...$('wheel').children].forEach((n, i) => { if (prev.seats[i] !== cur.seats[i] && cur.seats[i]) retrigger(n, 'pop', 900); });
    [...$('siegeRow').children].forEach((n, i) => { if (i >= prev.siege && i < cur.siege) retrigger(n, 'ignite', 900); });

    // little bumps on the counters that changed
    [['white', cur.white, prev.white], ['black', cur.black, prev.black], ['siege', cur.siege, prev.siege], ['round', cur.round, prev.round]]
      .forEach(([id, a, b]) => { if (a !== b) retrigger($(id), 'bump', 500); });

    // cards drawn
    if (!played && cur.handTotal > prev.handTotal && cur.turn === prev.turn) Snd.play('draw');
    Snd.setAmbience(cur.weather);
  }

  function burstAt(pos) {
    if (reduced || !pos) return;
    const b = el('div', 'burst');
    b.style.left = pos.x + 'px'; b.style.top = pos.y + 'px';
    $('stage').appendChild(b);
    setTimeout(() => b.remove(), 1200);
  }

  function playerLabel(i) {
    const nm = online && online.names && online.names[i];
    const d = C.defenderDef(game.party[i].id).name;
    return nm && online.names[i] !== 'Bot ' + i ? `${d} (${nm})` : d;
  }

  // ---------- rendering ----------
  function render() {
    try { renderNow(); } catch (e) { reportError(e); }
  }
  function renderNow() {
    if (!game) return;
    warmArt();
    const s = game;
    const focus = ui.selectedSlot;
    if (ui.prev && (ui.prev.turn !== s.turn ||
        (focus != null && ui.prev.quests[focus]?.id !== s.quests[focus]?.id))) {
      ui.selectedSlot = s.party[s.active].loc >= 0 ? s.party[s.active].loc : null;
      ui.picked = [];
      flash('');
      clearDispatch();
    }
    if (ui.prev && ui.prev.turn===s.turn && game.log.length>ui.shownLog) {
      $('shadowReveal').classList.remove('show');
      $('banner').classList.remove('show');
    }
    const before = ui.prev && !reduced && !ui.fast ? captureTokens() : null;
    const prevHand = ui.prev ? ui.prev.hand : [];
    const prevHandKey = ui.prev ? ui.prev.active + ':' + ui.prev.turn : null;
    ui.newCards = ui.prev && prevHandKey === (s.active + ':' + s.turn) ? new Set(s.party[s.active].hand.map(c => c.id).filter(id => !prevHand.includes(id))) : new Set();

    $('round').textContent = s.round;
    $('white').textContent = C.count(s, 'white');
    $('black').textContent = C.count(s, 'black');
    $('siege').textContent = s.siege;
    $('batteryCount').textContent=(s.siege?'Bombarding Citadel':'At rest')+' · '+s.siege+'/'+C.SIEGE_MAX+' active';
    Array.from($('batteryLights').children).forEach((n,i)=>n.classList.toggle('on',i<s.siege));
    $('black').parentNode.classList.toggle('warn', C.count(s, 'black') >= 4);
    $('siege').parentNode.classList.toggle('warn', s.siege >= 9);

    // wheel + siege (keep animation classes by only touching colour classes)
    [...$('wheel').children].forEach((n, i) => {
      n.classList.toggle('white', s.seats[i] === 'white');
      n.classList.toggle('black', s.seats[i] === 'black');
    });
    [...$('siegeRow').children].forEach((n, i) => n.classList.toggle('on', i < s.siege));
    $('shadowDeck').textContent = `${s.shadowDeck.length} cards left`;

    const cur = snapshot(s);
    renderSlots(s);
    renderSiege(s);
    renderPanels();
    renderLog();
    renderWatch(s, cur);
    const phase = window.CitadelTable.update(s, cur, ui.prev, reduced || ui.fast);
    window.CitadelDepth.update(s,cur,ui.prev,ui.fast);
    setWeather(phase, cur.weather);
    updateNetChip();
    flipTokens(before);
    if (ui.prev) runEffects(ui.prev, cur);
    ui.prev = cur;
    save();
    if (s.over && !ui.endShown) {
      ui.endShown = true;
      // let the final sword / siege animation land before the result dialog covers the board
      if (reduced || ui.fast) showEnd(); else ui.endTimer = setTimeout(() => {
        ui.endTimer=null;
        if (game?.over && ui.endShown) showEnd();
      }, 1850);
    }
  }

  const { renderSlots, renderSiege } = window.CitadelBoard({ $, C, ui, el, esc, suitIcon, portraitUrl, playerLabel });
  function hpPips(p) {
    let h = '<span class="hp" aria-label="health ' + p.hp + ' of ' + p.maxHp + '">';
    for (let i = 0; i < p.maxHp; i++) h += `<i class="${i < p.hp ? '' : 'off'}"></i>`;
    return h + '</span>';
  }

  function activeQuest() {
    const p = game.party[game.active];
    return p.loc >= 0 ? game.quests[p.loc] : null;
  }

  const sidePanel=document.querySelector('.side');
  const keeper=document.createElement('div');
  keeper.id='watchKeeper';
  keeper.setAttribute('aria-hidden','true');
  sidePanel.prepend(keeper);
  function pinDefender() {
    keeper.classList.toggle('visible',sidePanel.scrollTop>65);
  }
  sidePanel.addEventListener('scroll',pinDefender,{passive:true});

  function renderPanels() {
    const s = game, p = s.party[s.active], d = C.defenderDef(p.id);

    keeper.innerHTML=`<div><img src="assets/${d.img}.webp" alt="" width="27" height="32">${esc(d.name)}<small>Health ${p.hp}/${p.maxHp}</small></div>`;
    pinDefender();
    // active defender
    const peek = C.nextShadowPeek(s);
    const peekText = { siege1: 'a siege engine', siege2: 'a full assault', dread: 'dread', wound: 'an arrow', whisper: 'a whisper',
      gate: 'the Gate', calm: 'calm', omen: 'a fair omen', famine: 'famine', eclipse: 'an eclipse', hand: 'treachery', reshuffle: 'a reshuffle' };
    let who = '';
    if (online) {
      who = mine() ? '<div class="turn-tag mine">Your turn</div>' : `<div class="turn-tag">Waiting for ${esc(online.names[s.active] || 'a player')}</div>`;
      if (isTraitorMe() && !s.traitorRevealed) who += '<div class="role-tag">You are the Traitor</div>';
    }
    $('activePanel').innerHTML =
      `<button type="button" class="portrait poster-link" title="Read ${esc(d.name)}'s sheet"><img src="assets/${d.img}.webp" alt="${esc(d.name)}"></button>` +
      `<div>${who}<small class="ap-title">${esc(d.title)}</small><h3>${esc(d.name)}</h3>${hpPips(p)}<p>${esc(d.ability)}</p>` +
      `<p class="feat-line${p.featUsed ? ' used' : ''}"><b>Feat:</b> ${esc(d.feat.name)}${p.featUsed ? ' (used)' : ''}. ${esc(d.feat.text)}</p>` +
      inquest.oathLine(s, online ? online.seat : s.active) +
      (peek ? `<div class="peek">Foresight: next Shadow is ${peekText[peek] || peek}.</div>` : '') + '</div>';
    regalia.portrait($('activePanel'),s,s.active,ui.prev,reduced || ui.fast);
    $('activePanel').querySelector('.poster-link').onclick = () => openPoster(p.id, s.active);

    // hand
    const hand = $('hand');
    hand.innerHTML = '';
    hand.style.setProperty('--cards',p.hand.length>5?4:Math.max(3,p.hand.length));
    hand.classList.toggle('stocked',p.hand.length>5);
    ui.picked = ui.picked.filter(id => p.hand.some(c => c.id === id));
    const q = activeQuest();
    const def = q ? C.questDef(q.id) : null;
    const paired = C.suitPowers(s,s.active,ui.picked);
    let dealt = 0;
    const gatherBtn = [...document.querySelectorAll('#actions button')].find(x => /^Gather/.test(x.textContent));
    const handBox = hand.getBoundingClientRect();
    const source = gatherBtn ? gatherBtn.getBoundingClientRect() : { left: handBox.left + handBox.width / 2 - 20, top: handBox.top - 60, width: 40, height: 56 };
    p.hand.forEach(c => {
      const b = el('button', `card suit-${c.suit}` + (ui.picked.includes(c.id) ? ' selected' : '') + (def && def.suit === c.suit ? ' match' : ''));
      b.type = 'button';
      b.innerHTML = `<span class="ico suit-${c.suit}">${ICONS[c.suit]}</span><span class="suit-label">${C.SUIT_LABEL[c.suit]}</span>`;
      const face = cardFace(c);
      if (face) { b.classList.add('art'); b.style.backgroundImage = `url('${face}')`; }
      b.setAttribute('aria-pressed', ui.picked.includes(c.id));
      b.disabled = !mine();
      regalia.card(b,c,face,paired.includes(c.suit) && ui.picked.includes(c.id));
      b.addEventListener('click', () => toggleCard(c.id));
      hand.appendChild(b);
      if (!reduced && !ui.fast && ui.newCards && ui.newCards.has(c.id)) {
        const delay = dealt++ * 130, dest = b.getBoundingClientRect();
        b.style.visibility = 'hidden';
        fly(source, dest, 560, delay, 'hand-back', () => { b.style.visibility = ''; b.classList.add('landed'); setTimeout(() => b.classList.remove('landed'), 400); });
        Snd.play('draw');
      }
    });
    regalia.connect(hand,paired);
    $('party').style.setProperty('--heroes',Math.min(5,s.party.length));
    if (!p.hand.length) hand.appendChild(el('div', 'empty-note', 'No cards. Gather supplies to draw more.'));
    const overBy = p.hand.length - C.HAND_LIMIT;
    $('handHint').textContent = `${p.hand.length}/${C.HAND_LIMIT}` + (def ? ` - ${def.name} likes ${C.SUIT_LABEL[def.suit]}` : '');
    $('handHint').classList.toggle('over', overBy > 0);
    hand.classList.toggle('over-limit', overBy > 0);
    if (overBy > 0 && mine()) hand.appendChild(el('div', 'limit-note', `Over the limit by ${overBy}. Select ${overBy === 1 ? 'a card' : overBy + ' cards'} and press <b>Discard</b>, or the oldest go when you end your turn.`));

    // suit powers: a rail that lights up for the pairs you hold, and brighter for the pairs you have selected
    const rail = $('powers');
    if (rail) {
      const held = {}, picked = paired;
      p.hand.forEach(c => { held[c.suit] = (held[c.suit] || 0) + 1; });
      rail.innerHTML = '';
      C.SUITS.forEach(su => {
        const pw = C.POWERS[su];
        const n = el('span', `pw suit-${su}${held[su] >= 2 ? ' ready' : ''}${picked.includes(su) ? ' armed' : ''}`,
          `<span class="ico suit-${su}">${ICONS[su]}</span><b>${pw.name}</b>`);
        n.title = `${C.SUIT_LABEL[su]} pair: ${pw.text}` + (held[su] >= 2 ? ' (you hold a pair)' : '');
        rail.appendChild(n);
      });
      const ward = s.ward || 0;
      rail.appendChild(el('span', 'pw ward' + (ward ? ' on' : ''), `Ward <b>${ward}</b>`));
      rail.lastChild.title = 'A ward absorbs the next wound anyone takes. Shield pairs raise it (up to ' + C.WARD_MAX + ').';
    }

    renderTrail(s);
    { const rn = s.rumors.length; if (ui.rumorCount != null && rn > ui.rumorCount) { const d = $('rumorDot'); const on = document.querySelector('.tabbar button.sel'); if (d && on && on.dataset.tab !== 'rumors') d.hidden = false; } ui.rumorCount = rn; }
    if (online) updateNetChip();
    renderWindows();
    renderMissions();
    renderQuestList();
    renderActions();
    renderParty();
    $('rumors').innerHTML = inquest.rumors(s);
    autoExpedition();
    renderCoach();          // last: it points at buttons and cards rendered above
  }

  // ---------- live mission windows (the board's two right-hand panels) ----------
  // Each window shows one active mission as a living scene with its own weather. The mission the active defender
  // is standing on comes first, then the one being inspected, then the most urgent. Scenes change as progress is
  // made, and selecting a window pulls it open into the full expedition view.
  const mw = { wins: [], exp: null };

  function buildWindows() {
    const ov = $('overlay');
    ['top', 'bottom'].forEach(pos => {
      const w = el('button', 'mwin ' + pos + ' empty');
      w.type = 'button';
      w.innerHTML = '<div class="mwin-stage"></div><div class="mwin-tokens"></div><div class="mwin-label"></div><span class="mwin-hint">Enter mission</span>';
      ov.appendChild(w);
      const rec = { el: w, stage: w.querySelector('.mwin-stage'), tokens: w.querySelector('.mwin-tokens'), label: w.querySelector('.mwin-label'), slot: null, qid: null, live: null };
      w.addEventListener('click', () => { if (rec.slot !== null) { ui.selectedSlot = rec.slot; render(); openExpedition(rec.slot, w); } });
      mw.wins.push(rec);
    });
  }

  function focusSlots(s) {
    const out = [];
    const add = slot => { if (slot != null && slot >= 0 && s.quests[slot] && !out.includes(slot)) out.push(slot); };
    add(s.party[s.active].loc);
    add(ui.selectedSlot);
    s.quests.map((q, i) => [q ? q.timer : 99, i]).sort((a, b) => a[0] - b[0]).forEach(x => add(x[1]));
    return out.slice(0, 2);
  }
  const stormLevel = s => s.over?.win ? 0 : s.siege >= 8 || C.count(s,"black") >= 4 ? 2 : s.siege >= 4 || C.count(s,"black") >= 2 ? 1 : 0;

  function renderWindows() {
    if (!Missions || !mw.wins.length) return;
    const s = game, focus = focusSlots(s), fresh = !ui.prev;
    const newLines = s.log.slice(Math.min(ui.shownLog, s.log.length));
    mw.wins.forEach((w, i) => {
      const slot = focus[i] == null ? null : focus[i], q = slot === null ? null : s.quests[slot];
      w.el.classList.toggle('empty', !q);
      if (!q) { if (w.live) { w.live.destroy(); w.live.el.remove(); w.live = null; w.qid = null; w.slot = null; } return; }
      if (w.qid !== q.id) {
        const old = w.live;
        if (old) {
          const oldName = C.questDef(w.qid).name;
          if (newLines.some(l => l.text.startsWith(oldName + ' is complete'))) {
            old.flare(); retrigger(w.el,'secured',1100);
          } else if (newLines.some(l => l.text.startsWith(oldName + ' has failed'))) retrigger(w.el,'lost',1100);
          if (reduced) { old.destroy(); old.el.remove(); }
          else {
            old.el.classList.add('leaving');
            setTimeout(() => { old.destroy(); old.el.remove(); }, 1050);
          }
        }
        const lv = Missions.live(C.questDef(q.id));
        if (!fresh && !reduced) lv.el.classList.add('entering');
        w.stage.appendChild(lv.el);
        if (!fresh && !reduced) setTimeout(() => lv.el.classList.remove('entering'), 1100);
        w.live = lv; w.qid = q.id;
      }
      const prior = ui.prev?.quests[slot];
      if (prior && prior.id === q.id && prior.progress !== q.progress)
        retrigger(w.el,prior.progress < q.progress ? 'advanced' : 'setback',950);
      w.slot = slot;
      w.live.update(q, { storm: stormLevel(s) });
      const def = C.questDef(q.id), pct = Math.min(100, Math.round(q.progress / q.needed * 100));
      if (w.label.dataset.quest !== q.id) {
        w.label.dataset.quest = q.id;
        w.label.innerHTML = `<b>${esc(def.name)}</b><span></span><div class="mwin-bar"><i></i></div>`;
      }
      w.label.querySelector('span').textContent = q.progress + '/' + q.needed + ' · ' + q.timer + ' rd';
      w.label.querySelector('i').style.width = pct + '%';
      w.el.classList.toggle('urgent',q.timer<=2);
      w.tokens.innerHTML = '';
      s.party.forEach((p, k) => { if (p.loc === slot && p.alive && !p.exiled) { const t = el('span', 'mc-token' + (k === s.active ? ' active' : '')); t.style.backgroundImage = `url('${portraitUrl(k)}')`; t.title = playerLabel(k); t.classList.toggle('bloodied',p.hp===1); w.tokens.appendChild(t); } });
      w.el.setAttribute('aria-label', `${def.name}: ${q.progress} of ${q.needed}. Open mission view.`);
    });
  }

  // ---------- expedition view ----------
  // The mission window "pulls open" into a large, cinematic view of the mission. It opens by itself when the
  // active defender goes on a mission (unless switched off) and closes when they come home.
  function openExpedition(slot, fromEl) {
    const s = game, q = s.quests[slot];
    if (!q || !Missions) return;
    if (mw.exp && mw.exp.slot === slot && mw.exp.qid === q.id) return;
    closeExpedition(true);
    const def = C.questDef(q.id), root = $('expedition');
    root.innerHTML = '';
    root.className = 'exp open';
    const frame = el('div', 'exp-frame');
    const lv = Missions.live(def);
    frame.appendChild(lv.el);
    frame.insertAdjacentHTML('beforeend',
      `<div class="exp-top"><h3>${esc(def.name)}</h3><span class="mc-chip suit-${def.suit}">${ICONS[def.suit]} ${C.SUIT_LABEL[def.suit]} counts double</span><span class="mc-chip mc-timer" data-r="timer">${HOURGLASS}<b></b></span></div>` +
      '<button type="button" class="exp-close ghost" aria-label="Return to the map">Return to the map (Esc)</button>' +
      '<label class="exp-opt"><input type="checkbox" id="autoExp"> Open the mission view automatically</label>' +
      `<div class="exp-bottom"><div class="obj">${esc(def.text)}</div><div class="who"></div>` +
      '<div class="meter"><span data-r="prog"></span><div class="bar"><i></i></div><span data-r="left"></span></div></div>');
    root.appendChild(frame);
    const opt = frame.querySelector('#autoExp');
    opt.checked = ui.autoExp;
    opt.addEventListener('change', () => { SET.autoView = opt.checked; saveSettings(); applySettings(); });
    frame.querySelector('.exp-close').addEventListener('click', () => closeExpedition());
    root.onclick = e => { if (e.target === root) closeExpedition(); };
    mw.exp = { slot, qid: q.id, live: lv, frame, root };
    updateExpedition();
    Snd.play('expedition');
    if (!reduced && fromEl && frame.animate) {
      const a = fromEl.getBoundingClientRect(), b = frame.getBoundingClientRect();
      if (b.width && a.width) frame.animate([
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: .55 },
        { transform: 'none', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    const first = frame.querySelector('.exp-close'); if (first) first.focus({ preventScroll: true });
  }

  function closeExpedition(instant) {
    const e = mw.exp;
    if (!e) return;
    mw.exp = null;
    const root = e.root;
    const done = () => { e.live.destroy(); if (!mw.exp) { root.className = 'exp'; root.innerHTML = ''; } };
    if (instant || reduced) { e.live.destroy(); if (!mw.exp) { root.className = 'exp'; root.innerHTML = ''; } return; }
    root.classList.remove('open');
    if (e.frame.animate) e.frame.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.94)', opacity: 0 }], { duration: 300, easing: 'ease-in' });
    setTimeout(done, 320);
  }

  function updateExpedition() {
    const e = mw.exp;
    if (!e) return;
    const s = game, q = s.quests[e.slot];
    if (!q || q.id !== e.qid) {
      // the mission ended while it was open: show the outcome, then return to the map
      if (!e.ending) {
        e.ending = true;
        const def = C.questDef(e.qid), newLines = s.log.slice(-8);
        const won = newLines.some(l => l.text.indexOf(def.name + ' is complete') === 0);
        e.live.flare();
        e.frame.insertAdjacentHTML('beforeend', `<div class="exp-result ${won ? 'success' : 'fail'}"><b>${won ? 'COMPLETE' : 'FAILED'}</b></div>`);
        Snd.play(won ? 'white' : 'black');
        setTimeout(() => { if (mw.exp === e) closeExpedition(); }, 1700);
      }
      return;
    }
    e.live.update(q, { storm: stormLevel(s) });
    const f = e.frame, pct = Math.min(100, Math.round(q.progress / q.needed * 100));
    f.querySelector('.bar i').style.width = pct + '%';
    f.querySelector('[data-r="prog"]').textContent = `${q.progress} / ${q.needed}`;
    f.querySelector('[data-r="left"]').textContent = `${Math.max(0, q.needed - q.progress)} to go`;
    f.querySelector('[data-r="timer"] b').textContent = `${q.timer} round${q.timer === 1 ? '' : 's'} left`;
    const who = f.querySelector('.who'); who.innerHTML = '';
    s.party.forEach((p, i) => { if (p.loc === e.slot && p.alive && !p.exiled) { const t = el('span', 'mc-token' + (i === s.active ? ' active' : '')); t.style.backgroundImage = `url('${portraitUrl(i)}')`; t.title = playerLabel(i); who.appendChild(t); } });
  }

  function autoExpedition() {
    const s = game;
    if (!s || ui.preview) return;
    updateExpedition();
    const loc = s.party[s.active].loc, key = s.active + ':' + loc + ':' + s.turn;
    if (key === ui.expKey) return;
    const firstOfGame = ui.expKey == null;
    ui.expKey = key;
    if (firstOfGame || s.over) return;
    if (loc >= 0 && s.quests[loc] && ui.autoExp) openExpedition(loc, mw.wins.find(w => w.slot === loc) ? mw.wins.find(w => w.slot === loc).el : null);
    else if (loc < 0 && mw.exp) closeExpedition();
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && mw.exp && $('modal').hidden) closeExpedition(); });

  // ---------- mission cards ----------
  const HOURGLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v4l-5 6 5 6v4H6v-4l5-6-5-6z"/></svg>';
  const Missions = window.CitadelMissions;

  // Cards persist between renders so their animations keep running; only changes are applied.
  function renderMissions() {
    const s = game, box = $('missions');
    if (!Missions) return;
    if (box.children.length !== C.SLOTS) {
      box.innerHTML = '';
      for (let i = 0; i < C.SLOTS; i++) { const d = el('div', 'mslot'); d.setAttribute('role', 'listitem'); box.appendChild(d); }
    }
    const fresh = !ui.prev;                         // first render or a new game: no transitions
    const newLines = s.log.slice(Math.min(ui.shownLog, s.log.length));
    s.quests.forEach((q, slot) => {
      const cell = box.children[slot];
      positions(cell,mounts[slot]);
      const card = [...cell.children].find(c => c.classList.contains('mc') && !c.classList.contains('leaving'));
      const key = q ? q.id : '';
      if (card && card.dataset.qid === key) { updateCard(card, q, slot); return; }
      let delay = 0;
      if (card) {
        const old = C.questDef(card.dataset.qid).name;
        const won = newLines.some(l => l.text.indexOf(old + ' is complete') === 0);
        const lost = newLines.some(l => l.text.indexOf(old + ' has failed') === 0);
        if (fresh || reduced || (!won && !lost)) card.remove();
        else { leaveCard(card, won ? 'success' : 'fail'); delay = 750; }
      }
      cell.classList.toggle('empty', !q);
      const retired=!q && s.retired?.[slot];
      if(retired) {
        cell.dataset.end=retired.end;
        const name=C.questDef(retired.id).name;
        cell.title=name+(retired.end==='failed'?' was lost':' was secured');
        cell.setAttribute('aria-label',cell.title);
        cell.style.setProperty('--remnant','url("'+historyPath.picture({quest:retired.id})+'")');
      } else {
        delete cell.dataset.end;
        cell.removeAttribute('aria-label');
        cell.removeAttribute('title');
        cell.style.removeProperty('--remnant');
      }
      if (q) {
        const nc = buildCard(q, slot);
        if (!fresh && !reduced) { nc.classList.add('entering'); nc.style.animationDelay = delay + 'ms'; setTimeout(() => nc.classList.remove('entering'), delay + 900); }
        cell.appendChild(nc);
        updateCard(nc, q, slot, true);
      }
    });
  }

  function buildCard(q, slot) {
    const def = C.questDef(q.id);
    const b = el('button', 'mc');
    b.type = 'button';
    b.dataset.qid = q.id;
    b.dataset.slot = slot;
    b.innerHTML = `<div class="mc-art">${Missions.art(def)}</div><div class="mc-shine"></div><div class="mc-name">${esc(def.name)}</div>` +
      `<div class="mc-top"><span class="mc-chip mc-suit suit-${def.suit}" title="Favoured suit: ${C.SUIT_LABEL[def.suit]}">${ICONS[def.suit]}</span>` +
      `<span class="mc-chip mc-timer" title="Rounds left">${HOURGLASS}<b></b></span></div>` +
      '<div class="mc-bottom"><div class="mc-meta"><span class="mc-prog"></span><span class="mc-tokens"></span></div><div class="mc-bar"><i></i></div></div>';
    b.addEventListener('click', () => onSlot(slot));
    Missions.attach(b, def);
    // fill the card's shape whatever it is (a tall card, or a wide row on the board) instead of letterboxing
    const svg = b.querySelector('.mc-art svg');
    if (svg) svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    if (!reduced) {
      b.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        const r = b.getBoundingClientRect();
        b.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 12 + 'deg');
        b.style.setProperty('--rx', (0.5 - (e.clientY - r.top) / r.height) * 10 + 'deg');
        b.style.setProperty('--sx', ((e.clientX - r.left) / r.width * 100) + '%');
      });
      b.addEventListener('pointerleave', () => { b.style.removeProperty('--ry'); b.style.removeProperty('--rx'); });
    }
    return b;
  }

  function updateCard(card, q, slot, isNew) {
    const s = game, def = C.questDef(q.id);
    const pct = Math.min(100, Math.round(q.progress / q.needed * 100));
    const bar = card.querySelector('.mc-bar i');
    const was = card._prog == null ? q.progress : card._prog;
    if (!isNew && q.progress > was && !reduced) {
      card.querySelector('.mc-art').classList.remove('gain'); void card.offsetWidth;
      card.classList.remove('gain'); void card.offsetWidth; card.classList.add('gain');
      setTimeout(() => card.classList.remove('gain'), 900);
      const f = el('span', 'mc-float', '+' + (q.progress - was));
      card.appendChild(f); setTimeout(() => f.remove(), 1300);
      if (bar.animate) bar.animate([{ width: (card._pct || 0) + '%' }, { width: pct + '%' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
    } else if (!isNew && q.progress < was && !reduced) {
      // sabotage undid progress
      card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit'); setTimeout(() => card.classList.remove('hit'), 700);
    }
    bar.style.width = pct + '%';
    card._prog = q.progress; card._pct = pct;
    Missions.applyProgress(card.querySelector('.mc-svg'), q.progress / q.needed);
    card.title = C.questDef(q.id).name + ' · ' + q.progress + ' of ' + q.needed + ' · ' + q.timer + ' rounds left';
    card.querySelector('.mc-prog').textContent = `${q.progress} / ${q.needed}`;
    card.querySelector('.mc-timer b').textContent = q.timer;
    // mission modifier badge (Blessed / Rich)
    let mb = card.querySelector('.mc-mod');
    if (q.mod && C.MODS[q.mod]) {
      if (!mb) { mb = el('span', 'mc-chip mc-mod'); card.querySelector('.mc-top').appendChild(mb); }
      mb.className = 'mc-chip mc-mod ' + q.mod; mb.textContent = C.MODS[q.mod].name; mb.title = C.MODS[q.mod].name + ': ' + C.MODS[q.mod].text;
    } else if (mb) mb.remove();
    card.classList.toggle('urgent', q.timer <= 2);
    card.classList.toggle('selected', ui.selectedSlot === slot);
    const here = s.party.map((p, i) => i).filter(i => s.party[i].loc === slot && s.party[i].alive && !s.party[i].exiled);
    card.classList.toggle('here', here.length > 0);
    const tk = card.querySelector('.mc-tokens');
    tk.innerHTML = '';
    here.forEach(i => {
      const t = el('span', 'mc-token' + (i === s.active ? ' active' : ''));
      t.style.backgroundImage = `url('${portraitUrl(i)}')`;
      t.title = playerLabel(i);
      t.dataset.i = i;
      t.classList.toggle('bloodied',s.party[i].hp===1);
      tk.appendChild(t);
    });
    card.setAttribute('aria-label', `${def.name}. Favoured suit ${C.SUIT_LABEL[def.suit]}. Progress ${q.progress} of ${q.needed}. ${q.timer} rounds left.`);
  }

  function leaveCard(card, outcome) {
    card.classList.add('leaving', outcome);
    card.disabled = true;
    const st = el('div', 'mc-stamp ' + outcome, outcome === 'success' ? 'COMPLETE' : 'FAILED');
    card.appendChild(st);
    setTimeout(() => card.remove(), 1500);
  }

  function renderQuestList() {
    const box = $('questList');
    box.innerHTML = '';
    game.quests.forEach((q, slot) => {
      if (!q) return;
      const def = C.questDef(q.id);
      const b = el('button', 'qrow' + (ui.selectedSlot === slot ? ' selected' : ''));
      b.type = 'button';
      b.innerHTML = `<span>${suitIcon(def.suit)} ${esc(def.name)}</span><span>${q.progress}/${q.needed}</span>` +
        `<small>${q.timer} round${q.timer === 1 ? '' : 's'} left` +
        (game.party.some((p, i) => p.loc === slot && p.alive && !p.exiled) ? ' - ' + game.party.map((p, i) => (p.loc === slot && p.alive && !p.exiled) ? dname(i) : '').filter(Boolean).join(', ') : '') +
        `</small><span class="qbar"><i style="width:${Math.min(100, Math.round(q.progress / q.needed * 100))}%"></i></span>`;
      b.addEventListener('click', () => onSlot(slot));
      box.appendChild(b);
    });
  }

  function toggleCard(id) {
    flash('');
    const i = ui.picked.indexOf(id);
    if (i >= 0) ui.picked.splice(i, 1);
    else if (ui.picked.length < pickLimit()) ui.picked.push(id);
    else flash(`You can play at most ${C.MAX_CONTRIBUTE} cards at once.`);
    render();
  }

  function renderActions() {
    const s = game, p = s.party[s.active], box = $('actions');
    box.innerHTML = '';
    const q = activeQuest();
    const over = !!s.over;
    $('actionsLeft').textContent = over ? '' : `${s.actionsLeft} of ${s.maxActions} left`;

    function btn(label, fn, opts) {
      opts = opts || {};
      const b = el('button', opts.cls || '', label);
      b.type = 'button';
      if(label.startsWith('End turn')) b.classList.add('finish-turn');
      if(label.length>18) b.classList.add('long-action');
      b.disabled = over || !mine() || (opts.needAction !== false && s.actionsLeft <= 0) || opts.disabled === true;
      if (opts.title) b.title = opts.title;
      b.addEventListener('click', fn);
      box.appendChild(b);
      return b;
    }

    // movement
    if (p.loc !== C.CITADEL) btn('Return to Citadel', () => act(() => perform('move', C.CITADEL)));
    if (ui.selectedSlot !== null && s.quests[ui.selectedSlot] && p.loc !== ui.selectedSlot) {
      btn('Move to ' + C.questDef(s.quests[ui.selectedSlot].id).name, () => act(() => perform('move', ui.selectedSlot)), { cls: 'primary' });
    }

    // contribute
    const gain = q ? C.contributeValue(s, s.active, ui.picked) : 0;
    const pw = q ? C.suitPowers(s, s.active, ui.picked).map(su => C.POWERS[su].name) : [];
    if (pw.length && q.mod === 'blessed') pw.push('Blessed');
    btn(q ? `Play ${ui.picked.length} card${ui.picked.length === 1 ? '' : 's'} (+${gain})${pw.length ? ' + ' + pw.join(' + ') : ''}` : 'Play cards (go to a quest)',
      () => act(() => { const r = perform('contribute', ui.picked.slice()); ui.picked = []; return r; }),
      { cls: 'primary', disabled: !q || ui.picked.length === 0, title: 'Matching suit counts double. Two cards of one suit also trigger that suit\'s power.' });

    // Sortie: ride out from the Citadel with the selected cards against one siege engine
    if (p.loc === C.CITADEL) {
      const tot = C.sortieValue(s, s.active, ui.picked), pct = Math.round(C.sortieChance(tot) * 100);
      btn(ui.picked.length ? `Sortie (${tot} vs d${C.SORTIE_DIE}, ${pct}%)` : 'Sortie...', () => act(() => { const r = perform('sortie', ui.picked.slice()); ui.picked = []; if (r && r.ok && r.roll) r.msg = r.won ? `Rolled ${r.roll}: your ${r.total} wins. A siege engine burns!` : `Rolled ${r.roll}: your ${r.total} falls short. You are driven back.`; return r; }),
        { cls: 'siege-act', disabled: s.siege <= 0 || ui.picked.length === 0 || ui.picked.length > C.MAX_CONTRIBUTE,
          title: `Ride out against a siege engine. Select 1 to 3 cards: Blades count 2, others 1. Beat a ${C.SORTIE_DIE}-sided die and an engine burns; fail and you are wounded.` });
    }
    btn('Gather supplies', () => act(() => perform('drawAction')), { title: 'Draw 2 cards (3 for Lord Harren) [G]' });
    btn('Rest', () => act(() => perform('rest')), { disabled: p.loc !== C.CITADEL, title: 'At the Citadel: everyone there heals 1 [R]' });
    const pair = ui.picked.length === 2 && (() => { const cs = ui.picked.map(id => p.hand.find(c => c.id === id)); return cs[0] && cs[1] && cs[0].suit === cs[1].suit; })();
    const patients = tendTargets();
    btn('Tend wounds', openTend, { disabled: !pair || patients.length === 0,
      title: 'Select two cards of the same suit, then heal 1: yourself or a wounded defender standing with you. Works anywhere.' });
    btn('Press on', () => act(() => perform('pressOn')), { cls: 'ghost', needAction: false, disabled: !!s.pressedOn || p.hp <= 1,
      title: 'Once per turn: lose 1 health for one more action. Not from your last point of health.' });
    { const f = C.defenderDef(p.id).feat;
      const timely=!p.featUsed && mine() && C.suggestFeat(s);
      btn(p.featUsed ? `Feat used` : `Feat: ${f.name}`, useFeat, { cls: 'feat-act'+(timely?' timely':''), needAction: false, disabled: !!p.featUsed || !p.alive,
        title: `${f.name}: ${f.text} Free, once per game.` }); }
    const mates = giveTargets();
    btn('Give card...', openGive, { disabled: ui.picked.length !== 1 || mates.length === 0,
      title: 'Select exactly one card, then pass it to a defender standing in the same place' });
    btn('Accuse...', openAccuse, { disabled: s.rumors.length === 0 || s.traitorRevealed, title: 'Needs at least one sabotage rumor' });
    const plotting = online && isTraitorMe() && !s.traitorRevealed;
    if (plotting) {
      const sab = btn(s.plot ? 'Sabotage (plot laid)' : 'Sabotage...', openPlot, { cls: 'danger traitor-act', needAction: false, disabled: !!s.plot,
        title: s.plot ? 'Your plot is waiting to spring.' : 'Free. Choose a target; the plot springs at the start of a later turn, possibly someone else\'s.' });
      sab.dataset.traitor = '1';
    }
    const excess = p.hand.length - C.HAND_LIMIT;
    if (excess > 0) {
      const n = ui.picked.length;
      btn(n && n <= excess ? `Discard ${n} selected` : `Discard (select ${excess})`, () => act(() => { const r = perform('discard', ui.picked.slice()); ui.picked = []; return r; }),
        { cls: 'warn', needAction: false, disabled: !n || n > excess, title: `Over the hand limit of ${C.HAND_LIMIT}: choose ${excess} card${excess > 1 ? 's' : ''} to let go (free). Otherwise the oldest go when you end your turn.` });
    }
    btn('Hint', hint, { cls: 'ghost', needAction: false, title: 'Suggest a sensible next step [H]' });
    if (!online) btn('Undo', undo, { cls: 'ghost', needAction: false, disabled: !ui.undo.length, title: ui.undo.length ? 'Take back your last action this turn [U]' : 'Nothing to undo. Drawing cards or anything else left to chance cannot be undone.' });
    btn(excess > 0 ? `End turn (discards ${excess})` : 'End turn', endTurn, { cls: 'danger', needAction: false, title: excess > 0 ? `Ends the turn; your ${excess} oldest card${excess > 1 ? 's' : ''} go unless you choose first [E]` : 'Finish this defender\'s turn [E]' });
    if (plotting) {
      box.appendChild(el('p', 'traitor-note', s.plot
        ? `<b>Traitor:</b> your plot springs within ${Math.max(1, s.plot.at - s.turn)} turn${s.plot.at - s.turn === 1 ? '' : 's'}. ` +
          (C.rumorSize(s) > 1 ? `Witnesses will name you and ${C.rumorSize(s) - 1} other${C.rumorSize(s) === 2 ? '' : 's'}, so keep your story straight.` : 'Only you are left to blame.')
        : '<b>Traitor:</b> Sabotage is free and invisible when you choose it. It springs at the start of a later turn, so no one can tell it was you from the timing. Witnesses will still name you and a few others.'));
    }
  }

  // The Traitor chooses a target: a mission (it loses up to 2 progress) or the gates (a siege engine gets in).
  // ---------- character posters: every defender's reference sheet ----------
  // Shown when choosing defenders, from the portraits in play, and on the online role screen.
  function posterHtml(id, i, opts) {
    opts = opts || {};
    const d = C.defenderDef(id), p = i != null && game ? game.party[i] : null;
    const [pName, pRaw] = d.ability.split(/:\s+/);
    const pText = (pRaw || '').replace(/^./, c => c.toUpperCase());
    const hp = p ? p.hp : d.hp;
    let hearts = '';
    for (let k = 0; k < d.hp; k++) hearts += `<i class="${k < hp ? '' : 'off'}"></i>`;
    let status = '';
    if (p) {
      const st = p.exiled ? 'Exiled' : !p.alive ? 'Fallen' : p.stunned ? 'Stunned' : C.locName(game, p.loc);
      status = `<div class="poster-status"><span>${p.exiled || !p.alive ? '' : 'At '}${esc(st)}</span><span>${p.hand.length} card${p.hand.length === 1 ? '' : 's'}</span>` +
        (game.rumors.length ? `<span>Named in ${C.suspicion(game)[i]} of ${game.rumors.length} rumors</span>` : '') + '</div>';
    }
    return `<div class="poster${opts.loyalty ? ' ' + opts.loyalty : ''}">` +
      (opts.traitorArt
        // the secret Traitor sees the hooded painting, with their own portrait set into the corner
        ? `<div class="poster-art traitor-art"><img src="${SCENE_ART.traitor}" alt=""><img class="poster-inset" src="assets/${d.img}.webp" alt="Portrait of ${esc(d.name)}"><span class="poster-role">${esc(d.role)}</span></div>`
        : `<div class="poster-art"><img src="assets/${d.img}.webp" alt="Portrait of ${esc(d.name)}"><span class="poster-role">${esc(d.role)}</span></div>`) +
      '<div class="poster-body">' +
      (opts.banner || '') +
      `<small class="poster-title">${esc(d.title)}</small><h2${opts.titleId === false ? '' : ' id="modalTitle"'}>${esc(d.name)}</h2>` +
      `<div class="poster-hp" aria-label="${hp} of ${d.hp} health">${hearts}<span>${d.hp} health</span></div>` +
      `<div class="poster-box power"><small>Power, always on</small><b>${esc(pName)}</b><p>${esc(pText || '')}</p></div>` +
      `<div class="poster-box feat${p && p.featUsed ? ' used' : ''}"><img class="feat-art" src="${featArt(d)}" alt="" loading="lazy">` +
      `<small>Feat, once per game, free${p && p.featUsed ? ': used' : ''}</small><b>${esc(d.feat.name)}</b><p>${esc(d.feat.text)}</p></div>` +
      `<p class="poster-bio">${esc(d.bio)}</p>${status}</div></div>`;
  }
  // actions: [[label, cls, fn], ...]; the first is focused. Closing without a choice runs onBack.
  function openPoster(id, i, actions, opts) {
    actions = actions && actions.length ? actions : [['Close', 'primary', closeModal]];
    openModal(posterHtml(id, i, opts) + '<div class="modal-actions">' +
      actions.map((a, k) => `<button type="button" class="${a[1] || ''}" data-k="${k}">${esc(a[0])}</button>`).join('') + '</div>');
    $('modalCard').classList.add('wide');
    $('modalCard').querySelectorAll('.modal-actions [data-k]').forEach(b => { b.onclick = actions[+b.dataset.k][2]; });
  }

  // The company at the start of a game: who stands with you, and what each can do.
  function showMuster(then) {
    if (!SET.muster || !game || ui.fast) { if (then) then(); return; }
    const s = game;
    let h = '<h2 id="modalTitle">Your company</h2><p>These defenders hold the Citadel this time. Select one to read their sheet. ' +
      'Each has a power that is always on and a <b>Feat</b> they can use once, for free.</p><div class="muster">';
    s.party.forEach((p, i) => {
      const d = C.defenderDef(p.id);
      h += `<button type="button" class="muster-card" data-i="${i}"><img src="assets/${d.img}.webp" alt=""><span class="mc-role">${esc(d.role)}</span>` +
        `<b>${esc(d.name)}</b><small>${esc(d.feat.name)}</small></button>`;
    });
    h += '</div><label class="check"><input type="checkbox" id="musterOn" checked> Show the company at the start of each game</label>' +
      '<div class="modal-actions"><button type="button" class="primary" data-a="go">To the walls</button></div>';
    const done = () => { delete $('modal').dataset.lock; closeModal(); if (then) then(); };
    const open = () => {
      $('modal').dataset.lock = '1';
      openModal(h);
      $('modalCard').classList.add('wide');
      const box = $('modalCard');
      box.querySelectorAll('.muster-card').forEach(b => b.onclick = () => openPoster(s.party[+b.dataset.i].id, +b.dataset.i, [['Back to the company', 'primary', open]]));
      box.querySelector('#musterOn').onchange = e => { SET.muster = e.target.checked; saveSettings(); };
      box.querySelector('[data-a="go"]').onclick = done;
    };
    open();
  }

  // The Feat button: free, once per game. The Relief Ride needs a mission.
  function useFeat() {
    const s = game, p = s.party[s.active], f = C.defenderDef(p.id).feat;
    if (p.featUsed || !mine()) return;
    if (f.target !== 'slot') { act(() => perform('feat', -1)); return; }
    if (ui.selectedSlot != null && s.quests[ui.selectedSlot]) { act(() => perform('feat', ui.selectedSlot)); return; }
    let h = `<h2 id="modalTitle">${esc(f.name)}</h2><p>${esc(f.text)}</p><div class="pick plot-pick">`;
    s.quests.forEach((q, slot) => { if (q) { const d = C.questDef(q.id); h += `<button type="button" data-t="${slot}">${suitIcon(d.suit)}<b>${esc(d.name)}</b><small>${q.progress}/${q.needed} &middot; ${q.timer} rd</small></button>`; } });
    h += '</div><div class="modal-actions"><button type="button" data-a="cancel">Cancel</button></div>';
    openModal(h);
    $('modalCard').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { closeModal(); act(() => perform('feat', +b.dataset.t)); });
    $('modalCard').querySelector('[data-a="cancel"]').onclick = closeModal;
  }

  function tendTargets() {
    const s = game, p = s.party[s.active];
    return s.party.map((q, i) => i).filter(i => s.party[i].alive && !s.party[i].exiled && s.party[i].loc === p.loc && s.party[i].hp < s.party[i].maxHp);
  }
  function openTend() {
    const s = game, ids = ui.picked.slice(), who = tendTargets();
    if (ids.length !== 2 || !who.length) return;
    const go = i => { ui.picked = []; act(() => perform('tend', ids, i)); };
    if (who.length === 1) { go(who[0]); return; }
    let h = '<h2 id="modalTitle">Tend whose wounds?</h2><p>Discard the two cards to heal 1. This costs 1 action.</p><div class="pick">';
    who.forEach(i => { h += `<button type="button" data-i="${i}"><div class="portrait"><img src="${portraitUrl(i)}" alt=""></div>${esc(dname(i))}${i === s.active ? ' (you)' : ''}<br><small>${s.party[i].hp}/${s.party[i].maxHp} health</small></button>`; });
    h += '</div><div class="modal-actions"><button type="button" data-a="cancel">Cancel</button></div>';
    openModal(h);
    $('modalCard').querySelectorAll('.pick button').forEach(b => b.onclick = () => { closeModal(); go(+b.dataset.i); });
    $('modalCard').querySelector('[data-a="cancel"]').onclick = closeModal;
  }

  function giveTargets() {
    const s = game, p = s.party[s.active];
    return s.party.map((q, i) => i).filter(i => i !== s.active && s.party[i].alive && !s.party[i].exiled &&
      s.party[i].loc === p.loc && s.party[i].hand.length < C.HAND_LIMIT);
  }

  function hint() {
    if (!game || game.over || !mine()) return;
    const h = C.suggest(game);
    if (!h) return;
    ui.picked = [];
    if (h.type === 'give' || h.type === 'play' || h.type === 'tend' || h.type === 'sortie') ui.picked = h.cards.slice();
    if (h.type === 'move') ui.selectedSlot = h.dest;
    if (h.type === 'feat' && h.arg >= 0) ui.selectedSlot = h.arg;
    if (h.type === 'play') ui.selectedSlot = game.party[game.active].loc;
    render();
    flash('Hint: ' + h.text, true);
    const label = {give:'Give card',move:'Move to',play:'Play ',pressOn:'Press on',draw:'Gather',feat:'Feat:',
      sortie:'Sortie',tend:'Tend',end:'End turn',rest:'Rest',accuse:'Accuse'}[h.type];
    const action = [...$('actions').children].find(b => b.textContent.startsWith(label));
    action?.classList.add('advised');
    const side = document.querySelector('.side');
    const bottom = $('actions').getBoundingClientRect().bottom;
    side.scrollTop += Math.max(0, bottom - side.getBoundingClientRect().bottom + 10);
    const messageTop = $('msg').getBoundingClientRect().top;
    const visibleTop=side.getBoundingClientRect().top+(side.scrollTop>65?46:0);
    if(messageTop<visibleTop) side.scrollTop-=visibleTop-messageTop+6;
    if ($('msg').getBoundingClientRect().top < 0 || $('actions').getBoundingClientRect().bottom > innerHeight)
      $('msg').scrollIntoView({block:'center'});
  }

  function openGive() {
    const s = game;
    if (ui.picked.length !== 1) return;
    const cardId = ui.picked[0];
    const card = s.party[s.active].hand.find(c => c.id === cardId);
    let h = `<h2 id="modalTitle">Give a ${C.SUIT_LABEL[card.suit]} card</h2><p>Pass it to a defender standing with you. This costs 1 action.</p><div class="pick">`;
    giveTargets().forEach(i => {
      h += `<button type="button" data-i="${i}"><div class="portrait"><img src="${portraitUrl(i)}" alt=""></div>${esc(dname(i))}<br><small>${s.party[i].hand.length}/${C.HAND_LIMIT} cards</small></button>`;
    });
    h += '</div><div class="modal-actions"><button type="button" data-a="cancel">Cancel</button></div>';
    openModal(h);
    const box = $('modalCard');
    box.querySelectorAll('.pick button').forEach(b => b.onclick = () => { closeModal(); ui.picked = []; act(() => perform('give', cardId, +b.dataset.i)); });
    box.querySelector('[data-a="cancel"]').onclick = closeModal;
  }

  const inquest = window.CitadelInquest({ C, esc, dname });
  function renderParty() {
    const s = game, box = $('party');
    box.innerHTML = '';
    const sus = C.suspicion(s);
    s.party.forEach((p, i) => {
      const d = C.defenderDef(p.id);
      const down = !p.alive || p.exiled;
      const m = el('div', 'pm' + (i === s.active ? ' active' : '') + (down ? ' down' : ''));
      const badge = p.exiled ? ['Exiled', 'bad'] : !p.alive ? ['Fallen', 'bad'] : p.stunned ? ['Stunned', 'bad'] : i === s.active ? ['Active', ''] : null;
      const owner = online && online.names[i] ? online.names[i] : '';
      const youTag = online && i === online.seat ? ' (you)' : '';
      m.innerHTML = (badge ? `<span class="badge ${badge[1]}">${badge[0]}</span>` : '') +
        `<div class="portrait"><img src="assets/${d.img}.webp" alt=""></div>` +
        `<div class="nm">${esc(d.name)}</div>` + (owner ? `<div class="owner">${esc(owner)}${youTag}</div>` : '') +
        `<div class="where">${down ? '-' : esc(C.locName(s, p.loc))}</div>` + hpPips(p);
      m.title = d.ability + `\nFeat: ${d.feat.name}${p.featUsed ? ' (used)' : ''}` + (s.rumors.length ? `\nNamed in ${sus[i]} of ${s.rumors.length} rumors.` : '') + '\nSelect to read the full sheet.';
      m.tabIndex = 0; m.setAttribute('role', 'button');
      m.onclick = () => openPoster(p.id, i);
      m.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPoster(p.id, i); } };
      if (p.featUsed) m.classList.add('feat-spent');
      regalia.portrait(m,s,i,ui.prev,reduced || ui.fast);
      box.appendChild(m);
    });
  }

  function renderLog() {
    const box = $('log');
    if (ui.shownLog > game.log.length) { box.innerHTML = ''; ui.shownLog = 0; }
    const notices = [];
    for (let i = ui.shownLog; i < game.log.length; i++) {
      const e = game.log[i];
      box.appendChild(el('div', e.cls, esc(e.text)));
      // major events get the dispatch (not on the first render of a game, so a loaded game does not replay its history)
      if ((e.cls === 'win' || e.cls === 'lose') && ui.prev && !ui.preview) { const d = describeEvent(e); if (d) notices.push(d); }
    }
    if (notices.length) {
      const failures = notices.filter(d => d.type === 'failed');
      clearChronicle();
      if (failures.length > 1) chronicle({ ...failures[0], title:failures.length+' quests lost',
        text:failures.length+' black swords seated. Open the watch report for details.' });
      else chronicle(notices.sort((a,b)=>(CHRON_PRIORITY[b.type]||1)-(CHRON_PRIORITY[a.type]||1))[0]);
    }
    ui.shownLog = game.log.length;
    box.scrollTop = box.scrollHeight;
  }

  // ---------- the chronicle: a dispatch for major events ----------
  // The log panel still records everything for later review; this card makes sure everyone sees what just happened.
  const CI = {
    siege:    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 21V8h2.500V5H9v3h2V5h2v3h2V5h2.500v3H20v13zM10 21v-5a2 2 0 014 0v5z" fill-rule="evenodd"/></svg>',
    sword:    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.500 2.500 21.500 4.500 11 15 9 13z"/><path d="M8 14l2 2-3.500 3.500a1.400 1.400 0 0 1-2-2z"/><path d="M12.500 16.500l1 1-2 2-1-1z"/></svg>',
    progress: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l8 9h-5v9H9v-9H4z"/></svg>',
    complete: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.500 7 .8-5.200 4.800 1.500 7L12 17.500 5.700 21l1.500-7L2 9.300l7-.8z"/></svg>',
    failed:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>',
    wound:    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8 8 5.500 11.500 5.500 15a6.500 6.500 0 0013 0c0-3.500-2.500-7-6.500-13z"/></svg>',
    skull:    '<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M12 2a8 8 0 00-8 8c0 3 1.500 5 3 6v4h3v-2h4v2h3v-4c1.500-1 3-3 3-6a8 8 0 00-8-8zM9 11a2 2 0 100 4 2 2 0 000-4zm6 0a2 2 0 100 4 2 2 0 000-4z"/></svg>',
    eye:      '<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z"/><circle cx="12" cy="12" r="2"/></svg>',
    heart:    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-8-5-8-11a4.500 4.500 0 018-2.500A4.500 4.500 0 0120 10c0 6-8 11-8 11z"/></svg>',
    hourglass: HOURGLASS.replace('<svg ', '<svg fill="currentColor" ')
  };
  // Paintings for big moments: each Feat (assets/feats/<feat id>.webp), the end screens and the Traitor reveal.
  const artUrl = p => window.CitadelMissions ? window.CitadelMissions.versioned(p) : p;
  const featArt = d => d && d.feat ? artUrl(`assets/feats/${d.feat.id}.webp`) : undefined;
  const SCENE_ART = {
    victory: artUrl('assets/ui/victory.webp'), defeat: artUrl('assets/ui/defeat.webp'),
    traitor: artUrl('assets/ui/traitor.webp'), muster: artUrl('assets/ui/muster.webp')
  };
  const chapterArt = n => artUrl(`assets/chapters/${n}.webp`);
  // Inline, so the relative URL resolves against the page (inside a CSS custom property it would resolve against css/).
  const campBg = n => `background-image:linear-gradient(90deg,rgba(14,11,8,.94) 30%,rgba(14,11,8,.3)),url('${chapterArt(n)}')`;
  // Fetched quietly once the board is up, so a Feat card or the end screen never waits for its picture.
  function warmArt() {
    if (warmArt.done) return;
    warmArt.done = true;
    const go = () => C.DEFENDERS.map(featArt).concat([SCENE_ART.victory, SCENE_ART.defeat, SCENE_ART.traitor])
      .forEach(u => { const i = new Image(); i.decoding = 'async'; i.src = u; });
    setTimeout(() => (window.requestIdleCallback || (f => f()))(go), 2500);
  }
  const CHRON_PRIORITY = { chapter: 4, complete: 3, failed: 3, fallen: 3, traitor: 3, wrong: 2, black: 2, siege: 2, sabotage: 2, power: 2, wound: 1, progress: 1, rest: 1, dread: 1, whisper: 1, other: 1 };

  // Turns one engine log entry into a card, or null for lines that are not worth a card.
  function describeEvent(e) {
    const t = String(e.text || ''), tone = e.cls === 'win' ? 'win' : 'lose';
    const clean = t.replace(/^Shadow:\s*/, '').replace(/^./, c => c.toUpperCase());
    const card = (type, icon, title, text, tn, img) => ({ type, icon: CI[icon], title, text: text || clean, tone: tn || tone, img });
    let m;
    if (/ pair, (Charge|Ward|Lore|Swift):/.test(t)) {
      const pm = t.match(/^(\w+) pair, (\w+):/);
      return card('power', 'complete', `${pm[1]} pair: ${pm[2]}`, t.replace(/^\w+ pair, \w+:\s*/, '').replace(/^./, c => c.toUpperCase()), 'win');
    }
    if (/A ward shatters/.test(t)) return card('power', 'complete', 'Ward Shatters', clean, 'win');
    { const fd = C.DEFENDERS.find(d => t.indexOf(d.name + ': ' + d.feat.name + '!') === 0);
      if (fd) return card('power', 'complete', fd.feat.name, t.slice(fd.name.length + 2), 'win', featArt(fd)); }
    if (/unmakes it\. Nothing happens/.test(t)) return card('power', 'eye', 'Unmade', clean, 'win', featArt(C.defenderDef('mage')));
    if (/^Betrayal!/.test(t)) return card('traitor', 'eye', 'Betrayal at the Last', clean, 'lose');
    if (/^Sortie!.*burns/.test(t)) return card('siege', 'sword', 'Sortie: An Engine Burns', clean, 'win');
    if (/^Sortie!.*driven back/.test(t)) return card('wound', 'wound', 'Sortie Driven Back', clean, 'lose');
    if (/binds their wounds|tends .* wounds/.test(t)) return card('rest', 'heart', 'Wounds Tended', clean, 'win');
    if (/ is complete!/.test(t)) return card('complete', 'complete', 'Mission Complete', clean, 'win');
    if (/ has failed!/.test(t)) return card('failed', 'failed', 'Mission Failed', clean, 'lose');
    if (/ is the Traitor!/.test(t)) return card('traitor', 'eye', 'The Traitor Is Unmasked', clean, 'win', SCENE_ART.traitor);
    if (/ is innocent!/.test(t)) return card('wrong', 'failed', 'Wrong Accusation', clean, 'lose');
    if (/ has fallen!.* was the Traitor/.test(t)) return card('traitor', 'skull', 'The Traitor Has Fallen', clean, 'win');
    if (/ has fallen!/.test(t)) return card('fallen', 'skull', 'A Defender Has Fallen', clean, 'lose');
    if (/^Sabotage/.test(t)) return card('sabotage', 'eye', 'Sabotage!', clean, 'lose');
    if (/Gate opens/.test(t)) return card('black', 'sword', 'The Gate Opens', clean, 'lose');
    if (/siege engine|full assault/i.test(t)) return card('siege', 'siege', /assault/i.test(t) ? 'Full Assault' : 'Siege Engine', clean, 'lose');
    if ((m = /advances (.+?): \+(\d+)/.exec(t))) return card('progress', 'progress', 'Mission Progress +' + m[2], clean, 'win');
    if (/^Rest at the Citadel/.test(t)) return card('rest', 'heart', 'Rest at the Citadel', clean, 'win');
    if (/is wounded/.test(t)) return card('wound', 'wound', 'Wounded', clean, 'lose');
    if (/dread falls/i.test(t)) return card('dread', 'hourglass', 'Dread', clean, 'lose');
    if (/whisper/i.test(t)) return card('whisper', 'eye', 'A Whisper in the Dark', clean, 'lose');
    if (/an arrow finds|Traitor strikes from within/.test(t)) return null;      // the next line says what it did
    return card('other', e.cls === 'win' ? 'complete' : 'wound', e.cls === 'win' ? 'Well Done' : 'Misfortune', clean);
  }

  ui.chron = { q: [], busy: false, timer: 0 };
  function chronicle(d) {
    const c = ui.chron;
    c.q.push(d);
    while (c.q.length > 3) {                      // keep the queue short: drop the least important, oldest first
      let k = 0;
      c.q.forEach((x, i) => { if ((CHRON_PRIORITY[x.type] || 1) < (CHRON_PRIORITY[c.q[k].type] || 1)) k = i; });
      c.q.splice(k, 1);
    }
    pumpChronicle();
  }
  function pumpChronicle() {
    const c = ui.chron, box = $('chronicle');
    if (c.busy || !c.q.length || !box) return;
    c.busy = true;
    const d = c.q.shift();
    const lead = d.img ? `<div class="chron-art"><img src="${d.img}" alt=""></div>` : `<div class="chron-icon">${d.icon}</div>`;
    box.innerHTML = `<div class="chron ${d.tone} t-${d.type}${d.img ? ' has-art' : ''}" role="status">${lead}` +
      `<div class="chron-body"><b>${esc(d.title)}</b><p>${esc(d.text)}</p></div></div>`;
    const card = box.firstChild, hold = c.q.length >= 2 ? 1300 : 2000;
    c.timer = setTimeout(() => {
      card.classList.add('leave');
      c.timer = setTimeout(() => { box.innerHTML = ''; c.busy = false; pumpChronicle(); }, 280);
    }, hold);
  }
  function clearChronicle() {
    const c = ui.chron;
    clearTimeout(c.timer); c.q = []; c.busy = false;
    const box = $('chronicle'); if (box) box.innerHTML = '';
  }

  function toast(text, cls) {
    const t = el('div', 'toast ' + (cls || ''), esc(text));
    const box = $('toasts');
    box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => t.remove(), 3900);
  }

  function flash(text, good) {
    $('actions').querySelector('.advised')?.classList.remove('advised');
    const m = $('msg');
    m.textContent = text || '';
    m.className = 'msg' + (good ? ' ok' : '');
  }

  // ---------- interactions ----------
  // Every rules action goes through here: offline it runs the engine, as host it runs the engine and
  // broadcasts, as a guest it asks the host and waits for the new state.
  function perform(name, ...args) {
    const flight = !reduced && !ui.fast && regalia.capture(name,args,game,mw.wins);
    const result = applyAction(name,...args);
    if (flight && result?.ok) {
      if (result.pending) ui.awaitFlight = {flight, ids:args[0], seat:game.active};
      else flight();
    }
    return result;
  }
  function applyAction(name, ...args) {
    if (online) {
      if (!mine()) return { ok: false, msg: 'It is not your turn.' };
      return online.session.act(name, args);
    }
    // offline: remember the state first so the last action can be undone (not after End turn, and never an accusation,
    // which would let you peek at the answer)
    if (name === 'endTurn') ui.undo = [];
    else if (name !== 'accuse' && game && !game.over) { ui.undo.push(window.Citadel.clone(game)); if (ui.undo.length > 8) ui.undo.shift(); }
    const hidden = s => s ? [s.rng, s.whiteDeck.length, s.questPool.length, s.shadowDeck.length].join() : '';
    const before = hidden(game);
    const r = window.Citadel[name](game, ...args);
    if (name === 'accuse') {
      if (r.ok) ui.undo = [];
      return r;
    }
    if (r && !r.ok && ui.undo.length && name !== 'endTurn') ui.undo.pop();      // a refused action changed nothing
    // Anything that revealed something hidden (cards drawn, a mission dealt, chance rolled) cannot be taken back:
    // undoing it would let you peek at the deck and choose again, so the undo history ends here.
    else if (r && r.ok && game && name !== 'endTurn' && hidden(game) !== before && ui.undo.length) { ui.undo = []; r.msg = r.msg || 'New cards were revealed, so this cannot be undone.'; }
    return r;
  }
  function undo() {
    if (online || !ui.undo.length || !game) return;
    const snap = ui.undo.pop();                       // restore in place so anything holding the game object stays valid
    Object.keys(game).forEach(k => { delete game[k]; });
    Object.assign(game, snap);
    ui.picked = []; ui.prev = null; ui.shownLog = 0;
    $('log').innerHTML = ''; clearChronicle();
    flash('Undone.', true);
    render();
  }
  function mine() { return !online || (game && game.active === online.seat); }
  function isTraitorMe() { return !!online && !!game && game.traitor === online.seat && game.traitor >= 0; }

  function act(fn) {
    if (!game || game.over) return;
    Snd.unlock();
    const r = fn();
    if (r && !r.ok) { flash(r.msg); Snd.play('deny'); } else flash(r && r.msg && !r.pending ? r.msg : '', true);
    render();
  }

  function endTurn() {
    if (!mine()) return;
    act(() => { ui.picked = []; return perform('endTurn'); });
  }

  // Over the hand limit, a card selection may be as large as the number of cards to let go.
  function pickLimit() {
    const p = game && game.party[game.active];
    return Math.max(C.MAX_CONTRIBUTE, p ? p.hand.length - C.HAND_LIMIT : 0);
  }

  function onSlot(slot) {
    if (!game.quests[slot]) return;
    flash('');
    ui.selectedSlot = slot;
    render();
    openQuest(slot);
  }

  // ---------- modals ----------
  function openModal(html, onClose) {
    const m = $('modal');
    $('modalCard').classList.remove('wide');
    $('modalCard').innerHTML = html;
    m.hidden = false;
    m._onClose = onClose || null;
    const first = $('modalCard').querySelector('button');
    // focus without scrolling, so a long dialog (the end screen) opens at its top with its painting in view
    if (first) first.focus({ preventScroll: true });
    $('modalCard').scrollTop = 0;
  }
  function closeModal() {
    const m = $('modal');
    m.hidden = true;
    if (m._onClose) { const f = m._onClose; m._onClose = null; f(); }
  }
  $('modal').addEventListener('click', e => { if (e.target === $('modal') && !$('modal').dataset.lock) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden && !$('modal').dataset.lock) closeModal(); });

  function openQuest(slot) {
    const q = game.quests[slot], def = C.questDef(q.id), s = game;
    const art = def.img ? `<img class="quest-art" src="assets/${def.img}.webp" alt="${esc(def.name)}">`
      : (window.CitadelMissions ? `<div class="mc-modal">${window.CitadelMissions.art(def)}</div>` : `<div class="quest-plate">${esc(def.name)}</div>`);
    const canMove = !s.over && mine() && s.actionsLeft > 0 && s.party[s.active].loc !== slot;
    openModal(
      `<h2 id="modalTitle" class="visually-hidden" style="display:none">${esc(def.name)}</h2>${art}` +
      `<p>${esc(def.text)}</p>` +
      `<div class="kv"><span>Favoured suit</span><b>${suitIcon(def.suit)} ${C.SUIT_LABEL[def.suit]} (counts double)</b>` +
      `<span>Progress</span><b>${q.progress} / ${q.needed}</b><span>Deadline</span><b>${q.timer} round${q.timer === 1 ? '' : 's'}</b>` +
      (q.mod && C.MODS[q.mod] ? `<span>Twist</span><b><em class="qmod ${q.mod}">${C.MODS[q.mod].name}</em> ${esc(C.MODS[q.mod].text)}</b>` : '') + '</div>' +
      '<div class="modal-actions"><button type="button" data-a="close">Close</button><button type="button" class="ghost" data-a="view">Mission view</button>' +
      (canMove ? '<button type="button" class="primary" data-a="go">Move here</button>' : '') + '</div>');
    $('modalCard').querySelector('[data-a="close"]').onclick = closeModal;
    $('modalCard').querySelector('[data-a="view"]').onclick = () => { closeModal(); openExpedition(slot, null); };
    if (window.CitadelMissions) window.CitadelMissions.attach($('modalCard').querySelector('.mc-modal'), def);
    const go = $('modalCard').querySelector('[data-a="go"]');
    if (go) go.onclick = () => { closeModal(); act(() => perform('move', slot)); };
  }

  const { openAccuse, openPlot } = window.CitadelDecisions({ C, $, state: () => game, inquest, isTraitorMe, openModal, closeModal, suitIcon, esc, portraitUrl, dname, act, perform });
  // ---------- record ----------
  const STATS_KEY = 'citadel-stats-v1';
  function readStats() {
    try { return JSON.parse(localStorage.getItem(STATS_KEY)) || { played: 0, won: 0, streak: 0, best: 0, byDiff: {} }; }
    catch (e) { return { played: 0, won: 0, streak: 0, best: 0, byDiff: {} }; }
  }
  function recordResult(s) {
    if (s.recorded) return;
    s.recorded = true;
    const st = readStats();
    const kept = s.party.filter((_,i)=>(!online || online.seat===i) && C.oath(s,i)?.done);
    st.oaths = (st.oaths||0) + kept.length;
    const d = st.byDiff[s.difficulty] || { played: 0, won: 0 };
    st.played++; d.played++;
    if (s.over.win) { st.won++; d.won++; st.streak++; st.best = Math.max(st.best, st.streak); } else st.streak = 0;
    st.byDiff[s.difficulty] = d;
    try { localStorage.setItem(STATS_KEY, JSON.stringify(st)); } catch (e) { /* storage may be blocked */ }
  }
  function statsLine() {
    const st = readStats();
    if (!st.played) return '';
    const parts = ['easy', 'normal', 'hard'].filter(k => st.byDiff[k]).map(k => `${k} ${st.byDiff[k].won}/${st.byDiff[k].played}`);
    return `<p class="record">Record: <b>${st.won}</b> won of ${st.played} (${parts.join(', ')}). Best streak ${st.best}.${st.oaths?' Oaths kept · '+st.oaths:''}</p>`;
  }

  function shareUrl(s) {
    return location.href.split('#')[0] + `#seed=${s.seed}&size=${s.party.length}&diff=${s.difficulty}` + (s.picks && s.picks.length ? '&picks=' + s.picks.join(',') : '');
  }

  // ---------- daily challenge: the same game for everyone, once a day ----------
  // The seed comes from the date, so every player gets the identical deal and Shadow deck; only the choices differ.
  const DAILY_KEY = 'citadel-daily-v1';
  const dayKey = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dailySeed = key => Number((key || dayKey()).replace(/-/g, ''));
  function readDaily() { try { return JSON.parse(localStorage.getItem(DAILY_KEY)) || {}; } catch (e) { return {}; } }
  function dailyStreak(results) {
    const d = new Date();
    let key = dayKey(d);
    if (!(results[key] && results[key].win)) { d.setDate(d.getDate() - 1); key = dayKey(d); }   // today may not be played yet
    let n = 0;
    while (results[key] && results[key].win) { n++; d.setDate(d.getDate() - 1); key = dayKey(d); }
    return n;
  }
  function recordDaily(s) {
    if (!s.daily || s.dailyRecorded || !s.over) return;
    s.dailyRecorded = true;
    const all = readDaily(), prev = all[s.daily];
    const res = { win: !!s.over.win, rounds: s.round, white: C.count(s, 'white'), black: C.count(s, 'black'), siege: s.siege };
    // keep the best attempt of the day: a win beats a loss, a quicker win beats a slower one, more white swords beats fewer
    const better = !prev || (res.win && !prev.win) || (res.win && prev.win && res.rounds < prev.rounds) || (!res.win && !prev.win && res.white > prev.white);
    if (better) all[s.daily] = res;
    Object.keys(all).sort().slice(0, Math.max(0, Object.keys(all).length - 60)).forEach(k => delete all[k]);   // keep 60 days
    try { localStorage.setItem(DAILY_KEY, JSON.stringify(all)); } catch (e) { /* storage may be blocked */ }
  }
  function dailyRow() {
    const all = readDaily(), t = all[dayKey()], streak = dailyStreak(all);
    const status = t ? (t.win ? `Won in ${t.rounds} rounds` : `Not beaten yet (best: ${t.white} white swords)`) : 'Not played yet today';
    return '<h3>Daily challenge</h3><div class="daily"><div><b>Today: ' + esc(dayKey()) + '</b><small>' + esc(status) +
      (streak ? ` &middot; ${streak}-day streak` : '') + '</small></div>' +
      '<button type="button" data-a="daily">' + (t ? 'Play again' : 'Play today\'s game') + '</button></div>' +
      '<p class="hint-line">Everyone gets the same game today: 5 defenders, Normal.</p>';
  }
  // A guided practice game: 3 defenders on easy, with a coach box that says what to do next.
  function startPractice() {
    delete $('modal').dataset.lock; closeModal();
    leaveOnline(); ui.preview = false;
    startFrom(C.createGame({ seed: 7, partySize: 3, difficulty: 'easy' }));
    ui.coach = true;
    guide.start();
    render();
  }
  var guide = null;   // var: render() can run before this line during start-up
  function renderCoach() {
    const box = $('coach'), s = game;
    if (!box) return;
    const p = s && s.party[s.active];
    if (!ui.coach && guide && guide.on) guide.stop();
    if (ui.coach && guide && guide.on && !online) { box.hidden = true; guide.update(); return; }   // the floating walkthrough
    if (!ui.coach || !s || s.over || online || !p) { box.hidden = true; return; }
    const q = activeQuest(), pairs = C.suitPowers(s, s.active, ui.picked).length;
    let t;
    if (s.actionsLeft <= 0) t = 'You are out of actions. Press <b>End turn</b>: the Shadow strikes, then the next defender goes.';
    else if (p.loc === C.CITADEL) t = '<b>Step 1.</b> Click a mission on the board or in the Missions row, then press <b>Move to</b>. Cards of the mission\'s favoured suit count double.';
    else if (!ui.picked.length && p.hand.length) t = '<b>Step 2.</b> Select cards in your hand. <b>Two of the same suit</b> also trigger that suit\'s power (see the rail below your hand).';
    else if (ui.picked.length) t = '<b>Step 3.</b> ' + (pairs ? 'That pair will trigger a power. ' : '') + 'Press <b>Play cards</b> to add progress to ' + (q ? C.questDef(q.id).name : 'the mission') + '.';
    else t = 'No cards left. Press <b>Gather supplies</b> to draw more, or <b>End turn</b>.';
    box.innerHTML = '<span>' + t + '</span><button type="button" class="ghost" data-a="x" aria-label="Stop coaching">x</button>';
    box.querySelector('[data-a="x"]').onclick = () => { ui.coach = false; render(); };
    box.hidden = false;
  }

  function startDaily() {
    delete $('modal').dataset.lock; closeModal();
    leaveOnline(); ui.preview = false;
    const key = dayKey();
    const g = C.createGame({ seed: dailySeed(key), partySize: 5, difficulty: 'normal' });
    g.daily = key;
    startFrom(g);
    maybeStartTour();
  }

  // What happened this game, for the end screen.
  function highlights(s) {
    const st = s.stats;
    if (!st) return '';
    const best = st.progress.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0])[0];
    let h = '<h3>Highlights</h3><div class="kv">';
    if (best && best[0] > 0) h += `<span>Most progress</span><b>${esc(dname(best[1]))} (${best[0]})</b>`;
    h += `<span>Missions completed</span><b>${st.done}</b><span>Missions failed</span><b>${st.failed}</b>` +
      `<span>Wounds taken</span><b>${st.wounds}</b><span>Sabotages</span><b>${s.sabotages || 0}</b></div>`;
    return h;
  }
  function dailyResultText(s) {
    const o = s.over;
    return `Shadows of the Citadel, daily ${s.daily}\n${o.win ? 'Victory' : 'Defeat'} in ${s.round} rounds: ${C.count(s, 'white')} white swords, ` +
      `${C.count(s, 'black')} black, ${s.siege} siege engines\n` + location.href.split('#')[0] + `#seed=${s.seed}&size=5&diff=normal`;
  }

  // ---------- campaign: five linked games of rising difficulty ----------
  const { readCampaign, campaignRow, startCampaign, recordCampaign } = window.CitadelCampaign({ C, $, ui, esc, campBg, chapterArt, closeModal, leaveOnline, startFrom, toast, chronicle, CI, maybeStartTour });
  // ---------- achievements (kept on this device) ----------
  const ACH_KEY = 'citadel-ach-v1';
  const ACHIEVEMENTS = [
    ['first_win', 'First Light', 'Win a game.'],
    ['hard_win', 'Iron Wall', 'Win on Hard.'],
    ['untouched', 'Untouched', 'Win without a single wound.'],
    ['truth', 'Truthseeker', 'Unmask the Traitor.'],
    ['powers', 'Power Player', 'Trigger 5 suit powers in one game.'],
    ['swift', 'Lightning Defence', 'Win in 12 rounds or fewer.'],
    ['full', 'Full Table', 'Win with 7 defenders.'],
    ['daily', 'Daily Devotion', 'Win a daily challenge.'],
    ['mastermind', 'Mastermind', 'Win as the Traitor in an online game.'],
    ['legend', 'Legend of the Citadel', 'Win all five campaign chapters.']
  ];
  function readAch() { try { return JSON.parse(localStorage.getItem(ACH_KEY)) || {}; } catch (e) { return {}; } }
  function checkAchievements(s) {
    const o = s.over, st = s.stats || {}, have = readAch(), got = [];
    const traitorMe = !!online && isTraitorMe();
    const loyalWin = !!o.win && !traitorMe;
    const test = {
      first_win: loyalWin, hard_win: loyalWin && s.difficulty === 'hard', untouched: loyalWin && st.wounds === 0,
      truth: !!s.traitorRevealed && !traitorMe, powers: (st.powers || 0) >= 5, swift: loyalWin && s.round <= 12,
      full: loyalWin && s.party.length === 7, daily: loyalWin && !!s.daily, mastermind: traitorMe && !o.win,
      legend: !!s.campaign && readCampaign().done
    };
    ACHIEVEMENTS.forEach(([id]) => { if (test[id] && !have[id]) { have[id] = dayKey(); got.push(id); } });
    if (got.length) { try { localStorage.setItem(ACH_KEY, JSON.stringify(have)); } catch (e) { /* ignore */ } }
    return got;
  }
  function achList(ids, all) {
    const have = readAch();
    return '<ul class="ach-list">' + ACHIEVEMENTS.filter(a => all || ids.includes(a[0]))
      .map(([id, n, t]) => `<li class="${have[id] ? 'got' : ''}"><b>${n}</b> <span>${t}</span></li>`).join('') + '</ul>';
  }
  function openAchievements(back) {
    const have = readAch();
    openModal('<h2 id="modalTitle">Achievements</h2><p>' + Object.keys(have).length + ' of ' + ACHIEVEMENTS.length + ' earned on this device.</p>' +
      achList([], true) + '<div class="modal-actions"><button type="button" class="primary" data-a="ok">Close</button></div>');
    $('modalCard').querySelector('[data-a="ok"]').onclick = back || closeModal;
  }

  // ---------- end-of-game replay: the Shadow trail, card by card ----------
  function playReplay(s) {
    const box = $('modalCard').querySelector('#replay');
    if (!box) return;
    clearInterval(playReplay.t);
    box.innerHTML = '';
    const items = (s.trail || []).concat([{ r: s.round, type: '__end' }]);
    let i = 0;
    const add = () => {
      const t = items[i++];
      if (!t) { clearInterval(playReplay.t); return; }
      const chip = t.type === '__end'
        ? el('span', 'tchip last ' + (s.over.win ? 'citadel' : 'ruin'), `<b>${s.over.win ? 'The Citadel holds' : 'The Citadel falls'}</b>`)
        : el('span', 'tchip ' + (TRAIL_TONE[t.type] || 'warn'), `<i>${t.r}</i><b>${esc((trailName(t.type) || [t.type])[0])}</b>`);
      if (t.detail) chip.title = t.detail;
      if (t.effect) chip.appendChild(el('span','',esc(t.effect)));
      box.appendChild(chip);
      box.scrollLeft = box.scrollWidth;
    };
    if (reduced || ui.fast) { while (i <= items.length) add(); return; }
    playReplay.t = setInterval(add, 170);
  }

  function clearDispatch() {
    clearChronicle();
    clearTimeout(showBanner.t);
    clearTimeout(showShadow.t);
    $('banner').className='banner';
    $('shadowReveal').className='shadow-reveal';
  }

  function stakes(c) {
    if (c.over) return '';
    return c.siege>=11 || c.black>=5 ? 'Last stand' : c.white>=6 ? (c.revealed?'One sword to win':'Betrayal risk') : '';
  }
  function roundLine(r) {
    return 'Round '+r.round+' · '+r.gained+' white · '+r.lost+' black · Siege '+(r.engines>0?'+':'')+r.engines+
      ' · '+r.attacks+' sabotage'+(r.attacks===1?'':'s');
  }
  function historyBook(s) {
    const entries = (s.rounds || []).map(r=>({ turn:r.turn,
      html:'<p><b>'+esc(roundLine(r))+'</b>'+(r.failures.length?'<br>Lost · '+r.failures.map(id=>esc(C.questDef(id).name)).join(', '):'')+'</p>' }));
    if (s.over) {
      for (const t of s.trail||[]) {
        if (['complete','sortie','wave','warcry','sabotage','gate'].includes(t.type))
          entries.push({turn:t.turn,html:'<p>Turn '+t.turn+' · '+esc(t.detail)+'</p>'});
      }
      for (const m of s.missed||[]) entries.push({turn:m.turn,html:'<p><b>Turn '+m.turn+
        ' · Opportunity</b><br>'+esc(dname(m.who))+' could have spent 1 health to '+esc(m.reason)+'.</p>'});
    }
    return entries.sort((a,b)=>a.turn-b.turn).map(e=>e.html).join('');
  }
  function serviceBook(s) {
    return s.party.map((p,i)=>{
      const d=C.defenderDef(p.id), o=C.oath(s,i), v=s.service?.[i];
      const details=v ? [[v.finishes,'quest finished','quests finished'],[v.healing,'health restored'],
        [v.powers,'power','powers'],[v.sorties,'sortie won','sorties won'],[v.sacrifice,'health spent'],
        [(s.deeds||[]).filter(t=>t.actor===i && t.kind==='steward').length,'card shared','cards shared']] : [];
      const line=details.filter(([n])=>n).map(([n,one,many])=>n+' '+(n===1?one:many||one)).join(' · ');
      const lead=!!s.stats?.progress?.[i] && s.stats.progress[i]===Math.max(...s.stats.progress);
      const distinction=lead?'Most progress':v?.finishes>=2?'Quest champion':v?.healing?'Field healer':v?.sorties?'Defender of the walls':'';
      return `<article class="service"><img src="assets/${d.img}.webp" alt=""><div>
        <b>${esc(dname(i))} · ${s.stats?.progress[i]||0} progress</b>${distinction?`<div class="commendation">${distinction}</div>`:""}${line?`<div>${esc(line)}</div>`:""}
        ${o ? inquest.oathLine(s,i) : ''}</div></article>`;
    }).join('');
  }
  function renderWatch(s,c) {
    const risk=s.quests.filter(q=>q?.timer===1);
    const interval=C.siegeInterval(s), next=interval && interval-s.turn%interval;
    const wave=next?'Reinforcements '+(next===1?'next turn':'in '+next+' turns'):'No reinforcements scheduled';
    const last=s.rounds?.at(-1);
    const label=stakes(c);
    $('stage').classList.toggle('vigil',!!label);
    $('stage').classList.toggle('peril',label==='Last stand');
    const watch=$('watch');
    watch.classList.toggle('urgent',!!label || !!risk.length || next===1);
    watch.innerHTML='<b>'+(label || 'Watch report')+'</b><small>'+(risk.length? risk.length+' due this round':wave)+'</small>';
    const due=risk.map(q=>C.questDef(q.id).name);
    const news=c.white>=6 && !c.revealed && !risk.length?'A hidden Traitor can turn the seventh sword black.':risk.length?'Due this round · '+due.join(', '):last?roundLine(last):'No quests due this round';
    watch.title=wave+' · '+news;
    $('forecast').innerHTML='<b>'+esc(wave)+'</b><span>'+esc(news)+'</span>';
    watch.onclick=()=>{
      const peek=C.nextShadowPeek(s);
      const future=s.dispel?'Next Shadow blocked':peek?'Foresight · '+(C.SHADOW_NAME[peek]||'Deck reshuffles'):'Next Shadow unknown';
      const rows=risk.map((q,i)=>'<p><b>'+esc(due[i])+'</b> · '+(q.needed-q.progress)+' progress needed</p>').join('');
      openModal('<h2 id="modalTitle">Watch report</h2><p>'+esc(wave)+' · '+esc(future)+'</p>'+
        '<h3>Due this round</h3>'+(rows||'<p>No quests due this round.</p>')+
        (last?'<h3>Rounds fought</h3>'+historyBook(s):'')+
        '<div class="modal-actions"><button type="button">Back to board</button></div>');
      $('modalCard').querySelector('.modal-actions button').onclick=closeModal;
    };
  }


  function showEnd() {
    const s = game, o = s.over;
    endTour();
    recordResult(s);
    recordDaily(s);
    if (!s.endNotes) {                                   // once per game, even if the end screen is shown again
      const camp = recordCampaign(s);
      s.endNotes = { camp, ach: checkAchievements(s) };
    }
    const pivotal=(s.trail||[]).findLast(t=>t.effect==='Betrayal') ||
      (s.trail||[]).findLast(t=>['warcry','sortie','complete','failed','gate','wave','siege1','siege2'].includes(t.type));
    const moment=pivotal?' <p class="turning"><b>Turn '+pivotal.turn+'</b> · '+esc(pivotal.detail)+'</p>':'';
    const notes = s.endNotes.camp + (s.endNotes.ach.length ? '<h3>Achievement unlocked</h3>' + achList(s.endNotes.ach) : '');
    const replay = '<h3>The siege, replayed</h3><div class="replay" id="replay"></div>';
    const stats = `<div class="kv"><span>Rounds</span><b>${s.round}</b><span>White swords</span><b>${C.count(s, 'white')}</b>` +
      `<span>Black swords</span><b>${C.count(s, 'black')}</b><span>Siege engines</span><b>${s.siege}</b>` +
      `<span>The Traitor was</span><b>${esc(dname(s.traitor))}${s.traitorRevealed ? ' (unmasked)' : ' (never found)'}</b>` +
      `<span>Seed</span><b>${s.seed}</b></div>` + highlights(s) + statsLine();
    const dailyNote = s.daily ? `<p class="record">Daily challenge ${esc(s.daily)}: streak <b>${dailyStreak(readDaily())}</b> day${dailyStreak(readDaily()) === 1 ? '' : 's'}.</p>` : '';
    const hero = `<div class="end-hero ${o.win ? 'win' : 'lose'}"><img src="${o.win ? SCENE_ART.victory : SCENE_ART.defeat}" alt="">` +
      `<h2 id="modalTitle">${o.win ? 'Victory' : 'Defeat'}</h2><span>${o.win ? 'The Citadel holds' : 'The Citadel falls'}</span></div>`;
    const td = s.traitor != null && s.party[s.traitor] ? C.defenderDef(s.party[s.traitor].id) : null;
    const reveal = td ? `<div class="traitor-reveal${s.traitorRevealed ? ' unmasked' : ''}"><img class="tr-shadow" src="${SCENE_ART.traitor}" alt="">` +
      `<img class="tr-face" src="assets/${td.img}.webp" alt="Portrait of ${esc(td.name)}">` +
      `<div><small>The Traitor was</small><b>${esc(dname(s.traitor))}</b><span>${s.traitorRevealed ? 'Unmasked by the defenders' : 'Never found'}</span></div></div>` : '';
    $('modal').dataset.lock = '1';
    openModal(`${hero}<p>${esc(o.reason)}</p><div class="folios">${['Outcome','Defenders','Betrayal','Timeline'].map((label,i)=>`<button type="button" aria-pressed="${!i}">${label}</button>`).join('')}</div>
      <section class="folio">${moment}${reveal}${stats}${dailyNote}${notes}</section>
      <section class="folio" hidden>${serviceBook(s)}</section>
      <section class="folio" hidden>${inquest.reveal(s)}</section>
      <section class="folio" hidden>${replay}${historyBook(s)}</section>` +
      '<div class="modal-actions"><button type="button" class="ghost" data-a="replay">Replay</button>' + (online ? '' : `<button type="button" class="ghost" data-a="share">${s.daily ? 'Copy result' : 'Copy challenge link'}</button>`) +
      '<button type="button" class="ghost" data-a="view">View board</button><button type="button" class="primary" data-a="again">' +
      (online ? 'Leave game' : 'Play again') + '</button></div>');
    const box = $('modalCard');
    box.querySelector('[data-a="view"]').onclick = () => { delete $('modal').dataset.lock; closeModal(); };
    box.querySelector('[data-a="again"]').onclick = () => { delete $('modal').dataset.lock; leaveOnline(); ui.preview = false; openSetup(); };
    const tabs = box.querySelectorAll('.folios button');
    function select(i) {
      tabs.forEach((t,j)=>t.setAttribute('aria-pressed', String(i===j)));
      box.querySelectorAll('.folio').forEach((p,j)=>p.hidden=i!==j);
      box.scrollTop=0;
    }
    tabs.forEach((t,i)=>t.onclick=()=>select(i));
    box.querySelector('[data-a="replay"]').onclick = () => { select(3); playReplay(s); };
    playReplay(s);
    const share = box.querySelector('[data-a="share"]');
    if (share) share.onclick = e => {
      const text = s.daily ? dailyResultText(s) : shareUrl(s), b = e.currentTarget;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
        () => { b.textContent = s.daily ? 'Result copied' : 'Link copied'; }, () => { b.textContent = 'Copy failed'; window.prompt('Copy this:', text); });
    };
  }

  function openSetup() {
    const saved = ui.preview ? ui.existingSave : loadSave();
    const hosted = NetOK && !online ? loadHosted() : null;
    const sz = ui.setup.size, df = ui.setup.difficulty;
    const sizes = [3, 4, 5, 6, 7].map(n => `<button type="button" data-size="${n}" class="${n === sz ? 'sel' : ''}">${n}</button>`).join('');
    const diffs = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([k, l]) => `<button type="button" data-diff="${k}" class="${k === df ? 'sel' : ''}">${l}</button>`).join('');
    $('modal').dataset.lock = '1';
    openModal(`<div class="setup-hero"><img src="${SCENE_ART.muster}" alt=""><h2 id="modalTitle">Shadows of the Citadel</h2></div>` +
      '<p class="prologue">One defender serves the enemy. Complete quests to seat <b>7 white swords</b>. ' +
      'Six black swords or twelve siege engines and the Citadel falls.</p>' +
      '<div class="setup-body"><div><div class="setup-choices"><div><h3>Defenders</h3><div class="choice-row" id="sizeRow">' + sizes + '</div></div>' +
      '<div><h3>Difficulty</h3><div class="choice-row" id="diffRow">' + diffs + '</div></div></div>' +
      '<h3>Your defenders <small style="text-transform:none;letter-spacing:0;color:var(--muted)" id="pickNote"></small></h3>' +
      '<div class="pick-row" id="pickRow"></div>' +
      '<h3>Seed <small style="text-transform:none;letter-spacing:0;color:var(--muted)">(optional: same seed = same game)</small></h3>' +
      '<input id="seedInput" class="seed-input" inputmode="numeric" maxlength="10" placeholder="random" aria-label="Game seed">' +
      '</div><div class="setup-modes">' + dailyRow() + campaignRow() + statsLine() + '</div></div>' +
      '<div class="modal-actions">' +
      '<button type="button" class="ghost" data-a="rules">How to play</button>' +
      '<button type="button" class="ghost" data-a="practice" title="A short easy game with a coach that tells you what to do">Practice (guided)</button>' +
      '<button type="button" class="ghost" data-a="online" title="Play with friends over the internet">Play online</button>' +
      (hosted ? `<button type="button" data-a="resumeHost" title="Carry on the online game you were hosting (round ${hosted.game.round}); friends rejoin with a new invite">Resume hosted game</button>` : '') +
      (saved ? '<button type="button" data-a="cont">Continue game</button>' : '') +
      '<button type="button" class="primary" data-a="start">Begin</button></div>');
    const card = $('modalCard');
    const rh = card.querySelector('[data-a="resumeHost"]');
    if (rh) rh.onclick = resumeHosted;
    // choose defenders: select a portrait to read their sheet and take them into (or leave them out of) the company
    ui.setup.picks = (ui.setup.picks || []).slice(0, ui.setup.size);
    const seedBox = card.querySelector('#seedInput');
    seedBox.value = ui.setup.seed || '';
    seedBox.oninput = () => { ui.setup.seed = seedBox.value; };
    const renderPicks = () => {
      const picks = ui.setup.picks, n = ui.setup.size;
      card.querySelector('#pickNote').textContent = picks.length
        ? `(${picks.length} of ${n} chosen${picks.length < n ? '; the rest are dealt at random' : ''})`
        : `(optional: select a portrait to read their sheet and choose up to ${n}; otherwise all are dealt at random)`;
      card.querySelector('#pickRow').innerHTML = C.DEFENDERS.map(d => {
        const k = picks.indexOf(d.id);
        return `<button type="button" class="pick-def${k >= 0 ? ' sel' : ''}" data-def="${d.id}" aria-pressed="${k >= 0}" title="${esc(d.name)}: ${esc(d.role)}. Select to read their sheet.">` +
          `<img src="assets/${d.img}.webp" alt=""><span>${esc(d.name)}</span>${k >= 0 ? `<i>${k + 1}</i>` : ''}</button>`;
      }).join('');
      card.querySelectorAll('.pick-def').forEach(b => b.onclick = () => {
        const id = b.dataset.def, taken = ui.setup.picks.includes(id), full = ui.setup.picks.length >= ui.setup.size;
        const back = () => { openSetup(); };
        const acts = [taken ? ['Leave out', 'ghost', () => { ui.setup.picks = ui.setup.picks.filter(x => x !== id); back(); }]
          : [full ? `Company full (${ui.setup.size})` : 'Take into the company', 'primary', () => { if (!full) ui.setup.picks.push(id); back(); }],
          ['Back', taken ? 'primary' : '', back]];
        openPoster(id, null, acts);
        if (!taken && full) $('modalCard').querySelector('[data-k="0"]').disabled = true;
      });
    };
    renderPicks();
    card.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { ui.setup.size = +b.dataset.size; ui.setup.picks = ui.setup.picks.slice(0, ui.setup.size); renderPicks(); card.querySelectorAll('[data-size]').forEach(x => x.classList.toggle('sel', x === b)); });
    card.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { ui.setup.difficulty = b.dataset.diff; card.querySelectorAll('[data-diff]').forEach(x => x.classList.toggle('sel', x === b)); });
    card.querySelector('[data-a="rules"]').onclick = () => { delete $('modal').dataset.lock; openRules(openSetup); };
    card.querySelector('[data-a="online"]').onclick = () => { delete $('modal').dataset.lock; openOnlineMenu(); };
    card.querySelector('[data-a="daily"]').onclick = startDaily;
    card.querySelector('[data-a="practice"]').onclick = startPractice;
    card.querySelector('[data-a="camp"]').onclick = startCampaign;
    const cont = card.querySelector('[data-a="cont"]');
    if (cont) cont.onclick = () => { delete $('modal').dataset.lock; closeModal(); leaveOnline(); ui.preview = false; startFrom(saved); };
    card.querySelector('[data-a="start"]').onclick = () => {
      delete $('modal').dataset.lock; closeModal();
      leaveOnline();
      ui.preview = false;
      const raw = card.querySelector('#seedInput').value.trim();
      const opts = { partySize: ui.setup.size, difficulty: ui.setup.difficulty, picks: (ui.setup.picks || []).slice() };
      if (/^\d+$/.test(raw)) opts.seed = Number(raw);
      const g = C.createGame(opts);
      if (opts.picks.length) g.picks = opts.picks;           // so a challenge link deals the same company
      startFrom(g);
      showMuster(maybeStartTour);
    };
  }

  const { openRules } = window.CitadelRules({ $, openModal, closeModal, startTour });
  guide = window.CitadelGuide({ $, C, esc, state: () => game, ui, activeQuest });
  function openSettings() {
    const pct = Math.round(SET.volume * 100);
    openModal('<h2 id="modalTitle">Settings</h2>' +
      '<h3>Sound</h3>' +
      '<label class="check"><input type="checkbox" id="setSfx"> Sound effects</label>' +
      '<label class="check"><input type="checkbox" id="setAmb"> Ambient wind and rain</label>' +
      '<div class="set-row"><label for="setVol">Volume</label><input type="range" id="setVol" min="0" max="100" step="5"><output id="setVolOut"></output></div>' +
      '<h3>Motion</h3>' +
      '<div class="set-row"><label for="setMotion">Animation</label><select id="setMotion" class="seed-input"><option value="system">Follow my device</option><option value="reduce">Reduce motion</option><option value="full">Full motion</option></select></div>' +
      '<label class="check"><input type="checkbox" id="setAuto"> Open the mission view automatically (expedition view)</label>' +
      '<h3>Board</h3>' +
      '<div class="set-row"><label for="setDetail">Table detail</label><select id="setDetail" class="seed-input"><option value="auto">Balanced 3D</option><option value="fine">Fine 3D · live reflections</option><option value="classic">Classic · lightest</option></select></div>' +
      '<div class="set-row"><label for="setBoard">Board size</label><select id="setBoard" class="seed-input"><option value="fit">Fit the screen (no scrolling)</option><option value="large">Large (as wide as possible)</option></select></div>' +
      '<h3>Text</h3>' +
      '<label class="check"><input type="checkbox" id="setCb"> Colour-blind friendly colours</label>' +
      '<div class="set-row"><label for="setText">Side panel text</label><select id="setText" class="seed-input"><option value="normal">Normal</option><option value="large">Large</option></select></div>' +
      '<div class="modal-actions"><button type="button" class="ghost" data-a="ach">Achievements</button><button type="button" class="ghost" data-a="tour">Guided tour</button><button type="button" class="ghost" data-a="reset">Reset to defaults</button><button type="button" class="primary" data-a="done">Done</button></div>');
    const box = $('modalCard');
    const q = s => box.querySelector(s);
    const sync = () => {
      q('#setSfx').checked = !Snd.isMuted(); q('#setAmb').checked = SET.ambience;
      q('#setVol').value = Math.round(SET.volume * 100); q('#setVolOut').textContent = Math.round(SET.volume * 100) + '%';
      q('#setMotion').value = SET.motion; q('#setAuto').checked = SET.autoView; q('#setText').value = SET.text;
      q('#setCb').checked = !!SET.cb;
      q('#setDetail').value=SET.detail;
      q('#setBoard').value = SET.board === 'large' ? 'large' : 'fit';
    };
    sync();
    const change = () => { saveSettings(); applySettings(); };
    q('#setSfx').onchange = e => { Snd.setMuted(!e.target.checked); syncSoundButton(); };
    q('#setAmb').onchange = e => { SET.ambience = e.target.checked; change(); };
    q('#setVol').oninput = e => { SET.volume = e.target.value / 100; q('#setVolOut').textContent = e.target.value + '%'; change(); };
    q('#setVol').onchange = () => Snd.play('white');          // a sample so you can hear the level
    q('#setMotion').onchange = e => { SET.motion = e.target.value; change(); };
    q('#setAuto').onchange = e => { SET.autoView = e.target.checked; change(); };
    q('#setText').onchange = e => { SET.text = e.target.value; change(); };
    q('#setCb').onchange = e => { SET.cb = e.target.checked; change(); };
    q('#setDetail').onchange=e=>{ SET.detail=e.target.value; change(); };
    q('#setBoard').onchange = e => { SET.board = e.target.value; change(); };
    q('[data-a="reset"]').onclick = () => { Object.assign(SET, SET_DEFAULTS); Snd.setMuted(false); syncSoundButton(); change(); sync(); };
    q('[data-a="done"]').onclick = closeModal;
    q('[data-a="tour"]').onclick = () => { closeModal(); if (window.__startTour) window.__startTour(); };
    q('[data-a="ach"]').onclick = () => openAchievements(openSettings);
  }
  // ---------- guided tour: a short spotlight walkthrough for new players ----------
  const TOUR_KEY = 'citadel-tour-done';
  const TOUR_STEPS = [
    { target: () => $('stage'), title: 'The siege', text: 'Shadows are closing on the Citadel. Seat <b>7 white swords</b> on the wheel (bottom left) by finishing missions. Six black swords, or twelve siege engines along the top, and the Citadel falls.' },
    { target: () => $('missions'), title: 'Missions', text: 'Each card is a mission. It has a <b>favoured suit</b> (the icon at top left: a card of that suit counts double), a progress bar and an hourglass: the rounds left before it fails.' },
    { target: () => $('hand').closest('.panel'), title: 'Your hand', text: 'Four suits: Blade, Shield, Scroll and Boot. Click up to three cards to select them, then play them on the mission you are standing at.' },
    { target: () => $('actions').closest('.panel'), title: 'Your turn', text: 'Each defender gets <b>two actions</b>: move to a mission, play cards, gather supplies, rest, give a card or accuse. When you are done, press <b>End turn</b>. <b>Hint</b> suggests a sensible move.' },
    { target: () => $('shadowDeck'), title: 'The Shadow', text: 'Every turn starts with a Shadow card: siege engines, arrows, a whisper that steals a card, or treachery. You cannot stop it, only keep ahead of it.' },
    { target: () => $('rumors').closest('.panel'), title: 'The Traitor', text: 'One defender secretly serves the enemy. Their sabotage springs at the start of a turn, so the timing proves nothing, but witnesses always name a few suspects. <b>The Traitor is always among them</b>, so compare the lists, then press <b>Accuse</b>.' },
    { target: null, title: 'Good luck', text: 'Open <b>Rules</b> any time for the full summary, and <b>Settings</b> for sound, motion and text size. You can replay this tour from either place.' }
  ];
  const tour = { i: 0, el: null, on: false };

  function tourPlace() {
    if (!tour.on) return;
    const step = TOUR_STEPS[tour.i], card = tour.el.querySelector('.tour-card'), spot = tour.el.querySelector('.tour-spot');
    const t = step.target ? step.target() : null;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (t && t.getBoundingClientRect().width > 0) {
      const r = t.getBoundingClientRect(), pad = 6;
      spot.style.display = 'block';
      Object.assign(spot.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
      const cw = Math.min(340, document.documentElement.clientWidth - 24);
      card.style.width = cw + 'px';
      const ch = card.offsetHeight || 180;
      let x, y;
      if (r.bottom + ch + 16 < vh) { y = r.bottom + 14; x = r.left; }                       // below
      else if (r.top - ch - 16 > 0) { y = r.top - ch - 14; x = r.left; }                       // above
      else if (r.left - cw - 16 > 0) { y = Math.max(12, r.top); x = r.left - cw - 14; }      // left
      else if (r.right + cw + 16 < vw) { y = Math.max(12, r.top); x = r.right + 14; }
      else { y = Math.max(12, vh - ch - 16); x = 12; }
      card.style.left = Math.max(12, Math.min(x, vw - cw - 12)) + 'px';
      card.style.top = Math.max(12, Math.min(y, vh - ch - 12)) + 'px';
    } else {
      spot.style.display = 'none';
      const cw = Math.min(380, vw - 24);
      card.style.width = cw + 'px';
      card.style.left = ((vw - cw) / 2) + 'px';
      card.style.top = Math.max(12, (vh - (card.offsetHeight || 200)) / 2) + 'px';
    }
  }

  function tourShow() {
    const step = TOUR_STEPS[tour.i], last = tour.i === TOUR_STEPS.length - 1;
    const t = step.target ? step.target() : null;
    if (t && t.scrollIntoView) t.scrollIntoView({ block: 'center', behavior: 'auto' });
    tour.el.querySelector('.tour-card').innerHTML =
      `<small>${tour.i + 1} of ${TOUR_STEPS.length}</small><h3>${esc(step.title)}</h3><p>${step.text}</p>` +
      '<div class="tour-actions">' + (last ? '' : '<button type="button" class="ghost" data-t="skip">Skip tour</button>') +
      (tour.i > 0 ? '<button type="button" class="ghost" data-t="back">Back</button>' : '') +
      `<button type="button" class="primary" data-t="next">${last ? 'Start playing' : 'Next'}</button></div>`;
    const c = tour.el.querySelector('.tour-card');
    c.querySelector('[data-t="next"]').onclick = () => { if (last) endTour(); else { tour.i++; tourShow(); } };
    const b = c.querySelector('[data-t="back"]'); if (b) b.onclick = () => { tour.i--; tourShow(); };
    const s = c.querySelector('[data-t="skip"]'); if (s) s.onclick = endTour;
    tourPlace();
    c.querySelector('[data-t="next"]').focus({ preventScroll: true });
  }

  function startTour() {
    if (tour.on) return;
    closeExpedition(true);
    if (!$('modal').hidden) closeModal();
    tour.on = true; tour.i = 0;
    tour.el = el('div', 'tour', '<div class="tour-spot"></div><div class="tour-card" role="dialog" aria-modal="true" aria-label="Guided tour"></div>');
    document.body.appendChild(tour.el);
    tourShow();
  }
  function endTour() {
    if (!tour.on) return;
    tour.on = false;
    tour.el.remove(); tour.el = null;
    try { localStorage.setItem(TOUR_KEY, '1'); } catch (e) { /* ignore */ }
  }
  window.addEventListener('resize', tourPlace);
  document.addEventListener('keydown', e => { if (tour.on && e.key === 'Escape') { e.stopPropagation(); endTour(); } }, true);
  window.__startTour = startTour;

  // Offered automatically once, on the first game started from the setup dialog.
  function maybeStartTour() {
    if (ui.fast || online) return;
    let done = false; try { done = localStorage.getItem(TOUR_KEY) === '1'; } catch (e) { /* ignore */ }
    if (!done) setTimeout(() => { if (!tour.on && !ui.coach && $('modal').hidden) startTour(); }, 700);
  }
  // ---------- weather ----------
  const weather = { kind: 'clear', drops: [], raf: 0 };

  function setWeather(phase, level) {
    const s = game;
    const kind = ['clear','rain','storm'][level];
    $('weatherLabel').textContent = phase === 'dawn' ? 'Dawn' : phase === 'fallen' ? 'Fallen' : kind === 'storm' ? 'Storm' : kind === 'rain' ? 'Rain' : 'Clear';
    $('dim').style.opacity = ({ watch: '0', assault: '.06', breach: '.1', dawn: '0', fallen: '.17' })[phase];
    if (window.CitadelAmbience) window.CitadelAmbience.update({ phase, siege: s.siege, black: C.count(s, 'black'), storm: kind === 'storm' ? 2 : kind === 'rain' ? 1 : 0 });
    if (kind === weather.kind) return;
    weather.kind = kind;
    startRain();
  }

  function startRain() {
    cancelAnimationFrame(weather.raf);
    const cv = $('weatherCanvas'), ctx = cv.getContext('2d');
    const w = cv.width = cv.clientWidth, h = cv.height = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);
    if (weather.kind === 'clear' || reduced) return;
    const n = weather.kind === 'storm' ? 140 : 60;
    weather.drops = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, v: 6 + Math.random() * 6, l: 8 + Math.random() * 10 }));
    (function frame() {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(190,210,235,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      weather.drops.forEach(d => {
        d.y += d.v; d.x -= d.v * 0.25;
        if (d.y > h) { d.y = -10; d.x = Math.random() * (w + 40); }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.25, d.y - d.l);
      });
      ctx.stroke();
      weather.raf = requestAnimationFrame(frame);
    })();
  }
  window.addEventListener('resize', () => { if (weather.kind !== 'clear') startRain(); });

  // ---------- online play ----------
  const NetOK = !!(window.CitadelNet && window.CitadelNet.supported() && window.CitadelOnline);

  function updateNetChip() {
    const chip = $('netChip');
    const inviteBtn = $('btnInvite');
    if (inviteBtn) inviteBtn.hidden = !(online && online.role === 'host' && game && !game.over);
    if (!online) { chip.hidden = true; return; }
    chip.hidden = false;
    const role = game ? (isTraitorMe() && !game.traitorRevealed ? ' <span class="role-chip traitor">Traitor</span>' : isTraitorMe() ? ' <span class="role-chip">Unmasked</span>' : ' <span class="role-chip loyal">Loyal</span>') : '';
    chip.innerHTML = `Online <strong>${online.role === 'host' ? 'host' : 'guest'}</strong>${role}`;
    chip.title = `You are defender ${online.seat + 1}: ${online.names[online.seat] || ''}`;
  }

  function leaveOnline() {
    if (online && online.session) { try { online.session.close(); } catch (e) { /* ignore */ } }
    online = null;
    ui.lobbySession = null;
    updateNetChip();
  }

  function copyText(text, btn) {
    const done = ok => { if (btn) btn.textContent = ok ? 'Copied' : 'Select the text and copy it'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
    else done(false);
  }

  function openOnlineMenu() {
    $('modal').dataset.lock = '1';
    openModal('<h2 id="modalTitle">Play online</h2>' +
      '<p>Up to 7 people, no account and no server. You swap two short codes with each friend (any chat app works), ' +
      'then the game runs directly between your browsers. Empty seats are played by bots.</p>' +
      (NetOK ? '' : '<p class="msg">This browser does not support WebRTC, so online play is unavailable.</p>') +
      '<div class="modal-actions"><button type="button" class="ghost" data-a="back">Back</button>' +
      '<button type="button" data-a="join"' + (NetOK ? '' : ' disabled') + '>Join a friend\'s game</button>' +
      '<button type="button" class="primary" data-a="host"' + (NetOK ? '' : ' disabled') + '>Host a game</button></div>');
    const box = $('modalCard');
    box.querySelector('[data-a="back"]').onclick = openSetup;
    box.querySelector('[data-a="host"]').onclick = openHostLobby;
    box.querySelector('[data-a="join"]').onclick = openJoin;
  }

  function seatRows(seats) {
    return seats.map((s, i) => {
      const d = s.pick && C.defenderDef(s.pick);
      return `<li class="seat-row ${s.kind}"><span>${i + 1}.</span><b>${esc(s.name)}</b>` +
        (d ? `<small class="seat-pick"><img src="assets/${d.img}.webp" alt="">${esc(d.name)}</small>` : '') +
        `<em>${s.kind === 'host' ? 'host' : s.kind === 'human' ? 'friend' : 'bot'}</em></li>`;
    }).join('');
  }
  // A "which defender do you want to play" chooser for the online forms; the sheet opens on demand.
  function defenderSelect(id, current) {
    return `<div class="set-row"><label for="${id}">Defender</label><select id="${id}" class="seed-input"><option value="">Deal me one at random</option>` +
      C.DEFENDERS.map(d => `<option value="${d.id}"${d.id === current ? ' selected' : ''}>${esc(d.name)}: ${esc(d.role)}</option>`).join('') +
      '</select></div><p class="hint-line">If two players ask for the same defender, the earlier seat gets them and the other is dealt one at random.</p>';
  }

  function openHostLobby() {
    const O = window.CitadelOnline;
    const nameSaved = (() => { try { return localStorage.getItem('citadel-name') || ''; } catch (e) { return ''; } })();
    $('modal').dataset.lock = '1';
    openModal('<h2 id="modalTitle">Host a game</h2>' +
      '<h3>Your name</h3><input id="hostName" class="seed-input" maxlength="16" placeholder="Host" value="' + esc(nameSaved) + '">' +
      defenderSelect('hostPick', ui.setup.myPick) +
      '<label class="check"><input type="checkbox" id="lanOnly"> Same network only (does not contact a STUN server)</label>' +
      '<div class="modal-actions"><button type="button" class="ghost" data-a="back">Back</button>' +
      '<button type="button" class="primary" data-a="create">Create lobby</button></div>');
    const box = $('modalCard');
    box.querySelector('[data-a="back"]').onclick = openOnlineMenu;
    box.querySelector('[data-a="create"]').onclick = () => {
      const name = box.querySelector('#hostName').value.trim();
      try { localStorage.setItem('citadel-name', name); } catch (e) { /* ignore */ }
      const delayM = /botdelay=(\d+)/.exec(location.hash);   // test hook: #botdelay=20
      const seedM = /hostseed=(\d+)/.exec(location.hash);    // test hook: #hostseed=7 makes the lobby game reproducible
      ui.setup.myPick = box.querySelector('#hostPick').value || null;
      const host = new O.Host({ size: ui.setup.size, difficulty: ui.setup.difficulty, name, lanOnly: box.querySelector('#lanOnly').checked, pick: ui.setup.myPick,
        botDelay: delayM ? +delayM[1] : undefined, seed: seedM ? +seedM[1] : undefined });
      ui.lobbySession = host;
      wireHost(host);
      renderHostLobby();
    };
  }

  // ---------- hosted games survive a closed tab: the host's browser keeps the running game ----------
  const HOST_KEY = 'citadel-host-v1';
  function saveHosted(host) {
    try {
      const snap = host.snapshot();
      if (snap && !snap.game.over) localStorage.setItem(HOST_KEY, JSON.stringify(snap));
      else localStorage.removeItem(HOST_KEY);
    } catch (e) { /* storage may be blocked */ }
  }
  function loadHosted() {
    try {
      const h = JSON.parse(localStorage.getItem(HOST_KEY));
      return h && h.v === 1 && h.game && h.game.version === 1 && !h.game.over ? h : null;
    } catch (e) { return null; }
  }
  function wireHost(host) {
    host.on('lobby', renderHostLobby);
    host.on('state', () => { saveHosted(host); if (online && online.session === host) render(); });
    host.on('left', (seat, nm) => { toast(`${nm || 'A friend'} left; a bot takes over. Use Invite / rejoin to bring them back.`, 'lose'); });
    host.on('rejoined', (seat, nm) => { toast(`${nm || 'A friend'} joined as ${C.defenderDef(game.party[seat].id).name}.`, 'win'); });
  }
  function resumeHosted() {
    const saved = loadHosted();
    if (!saved || !NetOK) return;
    delete $('modal').dataset.lock; closeModal();
    leaveOnline(); ui.preview = false;
    const name = (() => { try { return localStorage.getItem('citadel-name') || ''; } catch (e) { return ''; } })();
    const host = new window.CitadelOnline.Host({ size: saved.size, difficulty: saved.difficulty, name, lanOnly: !!saved.lanOnly });
    wireHost(host);
    host.resume(saved.game, saved.seats);
    beginOnline(host, host.seat, host.names(), host.game);
    toast('Hosted game resumed. Bots hold the other seats; use Invite / rejoin to bring your friends back.', 'win');
  }

  function renderHostLobby() {
    const host = ui.lobbySession;
    if (!host || host.game) return;
    const open = host.openSeat() >= 0;
    const box = $('modalCard');
    // Keep any invite already shown in the DOM; only rebuild when the structure is missing.
    if (!box.querySelector('#lobbyRoot')) {
      box.innerHTML = '<h2 id="modalTitle">Lobby</h2><div id="lobbyRoot">' +
        '<p>' + host.size + ' defenders, <b>' + esc(host.difficulty) + '</b>. Invite friends, then start. Unfilled seats become bots.</p>' +
        '<ul class="seat-list" id="seatList"></ul>' +
        '<div id="invitePane"></div>' +
        '<div class="modal-actions"><button type="button" class="ghost" data-a="cancel">Cancel</button>' +
        '<button type="button" data-a="invite">Invite a friend</button>' +
        '<button type="button" class="primary" data-a="start">Start game</button></div></div>';
      box.querySelector('[data-a="cancel"]').onclick = () => { host.close(); ui.lobbySession = null; openOnlineMenu(); };
      box.querySelector('[data-a="invite"]').onclick = () => inviteFriend(host);
      box.querySelector('[data-a="start"]').onclick = () => startOnlineHost(host);
    }
    box.querySelector('#seatList').innerHTML = seatRows(host.lobby());
    const inv = box.querySelector('[data-a="invite"]');
    inv.disabled = !open || !!ui.inviting;
  }

  async function inviteFriend(host) {
    const box = $('modalCard'), pane = box.querySelector('#invitePane');
    ui.inviting = true; renderHostLobby();
    pane.innerHTML = '<p class="msg ok">Preparing invite...</p>';
    try {
      const { seat, code } = await host.invite();
      pane.innerHTML = '<h3>1. Send this invite code to your friend</h3>' +
        '<textarea class="code" readonly rows="3" id="inviteCode">' + esc(code) + '</textarea>' +
        '<div class="row"><button type="button" data-a="copy">Copy invite</button></div>' +
        '<h3>2. Paste the reply code they send back</h3>' +
        '<textarea class="code" rows="3" id="replyCode" placeholder="SOC1...."></textarea>' +
        '<div class="row"><button type="button" class="primary" data-a="connect">Connect</button>' +
        '<button type="button" class="ghost" data-a="drop">Cancel invite</button></div><p class="msg" id="inviteMsg"></p>';
      pane.querySelector('[data-a="copy"]').onclick = e => copyText(code, e.currentTarget);
      pane.querySelector('[data-a="drop"]').onclick = () => { host.cancelInvite(seat); pane.innerHTML = ''; ui.inviting = false; renderHostLobby(); };
      pane.querySelector('[data-a="connect"]').onclick = async e => {
        const msg = pane.querySelector('#inviteMsg'), reply = pane.querySelector('#replyCode').value;
        msg.className = 'msg ok'; msg.textContent = 'Connecting...';
        e.currentTarget.disabled = true;
        try {
          await host.accept(seat, reply);
          const t0 = Date.now();
          const wait = setInterval(() => {
            if (host.seats[seat].kind === 'human') { clearInterval(wait); pane.innerHTML = '<p class="msg ok">Connected! You can invite another friend or start.</p>'; ui.inviting = false; renderHostLobby(); }
            else if (Date.now() - t0 > 25000) { clearInterval(wait); msg.className = 'msg'; msg.textContent = 'Could not connect. Check both codes were copied in full, or try "Same network only" on a local network.'; e.currentTarget.disabled = false; }
          }, 300);
        } catch (err) { msg.className = 'msg'; msg.textContent = err.message; e.currentTarget.disabled = false; }
      };
    } catch (err) {
      pane.innerHTML = '<p class="msg">' + esc(err.message) + '</p>'; ui.inviting = false; renderHostLobby();
    }
  }

  // Mid-game: the host brings a friend back (or seats a new friend in place of a bot).
  function openRejoin(host) {
    if (!host || !host.game) return;
    const seats = host.botSeats();
    openModal('<h2 id="modalTitle">Invite a friend or bring someone back</h2>' +
      (seats.length ? '<p>Pick the seat they will take. A bot keeps playing it until they connect.</p><div class="pick" id="rjSeats">' +
        seats.map(x => `<button type="button" data-seat="${x.seat}"><div class="portrait"><img src="${portraitUrl(x.seat)}" alt=""></div>${esc(dname(x.seat))}<br><small>${x.dropped ? esc(x.name.replace(/ \(bot\)$/, '')) + ' left' : 'bot'}</small></button>`).join('') + '</div>'
        : '<p>Every seat already has a person.</p>') +
      '<div id="rjPane"></div><div class="modal-actions"><button type="button" data-a="close">Close</button></div>');
    const box = $('modalCard'), pane = box.querySelector('#rjPane');
    box.querySelector('[data-a="close"]').onclick = closeModal;
    box.querySelectorAll('#rjSeats button').forEach(b => b.onclick = async () => {
      const seat = +b.dataset.seat;
      box.querySelectorAll('#rjSeats button').forEach(x => { x.disabled = true; x.classList.toggle('sel', x === b); });
      pane.innerHTML = '<p class="msg ok">Preparing invite...</p>';
      try {
        const { code } = await host.invite({ seat });
        pane.innerHTML = '<h3>1. Send this invite code</h3><textarea class="code" readonly rows="3">' + esc(code) + '</textarea>' +
          '<div class="row"><button type="button" data-a="copy">Copy invite</button></div>' +
          '<h3>2. Paste the reply code they send back</h3><textarea class="code" rows="3" id="rjReply" placeholder="SOC1...."></textarea>' +
          '<div class="row"><button type="button" class="primary" data-a="connect">Connect</button><button type="button" class="ghost" data-a="drop">Cancel invite</button></div><p class="msg" id="rjMsg"></p>';
        pane.querySelector('[data-a="copy"]').onclick = e => copyText(code, e.currentTarget);
        pane.querySelector('[data-a="drop"]').onclick = () => { host.cancelInvite(seat); closeModal(); };
        pane.querySelector('[data-a="connect"]').onclick = async e => {
          const msg = pane.querySelector('#rjMsg'), btn = e.currentTarget;
          msg.className = 'msg ok'; msg.textContent = 'Connecting...'; btn.disabled = true;
          try {
            await host.accept(seat, pane.querySelector('#rjReply').value);
            const t0 = Date.now();
            const wait = setInterval(() => {
              if (host.seats[seat].kind === 'human') { clearInterval(wait); closeModal(); }
              else if (Date.now() - t0 > 25000) { clearInterval(wait); msg.className = 'msg'; msg.textContent = 'Could not connect. Check both codes were copied in full, then try again.'; btn.disabled = false; }
            }, 300);
          } catch (err) { msg.className = 'msg'; msg.textContent = err.message; btn.disabled = false; }
        };
      } catch (err) { pane.innerHTML = '<p class="msg">' + esc(err.message) + '</p>'; box.querySelectorAll('#rjSeats button').forEach(x => { x.disabled = false; }); }
    });
  }
  $('btnInvite').onclick = () => { if (online && online.role === 'host') openRejoin(online.session); };

  // ---------- less scrolling: tabs for the side panels, collapsible mission cards ----------
  function showTab(name) {
    document.querySelectorAll('.tabbar button').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('sel', on); b.setAttribute('aria-selected', String(on)); });
    document.querySelectorAll('.tabpane').forEach(p => { p.hidden = p.dataset.pane !== name; });
    if (name === 'rumors') { const d = $('rumorDot'); if (d) d.hidden = true; }
    if (name === 'log') { const l = $('log'); if (l) l.scrollTop = l.scrollHeight; }
  }
  document.querySelectorAll('.tabbar button').forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
  function startOnlineHost(host) {
    closeModal(); delete $('modal').dataset.lock;
    ui.preview = false;
    ui.inviting = false;
    const g = host.start();
    beginOnline(host, host.seat, host.names(), g);
  }

  function beginOnline(session, seat, names, g) {
    online = { role: session.role, seat, names, session };
    startFrom(g);
    showRole();
  }

  function showRole() {
    const traitor = isTraitorMe(), me = game.party[online.seat];
    const asked = ui.setup.myPick && ui.setup.myPick !== me.id ? `<p class="hint-line">${esc(C.defenderDef(ui.setup.myPick).name)} was already taken, so you were dealt a defender.</p>` : '';
    $('modal').dataset.lock = '1';
    // The role screen is your character sheet: who you play, what they can do, and (privately) which side you are on.
    openModal('<h2 id="modalTitle" class="sr-only">' + (traitor ? 'You are the Traitor' : 'You are a loyal defender') + '</h2>' + posterHtml(me.id, online.seat, { titleId: false, loyalty: traitor ? 'is-traitor' : 'is-loyal', traitorArt: traitor,
      banner: '<div class="role-banner ' + (traitor ? 'traitor' : 'loyal') + '"><small>Your secret role</small><b>' + (traitor ? 'You are the Traitor' : 'You are a loyal defender') + '</b></div>' }) +
      asked +
      (traitor ? '<p>Win by letting the Citadel fall. On your turn, press <b>Sabotage</b> to lay a plot against a mission or the gates. It is free, nobody sees it, and it springs at the start of a later turn, often someone else\'s. Witnesses will still name you and a few others, so pace yourself. If you are still hidden when the 7th white sword is seated, you break one. Do not reveal your role.</p>'
               : '<p>One defender is secretly a Traitor and could be another person. Watch the rumors after each sabotage, then accuse. Find them before the end: a Traitor still hidden at the 7th white sword breaks one.</p>') +
      '<div class="modal-actions"><button type="button" class="primary" data-a="go">Begin</button></div>');
    $('modalCard').classList.add('wide');
    $('modalCard').querySelector('[data-a="go"]').onclick = () => { delete $('modal').dataset.lock; closeModal(); };
  }

  function openJoin(rejoin) {
    const O = window.CitadelOnline;
    const nameSaved = (() => { try { return localStorage.getItem('citadel-name') || ''; } catch (e) { return ''; } })();
    $('modal').dataset.lock = '1';
    openModal('<h2 id="modalTitle">' + (rejoin ? 'Rejoin the game' : 'Join a game') + '</h2>' + (rejoin ? '<p>Ask the host to press <b>Invite / rejoin</b> and pick your seat, then paste the new invite code below.</p>' : '') +
      '<h3>Your name</h3><input id="joinName" class="seed-input" maxlength="16" placeholder="Player" value="' + esc(nameSaved) + '">' +
      (rejoin ? '' : defenderSelect('joinPick', ui.setup.myPick)) +
      '<label class="check"><input type="checkbox" id="joinLan"> Same network only (does not contact a STUN server)</label>' +
      '<h3>1. Paste the host\'s invite code</h3><textarea class="code" rows="3" id="invite" placeholder="SOC1...."></textarea>' +
      '<div class="row"><button type="button" class="primary" data-a="make">Create reply code</button></div>' +
      '<div id="replyPane"></div><p class="msg" id="joinMsg"></p>' +
      '<div class="modal-actions"><button type="button" class="ghost" data-a="back">Back</button></div>');
    const box = $('modalCard');
    let guest = null;
    box.querySelector('[data-a="back"]').onclick = () => { if (guest) guest.close(); openOnlineMenu(); };
    box.querySelector('[data-a="make"]').onclick = async e => {
      const msg = box.querySelector('#joinMsg'), btn = e.currentTarget;
      const name = box.querySelector('#joinName').value.trim();
      try { localStorage.setItem('citadel-name', name); } catch (err) { /* ignore */ }
      msg.className = 'msg ok'; msg.textContent = 'Working...';
      btn.disabled = true;
      if (guest) guest.close();
      const pk = box.querySelector('#joinPick');
      if (pk) ui.setup.myPick = pk.value || null;
      guest = new O.Guest({ name, lanOnly: box.querySelector('#joinLan').checked, pick: pk ? pk.value || null : null });
      guest.on('lobby', l => { msg.className = 'msg ok'; msg.innerHTML = 'Connected to the host. Waiting for the game to start...<ul class="seat-list">' + seatRows(l.seats) + '</ul>'; });
      guest.on('start', view => {
        delete $('modal').dataset.lock; closeModal();
        ui.preview = false;
        beginOnline(guest, guest.seat, guest.names, view);
      });
      guest.on('state', view => {
        if (!online || online.session !== guest) return;
        const pending = ui.awaitFlight;
        ui.awaitFlight = null;
        if (pending && !reduced && pending.ids.every(id => !view.party[pending.seat].hand.some(c=>c.id===id))) pending.flight();
        online.names = guest.names; game = view; render();
      });
      guest.on('result', m => { if (!m.ok) { flash(m.msg); Snd.play('deny'); } else if (m.msg) flash(m.msg, true); });
      guest.on('closed', () => { if (online && online.session === guest && !game.over) connectionLost('The connection to the host was lost.', true); });
      guest.on('hostleft', () => { if (online && online.session === guest && !game.over) connectionLost('The host ended the game.'); });
      try {
        const reply = await guest.join(box.querySelector('#invite').value);
        box.querySelector('#replyPane').innerHTML = '<h3>2. Send this reply code back to the host</h3>' +
          '<textarea class="code" readonly rows="3">' + esc(reply) + '</textarea><div class="row"><button type="button" data-a="copy">Copy reply</button></div>';
        box.querySelector('#replyPane [data-a="copy"]').onclick = ev => copyText(reply, ev.currentTarget);
        msg.className = 'msg ok'; msg.textContent = 'Waiting for the host to connect...';
      } catch (err) { msg.className = 'msg'; msg.textContent = err.message; btn.disabled = false; }
    };
  }

  function connectionLost(text, canRejoin) {
    $('modal').dataset.lock = '1';
    openModal('<h2 id="modalTitle">Disconnected</h2><p>' + esc(text) + (canRejoin ? ' A bot is playing your seat. Ask the host to press <b>Invite / rejoin</b>, then rejoin with the new code.' : '') + '</p><div class="modal-actions">' +
      (canRejoin ? '<button type="button" class="primary" data-a="rejoin">Rejoin</button>' : '') +
      '<button type="button" class="ghost" data-a="view">View board</button><button type="button" class="primary" data-a="menu">Main menu</button></div>');
    const rj = $('modalCard').querySelector('[data-a="rejoin"]');
    if (rj) rj.onclick = () => { delete $('modal').dataset.lock; leaveOnline(); ui.preview = false; openJoin(true); };
    $('modalCard').querySelector('[data-a="view"]').onclick = () => { delete $('modal').dataset.lock; closeModal(); };
    $('modalCard').querySelector('[data-a="menu"]').onclick = () => { delete $('modal').dataset.lock; leaveOnline(); ui.preview = false; openSetup(); };
    Snd.play('deny');
  }

  // ---------- painted card faces (assets/cards/<suit>.webp or .jpg, and shadow) ----------
  // Each is used only once its file is known to load, so a suit without a painting keeps the plain card design.
  // handArt[suit] and shadowArt.url hold the resolved image URL (versioned, WebP preferred, JPG accepted).
  const handArt = {};
  const handVariants = {};          // suit -> [url, url, ...] (holes are skipped)
  function cardFace(card) {
    const v = (handVariants[card.suit] || []).filter(Boolean);
    return v.length ? v[card.id % v.length] : handArt[card.suit];
  }
  const shadowArt = { url: '', byType: {} };
  const historyPath = window.CitadelPath({C,$,esc,openModal,closeModal,info:trailName,art:shadowArt,tone:TRAIL_TONE,state:()=>game});
  const regalia = window.CitadelRegalia({C,$,esc,openModal,closeModal});
  if (Missions && Missions.resolveImage) {
    ['blade', 'shield', 'scroll', 'boot'].forEach(suit => {
      Missions.resolveImage('assets/cards/' + suit).then(f => { if (f) { handArt[suit] = f.url; if (game) render(); } });
      // extra designs: assets/cards/<suit>-1 ... -4. Each card shows one of them (chosen by its id), so a hand looks varied.
      [1, 2, 3, 4].forEach(n => Missions.resolveImage(`assets/cards/${suit}-${n}`).then(f => {
        if (!f) return;
        (handVariants[suit] = handVariants[suit] || [])[n - 1] = f.url;
        if (game) render();
      }));
    });
    Missions.resolveImage('assets/cards/shadow').then(f => { if (f) shadowArt.url = f.url; });
    // a painting per Shadow card: assets/shadow/<type>.webp (or .jpg), frame painted in. A missing one falls back to the
    // generic Shadow card above, so paintings can be added one at a time.
    Object.keys(SHADOW_INFO).forEach(type => Missions.resolveImage('assets/shadow/' + type).then(f => {
      if (!f) return;
      shadowArt.byType[type] = f.url;
      if (game) renderTrail(game);
    }));
  }

  // ---------- boot ----------
  function startFrom(g) {
    clearTimeout(ui.endTimer); ui.endTimer=null;
    ui.awaitFlight = null; ui.trailLen = null;
    game = g;
    clearDispatch();
    ui.selectedSlot = null; ui.picked = []; ui.shownLog = 0; ui.prev = null; ui.endShown = false; ui.expKey = null; ui.undo = []; ui.coach = false; ui.rumorCount = null;
    closeExpedition(true);
    clearChronicle();
    $('log').innerHTML = '';
    weather.kind = null;
    flash('');
    render();
  }

  // sound toggle + audio unlock on the first interaction
  function syncSoundButton() {
    const b = $('btnSound');
    if (!Snd.supported()) { b.hidden = true; return; }
    b.textContent = Snd.isMuted() ? 'Sound: off' : 'Sound: on';
    b.setAttribute('aria-pressed', String(!Snd.isMuted()));
  }
  $('btnSound').onclick = () => { Snd.setMuted(!Snd.isMuted()); syncSoundButton(); Snd.play('click'); };
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => Snd.unlock(), { once: true, capture: true }));
  syncSoundButton();

  // keyboard shortcuts (only when no dialog is open and focus is not on a button/field)
  document.addEventListener('keydown', e => {
    if (!game || game.over || !mine() || !$('modal').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
    const k = e.key.toLowerCase();
    if (k === 'e') endTurn();
    else if (k === 'g') act(() => perform('drawAction'));
    else if (k === 'u') undo();
    else if (k === 'r') act(() => perform('rest'));
    else if (k === 'h') hint();
    else if (k === 'p' || k === 'enter') {
      const q = activeQuest();
      if (q && ui.picked.length) act(() => { const r = perform('contribute', ui.picked.slice()); ui.picked = []; return r; });
    } else if (/^[1-9]$/.test(k)) {
      const c = game.party[game.active].hand[Number(k) - 1];
      if (c) toggleCard(c.id);
    } else return;
    e.preventDefault();
  });

  $('btnNew').onclick = openSetup;
  $('btnRules').onclick = () => openRules();

  // Feedback: the button appears only once a form address is set here; until then it is hidden rather than a dead end.
  const FEEDBACK_URL = '';
  $('btnFeedback').hidden = !FEEDBACK_URL;
  $('btnFeedback').onclick = () => { if (FEEDBACK_URL) window.open(FEEDBACK_URL, '_blank', 'noopener'); };
  $('btnSettings').onclick = openSettings;

  if (Missions) Missions.installDefs();
  if (window.CitadelAmbience) window.CitadelAmbience.init($('stage'));
  applySettings();
  buildStatic();

  // The mission list lives in the board's centre column when the board is big enough to read it there,
  // and moves under the board on small screens.
  // When the list sits in its own column beside the board, that column's width would go to the board if the list
  // moved onto it, so count it in. Without this the board never grows past 700 px on a 1440 px screen, the list
  // never moves, and a third of the screen is left empty under a small board.
  function placeMissions() {
    const stage = $('stage'), wrap = document.querySelector('.missions-wrap');
    // Desktop always has a dedicated defender column. On small touch
    // screens use the separate horizontal rail when the plaques would be tiny.
    const big = window.matchMedia('(min-width:981px)').matches || stage.clientWidth>=720;
    const target = big ? $('boardMissions') : wrap;
    const list = $('missions');
    if (target && list.parentNode !== target) target.appendChild(list);
    document.body.classList.toggle('missions-on-board', big);
  }
  placeMissions();
  if (window.ResizeObserver) new ResizeObserver(placeMissions).observe($('stage')); else window.addEventListener('resize', placeMissions);
  buildWindows();
  ui.fast = /selftest/.test(location.hash);
  const seedMatch = /seed=(\d+)/.exec(location.hash);
  if (seedMatch) {
    // #seed=42&size=4&diff=hard starts that exact game immediately (challenge links, bug reports).
    const sizeM = /size=([3-7])/.exec(location.hash), diffM = /diff=(easy|normal|hard)/.exec(location.hash), picksM = /picks=([a-z,]+)/.exec(location.hash);
    const picks = picksM ? picksM[1].split(',').filter(id => C.DEFENDERS.some(d => d.id === id)) : [];
    const g0 = C.createGame({ seed: +seedMatch[1], partySize: sizeM ? +sizeM[1] : 5, difficulty: diffM ? diffM[1] : 'normal', picks });
    if (picks.length) g0.picks = picks;
    startFrom(g0);
  } else {
    // Show a backdrop game behind the setup dialog; keep any real autosave untouched.
    ui.existingSave = loadSave();
    ui.preview = true;
    startFrom(C.createGame({ partySize: 5, difficulty: 'normal' }));
    openSetup();
  }

  // test hook
  window.__citadel = { get game() { return game; }, render, startFrom, mw, openExpedition, closeExpedition, renderTrail, startTour, endTour, tour, startDaily, reportError, daily: { dayKey, dailySeed, readDaily, dailyStreak }, handArt, shadowArt, describeEvent, chronicle, clearChronicle, chron: ui.chron, settings: SET, handVariants, cardFace, undo, startPractice, startCampaign, readCampaign, readAch, checkAchievements, openAchievements };
  if (/selftest/.test(location.hash)) {
    const t = document.createElement('script');
    t.src = 'js/selftest.js';
    document.body.appendChild(t);
  }
})();
