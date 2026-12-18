// Points on the paintings in fractions of their full width and height.
// The crop follows the subject instead of panning past it.
window.CitadelScene = (() => {
  const scenes = {
    sea:       { crop:.74, water:true },
    mountains: { crop:.52, lights:[[.065,.564],[.698,.49,.55]] },
    beacons:   { crop:.38, lights:[[.53,.31],[.29,.363],[.67,.345],[.76,.365],[.84,.379],[.92,.391]], chain:true },
    archives:  { crop:.42, lights:[[.84,.25],[.69,.313],[.88,.56],[.89,.79]], dying:true },
    gates:     { crop:.74, lights:[[.39,.79],[.16,.89],[.62,.59],[.94,.73]], hammer:true },
    scouts:    { crop:.63, lights:[[.453,.69]], forest:true },
    forge:     { crop:.65, lights:[[.587,.70],[.737,.44],[.175,.56,.6]], hammer:true },
    oath:      { crop:.51, lights:[[.49,.552],[.112,.44],[.905,.404]], rays:true },
    pass:      { lights:[[.796,.36],[.46,.21,.55],[.548,.255,.48]] },
    banner:    { rays:true },
    blade:     { lights:[[.49,.745]], rays:true },
    walls:     { lights:[[.633,.314],[.55,.40],[.87,.47,.56]] }
  };
  function prepare(box,id) {
    const scene = scenes[id];
    if (scene?.crop) box.style.setProperty('--focus', scene.crop*100 + '%');
  }
  function paint(fx,c,w,h) {
    const scene = scenes[fx.scene];
    if (!scene) return;
    const p = fx.progress || 0, t = fx.t;
    const yAt = y => scene.crop ? scene.crop*h + (y-scene.crop)*w*1.5 : y*h;
    c.save();
    c.globalCompositeOperation = 'screen';
    function light(x,y,r,color,a) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba('+color+','+a+')');
      g.addColorStop(1,'rgba('+color+',0)');
      c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
    }
    if(!document.documentElement.classList.contains('flat-table')) life(fx,c,w,h,yAt,light);
    scene.lights?.forEach(([u,v,k=1],i) => {
      const x=u*w, y=yAt(v);
      if (y < -w*.14 || y > h+w*.14) return;
      const pulse=.88+.08*Math.sin(t*7+i)+.045*Math.sin(t*17+i*3);
      const power = scene.dying ? 1-.82*p : scene.chain ? (i<=p*5 ? 1 : .07) : .48+.45*p;
      const glow=k*pulse*power;
      light(x,y,w*.135,'255,119,24',glow*.62);
      light(x,y,w*.043,'255,191,82',glow*.87);
      if (scene.hammer && i===0) {
        const phase=(t*(.38+.14*p))%1;
        if (phase<.28) {
          const s=phase/.28;
          light(x,y,w*.11,'255,211,139',.53*(1-s));
          c.fillStyle='rgba(255,193,97,'+(1-s)+')';
          for(let j=0;j<12;j++) c.fillRect(x+Math.cos(j*13)*w*s*.108,y-w*(s*(.12+.12*Math.sin(j*4))-.14*s*s),1.5,1);
        }
      }
    });
    if (scene.water) {
      for (let i=0;i<44;i++) {
        const z=(i*.618+t*.039)%1, x=w*(.69+.24*Math.sin(i*17)+.037*Math.cos(t+i)), y=yAt(.645)+z*h*.5;
        c.strokeStyle='rgba(193,218,236,'+(.12+.13*p)*Math.pow(Math.sin(i+t*1.6),2)+')';
        c.lineWidth=.65+z; c.beginPath(); c.moveTo(x,y);
        c.quadraticCurveTo(x+w*.04,y-2-z*2,x+w*(.04+.04*z),y);c.stroke();
      }
    }
    if (scene.forest) {
      for(let i=0;i<9;i++) {
        const x=w*((i*.321+.019*t)%1), y=h*(.45+.28*Math.sin(t*.68+i*17));
        light(x,y,3+2*p,'205,216,113',.27+.24*Math.sin(t*2+i));
      }
    }
    if (scene.rays || p>.48) {
      const x=w*(.48+.08*Math.sin(t*.23));
      c.fillStyle='rgba(253,221,158,'+(.018+.055*p)+')';
      for (let i=0;i<3;i++) {
        const a=x+i*.09*w;
        c.beginPath(); c.moveTo(a,0);c.lineTo(a+w*.021,0);c.lineTo(a-w*.17,h);c.lineTo(a-w*.26,h);c.fill();
      }
    }
    c.restore();
  }
  // Silhouettes traced in the coordinate space of the original paintings.
  // Leave the subject registered with its background; haze passes behind it.
  const relief={
    beacons:'0 79,9 71,21 67,26 72,42 73,48 81,59 84,64 91,85 100,0 100',
    mountains:'0 71,11 75,28 79,41 78,49 73,57 83,67 80,73 87,86 84,100 94,100 100,0 100',
    sea:'0 69,8 65,26 70,42 68,56 73,66 70,81 73,100 66,100 100,0 100',
    forge:'0 83,17 81,21 89,39 82,45 73,34 68,60 70,83 72,69 76,65 84,80 80,100 74,100 100,0 100',
    gates:'0 78,19 80,38 81,54 85,68 82,79 77,100 80,100 100,0 100',
    scouts:'0 64,18 67,30 82,54 90,65 88,81 80,100 74,100 100,0 100',
    oath:'0 66,14 53,23 49,37 58,43 77,45 89,66 86,79 60,90 59,100 72,100 100,0 100',
    archives:'0 0,13 0,16 55,11 71,10 84,20 100,0 100',
    walls:'0 44,13 53,21 64,29 65,39 79,56 87,67 100,0 100',
    banner:'0 14,16 24,35 31,51 42,69 61,79 71,94 80,72 99,0 100',
    pass:'0 45,15 59,32 69,42 90,57 94,66 69,68 51,78 46,88 51,100 45,100 100,0 100',
    blade:'0 74,9 56,14 53,18 62,24 88,35 100,58 100,73 89,85 60,90 58,100 77,100 100,0 100'
  };
  function layers(box,id,url,framed) {
    if(!relief[id]) return;
    const haze=document.createElement('div'), plane=document.createElement('div');
    haze.className='valley-mist'; plane.className='near-plane'+(framed?' cropped':'');
    plane.style.backgroundImage='url("'+url+'")';
    plane.style.clipPath='polygon('+relief[id].split(',').map(pair=>pair.split(' ').join('% ')+'%').join(',')+')';
    const canvas=box.querySelector('canvas');
    const light=box.querySelector('.lv-glow')||canvas;
    box.insertBefore(haze,light); box.insertBefore(plane,light);
  }

  // Moving details projected at different distances, using the same time as the weather.
  function life(fx,c,w,h,yAt,light) {
    const t=fx.t, p=fx.progress||0, id=fx.scene;
    if(id==='walls'||id==='gates') {
      const u=(t*.17)%1, a=Math.min(1,u/.42);
      const x=w*(.91-.62*a), y=h*(.38+.19*a-1.36*a*(1-a));
      if(u<.42) {
        c.strokeStyle='#ffb8659c';c.lineWidth=w*.004;
        c.beginPath();c.moveTo(x+w*.06,y+h*(.09-.25*a));c.lineTo(x,y);c.stroke();
        light(x,y,w*.036,'255,150,43',.94);
      } else if(u<.53) {
        const f=(u-.42)/.11;
        light(x,y,w*.18,'255,121,31',.8*(1-f));
        for(let i=0;i<13;i++) {
          c.fillStyle='rgba(255,192,99,'+(1-f)+')';
          c.fillRect(x+Math.sin(i*17)*f*w*.13,y+h*(f*f*.37-f*(.28+.24*Math.sin(i))),1.3,1.8);
        }
      }
    }
    if(id==='beacons'||id==='forge'||id==='archives'||id==='scouts') {
      const [u,v]=({beacons:[.36,.63],forge:[.58,.69],archives:[.85,.78],scouts:[.454,.691]})[id];
      const x=u*w,y=yAt(v);
      const k=.47+.36*p+.09*Math.sin(t*11)+.06*Math.cos(t*21);
      light(x,y,w*.14,'255,118,24',k);
      if(id!=='scouts') for(let j=0;j<16;j++) {
        const f=(j*.618+t*(.34+.08*Math.sin(j)))%1;
        const z=1+.55*Math.sin(j*37);
        const dx=w*(Math.sin(j*5)*.04+f*(.04+.055*Math.sin(t+j)));
        light(x+dx,y-w*f*z*.28,Math.max(1,w*.006*z),'255,178,73',.9*(1-f));
      }
    }
    if(id==='oath'||id==='blade'||id==='banner') {
      const x=w*(id==='banner'?.34:.495), y=id==='oath'?yAt(.48):h*(.46+.22*Math.sin(t*.62));
      const intensity=Math.pow(.5+.5*Math.sin(t*1.23),8)*(.44+.45*p);
      light(x,y,w*.14,'255,212,130',intensity);
      c.fillStyle='rgba(255,228,173,'+intensity*.7+')';
      c.beginPath(); c.moveTo(x-w*.12,y); c.lineTo(x,y-1);c.lineTo(x+w*.12,y);c.lineTo(x,y+1);c.fill();
    }
    if(id==='pass'||id==='mountains'||id==='sea') {
      for(let i=0;i<3;i++) {
        const x=w*((t*.037+.025*i)%1), y=h*(.25+.06*Math.sin(t*.32+i*.37)+.034*i);
        const r=w*(.011+i*.0016), wing=r*(.26+.55*Math.sin(t*3+i));
        c.save(); c.globalCompositeOperation='source-over';c.strokeStyle='#15151aaa';
        c.lineWidth=Math.max(.7,w*.002);
        c.beginPath(); c.moveTo(x-r,y-wing);c.quadraticCurveTo(x-r*.36,y-wing,x,y);
        c.quadraticCurveTo(x+r*.4,y-wing,x+r,y-wing);c.stroke();c.restore();
      }
    }
  }

  return {prepare,paint,layers};
})();
