// Articulated siege pieces. All world positions use the 1180 × 664 board grid.
window.CitadelTrebuchets = (() => {
  'use strict';
  // Ground contact and width, ordered by deployment. Keep the wheel and card column clear.
  const sites = [[461,163,48],[420,186,47],[451,213,47],[410,242,53],
    [363,263,55],[319,289,60],[490,126,38],[365,217,45],[270,296,53],
    [307,255,44],[396,158,39],[446,124,37]];
  const order = sites.map((_,i)=>i).sort((i,j)=>sites[i][1]-sites[j][1]);
  const parts={};
  function load(src) {
    const img=new Image();
    img.src=src;
    return img.decode().then(()=>img);
  }

  // Clip the photographed timbers once at load. The openings between the
  // struts show the terrain, and the moving beam passes behind the near post.
  function piece(img, outline) {
    const tile=document.createElement('canvas');
    tile.width=tile.height=384;
    const c=tile.getContext('2d');
    c.scale(384/2048,384/2048);
    c.clip(new Path2D(outline),'evenodd');
    c.drawImage(img,0,0,2048,2048);
    return tile;
  }
  const near='M713 357L727 354L727 282L745 250L867 255L903 295L905 414L1271 1560L1153 1586L883 713L885 1431L762 1430L754 982L618 1561L518 1553L743 713L748 512L600 883L566 867L724 404L713 400Z';
  const ready=Promise.all([load('assets/trebuchet-base.webp'),load('assets/trebuchet-arm.webp')]).then(([base,arm])=>{
    parts.body=piece(base,
      'M1140 323L1070 302L1070 289L1093 283L1093 242L1071 228L1071 221L1161 221L1168 185L1281 187L1288 221L1299 223L1312 334L1644 1332Q1844 1211 1918 1468L1964 1490L1960 1596L1917 1617L1862 1607L1576 1750L1566 1810L1512 1840L1370 1790C1353 2010 1057 1950 1038 1669L920 1599L628 1605L556 1655L491 1627L494 1535L533 1513L537 1429L457 1392C459 1596 188 1582 213 1286L98 1235L98 1146L198 1149L217 1046L266 954L444 928L511 916L530 855L569 852L724 407L711 359L725 355L727 280L759 249L873 253L978 271L977 288L955 294L955 337L978 351L903 344L905 414L993 697Z'+
      'M675 849L744 665L745 723L704 864Z M884 730L929 854L893 940L887 937Z M1079 746L1157 541L1156 763Z M1038 824L1156 858L1150 1176Z M1277 567L1357 810L1332 805Z M1276 891L1346 1190L1277 1206Z M1359 914L1394 925L1515 1272L1435 1205Z M1281 954L1284 1203L1335 1193Z M898 1168L1009 1195L1048 1290L897 1247Z M889 1315L1064 1310L1114 1453L891 1362Z M532 1267L593 1133L641 1113L609 1245Z M1398 1371L1481 1335L1700 1408L1510 1484L1371 1435Z');
    parts.post=piece(base,near);
    parts.beam=piece(arm,'M108 265L151 249L225 273L553 435L590 439L600 457L1001 643L1041 647L1053 666L1180 728L1212 722L1380 804L1547 901L1596 930L1742 985L1804 1033L1784 1164L1731 1179L1688 1201L1612 1172L1511 1116L1440 1097L1268 994L1246 996L944 813L918 811L528 569L493 548L190 355L110 320Z');
    parts.weight=piece(arm,'M1324 1366L1435 1328L1604 1268L1949 1384L1935 1713L1669 1853L1322 1694Z');
    parts.cup=piece(arm,'M148 889L180 904L190 959L214 937L215 870L237 866L270 932L257 1001L207 1017L160 1003L129 962Z');
    return true;
  }).catch(()=>false);

  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  // Projection of a rigid arm rotating in the vertical plane. The two
  // suspension points travel in opposite directions about the same axle.
  function pose(i,t) {
    const [x,y,w]=sites[i];
    const approach=1-smooth((t+1.65)/.64);
    const kick=t>0 ? Math.sin(t*34)*Math.exp(-t*9) : 0;
    const cx=x+w*(approach*.34+.035*kick), cy=y-w*(.78-.12*approach-.014*kick);
    const swing=smooth((t+.43)/.57);
    const a=.22+2.22*swing-2.22*smooth((t-.58)/2.25);
    const dx=.83*Math.cos(a),dy=.36*Math.cos(a)-.93*Math.sin(a);
    const tipX=cx+w*.76*dx,tipY=cy+w*.76*dy;
    const rope=.06+2.57*smooth((t+.23)/.43)-2.57*smooth((t-.22)/.68);
    return {cx,cy,w,dx,dy,tipX,tipY,x:tipX+w*.36*Math.sin(rope),
      y:tipY+w*.36*Math.cos(rope),weightX:cx-w*.37*dx,weightY:cy-w*.37*dy};
  }
  function draw(c,i,t,staticPose=false) {
    const s=pose(i,t);
    const {cx,cy,w,dx,dy,tipX,tipY,x,y,weightX,weightY}=s;
    if (!parts.body || (!staticPose && t < -1.72)) return s;
    c.save();
    c.globalCompositeOperation='source-over';
    c.globalAlpha=staticPose?1:smooth((t+1.72)/.36);
    const tile=(img,x,y,size,ox,oy)=>c.drawImage(img,x-size*ox/2048,y-size*oy/2048,size,size);
    function line(x0,y0,x1,y1,color) {
      c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.strokeStyle=color;c.lineWidth=w*.019;c.stroke();
    }
    c.save(); c.translate(cx,cy+w*.73); c.rotate(.17); c.scale(1,.34);
    const shade=c.createRadialGradient(0,0,0,0,0,w*.66);
    shade.addColorStop(0,'#070302ee'); shade.addColorStop(.61,'#0b0604b0'); shade.addColorStop(1,'#10070100');
    c.fillStyle=shade;c.fillRect(-w,-w,2*w,2*w);c.restore();
    tile(parts.body,cx,cy,w*1.05,1040,270);
    const sway=.11*w*Math.sin(7*t)*Math.exp(-3*Math.max(0,t));
    const bob=staticPose?0:sway*smooth((t+.4)/.4);
    line(weightX,weightY,weightX+bob-w*.09,weightY+w*.22,'#281d15');
    line(weightX,weightY,weightX+bob+w*.09,weightY+w*.22,'#544333');
    tile(parts.weight,weightX+bob,weightY+w*.29,w*.79,1630,1550);
    c.save();c.translate(cx,cy);c.rotate(Math.atan2(dy,dx)+2.68);c.scale(Math.hypot(dx,dy),1);
    tile(parts.beam,0,0,w*1.31,1220,860);c.restore();
    tile(parts.post,cx,cy,w*1.05,1040,270);
    line(tipX,tipY,x-w*.037,y,'#c09764');
    line(tipX,tipY,x+w*.037,y,'#886544');
    tile(parts.cup,x,y,w*1.42,200,932);
    c.restore();
    return s;
  }
  return {ready,order,draw,pose};
})();
