/* Paint only public board state. No game randomness, timers or saved state. */
window.CitadelTable = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const sequence = (n, draw) => Array.from({length:n}, (_, i) => draw(i)).join('');
  const blade = `<svg class="steel" viewBox="-18 0 36 90" aria-hidden="true">
    <path fill="#0a0705" stroke="#bb894b" stroke-width="2" d="M-3 10L0 3L3 10V22L16 19L16 25L7 30L6 67L0 86L-6 67L-7 30L-16 25L-16 19L-3 22Z"/>
    <path fill="var(--edge-light)" d="M-6 28H0V84L-5 66Z"/>
    <path fill="var(--edge-dark)" d="M0 28H6L5 66L0 84Z"/>
    <path stroke="var(--groove)" stroke-width="1.8" d="M0 34V69"/>
    <path fill="url(#brass)" stroke="#321e0c" d="M-15 19L-4 21L0 17L4 21L15 19L17 26L7 25L0 31L-7 25L-17 26Z"/>
    <path fill="var(--jewel)" stroke="#ffdda3" d="M0 19L4 24L0 29L-4 24ZM0 1L5 7L0 12L-5 7Z"/>
  </svg>`;
  function build(count) {
    const ring = byId('dial');
    ring.innerHTML = `<svg class="metalwork" viewBox="-160 -160 320 320" aria-hidden="true">
      <defs>
        <linearGradient id="brass" x1="0" y1="0" x2=".42" y2="1">
          <stop stop-color="#fff2bf"/><stop offset=".32" stop-color="#926238"/><stop offset=".62" stop-color="#e8bf77"/><stop offset="1" stop-color="#613918"/>
        </linearGradient>
        <radialGradient id="enamel"><stop stop-color="#162631"/><stop offset=".65" stop-color="#0a0d10"/><stop offset="1" stop-color="#382316"/></radialGradient>
      </defs>
      <circle r="154" fill="url(#enamel)" opacity=".82"/>
      <g fill="none" stroke="url(#brass)">
        ${[154,150,135,131,108,57,51].map((r,i)=>`<circle r="${r}" stroke-width="${[4,1,2,1,1,3,1][i]}"/>`).join('')}
        <circle r="143" stroke-width="5" stroke-dasharray="1.2 3.48"/>
        <circle r="62" stroke-dasharray="1 3" stroke-width="3"/>
        ${sequence(count,i=>`<g transform="rotate(${i*360/count})">
          <path d="M0 -152L7 -142L0 -132L-7 -142Z" fill="#21140c"/><path d="M0 -147L3 -142L0 -137L-3 -142Z" fill="#e1b76e"/>
          <path d="M-33 -125L-17 -103L-13 -74L0 -58L13 -74L17 -103L33 -125" opacity=".55"/>
          <path d="M-18 -126L0 -130L18 -126L14 -105L0 -74L-14 -105Z" fill="#100d0a" stroke-width="1.4"/>
        </g>`)}
      </g>
      <g fill="none" stroke-width="4" stroke-linecap="round">
        <path id="lightArc" d="M-6 54 A54 54 0 0 1 -6 -54" pathLength="7" stroke="#bceaff"/>
        <path id="darkArc" d="M6 54 A54 54 0 0 0 6 -54" pathLength="6" stroke="#ff7146"/>
      </g>
      <circle r="49" fill="#100e0b" stroke="#816443"/>
    </svg>
    <div class="dial-core"><div class="score"><b id="lightCount"></b><i>✦</i><b id="darkCount"></b></div><div class="goals"><span>of 7</span><span>of 6</span></div></div>
    <div class="resonance"></div>`;
    byId('wheel').innerHTML = sequence(count,i=>`<span class="seat" style="--angle:${i*360/count}deg"><span class="socket"></span>${blade}<span class="relic"></span></span>`);
  }

  // One arc on an incoming wave. The projectile never represents a second hit.
  function volley(stage, siege) {
    const start = byId('siegeRow').children[siege-1];
    if (!start || !stage.animate) return;
    const src = start.getBoundingClientRect(), rect = stage.getBoundingClientRect();
    const x0 = src.left + src.width/2 - rect.left, y0 = src.top - rect.top;
    const x1 = rect.width * (.15 + .035*(siege%5)), y1 = rect.height * .205;
    const shot = document.createElement('span');
    shot.className = 'fireball';
    shot.setAttribute('aria-hidden', 'true');
    stage.appendChild(shot);
    const frames = Array.from({length:25},(_,i) => {
      const p = i/24;
      const x = x0+(x1-x0)*p, y = y0+(y1-y0)*p - 4*p*(1-p)*rect.height*.086;
      return { transform:`translate(${x}px,${y}px) scale(${i===24 ? 3 : 1})`, opacity:i===24 ? 0 : .93 };
    });
    const flight = shot.animate(frames, {duration:880, easing:'linear'});
    flight.onfinish = flight.oncancel = () => shot.remove();
  }

  function update(s, cur, prev, still) {
    const stage = byId('stage'), ring = byId('dial');
    const phase = s.over ? (s.over.win ? 'dawn' : 'fallen') :
      cur.siege >= 9 || cur.black >= 4 ? 'breach' :
      cur.siege >= 4 || cur.black >= 2 ? 'assault' : 'watch';
    if (prev && !still && cur.siege > prev.siege && cur.siege >= 4 && phase !== 'dawn') volley(stage,cur.siege);
    const old = stage.dataset.phase;
    stage.dataset.phase = phase;
    const labels = { watch:'Night watch', assault:'Under siege', breach:'Last stand', dawn:'Dawn', fallen:'Fallen' };
    byId('phaseName').textContent = labels[phase];
    byId('lightCount').textContent = cur.white;
    byId('darkCount').textContent = cur.black;
    ring.setAttribute('aria-label', `Sword wheel. ${cur.white} of 7 white swords, ${cur.black} of 6 black swords.`);
    byId('lightArc').setAttribute('stroke-dasharray', cur.white + ' 8');
    byId('darkArc').setAttribute('stroke-dasharray', cur.black + ' 7');
    const next = s.over ? -1 : cur.seats.indexOf(null);
    Array.from(byId('wheel').children).forEach((el,i) => el.classList.toggle('next', i === next));
    const placed = prev ? cur.seats.findIndex((v,i)=>v && prev.seats[i] !== v) : -1;
    if (placed >= 0) {
      ring.dataset.last = cur.seats[placed];
      if (!still && ring.animate) {
        ring.querySelector('.resonance').animate([
          {opacity:0,transform:'scale(.32)'}, {opacity:1,offset:.35}, {opacity:0,transform:'scale(1.07)'}
        ],{duration:1050,easing:'ease-out'});
      }
    }
    if (!still && prev && !s.over && cur.weather === 2 && prev.weather < 2) {
      const sky = stage.querySelector('.night');
      if (sky?.animate) sky.animate([{opacity:0},{opacity:.78,offset:.18,background:'#9abedd55'},{opacity:0}],{duration:900});
    }
    if (prev && !still && old !== phase && stage.animate) {
      byId('phaseName').animate([{opacity:.2,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:700});
    }
    return phase;
  }
  return { build, update };
})();
