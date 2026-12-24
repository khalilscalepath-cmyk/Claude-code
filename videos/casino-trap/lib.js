// Drawing kit: thick-outline flat cartoon style (round heads, capsule arms), all original vector art.
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');const path=require('path');
const FD=p=>{try{return path.dirname(require.resolve(p+'/package.json'))}catch(e){return path.join(process.env.NODE_PATH||'node_modules',p)}};
GlobalFonts.registerFromPath(FD('@fontsource/luckiest-guy')+'/files/luckiest-guy-latin-400-normal.woff2','LG');
GlobalFonts.registerFromPath(FD('@fontsource/patrick-hand')+'/files/patrick-hand-latin-400-normal.woff2','PH');
const W=1920,H=1080,INK='#231b22',TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t)},out=t=>1-Math.pow(1-clamp(t),3);
const pop=t=>{t=clamp(t);if(t<=0)return 0;const c=1.9;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const cv=(w,h)=>{const c=createCanvas(w,h);return[c,c.getContext('2d')]};
function fs(x,f,s=INK,lw=8){if(f){x.fillStyle=f;x.fill()}if(s&&lw){x.strokeStyle=s;x.lineWidth=lw;x.lineJoin='round';x.lineCap='round';x.stroke()}}
const rr=(x,a,b,w,h,r,f,s,lw)=>{x.beginPath();x.roundRect(a,b,w,h,r);fs(x,f,s,lw)};
const circ=(x,a,b,r,f,s,lw)=>{x.beginPath();x.arc(a,b,Math.max(0,r),0,TAU);fs(x,f,s,lw)};
const ell=(x,a,b,rx,ry,f,s,lw,rot=0)=>{x.beginPath();x.ellipse(a,b,Math.max(0,rx),Math.max(0,ry),rot,0,TAU);fs(x,f,s,lw)};
const poly=(x,p,f,s,lw,close=1)=>{x.beginPath();p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));if(close)x.closePath();fs(x,f,s,lw)};
const line=(x,p,s=INK,lw=8)=>{x.beginPath();p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));fs(x,null,s,lw)};
const curve=(x,a,b,c,d,e,f,s=INK,lw=6)=>{x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(c,d,e,f);fs(x,null,s,lw)};
function text(x,s,a,b,size,f='#fff',o={}){x.save();x.translate(a,b);if(o.rot)x.rotate(o.rot);if(o.sc!=null)x.scale(o.sc,o.sc);x.font=`${size}px ${o.font||'LG'}`;x.textAlign=o.al||'center';x.textBaseline='middle';x.lineJoin='round';
  if(o.ow!==0){x.strokeStyle=o.oc||INK;x.lineWidth=o.ow||size*.2;x.strokeText(s,0,0)}x.fillStyle=f;x.fillText(s,0,0);x.restore()}
const grad=(x,a,b,c,d,st)=>{const g=x.createLinearGradient(a,b,c,d);st.forEach((s,i)=>g.addColorStop(Array.isArray(s)?s[0]:i/(st.length-1),Array.isArray(s)?s[1]:s));return g};
const rgrad=(x,a,b,r,st)=>{const g=x.createRadialGradient(a,b,0,a,b,r);st.forEach((s,i)=>g.addColorStop(Array.isArray(s)?s[0]:i/(st.length-1),Array.isArray(s)?s[1]:s));return g};
const glow=(x,a,b,r,c,al=1)=>{x.save();x.globalCompositeOperation='lighter';x.globalAlpha*=al;x.fillStyle=rgrad(x,a,b,r,[c,'rgba(0,0,0,0)']);x.fillRect(a-r,b-r,2*r,2*r);x.restore()};

