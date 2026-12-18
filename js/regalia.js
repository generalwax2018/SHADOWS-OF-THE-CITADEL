// Portrait condition, hand inspection and confirmed card movements.
window.CitadelRegalia = function ({ $, C, esc, openModal, closeModal }) {
  function portrait(parent,s,i,prev,still) {
    const p=s.party[i], frame=parent.querySelector('.portrait');
    const exposed=s.traitorRevealed && s.traitor===i;
    const wound=Math.max(0,1-p.hp/p.maxHp);
    frame.dataset.role=p.id;
    frame.dataset.condition=exposed?'traitor':p.exiled?'exiled':!p.alive?'fallen':p.stunned?'stunned':p.hp===1?'critical':'ready';
    frame.style.setProperty('--wound',wound);
    frame.classList.toggle('charged',!p.featUsed && p.alive && !p.exiled && !p.stunned);
    if (still || !prev || !frame.animate) return;
    const delta=p.hp-prev.hp[i];
    if (delta) {
      const color=delta>0?'#afc69c':'#d37653';
      frame.animate([{boxShadow:'0 0 0 transparent'},{boxShadow:'0 0 14px '+color,offset:.28},{boxShadow:'0 0 0 transparent'}],{duration:880});
      const pip=parent.querySelectorAll('.hp i')[Math.min(p.hp,prev.hp[i])];
      pip?.animate([{transform:'scale(1.6)',background:color},{transform:'scale(1)'}],{duration:810});
    }
    if (exposed && !prev.revealed) frame.classList.add('exposed');
  }

  function card(b,c,face,paired) {
    b.dataset.card=c.id;
    b.classList.toggle('paired',paired);
    b.title=C.SUIT_LABEL[c.suit]+' · '+C.POWERS[c.suit].text+'  Hold or press I to inspect.';
    const inspect=()=>{
      const pw=C.POWERS[c.suit];
      openModal(`<div class="inspect-hand"><img alt="" src="${esc(face || ('assets/cards/'+c.suit+'.webp'))}">
        <div><small>${C.SUIT_LABEL[c.suit]} pair</small><h2 id="modalTitle">${esc(pw.name)}</h2>
        <p>${esc(pw.text)}</p><p>Play two cards of this suit together on a quest to use this power.</p>
        <button class="primary" data-return>Back to hand</button></div></div>`,()=>b.focus({preventScroll:true}));
      $('modalCard').querySelector('[data-return]').onclick=closeModal;
    };
    let timer, held=false;
    b.onpointerdown=e=>{
      if (e.button!==0) return;
      held=false;
      timer=setTimeout(()=>{ if(b.isConnected && $('modal').hidden){held=true;inspect();} },540);
    };
    b.onpointercancel=b.onpointerleave=b.onpointerup=()=>clearTimeout(timer);
    b.oncontextmenu=e=>{ e.preventDefault(); clearTimeout(timer); if (!held && $('modal').hidden) inspect(); };
    b.addEventListener('click',e=>{ if(held){ e.stopImmediatePropagation(); held=false; } },true);
    b.onkeydown=e=>{ if(e.key.toLowerCase()==='i'){e.stopPropagation(); e.preventDefault();inspect();} };
    b.setAttribute('aria-keyshortcuts','I');
    b.onpointermove=e=>{
      if(e.pointerType!=='mouse' || document.documentElement.classList.contains('reduce-motion'))return;
      const r=b.getBoundingClientRect(), u=(e.clientX-r.left)/r.width, v=(e.clientY-r.top)/r.height;
      b.style.setProperty('--foil',Math.round(u*125-12)+'%');
      b.style.setProperty('--tilt',(u-.5)*8+'deg');
      b.style.setProperty('--lean',(.5-v)*7+'deg');
    };
  }

  function connect(hand,paired) {
    if (!paired.length) return;
    for (const su of paired) {
      const cards=hand.querySelectorAll('.paired.suit-'+su);
      if (cards.length<2) continue;
      const first=cards[0], last=cards[cards.length-1];
      if (first.offsetTop!==last.offsetTop) continue;
      const link=document.createElement('span');
      link.className='pair-thread suit-'+su;
      link.setAttribute('aria-hidden','true');
      const x=first.offsetLeft+first.offsetWidth/2;
      Object.assign(link.style,{left:x+'px',width:(last.offsetLeft+last.offsetWidth/2-x)+'px',top:(first.offsetTop-13)+'px'});
      hand.appendChild(link);
    }
  }

  function capture(name,args,s,windows) {
    if (!['contribute','discard'].includes(name) || !document.body.animate) return;
    const slot=s.party[s.active].loc;
    const target=name==='discard' ? $('handHint') :
      windows.find(w=>w.slot===slot)?.el || $('missions').querySelector('[data-slot="'+slot+'"]');
    if (!target) return;
    const dest=target.getBoundingClientRect();
    if (!dest.width) return;
    const shots=Array.from($('hand').querySelectorAll('.card')).filter(b=>args[0].includes(+b.dataset.card))
      .map(b=>({r:b.getBoundingClientRect(),art:b.style.backgroundImage}));
    const suit=name==='contribute' && C.suitPowers(s,s.active,args[0])[0];
    return () => {
      shots.forEach(({r,art},i)=>{
        const f=document.createElement('span');
        f.className='played-card'; f.setAttribute('aria-hidden','true');
        Object.assign(f.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',backgroundImage:art});
        document.body.appendChild(f);
        const x=dest.left+dest.width*.5-r.left-r.width*.5, y=dest.top+dest.height*.45-r.top-r.height*.5;
        const a=f.animate([{transform:'none'},{transform:'translate('+x+'px,'+y+'px) rotate('+((i-1)*6)+'deg) scale(.26)',opacity:0}],
          {duration:520,delay:65*i,fill:'both',easing:'cubic-bezier(.26,.1,.26,1)'});
        a.onfinish=a.oncancel=()=>f.remove();
      });
      if (suit) {
        const color={blade:'#cd7653',shield:'#86b7d5',scroll:'#b69bcf',boot:'#9cbb84'}[suit];
        const rail = $('powers').querySelector('.suit-'+suit);
        rail?.animate([{backgroundColor:color+'77'},{backgroundColor:'transparent'}],{duration:920,delay:350});
        target.animate([{boxShadow:'none'},{boxShadow:'0 0 18px '+color,offset:.36},{boxShadow:'none'}],{duration:910,delay:270});
      }
    };
  }
  return {portrait,card,connect,capture};
};
