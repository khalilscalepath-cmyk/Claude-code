// thumb.js out.png [out.jpg]  -> 1280x720 YouTube thumbnail in the video's style
const fs=require('fs'),L=require('./lib.js'),{bg,MX,MY}=require('./sets.js');const{W,H,INK,TAU,cv,char,wheel,text,glow,rr,rando,poly,chips}=L;
const[c,x]=cv(W,H);x.drawImage(bg('room','',14),-MX,-MY);const g=x.createRadialGradient(1300,500,100,1300,500,1300);g.addColorStop(0,'rgba(255,190,70,.55)');g.addColorStop(.5,'rgba(120,20,50,.25)');g.addColorStop(1,'rgba(15,3,20,.85)');x.fillStyle=g;x.fillRect(0,0,W,H);
wheel(x,1900,1180,640,.35,{});
char(x,'walt',{noshadow:1,x:1680,y:1190,s:2.15,t:1,face:{eyes:'wide',mouth:'scream',brow:'up',sweat:1},armL:[-118,-14],open:'L',armR:[90,60]});
char(x,'you',{noshadow:1,x:1210,y:1340,s:2.75,t:1.2,face:{eyes:'glaze',mouth:'grin',noblink:1},glaze:'#ffcf4a',armL:[-60,40],armR:[60,40]});
glow(x,1210,1030,420,'rgba(255,225,120,.55)');for(const[q,n,k]of[[-250,7,'#c4303a'],[250,7,'#2b5db3'],[-85,10,'#25212b'],[85,9,'#c4303a']])chips(x,1210+q,1075,n,[k,'#e8c65a'],1.35);
text(x,"YOU CAN'T",500,240,190,'#fff',{ow:54,rot:-.04});text(x,'WIN',480,540,380,'#ffd45c',{ow:84,rot:-.04});text(x,'(it’s built that way)',480,850,84,'#fff',{ow:34,rot:-.04});
const v=x.createRadialGradient(W/2,H/2,H*.6,W/2,H/2,W*.65);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(10,0,15,.55)');x.fillStyle=v;x.fillRect(0,0,W,H);
const[o,y]=cv(1280,720);y.drawImage(c,0,0,1280,720);fs.writeFileSync(process.argv[2],o.toBuffer('image/png'));