// ---- characters. Origin = between the feet. ~430 units tall at s=1. ----
const CAST={
 you:{skin:'#f7efe2',shirt:'#2c8c94',pants:'#3a3f5c',shoe:'#f2f2f2',hair:['mess','#5a3524'],hood:1},
 walt:{skin:'#efdcc4',shirt:'#8a5a3a',pants:'#4d4640',shoe:'#3a2a22',hair:['bald','#c9c4bc'],hat:['flat','#6d6a5c'],stache:'#d8d3ca',old:1,coat:'#7a4e33',scarf:'#a8322f',watch:'L'},
 waltY:{skin:'#efdcc4',shirt:'#f4f0e6',pants:'#26232b',shoe:'#1e1a20',hair:['slick','#4b3b30'],stache:'#4b3b30',vest:'#7d1d2b',bow:'#1d1a20'},
 dealer:{skin:'#e8c9a6',shirt:'#f4f0e6',pants:'#26232b',shoe:'#1e1a20',hair:['slick','#241c1c'],vest:'#2b2833',bow:'#b3202e'},
 boss:{skin:'#e9c7a8',shirt:'#2b2b38',pants:'#22222d',shoe:'#15151a',hair:['slick','#1b1719'],tie:'#b3202e',shades:1,suit:1},
 thorp:{skin:'#f3dcc3',shirt:'#54647a',pants:'#3d4857',shoe:'#2a2224',hair:['slick','#2d2322'],glasses:1,tie:'#7b2f2f',suit:1},
 kid:{skin:'#e2b993',shirt:'#e98232',pants:'#4a5a80',shoe:'#f2f2f2',hair:['short','#2b1d18'],hat:['cap','#c93434'],hood:1},
 bro:{skin:'#efdcc4',shirt:'#5d7a4a',pants:'#4d4640',shoe:'#3a2a22',hair:['short','#6b5642'],old:1},
 eng:{skin:'#f1d3b8',shirt:'#e9e4d4',pants:'#5a5148',shoe:'#2a2224',hair:['short','#c08a4a'],tie:'#2c6e7f',stache:'#a87438'},
 prof:{skin:'#f0d4ba',shirt:'#7c5aa6',pants:'#3a3550',shoe:'#2a2224',hair:['bob','#2a1d1b']},
};
const RND=[['#c94f4f','mess','#3a261c'],['#d9a441','bob','#7a3b1e'],['#5b7fc7','short','#1f1818'],['#7a9b57','bald','#8c8378'],['#a65fa8','bun','#c98a3a'],['#e07b52','curly','#4a2c20'],['#4f9d9a','slick','#201a1c'],['#c76b8f','bob','#e0b04e']];
const SK=['#f7efe2','#efd3b4','#d9a77c','#a8714c','#f3dcc3','#7b5038'];
const rando=(i,era)=>{const r=RND[((i%8)+8)%8];if(era){const f=i%3==1;return f?{skin:SK[i%2*4],shirt:['#7d5a86','#a8646e','#5f7f86'][i%3],dress:1,hair:['bun','#5a3a26'],feather:1}:{skin:SK[i%2*4],shirt:'#2a2630',suit:1,pants:'#26232b',shoe:'#151216',hair:['slick','#2a2020'],bow:'#f2eee4',stache:i%2?'#3a2a22':null,hat:i%4==0?['top','#231f29']:null}}
  return{skin:SK[(i*5+2)%6],shirt:r[0],pants:['#3a3f5c','#54463c','#2f2f38'][i%3],shoe:'#2a2224',hair:[r[1],r[2]],tie:i%5==2?'#333':null}};

function arm(x,sx,sy,hx,hy,col,skin,bend,o={}){const L=66;let dx=hx-sx,dy=hy-sy,d=Math.hypot(dx,dy)||1,m=L*2-2;if(d>m){dx*=m/d;dy*=m/d;hx=sx+dx;hy=sy+dy;d=m}
  const h=Math.sqrt(Math.max(0,L*L-d*d/4)),ex=sx+dx/2-dy/d*h*bend,ey=sy+dy/2+dx/d*h*bend;
  for(const[c,w]of[[INK,49],[col,34]]){x.beginPath();x.moveTo(sx,sy);x.lineTo(ex,ey);x.lineTo(hx,hy);x.strokeStyle=c;x.lineWidth=w;x.lineCap='round';x.lineJoin='round';x.stroke()}
  const a=Math.atan2(hy-ey,hx-ex);curve(x,ex-7,ey-4,ex,ey+4,ex+8,ey-3,'rgba(30,20,35,.35)',4);
  x.save();x.translate(hx+Math.cos(a)*13,hy+Math.sin(a)*13);x.rotate(a);
  if(o.watch){rr(x,-24,-21,15,42,5,'#6b4327',INK,5);x.save();x.translate(-16,0);circ(x,0,0,12,'#e8c65a',INK,4);circ(x,0,0,7,'#fffbe8',null);x.restore()}
  if(o.point){rr(x,8,-9,34,17,8,skin,INK,6)}
  circ(x,6,0,22,skin,INK,7);
  if(o.fist){line(x,[[14,-9],[21,-8]],INK,4);line(x,[[15,1],[23,1]],INK,4);line(x,[[13,10],[21,9]],INK,4)}
  if(o.open){for(const q of[-.9,-.3,.3,.9]){x.save();x.rotate(q);rr(x,18,-7,27,14,7,skin,INK,6);x.restore()}circ(x,6,0,19,skin,null)}
  x.restore();return[hx+Math.cos(a)*18,hy+Math.sin(a)*18,a]}

function hairBack(x,h){if(!h)return;const[c,k]=h;if(c=='bob'){x.beginPath();x.moveTo(-104,70);x.bezierCurveTo(-135,-60,-90,-118,0,-116);x.bezierCurveTo(90,-118,135,-60,104,70);x.closePath();fs(x,k,INK,8)}
  if(c=='bun'){circ(x,10,-122,40,k,INK,8)}if(c=='curly'){for(let i=0;i<9;i++){const a=Math.PI+i/8*Math.PI;circ(x,Math.cos(a)*92,Math.sin(a)*92-4,34,k,INK,8)}}}
