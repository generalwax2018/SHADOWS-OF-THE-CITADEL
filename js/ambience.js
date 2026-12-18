/* Board ambience: torch light, drifting fog, a vignette, gold glints, a lantern that follows the cursor, embers that
 * rise from the siege engines, and a red glow when the Citadel is in danger. It is all decoration: every layer ignores
 * the pointer, sits behind or above the interactive parts without moving them, and the whole thing is switched off by
 * reduced motion (the static lighting stays). It reads the game only through update(), so it has no effect on rules. */
(function () {
  'use strict';

  const A = { stage: null, cv: null, ctx: null, reduced: false, siege: 0, black: 0, storm: 0, parts: [], raf: 0, last: 0, acc: 0, dots: [], dotsAt: 0, w: 0, h: 0 };

  function mk(cls, parent, before) {
    const d = document.createElement('div');
    d.className = cls;
    d.setAttribute('aria-hidden', 'true');
    if (before) parent.insertBefore(d, before); else parent.appendChild(d);
    return d;
  }

  function init(stage) {
    if (A.stage || !stage) return;
    A.stage = stage;
    const overlay = stage.querySelector('.overlay');

    // under the interactive overlay: light that sits on the painted board
    const under = mk('amb amb-under', stage, overlay);
    [['torch t1', 'castle window'], ['torch t2', 'castle window'], ['torch t3', 'castle window'], ['torch t4', 'wheel candle'], ['torch t5', 'wheel candle']]
      .forEach(([c]) => mk(c, under));
    mk('fog f1', under); mk('fog f2', under);
    mk('glint g-col', under); mk('glint g-wheel', under);
    mk('siege-glow', under);

    ['night', 'blood', 'sunrise'].forEach(cls => mk('sky-light ' + cls, under));
    A.fire = document.createElement('canvas');
    A.fire.className = 'battlements';
    under.appendChild(A.fire);
    A.flames = A.fire.getContext('2d');
    A.arc = document.createElement('canvas');
    A.arc.className = 'bombardment';
    under.appendChild(A.arc);
    A.volley = A.arc.getContext('2d');

    // above everything on the board, but click-through: vignette, lantern, embers
    const over = mk('amb amb-over', stage, stage.querySelector('#expedition'));
    mk('lantern', over);
    mk('vignette', over);
    mk('amb-danger', over);
    A.cv = document.createElement('canvas');
    A.cv.className = 'embers';
    over.appendChild(A.cv);
    A.ctx = A.cv.getContext('2d');

    // The cursor lantern is disabled (it looked like a bright spot). Re-enable by restoring these listeners.
    if (false) stage.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = stage.getBoundingClientRect();
      stage.style.setProperty('--lx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      stage.style.setProperty('--ly', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      stage.classList.add('lit');
    });
    stage.addEventListener('pointerleave', () => stage.classList.remove('lit'));

    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage); else window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    resize();
    rig.ready.then(()=>{ if(A.reduced) restingEngines(); });
    start();
  }

  function resize() {
    if (!A.cv) return;
    const r = A.stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    A.w = Math.max(1, Math.round(r.width)); A.h = Math.max(1, Math.round(r.height));
    A.cv.width = A.w * dpr; A.cv.height = A.h * dpr;
    A.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    A.dotsAt = -Infinity;
    A.arc.width = Math.ceil(A.w * 550 / 1180 * dpr);
    A.arc.height = Math.ceil(A.h * 350 / 664 * dpr);
    A.volley.setTransform(A.arc.width/550,0,0,A.arc.height/350,0,0);
    A.fire.width = Math.round(A.w * .41 * dpr);
    A.fire.height = Math.round(A.h * .4 * dpr);
    A.flames.setTransform(A.fire.width / 410, 0, 0, A.fire.height / 400, 0, 0);
    paintWalls(0);
    if(A.reduced || A.phase==='fallen') restingEngines();
  }

  // where the lit siege dots are, in stage pixels (cached for a moment, they only move on resize)
  function litDots() {
    const now = performance.now();
    if (now - A.dotsAt < 400 && A.dots.length === A.siege) return A.dots;
    A.dotsAt = now;
    const sr = A.stage.getBoundingClientRect();
    A.dots = [...A.stage.querySelectorAll('#siegeRow .siege-dot.on')].map(n => {
      const r = n.getBoundingClientRect();
      return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height / 2 };
    });
    return A.dots;
  }

  function spawn(x, y, big) {
    if (A.parts.length > 140) return;
    A.parts.push({
      x: x + (Math.random() - .5) * 8, y,
      vx: (Math.random() - .5) * 10, vy: -(14 + Math.random() * 26),
      life: 0, max: 1.6 + Math.random() * 1.8, r: (big ? 1.6 : 1) * (.8 + Math.random() * 1.4), ph: Math.random() * 6.28
    });
  }

  // Coordinates are thousandths of the painted board. Smoke drifts away from the wall.
  const fires = [[152,203],[264,174],[213,160],[291,137],[179,169],[129,191],[224,115],[274,201],[161,174]];
  function paintWalls(time) {
    const c = A.flames;
    c.clearRect(0,0,410,400);
    const count = { watch:0, assault:2, breach:6, fallen:9, dawn:0 }[A.phase] || 0;
    if (!count) return;
    function pool(x,y,r,center,edge) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,center); g.addColorStop(1,edge);
      c.fillStyle = g; c.fillRect(x-r,y-r,r*2,r*2);
    }
    for (let i=0; i<count; i++) {
      const [x,y] = fires[i];
      const t = time + i*13;
      for (let j=0; j<9; j++) {
        const p = (t*.18 + j/9) % 1;
        const a = .66*(1-p);
        pool(x + p*(35+13*Math.sin(i)) + Math.sin(t*2+j)*5, y-14-p*132, 12+p*39,
          'rgba(19,15,18,'+a+')','rgba(28,22,21,0)');
      }
      // Charred breaches with fractured edges.
      c.fillStyle = '#100d0cd9';
      c.beginPath(); c.moveTo(x-11,y-6); c.lineTo(x-4,y+9); c.lineTo(x-6,y+18);
      c.lineTo(x+1,y+11); c.lineTo(x+3,y+29); c.lineTo(x+5,y+12); c.lineTo(x+13,y-5); c.fill();
      c.globalCompositeOperation = 'lighter';
      pool(x,y,47+Math.cos(t*6)*6,'#f74a06ac','#c5370000');
      for (let j=-3; j<=3; j++) {
        const u=x+j*3, v=y+3*Math.sin(j*i), h=(21-3*Math.abs(j))*(1+.27*Math.sin(9*t+j*8)+.17*Math.cos(t*5-j));
        const drift=4*Math.sin(t*4+j);
        const g=c.createLinearGradient(u,v,u,v-h);
        g.addColorStop(0,'#ffd662');g.addColorStop(.45,'#ff5c08c0');g.addColorStop(1,'#e83c0000');
        c.fillStyle=g;c.beginPath();c.moveTo(u-3,v);
        c.quadraticCurveTo(u-4+drift,v-h*.4,u+drift,v-h);
        c.quadraticCurveTo(u+2+drift,v-h*.6,u+3,v); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    }
  }

  // Each occupied siege position sends a file of spearmen towards the gates.
  // Use the valley between the two painted landmarks, clear of the quest frames.
  function march(c,t) {
    if (!A.siege || A.phase==='dawn' || document.documentElement.classList.contains('flat-table')) return;
    c.save();
    c.globalCompositeOperation='source-over';
    c.scale(A.w/1000,A.h/675);
    for(let file=0;file<A.siege;file++) {
      const distance=(file+.4)/12;
      const x=845-distance*470, y=107+distance*12;
      const size=.42+distance*.18;
      for(let j=0;j<6;j++) {
        const seed=file*45+j*7.7, step=t*3.4+seed;
        const u=x+(j%3)*7+Math.sin(seed)*3-2*Math.sin(step*.45);
        const v=y+Math.floor(j/3)*6+Math.sin(seed*8)*4;
        c.save(); c.translate(u,v); c.scale(size,size);
        c.fillStyle='#08060694'; c.beginPath(); c.ellipse(1,0,6,1.4,0,0,7); c.fill();
        c.translate(0,-Math.abs(Math.sin(step))*.88);
        c.fillStyle='#150f0c'; c.fillRect(-2,-8,4,8);
        c.fillStyle='#493627'; c.fillRect(-2,-7,1,6);
        c.fillStyle='#070708'; c.beginPath(); c.arc(0,-9,2,0,7); c.fill();
        c.fillStyle='#ae9679'; c.fillRect(-1.6,-10,1.6,.75);
        c.strokeStyle='#171312'; c.lineWidth=1.2; c.beginPath();
        c.moveTo(2,0); c.lineTo(-1+Math.cos(step),-17); c.stroke();
        c.fillStyle='#dbc49a'; c.fillRect(-1+Math.cos(step),-17,.85,1.8);
        if(j===3 && file%3===0) {
          c.fillStyle='#501e13'; c.strokeStyle='#ac6a32'; c.lineWidth=.55;
          c.beginPath();c.moveTo(-1,-17);c.lineTo(6,-16);
          c.lineTo(12+Math.sin(t*3)*2,-18);c.lineTo(9,-14);c.lineTo(12,-11);
          c.lineTo(-1,-12);c.closePath();c.fill();c.stroke();
        }
        if(j===1 || j===5) {
          const light=c.createRadialGradient(-1,-16,0,-1,-16,5.5+1.5*Math.sin(step));
          light.addColorStop(0,'#fff1ab');light.addColorStop(.18,'#ff8625db');light.addColorStop(1,'#fb4e0300');
          c.fillStyle=light; c.fillRect(-12,-27,22,22);
        }
        c.restore();
      }
    }
    c.restore();
  }


  // One clock per occupied position. Rendering a turn never restarts a flight.
  // Times advance only while the board is animating, so returning to a tab
  // cannot release a backlog of shots.
  const rig = window.CitadelTrebuchets;
  A.engines = [];
  const ruins = new Map();
  function restingEngines() {
    A.volley.clearRect(0,0,550,350);
    if (A.phase==='dawn') return;
    for(const i of rig.order) if(i<A.siege) rig.draw(A.volley,i,-.85,true);
  }
  function syncEngines() {
    const count = A.reduced || A.phase === 'fallen' || A.phase === 'dawn' ? 0 : A.siege;
    if (A.reduced || A.phase==='dawn' || A.phase==='fallen') ruins.clear();
    else for(let i=count;i<A.engines.length;i++) {
      if(A.engines[i].age > -1.15) ruins.set(i,0);
    }
    if (A.engines.length > count) {
      A.engines.length = count;
      A.volley.clearRect(0,0,550,350);
    }
    if(A.reduced || A.phase==='fallen' || A.phase==='dawn') { restingEngines(); return; }
    let delay = 1.65;
    while (A.engines.length < count) {
      ruins.delete(A.engines.length);
      A.engines.push({ age:-delay, round:0 });
      delay += .49;
    }
  }

  // Launch at the exact sling position at t=0. Targets are towers and
  // ramparts in the same 1180 × 664 coordinates as the board artwork.
  const towers = [[227,101],[310,119],[182,118],[277,78],[206,133],[330,127],[249,86]];
  function bombard(dt) {
    if (!A.engines.length && !ruins.size) return;
    const c = A.volley;
    c.clearRect(0,0,550,350);
    c.save();
    c.globalCompositeOperation = 'lighter';
    function glow(x,y,r,alpha) {
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'#ffcb61'); g.addColorStop(.28,'#f76818aa'); g.addColorStop(1,'#d7300000');
      c.globalAlpha=alpha; c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
    }
    function spark(x,y,r,alpha,color) {
      c.globalAlpha=alpha; c.fillStyle=color;
      c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
    }
    // Draw rear pieces first, then all airborne shots over the machines.
    for(const i of rig.order) {
      const gun=A.engines[i];
      if(!gun) {
        if(!ruins.has(i)) continue;
        const age=ruins.get(i)+dt;
        if(age>=2.4) { ruins.delete(i); continue; }
        ruins.set(i,age);
        const {cx,cy,w}=rig.pose(i,-.85);
        c.save();
        c.globalCompositeOperation='source-over';
        c.translate(cx,cy+w*.75);
        c.rotate(.31*Math.min(1,age*3));
        c.scale(1,Math.max(.16,1-age*3));
        c.translate(-cx,-cy-w*.75);
        rig.draw(c,i,-.85,true);
        c.restore();
        for(let j=0;j<10;j++) spark(cx+Math.sin(j*8)*age*15,cy+w*.68-age*(j+8),2+age*3,.14*(1-age/2.4),'#706358');
        glow(cx,cy+w*.66,w*.48,Math.exp(-age*4));
        continue;
      }
      gun.age+=dt;
      if(gun.age>4.75+(i*7%11)*.17) { gun.age=-1.65; gun.round++; }
      const t=gun.age;
      const s=rig.draw(c,i,gun.round && t< -1 ? -1 : t);
      if(t<0 && t>-.98) {
        const heat=Math.min(1,(t+.98)*2.1);
        glow(s.x,s.y,16+Math.sin(t*40)*2,.89*heat);
        spark(s.x,s.y,3.5,heat,'#ffbe53');
      }
    }
    A.engines.forEach((gun,i)=>{
      const flight=1.22+(i%4)*.085;
      if(gun.age<0 || gun.age>flight+.86) return;
      const {x:x0,y:y0}=rig.pose(i,0);
      const [x1,y1]=towers[(i*3+gun.round*2)%towers.length];
      const rise=Math.min(72+(i%3)*9,Math.min(y0,y1)-14);
      const x=p=>x0+(x1-x0)*p;
      const y=p=>y0+(y1-y0)*p-4*rise*p*(1-p);
      if (gun.age<.3) glow(x0,y0-6,31,1-gun.age/.3);
      // Sample earlier positions along the same parabola for the ember wake.
      for(let j=21;j>=0;j--) {
        const p=(gun.age-j*.012)/flight;
        if (p<0 || p>1) continue;
        const k=1-j/22, u=x(p), v=y(p);
        spark(u,v,1+3.2*k,k*.68,'#ff6818');
        if(j%3===0) {
          glow(u,v,12*k+3,k*.45);
          spark(u+Math.sin(j*4+i)*j*.4,v+j*.31,1.1,k,'#ffbe57');
        }
        if (!j) {
          glow(u,v,20,.85);
          spark(u,v,3.4,1,'#ffedaf');
        }
      }
      const t=gun.age-flight;
      if(t<0) return;
      glow(x1,y1,29+26*t,Math.pow(1-t/.86,3));
      for(let j=0;j<18;j++) {
        const a=j*2.4+i, speed=24+(j*17%47);
        const u=x1+Math.cos(a)*speed*t, v=y1+(Math.sin(a)*speed-32)*t+76*t*t;
        spark(u,v,1.6-t,1-t/.86,j%2?'#ffb546':'#ff6818');
      }
    });
    c.restore();
  }


  function frame(t) {
    A.raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - (A.last || t)) / 1000);
    A.last = t;
    if (A.phase !== 'watch' && A.phase !== 'dawn' && t - (A.lastFire || 0) > 42) {
      paintWalls(t / 1000); A.lastFire = t;
    }
    const ctx = A.ctx;
    ctx.clearRect(0, 0, A.w, A.h);

    march(ctx,t/1000);
    // emit: more engines and a storm mean more sparks
    const dots = litDots();
    bombard(dt);
    const rate = A.phase === 'dawn' ? 0 : dots.length * (A.storm ? 1.6 : 1) * .55;       // sparks per second overall
    A.acc += rate * dt;
    while (A.acc >= 1 && dots.length) {
      A.acc -= 1;
      const d = dots[(Math.random() * dots.length) | 0];
      spawn(d.x, d.y, A.storm === 2);
    }
    if (!dots.length) A.acc = 0;

    ctx.globalCompositeOperation = 'lighter';
    for (let i = A.parts.length - 1; i >= 0; i--) {
      const p = A.parts[i];
      p.life += dt;
      if (p.life >= p.max) { A.parts.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(p.life * 3 + p.ph) * 9) * dt;
      p.y += p.vy * dt;
      const k = 1 - p.life / p.max;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
      g.addColorStop(0, `rgba(255,${150 + (k * 80) | 0},60,${(.9 * k).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, 6.2832); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function start() {
    if (A.raf || A.reduced || document.hidden || !A.stage) return;
    A.last = 0;
    A.raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(A.raf); A.raf = 0;
  }

  function setReduced(r) {
    A.reduced = !!r;
    if (A.volley) syncEngines();
    if (A.stage) A.stage.classList.toggle('amb-still', A.reduced);
    if (A.flames) paintWalls(0);
    if (A.reduced) { stop(); A.parts.length = 0; if (A.ctx) A.ctx.clearRect(0, 0, A.w, A.h); } else start();
  }

  // siege 0..12, black swords 0..6, storm 0..2
  function update(o) {
    if (!A.stage) return;
    A.siege = o.siege | 0; A.black = o.black | 0; A.storm = o.storm | 0;
    const next = o.phase || (A.storm === 2 ? 'breach' : A.storm ? 'assault' : 'watch');
    if (next !== A.phase) {
      A.phase = next;
      A.parts.length = 0;
      paintWalls(0);
    }
    const st = A.stage.style;
    st.setProperty('--siege', (A.siege / 12).toFixed(2));
    st.setProperty('--ruin', Math.min(1, (A.black / 6) * .7 + (A.siege / 12) * .6).toFixed(2));
    A.stage.dataset.storm = String(A.storm);
    A.stage.classList.toggle('in-danger', A.black >= 4 || A.siege >= 9);
    A.dotsAt = -Infinity;
    syncEngines();
  }

  window.CitadelAmbience = { init, update, setReduced, _state: A };
})();
