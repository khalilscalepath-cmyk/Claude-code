// The look: everything is made of casino pieces. People are court cards: a mirrored bust on a printed card, three inks on cream paper.
const L=require('../casino-trap/lib.js');const{GlobalFonts}=require('@napi-rs/canvas');const path=require('path');
const{W,H,TAU,clamp,lerp,ease,out,pop,rng,cv,rr,circ,ell,poly,line,curve,grad,glow}=L;
const FD=p=>path.dirname(require.resolve(p+'/package.json'));
GlobalFonts.registerFromPath(FD('@fontsource/alfa-slab-one')+'/files/alfa-slab-one-latin-400-normal.woff2','AS');
GlobalFonts.registerFromPath(FD('@fontsource/libre-caslon-text')+'/files/libre-caslon-text-latin-400-normal.woff2','LC');
const P={paper:'#f3e9d2',ink:'#1d1a1c',red:'#c8262c',gold:'#dfa32b',teal:'#0f5a55',deep:'#0a3532',night:'#101c26',shade:'rgba(20,14,10,.38)'};
const T=(x,s,a,b,z,f=P.ink,o={})=>{x.save();x.translate(a,b);x.rotate(o.rot||0);const k=o.sc==null?1:o.sc;x.scale(k,k);x.font=`${z}px ${o.font||'AS'}`;x.textAlign=o.al||'center';x.textBaseline='middle';if(o.ow){x.lineJoin='round';x.lineWidth=o.ow;x.strokeStyle=o.oc||P.ink;x.strokeText(s,0,0)}x.fillStyle=f;x.fillText(s,0,0);x.restore()};
// suits, centred, about 100 units tall
const suit=(x,s,a,b,k=1,f)=>{x.save();x.translate(a,b);x.scale(k,k);x.fillStyle=f||(s=='h'||s=='d'?P.red:P.ink);x.beginPath();
  if(s=='d'){x.moveTo(0,-54);x.quadraticCurveTo(16,-20,40,0);x.quadraticCurveTo(16,20,0,54);x.quadraticCurveTo(-16,20,-40,0);x.quadraticCurveTo(-16,-20,0,-54);x.fill()}
  if(s=='h'||s=='s'){x.save();if(s=='s')x.scale(1,-1);const d=s=='s'?-6:0;x.moveTo(0,48+d);x.bezierCurveTo(-14,22,-48,4,-48,-22+d);x.bezierCurveTo(-48,-54+d,-8,-56+d,0,-24+d);x.bezierCurveTo(8,-56+d,48,-54+d,48,-22+d);x.bezierCurveTo(48,4,14,22,0,48+d);x.fill();x.restore()}
  if(s=='c'){for(const[p,q]of[[0,-26],[-26,10],[26,10]]){x.beginPath();x.arc(p,q,23,0,TAU);x.fill()}x.fillRect(-9,-14,18,30)}
  if(s=='s'||s=='c'){x.beginPath();x.moveTo(-3,4);x.quadraticCurveTo(-4,44,-22,52);x.lineTo(22,52);x.quadraticCurveTo(4,44,3,4);x.fill()}x.restore()};
// halftone dots: the printed shadow
let _ht;const half=(x)=>{if(!_ht){const[c,y]=cv(14,14);y.fillStyle='rgba(29,26,28,.55)';for(const[p,q]of[[3.5,3.5],[10.5,10.5]]){y.beginPath();y.arc(p,q,2.1,0,TAU);y.fill()}_ht=c}return x.createPattern(_ht,'repeat')};
const O=(x,f,lw=6,s=P.ink)=>{if(f){x.fillStyle=f;x.fill()}if(lw){x.strokeStyle=s;x.lineWidth=lw;x.lineJoin='round';x.lineCap='round';x.stroke()}};
const WHO={
  owner:{i:'K',s:'d',robe:P.red,trim:P.gold,hair:'swoop',crown:1,item:'rod'},
  whale:{i:'J',s:'s',robe:'stripe',trim:P.ink,hair:'slick',item:'tea'},
  marcum:{i:'A',s:'c',robe:'check',trim:P.gold,hair:'curls',glasses:1,beard:1,item:'pencil'},
  dealer:{i:'Q',s:'h',robe:P.ink,trim:P.red,hair:'bob',item:'fan'}};