function hairFront(x,h){if(!h)return;const[c,k]=h;const cap=(f)=>{x.beginPath();f();x.closePath();fs(x,k,INK,8)};
  if(c=='mess')cap(()=>{x.moveTo(-97,-14);x.lineTo(-78,-34);x.lineTo(-66,-14);x.lineTo(-40,-46);x.lineTo(-18,-24);x.lineTo(14,-52);x.lineTo(40,-28);x.lineTo(66,-48);x.lineTo(80,-18);x.lineTo(97,-16);x.bezierCurveTo(98,-70,70,-104,34,-108);x.lineTo(44,-134);x.lineTo(4,-112);x.lineTo(-14,-140);x.lineTo(-32,-108);x.lineTo(-66,-118);x.bezierCurveTo(-88,-92,-104,-54,-97,-14)});
  if(c=='short')cap(()=>{x.moveTo(-97,-8);x.bezierCurveTo(-84,-50,-40,-56,0,-54);x.bezierCurveTo(44,-54,84,-46,97,-8);x.bezierCurveTo(104,-70,60,-108,0,-106);x.bezierCurveTo(-60,-108,-104,-70,-97,-8)});
  if(c=='slick'){cap(()=>{x.moveTo(-98,4);x.bezierCurveTo(-84,-30,-60,-58,-34,-62);x.bezierCurveTo(10,-40,60,-40,96,-10);x.bezierCurveTo(108,-74,60,-116,-8,-112);x.bezierCurveTo(-70,-112,-112,-60,-98,4)});curve(x,-34,-62,0,-92,50,-86,'rgba(255,255,255,.25)',6)}
  if(c=='bob')cap(()=>{x.moveTo(-99,0);x.bezierCurveTo(-80,-20,-50,-34,-30,-56);x.bezierCurveTo(10,-30,60,-26,99,0);x.bezierCurveTo(112,-70,60,-112,0,-110);x.bezierCurveTo(-60,-112,-112,-70,-99,0)});
  if(c=='bun'||c=='curly')cap(()=>{x.moveTo(-97,-14);x.bezierCurveTo(-60,-66,60,-66,97,-14);x.bezierCurveTo(100,-74,58,-106,0,-106);x.bezierCurveTo(-58,-106,-100,-74,-97,-14)});
  if(c=='bald'){for(const q of[-1,1]){x.beginPath();x.moveTo(q*70,-66);x.bezierCurveTo(q*108,-50,q*116,10,q*94,34);x.bezierCurveTo(q*86,6,q*84,-30,q*70,-66);x.closePath();fs(x,k,INK,7)}}}
function hat(x,h){if(!h)return;const[c,k]=h;
  if(c=='flat'){x.beginPath();x.moveTo(-108,-34);x.bezierCurveTo(-116,-100,-50,-134,14,-126);x.bezierCurveTo(74,-122,116,-86,110,-40);x.bezierCurveTo(60,-60,-50,-58,-108,-34);x.closePath();fs(x,k,INK,9);
    x.beginPath();x.moveTo(-104,-38);x.bezierCurveTo(-40,-66,60,-66,108,-42);x.bezierCurveTo(140,-30,146,-14,128,-10);x.bezierCurveTo(70,-38,-40,-36,-104,-14);x.closePath();fs(x,'#5a574b',INK,8);
    x.save();x.globalAlpha=.25;for(let i=-3;i<4;i++)line(x,[[i*28,-118+Math.abs(i)*8],[i*34,-62]],INK,3);x.restore();curve(x,-80,-76,-60,-108,-20,-114,'rgba(255,255,255,.28)',7)}
  if(c=='cap'){x.beginPath();x.moveTo(-100,-30);x.bezierCurveTo(-104,-120,104,-120,100,-30);x.closePath();fs(x,k,INK,9);x.beginPath();x.moveTo(20,-40);x.bezierCurveTo(80,-56,150,-40,156,-20);x.bezierCurveTo(110,-20,60,-22,16,-20);x.closePath();fs(x,'#9c2525',INK,8)}
  if(c=='top'){rr(x,-68,-206,136,150,8,k,INK,9);rr(x,-68,-88,136,26,2,'#7d1d2b',INK,6);ell(x,0,-58,118,20,k,INK,9);curve(x,-46,-190,-50,-150,-46,-100,'rgba(255,255,255,.2)',8)}}

