// Visual state only. Never inspect the deck, the plot or a defender's hidden role.
window.CitadelDepth = (() => {
  'use strict';
  const $=id=>document.getElementById(id), stage=$('stage'), dial=$('dial');
  const canvas=document.createElement('canvas');
  canvas.className='forged';
  canvas.setAttribute('aria-hidden','true');
  const view={pitch:0,yaw:0,x:0,y:0};
  // The supplied swords share a silhouette. Use their own materials on the
  // board and in the close-up. The modeled blades remain available offline
  // if a texture cannot decode.
  let fitted=false;
  Promise.all(['silver','black'].map(name=>{
    const image=new Image();
    image.src='assets/'+name+'.webp';
    return image.decode();
  })).then(()=>{
    fitted=true;
    document.documentElement.classList.add('fitted');
    refresh();
  }).catch(()=>{ /* keep the modeled blades */ });
  let paint, state, mode='auto', reduced=false, raf=0, last=0, until=0, loupe=null, failed=false;
  const enabled=()=>mode!=='classic' && !failed;
  const still=()=>reduced || state?.fast;
  const resting=()=>Object.assign(view,{pitch:0,yaw:0,x:0,y:0});
  function restore() {
    try {
      paint=window.CitadelArmoury.forge(canvas);
      if (!paint) paint=window.CitadelArmoury.software(canvas);
    } catch(e) {
      console.warn('Using engraved wheel',e.message);
      paint=null;
    }
    failed=!paint;
    refresh();
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault(); failed=true; paint=null; refresh();
  });
  canvas.addEventListener('webglcontextrestored',restore);
  function refresh() {
    stage.classList.toggle('cast',!!paint && enabled());
    document.documentElement.classList.toggle('flat-table',mode==='classic');
    if(!enabled() || !paint) {
      cancelAnimationFrame(raf); raf=0;
      return;
    }
    const size=mode==='fine' || loupe ? 1344 : 704;
    if(canvas.width!==size) canvas.width=canvas.height=size;
    if(state) draw(performance.now());
  }
  function configure(setting,quiet) {
    mode=setting; reduced=quiet;
    if(still() || !enabled()) {
      resting(); stage.style.removeProperty('--east'); stage.style.removeProperty('--south');
      if(state) {state.placed.fill(-Infinity);state.end=-Infinity;}
    }
    if (state && enabled() && !paint) restore(); else refresh();
  }
  function schedule() {
    if((!fitted || loupe) && !raf && enabled() && !still() && !document.hidden && paint)
      raf=requestAnimationFrame(frame);
  }
  function frame(now) {
    raf=0;
    if(still() || document.hidden || !enabled() || !paint) return;
    const active=now<until;
    if(now-last>=(active?24:mode==='fine'?65:145)) draw(now);
    if(active || (mode==='fine' && $('modal').hidden) || loupe) schedule();
    else draw(now);
  }
  function draw(t) {
    if(fitted && !loupe) return;
    last=t;
    paint(fitted ? {...state,seats:[]} : state,still()?0:t,view);
    if(loupe) {
      const ctx=loupe.getContext('2d');
      ctx.clearRect(0,0,loupe.width,loupe.height);
      ctx.drawImage(canvas,0,0,loupe.width,loupe.height);
    }
  }
  function point(e) {
    if(!enabled() || still() || e.pointerType==='touch') return;
    const rect=e.currentTarget.getBoundingClientRect();
    view.x=2*(e.clientX-rect.left)/rect.width-1;
    view.y=2*(e.clientY-rect.top)/rect.height-1;
    stage.style.setProperty('--east',view.x.toFixed(3));
    if(loupe) loupe.parentNode.style.setProperty('--east',view.x.toFixed(3));
    stage.style.setProperty('--south',view.y.toFixed(3));
    until=Math.max(until,performance.now()+180); schedule();
  }
  function center() {
    resting(); stage.style.removeProperty('--east'); stage.style.removeProperty('--south'); schedule();
  }
  stage.addEventListener('pointermove',point);
  stage.addEventListener('pointerleave',center);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && state){refresh();schedule();}});

  function update(s,cur,prev,fast) {
    if(loupe && !loupe.isConnected) {loupe=null;center();}
    if(!canvas.isConnected) dial.insertBefore(canvas,dial.querySelector('.dial-core'));
    const now=performance.now();
    if(!prev || !state) {
      state={placed:cur.seats.map(()=>-Infinity),end:-Infinity,betrayal:-1};
      center();
    }
    const removed=prev && cur.seats.some((v,i)=>!v && prev.seats[i]);
    state.seats=cur.seats; state.fast=fast; state.win=cur.win;
    const study=document.querySelector('#modal:not([hidden]) .walnut .wheel-study');
    if(study) fillPanel(study);
    const quiet=still() || !enabled();
    const betrayal=prev && !prev.revealed && cur.revealed &&
      s.log.slice(-12).some(e=>e.text.startsWith('Betrayal!'));
    const placed=cur.seats.map((v,i)=>prev && v && v!==prev.seats[i] ? i : -1).filter(i=>i>=0);
    for(const i of placed) {
      state.placed[i]=quiet?-Infinity:now;
      if(betrayal && cur.seats[i]==='black') state.betrayal=i;
    }
    if(prev && !prev.over && cur.over) state.end=quiet?-Infinity:now;
    if (placed.length && !betrayal) state.betrayal=-1;
    if(fitted && !quiet && placed.length) {
      for (const i of placed) {
        const sword=$('wheel').children[i].querySelector('.relic');
        if(betrayal) sword.animate([{filter:'brightness(2.4)'},{filter:'sepia(.9) saturate(3)',offset:.45},{filter:'brightness(.77)'}],{duration:1250});
      }
      if(cur.win) $('wheel').querySelectorAll('.white .relic').forEach((sword,i)=>{
        sword.animate([{filter:'brightness(1)'},{filter:'brightness(1.85) sepia(.5)'},{filter:'brightness(1)'}],{delay:570+i*80,duration:565});
      });
    }
    if(!quiet && (placed.length || cur.over && !prev?.over)) {
      until=now+1800;
      const victory=cur.over && cur.win;
      const flare=victory?'#fff1ba':cur.seats[placed[0]]==='white'?'#acd9ef':'#e26a32';
      dial.animate([{filter:'drop-shadow(0 3px 4px #000)'},{filter:'drop-shadow(0 0 10px '+flare+')',offset:.43},{filter:'drop-shadow(0 3px 4px #000)'}],{duration:1250});
      if(cur.over) stage.querySelector('.board-img').animate(victory?
        [{opacity:.62},{opacity:1}]:[{translate:'0 0'},{translate:'-3px 2px',offset:.2},{translate:'2px 3px',offset:.35},{translate:'0 0'}],{duration:1450});
    }
    stage.classList.toggle('match-sword',cur.white===6 && !cur.over);
    if(enabled() && !paint) restore();
    else if(enabled() && (!prev || removed || placed.length || cur.over!==prev.over || quiet)) draw(now);
    if(!quiet && (mode==='fine'||now<until)) schedule();
  }

  const panelArt=new Image();
  panelArt.src='assets/sword-wheel.webp';

  function fillPanel(box) {
    const count=color=>state.seats.filter(s=>s===color).length;
    const white=count('white'), black=count('black');
    const score=white+'-'+black;
    if(box.dataset.score===score) return;
    box.dataset.score=score;
    // The seventh white or sixth black sword takes the shared top socket.
    // Keep the original seating order intact for the engine and board.
    const slots=Array(12).fill('');
    for(let i=1;i<=white;i++) slots[i===7?0:12-i]='white';
    for(let i=1;i<=black;i++) slots[i===6?0:i]='black';
    box.innerHTML='<div class="study-seats" aria-hidden="true">'+slots.map((s,i)=>
      '<span class="seat '+s+'" style="--angle:'+i*30+'deg">'+
      (s?'<span class="relic"></span>':'')+'</span>').join('')+'</div>'+
      '<div class="wheel-tally" aria-live="polite"><span>White<b>'+white+'</b>of 7</span>'+
      '<span>Black<b>'+black+'</b>of 6</span></div>';
  }

  function inspectPanel(open,close) {
    open('<div class="walnut"><h2 id="modalTitle">The Sword Wheel</h2>'+
      '<div class="wheel-study"></div>'+
      '<p>Seven white swords hold the Citadel. Six black swords seal its fall. A hidden Traitor can turn the seventh white sword black.</p>'+
      '<button type="button">Back to board</button></div>');
    const panel=document.querySelector('.walnut');
    fillPanel(panel.querySelector('.wheel-study'));
    panel.querySelector('button').onclick=close;
    if(enabled() && !still()) {
      panel.onpointermove=e=>{
        if(e.pointerType==='touch') return;
        const r=panel.parentNode.getBoundingClientRect();
        const x=2*(e.clientX-r.left)/r.width-1, y=2*(e.clientY-r.top)/r.height-1;
        panel.style.setProperty('--east',x.toFixed(3));
        panel.style.transform='perspective(1200px) rotateX('+(-y*3)+'deg) rotateY('+(x*4)+'deg)';
      };
      panel.onpointerleave=()=>{panel.style.transform='';panel.style.removeProperty('--east');};
    }
  }


  function inspect(open,close) {
    if(!state) return;
    if(fitted && panelArt.naturalWidth) return inspectPanel(open,close);
    const original=dial.querySelector('.metalwork').outerHTML;
    const legend=dial.querySelector('.dial-core').outerHTML;
    const seats=$('wheel').innerHTML;
    open('<h2 id="modalTitle">The Sword Wheel</h2><div class="wheel-study"></div>'+
      '<p>Seven white swords hold the Citadel. Six black swords seal its fall. A hidden Traitor can turn the seventh white sword black.</p>'+
      '<div class="modal-actions"><button class="primary">Back to board</button></div>',()=>{
        loupe=null; center(); refresh();
      });
    const box=document.querySelector('.wheel-study');
    box.innerHTML=original+'<div class="study-seats">'+seats+'</div>'+legend;
    box.querySelectorAll('[id]').forEach(el=>{
      if(el.id==='darkCount') el.className='study-dark';
      el.removeAttribute('id');
    });
    box.querySelectorAll('.pop').forEach(el=>el.classList.remove('pop'));
    if(enabled() && paint) {
      loupe=document.createElement('canvas'); loupe.width=loupe.height=1344;
      loupe.className='forged'; box.classList.add('cast');
      box.appendChild(loupe); refresh(); schedule();
      box.onpointermove=e=>{
        if(still() || e.pointerType==='touch') return;
        point(e);
        box.style.transform='perspective(1000px) rotateX('+(-view.y*8)+'deg) rotateY('+(view.x*9)+'deg)';
      };
      box.onpointerleave=()=>{center();box.style.transform='';};
    }
    $('modalCard').querySelector('button').onclick=close;
  }
  return {update,configure,inspect};
})();
