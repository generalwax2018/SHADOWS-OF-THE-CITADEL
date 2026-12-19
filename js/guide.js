// Guided practice: a floating coach that walks a new player through real turns.
// It reads the game state on every render, points at the one thing to tap next,
// scrolls it into view (on a phone most of the game is below the board) and
// explains each new idea the first time it comes up.
window.CitadelGuide = function ({ $, C, esc, state, ui, activeQuest }) {
  let on = false, box = null, target = null, lastKey = '', raf = 0;
  let seen, queue, prev, firstAt;

  const suitName = su => C.SUIT_LABEL[su];
  const hand = () => { const s = state(); return s.party[s.active].hand; };
  const modalOpen = () => !$('modal').hidden;
  const actionBtn = test => Array.from($('actions').querySelectorAll('button')).find(b => test(b.textContent.trim()) && !b.disabled);
  const missionCard = slot => $('missions').querySelector('[data-slot="' + slot + '"]');
  const white = s => s.seats.filter(x => x === 'white').length;

  // The mission where this hand does the most good: matching cards count double, sooner deadlines first.
  function bestMission(s) {
    let best = null;
    s.quests.forEach((q, slot) => {
      if (!q) return;
      const su = C.questDef(q.id).suit, match = hand().filter(c => c.suit === su).length;
      const score = match * 10 - q.timer;
      if (!best || score > best.score) best = { slot, score, match, su, name: C.questDef(q.id).name };
    });
    return best;
  }

  // One-time explanations, triggered by what just happened in the game.
  function watch(s) {
    const p = s.party[s.active];
    const now = { turn: s.turn, rumors: s.rumors.length, white: white(s), hurt: s.party.some(x => x.alive && x.hp < x.maxHp),
      over: p.hand.length > C.HAND_LIMIT, active: s.active };
    if (prev) {
      if (now.turn !== prev.turn && !seen.has('shadow')) queue.push('shadow', 'handoff');
      if (now.white > prev.white && !seen.has('sword')) queue.push('sword');
      if (now.rumors > prev.rumors && !seen.has('rumor')) queue.push('rumor');
      if (now.hurt && !prev.hurt && !seen.has('wound')) queue.push('wound');
    }
    if (now.over && !seen.has('limit')) queue.push('limit');
    prev = now;
  }

  const INFO = {
    welcome: s => ({ title: 'Welcome to the Citadel', target: null,
      text: `You command <b>${s.party.length} defenders</b> and play each one's turn in order. Finish missions to seat <b>7 white swords</b> on the wheel and win. ` +
        'Failed missions seat black swords: <b>6 black swords</b>, or <b>12 siege engines</b> at the walls, and the Citadel falls. I will point at what to tap.' }),
    defender: s => { const p = s.party[s.active], d = C.defenderDef(p.id);
      return { title: d.name + ' goes first', target: $('activePanel'),
        text: `This panel shows whose turn it is. Every defender gets <b>${s.maxActions} actions</b> a turn and a power of their own: ${esc(d.ability)} ` +
          'The hearts are health. Tap the portrait any time to read the full character sheet.' }; },
    shadow: s => { const e = s.trail[s.trail.length - 1], nm = e && C.SHADOW_NAME[e.type];
      return { title: 'The Shadow strikes', target: $('trail'),
        text: `Each turn begins with a Shadow card${nm ? `: this time <b>${esc(nm)}</b>` : ''}. It might add siege engines, wound a defender or steal a card. ` +
          'You cannot stop it, only stay ahead of it. Every card drawn lands on the <b>Path of Destruction</b>; tap one to read it.' }; },
    handoff: s => ({ title: C.defenderDef(s.party[s.active].id).name + '\u2019s turn', target: $('activePanel'),
      text: 'The next defender is yours too. Same rhythm every turn: <b>go to a mission, play cards, end the turn</b>. Spread out so several missions move at once.' }),
    sword: () => ({ title: 'A white sword!', target: $('dial'),
      text: 'Finishing a mission seats a <b>white sword</b> on the wheel. Seven wins the game. A new mission takes the empty place.' }),
    rumor: () => ({ title: 'There is a Traitor', target: $('rumors') && $('rumors').closest('.panel'),
      text: 'One defender secretly serves the enemy. After each sabotage, witnesses name a few suspects, and <b>the Traitor is always among them</b>. ' +
        'Read the <b>Rumors</b> tab, compare the lists, and when one name keeps coming up press <b>Accuse</b>. A wrong guess costs a black sword.' }),
    wound: () => ({ title: 'Wounds', target: actionBtn(t => t === 'Rest') || $('party'),
      text: 'A defender is hurt. At the <b>Citadel</b>, <b>Rest</b> heals everyone standing there. Two cards of one suit can also <b>Tend wounds</b> anywhere. At 0 health a defender falls.' }),
    limit: () => ({ title: 'Too many cards', target: $('hand'),
      text: `You may keep <b>${C.HAND_LIMIT} cards</b>. Play some, or select the extras and press <b>Discard</b>. Otherwise the oldest go when the turn ends.` })
  };

  // What to do right now, from the state of the turn.
  function action(s) {
    const p = s.party[s.active], q = activeQuest(), left = s.actionsLeft;
    // The long explanation stays up until this moment of the turn passes; after that, the short reminder.
    const sig = s.turn + ':' + left + ':' + p.loc + ':' + s.active;
    const once = (k, long, short) => { if (!seen.has(k)) { seen.add(k); firstAt[k] = sig; } return firstAt[k] === sig ? long : short; };
    if (left <= 0) {
      const b = actionBtn(t => t.startsWith('End turn'));
      return { key: 'end', title: 'End the turn', target: b,
        text: once('end', 'No actions left. Press <b>End turn</b>. The next defender takes over, and a new Shadow card is drawn.', 'Out of actions: press <b>End turn</b>.') };
    }
    if (p.loc === C.CITADEL) {
      if (p.hp <= 1 && actionBtn(t => t === 'Rest'))
        return { key: 'rest', title: 'Rest first', target: actionBtn(t => t === 'Rest'), text: 'This defender is badly hurt. Press <b>Rest</b> to heal before riding out.' };
      const go = modalOpen() && $('modalCard').querySelector('[data-a="go"]');
      if (go) return { key: 'go', title: 'Move here', target: go,
        text: once('go', 'This card shows the mission: its favoured suit, progress and deadline. Press <b>Move here</b>. Moving costs 1 action.', 'Press <b>Move here</b> (1 action).') };
      const mv = !modalOpen() && actionBtn(t => t.startsWith('Move to'));
      if (mv) return { key: 'mv', title: 'Ride out', target: mv, text: 'Press <b>' + esc(mv.textContent.trim()) + '</b> to go there (1 action).' };
      if (modalOpen()) return null;                       // some other dialog: stay out of the way
      const b = bestMission(s);
      if (!b) return null;
      return { key: 'pick' + b.slot, title: 'Choose a mission', target: missionCard(b.slot),
        text: once('pick', `Each mission card has a <b>favoured suit</b> (the small icon), a progress count and an hourglass of rounds left. ` +
          `Cards of the favoured suit count <b>double</b>. You hold ${b.match} ${suitName(b.su)} card${b.match === 1 ? '' : 's'}, so tap <b>${esc(b.name)}</b>.`,
          `Tap <b>${esc(b.name)}</b>: your ${suitName(b.su)} cards count double there.`) };
    }
    if (!q) return null;
    const su = C.questDef(q.id).suit, name = C.questDef(q.id).name;
    if (!hand().length) {
      const g = actionBtn(t => t.startsWith('Gather'));
      return { key: 'gather', title: 'Out of cards', target: g, text: 'Your hand is empty. Press <b>Gather supplies</b> to draw cards.' };
    }
    if (!ui.picked.length) {
      const match = hand().filter(c => c.suit === su).length;
      return { key: 'select' + p.loc, title: 'Pick your cards', target: $('hand'),
        text: once('select', `You are at <b>${esc(name)}</b> (${q.progress}/${q.needed}). Tap up to <b>3 cards</b>. ` +
          (match ? `Your ${suitName(su)} card${match === 1 ? '' : 's'} count double here. ` : `No ${suitName(su)} cards? Any card still adds 1. `) +
          'Two cards of the same suit also fire that suit\u2019s <b>power</b>: the strip under your hand lists them.',
          `Tap up to 3 cards for <b>${esc(name)}</b>. ${suitName(su)} counts double.`) };
    }
    const play = actionBtn(t => t.startsWith('Play '));
    if (!play) return null;
    return { key: 'play', title: 'Play them', target: play,
      text: once('play', `Press <b>${esc(play.textContent.trim())}</b>. The number is the progress you add. When the count reaches the goal, the mission is done.`,
        `Press <b>${esc(play.textContent.trim())}</b>.`) };
  }

  function step(s) {
    if (!seen.has('welcome')) return Object.assign({ key: 'welcome', info: 'welcome' }, INFO.welcome(s));
    if (!seen.has('defender')) return Object.assign({ key: 'defender', info: 'defender' }, INFO.defender(s));
    while (queue.length && seen.has(queue[0])) queue.shift();
    if (queue.length && !modalOpen()) { const k = queue[0]; return Object.assign({ key: k, info: k }, INFO[k](s)); }
    return action(s);
  }

  function place() {
    raf = 0;
    if (!on || !box) return;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    // Inside a dialog, keep clear of the whole dialog, not just the button.
    const avoid = target && target.isConnected ? (target.closest('.modal-card') || target) : null;
    const r = avoid ? avoid.getBoundingClientRect() : null;
    const tr = target && target.isConnected ? target.getBoundingClientRect() : r;
    const visible = r && r.width > 0 && r.bottom > 0 && r.top < vh;
    const phone = vw < 700;
    box.classList.toggle('docked', phone);
    if (phone) {
      // Docked across the screen, on the half the target is not in.
      const top = visible && (tr.top + tr.bottom) / 2 > vh * 0.55;
      box.style.left = box.style.right = ''; box.style.width = '';
      box.style.top = top ? '8px' : 'auto'; box.style.bottom = top ? 'auto' : '8px';
      return;
    }
    const w = Math.min(360, vw - 24); box.style.width = w + 'px'; box.style.bottom = 'auto';
    const h = box.offsetHeight;
    let x, y;
    if (!visible) { x = (vw - w) / 2; y = vh - h - 16; }
    else if (r.left - w - 16 > 0) { x = r.left - w - 14; y = avoid !== target ? tr.top - h / 2 : r.top; }          // left of the target (the side panel)
    else if (r.bottom + h + 16 < vh) { x = r.left; y = r.bottom + 12; }
    else if (r.top - h - 16 > 0) { x = r.left; y = r.top - h - 12; }
    else { x = r.right + 14; y = r.top; }
    box.style.left = Math.max(12, Math.min(x, vw - w - 12)) + 'px';
    box.style.top = Math.max(60, Math.min(y, vh - h - 12)) + 'px';
  }
  const schedule = () => { if (on && !raf) raf = requestAnimationFrame(place); };

  function update() {
    const s = state();
    if (!on || !s) return;
    if (s.over) { finish(s.over.win ? 'You held the Citadel! You know everything you need. Try Normal next.' : 'The Citadel fell this time, but that is how you learn. Start a new game whenever you are ready.'); return; }
    watch(s);
    const st = step(s);
    if (target) target.classList.remove('guide-target');
    target = st && st.target || null;
    if (!st) { box.hidden = true; return; }
    box.hidden = false;
    if (target) target.classList.add('guide-target');
    box.innerHTML = `<small>Guided practice</small><h3>${esc(st.title)}</h3><p>${st.text}</p><div class="guide-actions">` +
      '<button type="button" class="ghost" data-g="stop">End guide</button>' +
      (st.info ? '<button type="button" class="primary" data-g="next">Got it</button>' : '') + '</div>';
    box.querySelector('[data-g="stop"]').onclick = () => stop();
    const nx = box.querySelector('[data-g="next"]');
    if (nx) nx.onclick = () => { seen.add(st.info); update(); };
    if (st.key !== lastKey) {
      lastKey = st.key;
      // Bring the target on screen. On a phone, leave room for the docked card.
      if (target && target.scrollIntoView) target.scrollIntoView({ block: 'center', inline: 'center', behavior: document.documentElement.classList.contains('reduce-motion') ? 'auto' : 'smooth' });
      box.classList.remove('fresh'); void box.offsetWidth; box.classList.add('fresh');
    }
    place();
    setTimeout(schedule, 450);      // after a smooth scroll settles
  }

  function finish(text) {
    if (target) target.classList.remove('guide-target');
    target = null;
    box.hidden = false;
    box.innerHTML = `<small>Guided practice</small><h3>Practice complete</h3><p>${esc(text)}</p><div class="guide-actions"><button type="button" class="primary" data-g="stop">Close</button></div>`;
    box.querySelector('[data-g="stop"]').onclick = () => stop();
    place();
  }

  function start() {
    stop();
    on = true; seen = new Set(); firstAt = {}; queue = []; prev = null; lastKey = '';
    box = document.createElement('div');
    box.className = 'guide';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
    const old = $('coach'); if (old) old.hidden = true;     // the walkthrough replaces the inline coach box
    update();
  }
  function stop() {
    on = false;
    if (target) target.classList.remove('guide-target');
    target = null;
    if (box) box.remove();
    box = null;
  }
  // Opening or closing a dialog does not re-render the game, so watch for it here.
  new MutationObserver(() => { if (on) update(); }).observe($('modal'), { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, { passive: true, capture: true });
  return { start, stop, update, get on() { return on; } };
};