function face(x,f,t,o){const lk=(f.look||0)*16,ly=(f.lookY||0)*12,L=-34+lk,R=36+lk,Y=8+ly,bl=((t*1000+1500+(o.seed||0)*777)%3700)<130&&!f.noblink;
  x.lineCap='round';let e=f.eyes||'dot';if(bl&&['dot','half','wide'].includes(e))e='closed';
  for(const[q,X]of[[-1,L],[1,R]]){
    if(e=='dot'){ell(x,X,Y,9,13,INK,null);circ(x,X+3,Y-5,3.4,'#fff',null)}
    if(e=='half'){x.beginPath();x.moveTo(X-20,Y);x.lineTo(X+20,Y);x.arc(X,Y,15,0,Math.PI);x.closePath();fs(x,INK,null);line(x,[[X-22,Y],[X+22,Y]],INK,7)}
    if(e=='closed')curve(x,X-17,Y,X,Y+11,X+17,Y,INK,7);
    if(e=='happy')curve(x,X-18,Y+6,X,Y-20,X+18,Y+6,INK,7.5);
    if(e=='wide'){circ(x,X,Y,24,'#fff',INK,6);circ(x,X+(f.look||0)*8,Y+(f.lookY||0)*8,8+(f.pup||0),INK,null)}
    if(e=='squint'){line(x,[[X-16*q,Y-10],[X+8*q,Y],[X-16*q,Y+10]],INK,7.5)}
    if(e=='glaze'){circ(x,X,Y,23,'#fff',INK,6);circ(x,X,Y,12,o.glaze||'#ffcf4a',INK,4);circ(x,X+4,Y-4,4,'#fff',null)}
    if(e=='sad'){ell(x,X,Y+2,9,11,INK,null);circ(x,X+3,Y-3,3,'#fff',null);line(x,[[X-16,Y-6+(q<0?6:-6)],[X+16,Y-6+(q<0?-6:6)]],INK,6)}
    const b=f.brow;if(b!=null&&b!==false){const by=Y-34+(f.browY||0);let a=0;if(b=='angry')a=.38;if(b=='sad')a=-.38;if(b=='up'){a=-.1}
      const yy=by-(b=='up'?10:0)-(b=='one'&&q>0?16:0);line(x,[[X-18,yy+(q<0?-1:1)*Math.sin(a)*18],[X+18,yy+(q<0?1:-1)*Math.sin(a)*18]],o.old?(o.browc||'#a39c92'):INK,o.old?9:7)}
    if(f.bags||o.old)curve(x,X-12,Y+22,X,Y+28,X+12,Y+22,'rgba(60,40,60,.4)',4)}
  if(o.glasses){for(const X of[L,R]){rr(x,X-29,Y-24,58,48,14,'rgba(255,255,255,.25)',INK,9)}line(x,[[L+29,Y-6],[R-29,Y-6]],INK,7);line(x,[[L-29,Y-6],[-94,Y-12]],INK,6);line(x,[[R+29,Y-6],[94,Y-12]],INK,6)}
  if(o.shades){for(const X of[L,R]){rr(x,X-31,Y-18,62,38,12,'#17141b',INK,6);line(x,[[X-16,Y-8],[X-4,Y-8]],'rgba(255,255,255,.4)',5)}line(x,[[L,Y-14],[R,Y-14]],INK,8)}
  if(f.blush){for(const X of[L-22,R+22])ell(x,X,Y+28,15,8,'rgba(232,96,96,.35)',null)}
  const mx=2+lk,my=52+ly;let m=f.mouth||'flat';if(f.talk)m=['talk1','talk2','flat','talk2','talk1','talk3'][Math.floor(t*8.5+(o.seed||0))%6];
  if(o.stache)x.translate(0,8);
  if(m=='flat')line(x,[[mx-15,my],[mx+15,my]],INK,7);
  if(m=='smile')curve(x,mx-24,my-5,mx,my+18,mx+24,my-5,INK,7);
  if(m=='smirk')curve(x,mx-18,my+3,mx+10,my+10,mx+26,my-10,INK,7);
  if(m=='frown')curve(x,mx-22,my+10,mx,my-12,mx+22,my+10,INK,7);
  if(m=='wob'){x.beginPath();x.moveTo(mx-26,my+4);for(let i=0;i<5;i++)x.quadraticCurveTo(mx-21+i*11,my+(i%2?14:-8),mx-15+i*11,my+4);fs(x,null,INK,6)}
  if(m=='grin'||m=='scream'||m=='talk1'||m=='talk2'||m=='talk3'||m=='o'){const w={grin:32,scream:31,talk1:18,talk2:14,talk3:20,o:13}[m],h={grin:30,scream:46,talk1:17,talk2:9,talk3:24,o:17}[m];x.save();const mp=()=>{x.beginPath();if(m=='grin'||m=='talk3'||m=='talk1'){x.moveTo(mx-w,my-8);x.quadraticCurveTo(mx,my-2,mx+w,my-8);x.bezierCurveTo(mx+w,my+h,mx-w,my+h,mx-w,my-8)}else x.ellipse(mx,my+h*.35,w,h*.75,0,0,TAU);x.closePath()};mp();x.fillStyle='#5a1b26';x.fill();x.save();x.clip();ell(x,mx,my+h*.95,w*.8,h*.42,'#e0707a',null);if(m=='grin'||m=='scream')x.fillStyle='#fff',x.fillRect(mx-w,my-(m=='scream'?h*.45:12),2*w,m=='scream'?13:12);x.restore();mp();fs(x,null,INK,6.5);x.restore()}
  if(o.stache){x.translate(0,-8);x.beginPath();x.moveTo(mx,my-20);x.bezierCurveTo(mx+20,my-34,mx+44,my-18,mx+50,my+4);x.bezierCurveTo(mx+30,my-2,mx+14,my+2,mx,my-6);x.bezierCurveTo(mx-14,my+2,mx-30,my-2,mx-50,my+4);x.bezierCurveTo(mx-44,my-18,mx-20,my-34,mx,my-20);x.closePath();fs(x,o.stache,INK,6)}
  if(f.sweat){for(const[a,b,z]of[[82,-20,1],[-86,4,.8]]){x.save();x.translate(a,b+((t*30+a)%26));x.scale(z,z);x.beginPath();x.moveTo(0,-18);x.bezierCurveTo(16,6,10,16,0,16);x.bezierCurveTo(-10,16,-16,6,0,-18);x.closePath();fs(x,'#9fd8ee',INK,5);x.restore()}}
  if(f.tear){x.save();x.translate(R+4,Y+18+((t*26)%44));ell(x,0,0,6,9,'#9fd8ee',INK,4);x.restore()}}

