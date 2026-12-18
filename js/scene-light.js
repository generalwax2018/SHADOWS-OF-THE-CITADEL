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
  return {prepare,paint};
})();