const pat=(x,k)=>{x.save();x.clip();if(k=='stripe'){x.fillStyle=P.paper;x.fillRect(-220,-200,440,220);x.fillStyle='#235d8a';for(let i=-9;i<9;i++)x.fillRect(i*26,-200,11,220)}else if(k=='check'){x.fillStyle='#2f6b4f';x.fillRect(-220,-200,440,220);for(let i=-8;i<8;i++)for(let j=0;j<7;j++)if((i+j)%2){x.fillStyle='rgba(243,233,210,.32)';x.fillRect(i*30,-200+j*30,30,30)}}else{x.fillStyle=k;x.fillRect(-220,-200,440,220);for(let i=-5;i<=5;i++)for(let j=0;j<4;j++)suit(x,'d',i*46+(j%2)*23,-150+j*44,.26,k==P.red?'rgba(223,163,43,.85)':'rgba(200,38,44,.9)')}x.fillStyle=half(x);x.beginPath();x.moveTo(70,-200);x.lineTo(220,-200);x.lineTo(220,20);x.lineTo(30,20);x.fill();x.restore()};
// f: {mood:'calm'|'glad'|'worry'|'panic'|'sly'|'tired', look:-1..1, blink}
function bust(x,c,f={}){const m=f.mood||'calm',lk=(f.look||0)*8;
  const robe=()=>{x.beginPath();x.moveTo(-205,20);x.lineTo(-205,-62);x.bezierCurveTo(-160,-112,-90,-122,-52,-134);x.lineTo(52,-134);x.bezierCurveTo(90,-122,160,-112,205,-62);x.lineTo(205,20);x.closePath()};
  if(c.hair=='bob'){x.beginPath();x.moveTo(-96,-120);x.bezierCurveTo(-120,-250,-80,-318,0,-318);x.bezierCurveTo(80,-318,120,-250,96,-120);x.closePath();O(x,'#6d2f1c')}
  robe();pat(x,c.robe);robe();O(x,null,7);
  // collar and centre panel
  poly(x,[[-34,-136],[34,-136],[26,20],[-26,20]],c.trim==P.ink?P.paper:c.trim,P.ink,6);for(let i=0;i<3;i++)circ(x,0,-96+i*42,8,c.trim==P.ink?P.ink:P.red,P.ink,3);
  poly(x,[[-78,-122],[-30,-150],[0,-112],[-40,-84]],P.paper,P.ink,6);poly(x,[[78,-122],[30,-150],[0,-112],[40,-84]],P.paper,P.ink,6);
  // head
  x.beginPath();x.moveTo(-66,-236);x.bezierCurveTo(-68,-170,-40,-128,0,-126);x.bezierCurveTo(40,-128,68,-170,66,-236);x.bezierCurveTo(62,-300,-62,-300,-66,-236);x.closePath();O(x,P.paper,7);x.save();x.clip();x.fillStyle=half(x);x.globalAlpha=.55;x.beginPath();x.moveTo(40,-300);x.quadraticCurveTo(34,-190,8,-120);x.lineTo(90,-120);x.lineTo(90,-300);x.fill();x.restore();
  // hair
  if(c.hair=='swoop'){for(const q of[-1,1]){x.beginPath();x.moveTo(q*60,-262);x.bezierCurveTo(q*98,-250,q*104,-170,q*82,-158);x.bezierCurveTo(q*60,-152,q*58,-178,q*76,-180);O(x,P.gold,6);curve(x,q*68,-246,q*92,-222,q*84,-182,P.ink,3.5)}x.beginPath();x.moveTo(-68,-232);x.bezierCurveTo(-70,-300,40,-320,72,-240);x.bezierCurveTo(30,-268,-20,-262,-68,-232);x.closePath();O(x,P.gold,6)}
  if(c.hair=='slick'){x.beginPath();x.moveTo(-70,-206);x.bezierCurveTo(-88,-318,88,-318,70,-206);x.bezierCurveTo(60,-250,30,-262,0,-262);x.bezierCurveTo(-30,-262,-60,-250,-70,-206);x.closePath();O(x,P.ink,6);for(const q of[-34,-10,16])curve(x,q,-288,q-4,-276,q-14,-266,'rgba(243,233,210,.75)',3.5)}
  if(c.hair=='curls'){for(const q of[-1,1])for(const[a,b,r]of[[74,-232,20],[82,-204,17],[74,-180,14]]){circ(x,q*a,b,r,'#d9d2c4',P.ink,5);circ(x,q*a,b,r*.4,null,P.ink,3)}curve(x,-26,-284,0,-292,26,-284,P.ink,4)}
  if(c.hair=='bob'){x.beginPath();x.moveTo(-68,-214);x.bezierCurveTo(-70,-310,70,-310,68,-214);x.bezierCurveTo(50,-262,10,-270,-10,-272);x.bezierCurveTo(-30,-262,-58,-246,-68,-214);x.closePath();O(x,'#6d2f1c',6)}
  if(c.crown){const y=m=='panic'?-14:0;x.save();x.translate(0,y);x.rotate(m=='panic'?.13:m=='worry'?.05:0);x.beginPath();x.moveTo(-66,-278);x.lineTo(-82,-346);x.lineTo(-40,-314);x.lineTo(0,-362);x.lineTo(40,-314);x.lineTo(82,-346);x.lineTo(66,-278);x.quadraticCurveTo(0,-296,-66,-278);x.closePath();O(x,P.gold,7);for(const[a,b]of[[-82,-346],[0,-362],[82,-346]])circ(x,a,b,8,P.red,P.ink,4);for(const a of[-34,0,34])suit(x,'d',a,-297+Math.abs(a)*.1,.2);x.restore()}
  // face: engraved lines
  const br={calm:[0,0],glad:[-7,-3],worry:[-3,-12],panic:[-12,-14],sly:[5,-6],tired:[3,-5],mad:[8,14]}[m];
  for(const q of[-1,1]){const X=q*28+lk*.6;curve(x,X-q*-17,-234+br[0],X+q*2,-244+br[0]+(q>0&&m=='sly'?-9:0),X-q*15,-232+br[0]+br[1],P.ink,6);
    const h=f.blink?0:{calm:9,glad:9,worry:12,panic:16,sly:6,tired:5,mad:10}[m];if(h){x.beginPath();x.moveTo(X-19,-212);x.quadraticCurveTo(X,-212-h*1.7,X+19,-212);x.quadraticCurveTo(X,-212+h*1.4,X-19,-212);O(x,'#fffaf0',4);circ(x,X+lk,-212-(m=='panic'?1:h<8?-1:2),m=='panic'?4.5:Math.min(7,h*.8),P.ink,null);if(m=='tired'||m=='sly')line(x,[[X-20,-215],[X+20,-215]],P.ink,6)}else curve(x,X-18,-212,X,-204,X+18,-212,P.ink,5)}
  x.beginPath();x.moveTo(6+lk*.5,-216);x.quadraticCurveTo(10+lk,-190,14+lk,-182);x.quadraticCurveTo(4+lk,-174,-7+lk*.5,-180);O(x,null,4.5);
  const talk=f.talk||0,my=-156;if(talk>.12){ell(x,lk*.5,my,15,4+talk*12,'#5a1218',P.ink,5)}else if(m=='glad')curve(x,-22,my-5,0,my+15,24,my-7,P.ink,6);else if(m=='mad'){rr(x,-24,my-8,48,19,5,'#fffaf0',P.ink,5);for(const q of[-10,2,14])line(x,[[q,my-8],[q,my+11]],P.ink,3)}else if(m=='panic')ell(x,0,my+1,13,14,'#5a1218',P.ink,5);else if(m=='worry')line(x,[[-20,my+3],[-10,my-4],[0,my+3],[10,my-4],[20,my+3]],P.ink,5);else if(m=='sly')curve(x,-18,my+2,4,my+6,24,my-9,P.ink,6);else curve(x,-17,my,0,my+3,17,my,P.ink,6);
  if(c.beard){x.beginPath();x.moveTo(-50,-172);x.bezierCurveTo(-48,-120,-20,-92,0,-84);x.bezierCurveTo(20,-92,48,-120,50,-172);x.bezierCurveTo(34,-140,18,-138,0,-140);x.bezierCurveTo(-18,-138,-34,-140,-50,-172);x.closePath();O(x,'#d9d2c4',5);curve(x,-18,-128,-14,-108,-2,-98,P.ink,3);curve(x,18,-128,14,-108,2,-98,P.ink,3)}
  if(c.glasses){for(const q of[-1,1])circ(x,q*29+lk*.6,-212,24,'rgba(255,255,255,.18)',P.ink,5);line(x,[[-6,-214],[6,-214]],P.ink,5)}
  if(m=='panic'||m=='worry')for(const[a,b]of m=='panic'?[[-86,-262],[90,-250],[-94,-214]]:[[88,-250]]){x.beginPath();x.moveTo(a,b-13);x.quadraticCurveTo(a+10,b+2,a,b+8);x.quadraticCurveTo(a-10,b+2,a,b-13);O(x,'#9fc7d6',4)}
  // the hand and what it holds, like every court card
  const it=f.item===undefined?c.item:f.item;if(it){x.save();x.translate(128,-92+(f.lift||0));if(it=='tea'){poly(x,[[-34,-34],[34,-34],[24,18],[-24,18]],'#fffaf0',P.ink,6);ell(x,0,-34,34,8,'#8a5a24',P.ink,5);line(x,[[-20,-8],[20,-8]],P.red,5);for(const q of[-10,10])curve(x,q,-52,q+10,-68,q-2,-86,'rgba(29,26,28,.55)',4)}if(it=='phone'){x.rotate(-.35);rr(x,-17,-74,34,108,16,P.ink,P.ink,4);rr(x,-26,-86,44,30,12,P.ink,P.ink,4);rr(x,-26,18,44,30,12,P.ink,P.ink,4)}if(it=='rod'){x.rotate(.12);rr(x,-9,-120,18,150,6,P.gold,P.ink,5);circ(x,0,-136,25,P.gold,P.ink,6);suit(x,'d',0,-136,.3)}if(it=='pencil'){x.rotate(.3);rr(x,-9,-96,18,104,2,P.gold,P.ink,5);poly(x,[[-9,-96],[9,-96],[0,-122]],P.paper,P.ink,5)}if(it=='fan'){for(let i=-2;i<=2;i++){x.save();x.rotate(i*.24);rr(x,-20,-98,40,86,5,P.paper,P.ink,4);suit(x,'hsdch'[i+2],0,-68,.26);x.restore()}}if(it=='chip'){circ(x,0,-46,34,P.red,P.ink,6);circ(x,0,-46,20,P.paper,P.ink,4)}
    x.restore();x.save();x.translate(128,-78+(f.lift||0));rr(x,-24,-14,48,34,13,P.paper,P.ink,6);for(const q of[-10,2,14])line(x,[[q,-10],[q,8]],P.ink,3.5);poly(x,[[-34,22],[34,22],[44,58],[-44,58]],c.trim==P.ink?P.paper:c.trim,P.ink,6);x.restore()}}