function char(x,who,o={}){const c=typeof who=='string'?CAST[who]:who,t=(o.t||0)+(o.seed||0)*.73,s=o.s||1;x.save();x.translate(o.x,o.y);x.scale(o.flip?-s:s,s);if(o.lean)x.rotate(o.lean);
  const br=Math.sin(t*2.3)*2.4,hb=(o.bounce?-Math.abs(Math.sin(t*o.bounce))*26:0);x.translate(0,hb);const sit=o.sit;
  if(!o.noshadow&&!sit){x.save();x.translate(0,-hb);ell(x,0,4,95,15,'rgba(20,10,25,.32)',null);x.restore()}
  const A=o.armL||[-26,92],B=o.armR||[26,92],shY=-226+br*.5;
  const wk=o.walk?Math.sin(t*o.walk):0;
  // legs
  if(!o.bust){const pc=c.pants||'#444';
    if(c.dress){x.beginPath();x.moveTo(-52,-140);x.lineTo(52,-140);x.lineTo(86,-4);x.lineTo(-86,-4);x.closePath();fs(x,c.shirt,INK,8)}
    else if(sit){for(const q of[-1,1]){rr(x,q*34-28+(q>0?6:-6),-112,58,44,20,pc,INK,8);rr(x,q*38-22,-92,46,86,14,pc,INK,8);ell(x,q*40+4,-4,34,16,c.shoe,INK,7)}}
    else for(const q of[-1,1]){const lift=Math.max(0,q*wk)*26,sw=q*wk*22;ell(x,q*32+sw*1.1+6,-8-lift,34,15,c.shoe,INK,7);poly(x,[[q*31-27,-122],[q*31+27,-122],[q*32+25+sw,-14-lift],[q*32-25+sw,-14-lift]],pc,INK,8);line(x,[[q*31+q*4,-100],[q*32+q*5+sw,-32-lift]],'rgba(20,15,30,.25)',4)}}
  const behind=(w)=>o.armBack&&o.armBack.includes(w);const sl=c.coat||c.shirt;const wat=w=>(c.watch==w||o.watch==w)&&!o.nowatch;
  const drawArm=(w)=>{const sx=w=='L'?-60:60,T=w=='L'?A:B;const h=arm(x,sx,shY,sx+T[0],shY+T[1],sl,c.skin,(w=='L'?1:-1)*(o['bend'+w]||(T[1]<0?-1:1)),{watch:wat(w),point:o.point==w,fist:o.fist==w||o.fist=='LR',open:o.open==w||o.open=='LR'});const hd=o['hold'+w];if(hd){x.save();x.translate(h[0],h[1]);if(o.flip&&o.unflip)x.scale(-1,1);hd(x,h[2]);x.restore()}};
  if(behind('L'))drawArm('L');if(behind('R'))drawArm('R');
  // torso
  x.save();x.translate(0,br*.3);const body=()=>{x.beginPath();x.moveTo(-62,-240);x.quadraticCurveTo(0,-256,62,-240);x.lineTo(68,-116);x.quadraticCurveTo(0,-100,-68,-116);x.closePath()};body();x.fillStyle=sl;x.fill();x.save();x.clip();
  if(c.coat){poly(x,[[-26,-260],[26,-260],[20,-90],[-20,-90]],'#d8c9a8',INK,6)}
  if(c.vest){poly(x,[[-80,-260],[-22,-260],[0,-170],[22,-260],[80,-260],[80,-90],[-80,-90]],c.vest,INK,6);for(const q of[-155,-130])circ(x,0,q,4.5,'#e8c65a',null)}
  if(c.suit){poly(x,[[-26,-260],[26,-260],[0,-165]],'#f4f0e6',INK,6);line(x,[[0,-165],[0,-100]],INK,5);line(x,[[-26,-250],[-34,-205],[0,-165],[34,-205],[26,-250]],INK,5)}
  if(c.tie)poly(x,[[-8,-242],[8,-242],[11,-190],[0,-172],[-11,-190]],c.tie,INK,5);
  if(c.hood){curve(x,-44,-250,0,-196,44,-250,'rgba(20,10,30,.45)',8);line(x,[[-16,-222],[-18,-186]],'#f4f0e6',6);line(x,[[16,-222],[18,-190]],'#f4f0e6',6);curve(x,-40,-120,0,-168,40,-120,'rgba(20,10,30,.35)',6)}
  poly(x,[[34,-260],[90,-260],[90,-90],[26,-90]],'rgba(35,15,50,.17)',null);x.restore();body();fs(x,null,INK,8);
  if(c.scarf){rr(x,-52,-262,104,28,13,c.scarf,INK,7);rr(x,12,-246,26,62,8,c.scarf,INK,7)}
  if(c.bow){poly(x,[[-24,-252],[0,-240],[24,-252],[24,-226],[0,-238],[-24,-226]],c.bow,INK,5)}x.restore();
  // head
  x.save();x.translate((o.hx||0),-332+br+(o.hy||0));if(o.tilt)x.rotate(o.tilt);x.scale(o.hs||1,o.hs||1);
  hairBack(x,c.hair);if(c.feather){x.save();x.translate(40,-96);x.rotate(.4);ell(x,0,-44,17,54,'#d8c3e0',INK,7);x.restore()}
  if(o.back){circ(x,0,0,96,c.hair&&c.hair[0]!='bald'?c.hair[1]:c.skin,INK,9);if(c.hair&&c.hair[0]=='bald'){x.save();x.beginPath();x.arc(0,0,94,0,TAU);x.clip();x.fillStyle='#a8a298';x.fillRect(-100,-30,200,92);for(let i=-3;i<4;i++)line(x,[[i*24,20],[i*22,56]],'#8d877d',5);x.restore();circ(x,0,0,96,null,INK,9)}}
  else{circ(x,0,0,96,c.skin,null);x.save();x.beginPath();x.arc(0,0,96,0,TAU);x.clip();x.beginPath();x.rect(-120,-120,240,240);x.arc(-26,-20,104,0,TAU,true);x.fillStyle='rgba(70,35,80,.17)';x.fill('evenodd');if(c.old){x.fillStyle='rgba(120,110,110,.2)';for(let i=0;i<16;i++){x.fillRect(-60+i*8,58+Math.sin(i*2)*9,3,13)}}x.restore();circ(x,0,0,96,null,INK,9);
    x.save();face(x,o.face||{},t,{...c,seed:o.seed||0,glaze:o.glaze});x.restore();hairFront(x,c.hair)}
  hat(x,c.hat);x.restore();
  if(!behind('L')&&!o.noarmL)drawArm('L');if(!behind('R')&&!o.noarmR)drawArm('R');x.restore()}

