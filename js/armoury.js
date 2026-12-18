// The metalwork is in the same 320-unit coordinate space as the engraved dial.
// +Z is height above the table. Each item is a solid mesh, lit independently.
window.CitadelArmoury = (() => {
  'use strict';
  const tau = Math.PI * 2;
  const brass = [0.77,0.49,0.23], gold = [.85,.63,.37], iron = [0.21,0.14,0.095];
  const silver = [.77,.89,.98], enamel = [.11,.065,.09], leather = [.24,.105,.052];
  const ruby = [1,.105,.032], ice = [.37,.86,1];
  const cross = (u,v) => [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const delta = (a,b) => a.map((v,i)=>v-b[i]);
  const unit = a => a.map(v=>v/(Math.hypot(...a)||1));
  function mesh(make) {
    const data=[];
    function face(color,a,b,c,d) {
      const n=unit(cross(delta(b,a),delta(c,a)));
      for (const v of (d?[a,b,c,a,c,d]:[a,b,c])) data.push(...v,...n,...color);
    }
    // Revolve a profile around an axis perpendicular to the table.
    function lathe(x,y,profile,count=16) {
      const point=([r,z],i)=>[x+r*Math.cos(i*tau/count),y+r*Math.sin(i*tau/count),z];
      for(let i=0;i<count;i++) for(let j=1;j<profile.length;j++){
        const a=profile[j-1], b=profile[j];
        face(b[2],point(a,i),point(a,i+1),point(b,i+1),point(b,i));
      }
    }
    function bevel(poly,z,h,c,top=c) {
      const cx=poly.reduce((s,p)=>s+p[0],0)/poly.length, cy=poly.reduce((s,p)=>s+p[1],0)/poly.length;
      const crown=poly.map(([x,y])=>[x*.83+cx*.17,y*.83+cy*.17,z+h]);
      poly.forEach((p,i)=>{
        const j=(i+1)%poly.length;
        face(c,[...p,z],[...poly[j],z],crown[j],crown[i]);
        face(top,crown[i],crown[j],[cx,cy,z+h+.55]);
      });
    }
    make(face,lathe,bevel);
    return new Float32Array(data);
  }

  function sword(dark) {
    return mesh((face,lathe,bevel)=>{
      const steel=dark?[.17,.18,.21]:[.62,.68,.74];
      const bevelSteel=dark?[.29,.32,.36]:[.78,.8,.81];
      const polish=dark?[.64,.58,.53]:[.97,.96,.89];
      const recess=dark?[.06,.045,.045]:[.38,.42,.47];
      const mount=dark?[.39,.23,.15]:[.49,.39,.26];
      const wire=dark?[.78,.45,.24]:[.78,.63,.4];
      const stone=dark?[.69,.044,.022]:[.21,.34,.39];

      // A lenticular section at the shoulder gives way to a diamond point.
      // The fuller closes gradually before the tip. Width and thickness taper separately.
      const sections=[[-121,5.85,1.85,1],[-115,5.65,1.85,1],[-113,5.28,1.77,1],
        [-93,4.65,1.57,.82],[-81,3.94,1.38,.42],[-75,3.48,1.25,0],[-67,2.65,1,0],[-54.5,.02,.01,0]];
      const ribs=[-1,-.91,-.68,-.25,-.19,-.12,0,.12,.19,.25,.68,.91,1];
      const colors=[polish,bevelSteel,steel,bevelSteel,recess,steel,steel,recess,bevelSteel,steel,bevelSteel,polish];
      const blade=sections.map(([y,w,h,f])=>ribs.map(k=>{
        const x=Math.abs(k);
        const z= x<.2 ? 1-(x<.13?.32:0)*f : x<.26?.965:x<.7?.54:x<.95?.19:0;
        return [w*k,y,2+h*z];
      }));
      for(let i=1;i<blade.length;i++) for(let j=0;j<ribs.length-1;j++)
        face(i>5 && (j===4||j===7)?steel:colors[j],blade[i-1][j],blade[i-1][j+1],blade[i][j+1],blade[i][j]);

      // Turned grip with individual raised leather bindings and metal ferrules.
      function grip(y0,y1,r0,r1,c) {
        const point=(i,y,r)=>[Math.cos(i*tau/12)*r,y,3.3+Math.sin(i*tau/12)*r];
        for(let i=0;i<12;i++) face(c,point(i,y0,r0),point(i+1,y0,r0),point(i+1,y1,r1),point(i,y1,r1));
      }
      for(let i=0;i<9;i++) {
        const y=-141+i*2, r=2.24+.4*Math.sin(i*.37);
        grip(y,y+.55,r-.32,r,leather);
        grip(y+.55,y+2,r,r-.3,[.135,.082,.054]);
      }
      for(const y of [-141,-125.5]){
        grip(y,y+1.1,2.65,3.1,mount);
        grip(y+1.1,y+1.65,3.1,2.95,wire);
        grip(y+1.65,y+2,2.95,2.4,iron);
      }
      // Swept quillons with chamfered ends and contrasting brass borders.
      for(const side of [-1,1]) {
        const arm=[[0,-120.8,3.6],[5,-120.8,3.1],[8,-121.4,2.2],[12,-122.6,1.72],
          [15,-124.1,1.45],[16,-124.6,1.67],[17.8,-125.2,2.1],[19,-125.8,1.26]];
        const strip=arm.map(([x,y,w])=>[-1,-.71,-.31,.34,.74,1].map((v,i)=>
          [side*(x+v*w*x/48),y+v*w,[2,4.4,5.1,5.4,4.4,2][i]]));
        for(let i=1;i<arm.length;i++) for(let j=0;j<5;j++)
          face(i===6?wire:[mount,wire,mount,iron,wire][j],strip[i-1][j],strip[i][j],strip[i][j+1],strip[i-1][j+1]);
        for(const x of [7,10,13]) lathe(side*x,-121.2-(x-7)*.39,[[.54,5],[.38,5.7,wire],[0,5.9,mount]],6);
        bevel([[0,-117],[side*4.6,-119],[side*1.4,-114],[0,-111]],3.88,.55,mount,wire);
      }
      // Wheel pommel, punched rosette, darkened bezel and garnet or smoky quartz.
      lathe(0,-145,[[5.25,2],[5.15,4.3,iron],[4.5,5.5,wire],[4,5.7,mount],
        [3.6,5.45,iron],[3.25,5.6,wire],[2.7,6.1,mount],[0,6.6,iron]],16);
      for(let i=0;i<8;i++) {
        const a=i*tau/8;
        bevel([[0,0],[-.38,1.18],[0,i%2?2:2.8],[.38,1.18]].map(([x,y])=>
          [x*Math.cos(a)-y*Math.sin(a),-145+x*Math.sin(a)+y*Math.cos(a)]),6.3,.36,mount,wire);
      }
      lathe(0,-121,[[4.65,4.7],[4,5.75,mount],[3.55,6.3,wire],[3.05,6.38,iron],
        [2.7,6.86,wire],[2.5,7,iron],[1.64,8.3,stone],[0,8.55,stone]],10);
    });
  }

  function metal() {
    return mesh((face,lathe)=>{
      lathe(0,0,[[157,-9],[157,-4,iron],[156,0,brass],[154,2,gold],[152,1,brass],[151,0,iron]],96);
      lathe(0,0,[[52,0],[51,3,brass],[49,5,gold],[47,5,brass],[46,1,iron]],72);
      for(let i=0;i<12;i++) {
        const a=tau*(i+.5)/12;
        lathe(143*Math.sin(a),143*Math.cos(a),[[2.8,0],[2.2,2,brass],[0,3,gold]],8);
      }
    });
  }

  const vertex=`
    attribute vec3 position, normal, dye;
    uniform float angle, lift, roll, tilt, yaw;
    varying vec3 N,C,P;
    mat3 rz(float a) {float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
    mat3 ry(float a) {float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
    void main(){
      mat3 local=rz(angle)*ry(roll);
      mat3 camera=ry(yaw);
      vec3 world=local*position+vec3(0.,0.,lift);
      vec3 v=camera*world;
      float z=v.z*cos(tilt)+v.y*sin(tilt);
      float y=v.y*cos(tilt)-v.z*sin(tilt);
      gl_Position=vec4(v.x/160.,-y/128.,-z/400.,1.);
      N=camera*local*normal; C=dye; P=position;
    }`;
  const fragment=`
    precision highp float;
    varying vec3 N,C,P;
    uniform vec3 key;
    uniform float glow, tarnish, shade, weapon;
    float hash(vec2 v) {
      vec3 p=fract(vec3(v.xyx)*vec3(.1031,.11369,.13787));
      p+=dot(p,p.yzx+19.19);
      return fract((p.x+p.y)*p.z);
    }
    float noise(vec2 p) {
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      if(shade>.5){gl_FragColor=vec4(.023,.012,.006,.74);return;}
      vec3 eye=vec3(0.,.6,.8);
      vec3 n=normalize(N);
      if(dot(n,eye)<0.) n=-n;
      vec2 uv=P.xy;
      float fine=noise(uv*4.);
      float patina=noise(uv*.34);
      float brush=noise(uv*vec2(6.,.21));
      float streak=brush-.5;
      vec3 keyDir=normalize(key);
      n=normalize(n+vec3(.065*streak,.042*(fine-.5),0.));
      vec3 reflected=reflect(-eye,n);
      // Cool sky, warm horizon and narrow highlights from the surrounding braziers.
      float h=reflected.y+.38*keyDir.x+.13*sin(uv.y*.079+keyDir.x*3.)+.12*reflected.x;
      float line=exp(-abs(h+.49)*18.);
      float sweep=exp(-abs(h+.18)*6.);
      float fire=pow(max(0.,dot(reflected,normalize(vec3(.75,.41,.54)))),15.);
      float gleam=pow(max(0.,dot(reflected,keyDir)),32.);
      vec3 base=C;
      if(tarnish>0. && P.y>-119.) {
        float d=tarnish*85.-(P.y+120.)+6.*patina;
        base=mix(base,vec3(.1,.085,.087),smoothstep(-5.,4.,d));
        base+=vec3(.84,.20,.04)*exp(-abs(d+1.)*.83);
      }
      float steel=step(.5,weapon)*step(-114.,P.y);
      float diffuse=.36+.48*max(0.,dot(n,keyDir))+.14*max(0.,dot(n,vec3(.8,.42,.4)));
      vec3 hue=base*(diffuse+.17*patina+.12*streak+.11*(fine-.5));
      hue*=mix(.96,1.02+.22*smoothstep(-.3,.3,h),steel);
      hue+=vec3(.84,.92,1.)*(.38*line+.19*sweep+.55*gleam)*(.09+base);
      hue+=vec3(1.,.54,.19)*(.36*fire+.08*patina)*(.25+base);
      if(weapon>.5 && C.r>.55 && C.g<.1) hue+=vec3(.34,.035,.009)*smoothstep(.22,.9,n.x+n.z);
      hue+=glow*vec3(1.,.79,.45)*(.22+base*.85);
      gl_FragColor=vec4(hue,1.);
    }`;

  function forge(canvas) {
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
    if(!gl) return null;
    const program=gl.createProgram();
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const u={};
    for(const name of ['angle','lift','roll','tilt','yaw','key','glow','tarnish','shade','weapon']) u[name]=gl.getUniformLocation(program,name);
    const attributes=['position','normal','dye'].map(k=>gl.getAttribLocation(program,k));
    function upload(data,weapon=1) {
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      return (angle=0,lift=0,roll=0,glow=0,tarnish=0,shade=0)=>{
        gl.uniform1f(u.weapon,weapon);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        attributes.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,12*i);});
        for(const [name,value] of Object.entries({angle,lift,roll,glow,tarnish,shade})) gl.uniform1f(u[name],value);
        gl.drawArrays(gl.TRIANGLES,0,data.length/9);
      };
    }
    const rim=upload(metal(),0), blades={white:upload(sword(false)),black:upload(sword(true))};
    return (state,t,view)=>{
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.tilt,.6435+view.pitch); gl.uniform1f(u.yaw,view.yaw);
      gl.uniform3f(u.key,-.62+view.x*.85+.24*Math.sin(t/2300),-.36+view.y*.65,.95);
      rim();
      state.seats.forEach((color,i)=>{
        if(!color) return;
        const angle=tau*i/12, age=t-state.placed[i];
        const f=Math.max(0,1-age/550), z=94*f*f;
        const heat=state.win ? Math.max(0,1-Math.abs(t-state.end-680-i*57)/320) : 0;
        const change=state.betrayal===i && age<1140;
        const fall=change ? Math.max(0,(age-500)/610) : 0;
        const glow=heat+.35*Math.max(0,1-Math.abs(age-550)/180);
        blades[color](angle,-6,0,0,0,1);
        blades[change?'white':color](angle,z,.99*f,glow,fall);
      });
    };
  }
  // Same geometry for browsers that disable WebGL (including offline WebViews).
  function software(canvas) {
    const ctx=canvas.getContext('2d');
    if(!ctx) return null;
    const ring=metal(), blades={white:sword(false),black:sword(true)};
    const rgb=c=>'rgb('+c.map(x=>Math.min(255,Math.round(x*255))).join(',')+')';
    return (state,t,view)=>{
      const scale=canvas.width/320;
      ctx.setTransform(scale,0,0,scale,160*scale,160*scale);
      ctx.clearRect(-160,-160,320,320);
      const light=unit([-.62+view.x*.85+.24*Math.sin(t/2300),-.36+view.y*.65,.95]);
      const half=unit([light[0],light[1]+.6,light[2]+.8]);
      function draw(data,a=0,z=0,roll=0,heat=0,change=0) {
        const ca=Math.cos(a),sa=Math.sin(a),cr=Math.cos(roll),sr=Math.sin(roll);
        function rot(i) {
          const x=cr*data[i]+sr*data[i+2], y=data[i+1];
          return [x*ca-y*sa,x*sa+y*ca,cr*data[i+2]-sr*data[i]];
        }
        const faces=[];
        for(let i=0;i<data.length;i+=27) {
          const p=rot(i), q=rot(i+9), r=rot(i+18), n=rot(i+3);
          const dot=v=>Math.abs(n[0]*v[0]+n[1]*v[1]+n[2]*v[2]);
          const lit=.48+.65*dot(light)+.54*Math.pow(dot(half),24)+heat;
          const c=change>0 && data[i+1]>-110 && data[i+1]<-116+change*76?enamel:[data[i+6],data[i+7],data[i+8]];
          faces.push({p,q,r,depth:p[2]+q[2]+r[2],color:rgb(c.map(v=>v*lit))});
        }
        faces.sort((a,b)=>a.depth-b.depth);
        ctx.lineWidth=.29;ctx.lineJoin='round';
        for(const {p,q,r,color} of faces) {
          ctx.fillStyle=ctx.strokeStyle=color;
          ctx.beginPath();ctx.moveTo(p[0],p[1]-.75*(p[2]+z));
          ctx.lineTo(q[0],q[1]-.75*(q[2]+z));ctx.lineTo(r[0],r[1]-.75*(r[2]+z));
          ctx.closePath();ctx.fill();ctx.stroke();
        }
      }
      draw(ring);
      state.seats.forEach((color,i)=>{
        if(!color)return;
        const age=t-state.placed[i], f=Math.max(0,1-age/550);
        const heat=state.win?Math.max(0,1-Math.abs(t-state.end-680-i*57)/320):0;
        const change=state.betrayal===i && age<1140;
        draw(blades[change?'white':color],tau*i/12,94*f*f,.99*f,heat,change?(age-500)/610:0);
      });
    };
  }
  return {forge,software};

})();