// a whole court card, 500 x 700, centre origin. top/bot = two faces of the same person
function court(x,who,a,b,s,o={}){const c=typeof who=='string'?WHO[who]:who;x.save();x.translate(a,b);x.rotate(o.rot||0);x.scale(s*(o.sx==null?1:o.sx),s);
  if(!o.flat){x.save();x.fillStyle=P.shade;x.beginPath();x.roundRect(-250+(o.lift||16),-350+(o.lift||16)*1.3,500,700,30);x.fill();x.restore()}
  rr(x,-250,-350,500,700,30,P.paper,P.ink,7);x.save();x.beginPath();x.rect(-176,-306,352,612);x.clip();
  for(const r of[0,1]){x.save();x.rotate(r*Math.PI);x.beginPath();x.moveTo(-176,-320);x.lineTo(176,-320);x.lineTo(176,-26);x.lineTo(-176,26);x.closePath();x.clip();x.fillStyle=r?(o.bg2||P.paper):(o.bg1||P.paper);x.fillRect(-180,-320,360,360);x.translate(0,24);const bz=c.crown?.84:.94;x.scale(bz,bz);bust(x,c,r?(o.bot||o.top||{}):(o.top||{}));x.restore()}
  line(x,[[-176,26],[176,-26]],P.ink,7);x.restore();x.beginPath();x.rect(-176,-306,352,612);O(x,null,5,c.s=='h'||c.s=='d'?P.red:P.ink);
  for(const r of[0,1]){x.save();x.rotate(r*Math.PI);T(x,c.i,-213,-292,66,c.s=='h'||c.s=='d'?P.red:P.ink);suit(x,c.s,-213,-228,.42);x.restore()}x.restore()}