// ---- props ----
const cup=(x)=>{x.save();x.rotate(0);poly(x,[[-22,-40],[22,-40],[16,20],[-16,20]],'#f3ead8',INK,6);poly(x,[[-21,-20],[21,-20],[18,4],[-18,4]],'#a8322f',INK,5);rr(x,-26,-50,52,14,5,'#fff',INK,6);x.restore()};
const bill=(x,w=120,h=58,v='')=>{rr(x,-w/2,-h/2,w,h,6,'#7fb27a',INK,6);rr(x,-w/2+9,-h/2+9,w-18,h-18,4,null,'#4c7d50',4);circ(x,0,0,h*.27,'#a9cf9c','#4c7d50',4);if(v)text(x,v,0,2,h*.36,'#2f5a38',{ow:0.01})};
function chip(x,a,b,col='#c4303a',s=1,sq=.42){x.save();x.translate(a,b);x.scale(s,s);x.beginPath();x.moveTo(-60,0);x.lineTo(-60,18);x.ellipse(0,18,60,60*sq,0,Math.PI,0,true);x.lineTo(60,0);x.closePath();fs(x,col,INK,7);for(const q of[-38,0,38]){x.fillStyle='#fff';x.fillRect(q-8,10+Math.sqrt(1-(q/62)**2)*60*sq-(q?6:6),16,14)}ell(x,0,0,60,60*sq,col,INK,7);ell(x,0,0,38,38*sq,null,'#fff',5);for(let i=0;i<6;i++){const g=i/6*TAU;ell(x,Math.cos(g)*50,Math.sin(g)*50*sq,8,5,'#fff',null)}x.restore()}
function chips(x,a,b,n,col,s=1){ell(x,a+6*s,b+22*s,74*s,30*s,'rgba(0,0,0,.28)',null);for(let i=0;i<n;i++)chip(x,a+Math.sin(i*2.7)*3*s,b-i*19*s,Array.isArray(col)?col[i%col.length]:col,s)}
function nickel(x,a,b,r,rot=0,sx=1){x.save();x.translate(a,b);x.scale(sx,1);x.rotate(rot);circ(x,0,0,r,'#b9bfca',INK,Math.max(4,r*.07));circ(x,0,0,r*.84,'#cfd5de','#8b93a3',Math.max(2,r*.04));text(x,'5¢',0,r*.05,r*.95,'#7a8292',{ow:.01});x.beginPath();x.arc(0,0,r*.7,3.5,4.6);fs(x,null,'rgba(255,255,255,.8)',r*.08);x.restore()}
function watch(x,a,b,r,h,m,sec=0,rot=0){x.save();x.translate(a,b);x.rotate(rot);for(const q of[-1,1]){poly(x,[[-r*.5,q*r*.8],[r*.5,q*r*.8],[r*.42,q*r*2.6],[-r*.42,q*r*2.6]],'#7a4a2a',INK,r*.06);line(x,[[-r*.36,q*r],[-r*.3,q*r*2.5]],'#c98f5a',r*.025);line(x,[[r*.36,q*r],[r*.3,q*r*2.5]],'#c98f5a',r*.025)}
  rr(x,r*.95,-r*.1,r*.2,r*.2,r*.05,'#d9b24a',INK,r*.05);circ(x,0,0,r,'#e3bd52',INK,r*.07);circ(x,0,0,r*.82,'#fff8e2',INK,r*.04);for(let i=0;i<12;i++){const g=i/12*TAU;line(x,[[Math.cos(g)*r*.68,Math.sin(g)*r*.68],[Math.cos(g)*r*.75,Math.sin(g)*r*.75]],INK,i%3?r*.02:r*.045)}
  ['12','3','6','9'].forEach((n,i)=>{const g=i/4*TAU-Math.PI/2;text(x,n,Math.cos(g)*r*.54,Math.sin(g)*r*.54,r*.2,INK,{ow:.01})});
  const hh=(l,w,g,c)=>line(x,[[0,0],[Math.cos(g-Math.PI/2)*l,Math.sin(g-Math.PI/2)*l]],c,w);hh(r*.38,r*.075,(h%12+m/60)/12*TAU,INK);hh(r*.6,r*.05,m/60*TAU,INK);hh(r*.64,r*.018,sec/60*TAU,'#c4303a');circ(x,0,0,r*.05,'#c4303a',INK,r*.02);
  curve(x,-r*.55,-r*.35,-r*.4,-r*.62,-r*.05,-r*.7,'rgba(255,255,255,.75)',r*.07);x.restore()}
