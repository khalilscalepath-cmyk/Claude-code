// thumb.js out.png  -> 1280x720 YouTube thumbnail in the film's style
const L=require('./look.js'),fs=require('fs');const{W,H,P,T,court,chipS,felt,cv}=L;const[c,x]=cv(W,H);felt(x,'red');
for(const[a,b,n,k]of[[1010,900,9,P.gold],[1150,925,14,P.red],[1290,905,20,P.ink],[1430,930,26,P.gold],[1570,910,33,P.red],[1710,935,29,P.ink],[1850,915,37,P.gold]])chipS(x,a,b,n,k,1.12);
court(x,'owner',1330,690,1.02,{rot:Math.PI+.16,top:{mood:'glad'},bot:{mood:'panic',look:.6}});
court(x,'whale',455,640,1.5,{rot:-.07,top:{mood:'calm',look:.9},bot:{mood:'calm'}});
T(x,'HE WON $6M.',1290,150,150,P.paper,{ow:44,rot:-.03});T(x,'INVITE HIM BACK.',1265,985,108,P.gold,{ow:40,rot:-.03});
const v=x.createRadialGradient(W/2,H/2,H*.6,W/2,H/2,W*.66);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.5)');x.fillStyle=v;x.fillRect(0,0,W,H);
const[o,y]=cv(1280,720);y.drawImage(c,0,0,1280,720);fs.writeFileSync(process.argv[2],o.toBuffer('image/png'));