const back=(x,a,b,s,o={})=>{x.save();x.translate(a,b);x.rotate(o.rot||0);x.scale(s,s);x.transform(1,0,o.sk||0,1,0,0);if(!o.flat){x.fillStyle=P.shade;x.beginPath();x.roundRect(-240,-336,500,700,30);x.fill()}rr(x,-250,-350,500,700,30,P.paper,P.ink,8);rr(x,-222,-322,444,644,16,o.c||P.red,P.ink,5);x.save();x.beginPath();x.rect(-216,-316,432,632);x.clip();for(let i=-6;i<=6;i++)for(let j=-8;j<=8;j++)suit(x,'d',i*48+(j%2)*24,j*52,.36,'rgba(243,233,210,.82)');x.restore();circ(x,0,0,84,P.paper,P.ink,6);suit(x,'s',0,0,1.05);x.restore()};
const chipS=(x,a,b,n,c=P.red,s=1)=>{for(let i=0;i<n;i++){const X=a+Math.sin(i*2.7+a)*4*s,Y=b-i*17*s;x.beginPath();x.moveTo(X-64*s,Y);x.lineTo(X-64*s,Y+17*s);x.ellipse(X,Y+17*s,64*s,22*s,0,Math.PI,0,true);x.lineTo(X+64*s,Y);x.closePath();O(x,c,5*s);x.save();x.clip();x.fillStyle=P.paper;for(const q of[-46,-10,30])x.fillRect(X+q*s,Y+10*s,18*s,34*s);x.restore()}const Y=b-(n-1)*17*s,X=a+Math.sin((n-1)*2.7+a)*4*s;ell(x,X,Y,64*s,22*s,c,P.ink,5*s);ell(x,X,Y,38*s,12*s,P.paper,P.ink,4*s)};
// felt table, lit from above, with woven texture
let _f={};const felt=(x,c='teal')=>{if(!_f[c]){const[k,y]=cv(W+300,H+200);const C={teal:['#1b7a70','#0a3f3b'],red:['#a3262b','#4d0f16'],night:['#26405a','#0c1622'],ink:['#38332f','#141213'],gold:['#e0a83a','#8f5a14']}[c];const g=y.createRadialGradient(W/2+150,430,60,W/2+150,620,1250);g.addColorStop(0,C[0]);g.addColorStop(1,C[1]);y.fillStyle=g;y.fillRect(0,0,W+300,H+200);const R=rng(3);y.globalAlpha=.07;for(let i=0;i<9000;i++){y.fillStyle=R()>.5?'#fff':'#000';y.fillRect(R()*2220,R()*1280,R()*16+3,1.6)}y.globalAlpha=1;_f[c]=k}x.drawImage(_f[c],-150,-100)};
GlobalFonts.registerFromPath(FD('@fontsource/patrick-hand')+'/files/patrick-hand-latin-400-normal.woff2','PH');
module.exports={...L,P,T,suit,half,O,WHO,bust,court,back,chipS,felt};