function sym(x,n,a,b,s=1){x.save();x.translate(a,b);x.scale(s,s);if(n=='7'){poly(x,[[-50,-60],[54,-60],[54,-34],[8,62],[-28,62],[14,-28],[-50,-28]],'#d92f3a',INK,8);line(x,[[-38,-48],[34,-48]],'rgba(255,255,255,.55)',6)}
  if(n=='cherry'){curve(x,-26,20,-20,-40,20,-62,'#4d7d3a',8);curve(x,32,24,34,-30,20,-62,'#4d7d3a',8);circ(x,-28,30,28,'#d92f3a',INK,8);circ(x,34,34,28,'#d92f3a',INK,8);ell(x,-37,20,7,5,'#fff',null);ell(x,25,24,7,5,'#fff',null)}
  if(n=='bar'){rr(x,-64,-28,128,56,8,'#26324f',INK,8);text(x,'BAR',0,4,42,'#ffd45c',{ow:6})}
  if(n=='bell'){x.beginPath();x.moveTo(-50,34);x.bezierCurveTo(-34,20,-44,-54,0,-56);x.bezierCurveTo(44,-54,34,20,50,34);x.closePath();fs(x,'#f0bc3c',INK,8);circ(x,0,44,12,'#c98f28',INK,7)}
  if(n=='blank')line(x,[[-46,0],[46,0]],'rgba(60,50,70,.18)',10);x.restore()}

// ---- roulette ----
const ORD=['0','28','9','26','30','11','7','20','32','17','5','22','34','15','3','24','36','13','1','00','27','10','25','29','12','8','19','31','18','6','21','33','16','4','23','35','14','2'];
const ORDE=['0','32','15','19','4','21','2','25','17','34','6','27','13','36','11','30','8','23','10','5','24','16','33','1','20','14','31','9','22','18','29','7','28','12','35','3','26'];
const REDS=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].map(String));
const ncol=n=>n=='0'||n=='00'?'#1f9d55':REDS.has(n)?'#c4303a':'#25212b';
const _w={};function wheelDisc(eu,hi){const k=(eu?1:0)+'_'+(hi||0);if(_w[k])return _w[k];const R=1000,[c,x]=cv(R*2+40,R*2+40);x.translate(R+20,R+20);const O=eu?ORDE:ORD,n=O.length;
  circ(x,0,0,R,grad(x,-R,-R,R,R,['#8a4f28','#5b3018','#9a5a2e']),INK,16);circ(x,0,0,R*.86,'#d9b24a',INK,9);
  O.forEach((q,i)=>{const a0=(i-.5)/n*TAU-Math.PI/2,a1=a0+TAU/n;x.beginPath();x.arc(0,0,R*.84,a0,a1);x.arc(0,0,R*.5,a1,a0,true);x.closePath();fs(x,ncol(q),'#e8cd84',5);if(hi&&ncol(q)!='#1f9d55'){x.fillStyle='rgba(15,8,20,.62)';x.fill()}
    x.save();x.rotate(i/n*TAU);text(x,q,0,-R*.76,R*.092,'#fff',{ow:.01});x.restore()});
  circ(x,0,0,R*.68,null,'#e8cd84',6);circ(x,0,0,R*.5,grad(x,-R*.5,-R*.5,R*.5,R*.5,['#a9683a','#6d3b1e']),INK,9);for(let i=0;i<8;i++){const g=i/8*TAU;line(x,[[0,0],[Math.cos(g)*R*.49,Math.sin(g)*R*.49]],'rgba(40,18,10,.35)',5)}
  circ(x,0,0,R*.2,'#d9b24a',INK,9);for(let i=0;i<4;i++){const g=i/4*TAU+.4;line(x,[[0,0],[Math.cos(g)*R*.3,Math.sin(g)*R*.3]],INK,44);line(x,[[0,0],[Math.cos(g)*R*.3,Math.sin(g)*R*.3]],'#e8c65a',28);circ(x,Math.cos(g)*R*.3,Math.sin(g)*R*.3,28,'#f3d98a',INK,8)}circ(x,0,0,R*.08,'#fbe9b0',INK,8);return _w[k]=c}
function wheel(x,a,b,r,ang,o={}){x.save();x.translate(a,b);x.scale(1,o.sq||1);if(!o.flat){circ(x,0,r*.05,r*1.05,'rgba(0,0,0,.35)',null)}x.save();x.rotate(ang);const d=wheelDisc(o.eu,o.hi);x.drawImage(d,-r*1.02,-r*1.02,r*2.04,r*2.04);x.restore();
  if(o.ball!=null){const br=o.ballR||.93;circ(x,Math.cos(o.ball)*r*br+r*.008,Math.sin(o.ball)*r*br+r*.014,r*.036,'rgba(0,0,0,.45)',null);circ(x,Math.cos(o.ball)*r*br,Math.sin(o.ball)*r*br,r*.034,'#fff',INK,r*.009);circ(x,Math.cos(o.ball)*r*br-r*.009,Math.sin(o.ball)*r*br-r*.009,r*.01,'#fff',null)}
  x.save();x.beginPath();x.arc(0,0,r,0,TAU);x.clip();x.globalAlpha=.13;x.fillStyle='#fff';x.beginPath();x.moveTo(0,0);x.arc(0,0,r,3.6,4.3);x.closePath();x.fill();x.restore();x.restore()}
let _lay;function layout(){if(_lay)return _lay;const[c,x]=cv(1700,860);x.fillStyle='#1d7a4c';x.fillRect(0,0,1700,860);const X0=170,Y0=70,cw=110,ch=150;const cell=(a,b,w,h,f)=>{x.beginPath();x.rect(a,b,w,h);fs(x,f,'#f6efd8',7)};
  cell(X0-110,Y0,110,ch*1.5,'#1f9d55');cell(X0-110,Y0+ch*1.5,110,ch*1.5,'#1f9d55');text(x,'00',X0-55,Y0+ch*.75,64,'#fff',{ow:8});text(x,'0',X0-55,Y0+ch*2.25,64,'#fff',{ow:8});
  for(let i=0;i<12;i++)for(let j=0;j<3;j++){const n=String(i*3+3-j);cell(X0+i*cw,Y0+j*ch,cw,ch,'#1d7a4c');ell(x,X0+i*cw+cw/2,Y0+j*ch+ch/2,42,56,ncol(n),null);text(x,n,X0+i*cw+cw/2,Y0+j*ch+ch/2+4,54,'#fff',{ow:.01})}
  const bw=cw*2;['1-18','EVEN','','','ODD','19-36'].forEach((q,i)=>{cell(X0+i*bw,Y0+ch*3,bw,ch*1.6,'#1d7a4c');const cx=X0+i*bw+bw/2,cy=Y0+ch*3.8;if(q)text(x,q,cx,cy,54,'#f6efd8',{ow:.01});else poly(x,[[cx-88,cy],[cx,cy-84],[cx+88,cy],[cx,cy+84]],i==2?'#c4303a':'#25212b','#f6efd8',7)});return _lay=c}

module.exports={W,H,INK,TAU,clamp,lerp,ease,out,pop,rng,cv,fs,rr,circ,ell,poly,line,curve,text,grad,rgrad,glow,char,CAST,rando,cup,bill,chip,chips,nickel,watch,sym,wheel,layout,ncol,ORD,ORDE};
