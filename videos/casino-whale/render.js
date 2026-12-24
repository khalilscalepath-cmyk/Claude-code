// render.js sheet <timeline.json> <out.jpg> [from] [n]     contact sheet: 1 frame per shot
// render.js video <timeline.json> <out.mp4> <startFrame> <endFrame>
// render.js frame <timeline.json> <out.png> <seconds>
const fsx=require('fs'),{spawn}=require('child_process');const L=require('./look.js'),S=require('./shots.js');const{W,H,cv,clamp,ease,rng}=L;
const FPS=30,[mode,tl,outp,a,b]=process.argv.slice(2);const T=JSON.parse(fsx.readFileSync(tl));
const[vg,vx]=cv(W,H);{const g=vx.createRadialGradient(W/2,H/2,H*.5,W/2,H/2,W*.63);g.addColorStop(0,'rgba(20,6,22,0)');g.addColorStop(.7,'rgba(20,6,22,.3)');g.addColorStop(1,'rgba(8,4,6,.55)');vx.fillStyle=g;vx.fillRect(0,0,W,H)}
const GR=[1].map(s=>{const[c,x]=cv(W/2,H/2);const im=x.createImageData(W/2,H/2),R=rng(s);for(let i=0;i<im.data.length;i+=4){const v=R()>.5?255:0;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=R()*10}x.putImageData(im,0,0);return c});
const[C,x]=cv(W,H);
function frame(t){let s=T.shots[0];for(const q of T.shots){if(q.start<=t+1e-6)s=q;else break}const lt=Math.max(0,t-s.start),d=s.end-s.start;const beat=T.beats[s.beat];
  const cueN=(f,n)=>{const w=f.toLowerCase().replace(/[^a-z0-9 ]/g,'').split(' ');let c=0;const W0=beat.words;for(let i=0;i<=W0.length-w.length;i++){if(w.every((q,k)=>k==w.length-1?W0[i+k].w.startsWith(q):W0[i+k].w==q)){if(c++==n)return W0[i].t-s.start}}return 999};
  const e={t:lt,p:clamp(lt/d),d,T:t,o:s.o||{},cue:f=>cueN(f,0),cueN};x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.fillStyle='#000';x.fillRect(0,0,W,H);x.save();
  if(!S[s.name])throw Error('no shot '+s.name);S[s.name](x,e);x.restore();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.drawImage(vg,0,0);x.drawImage(GR[0],0,0,W,H);
  for(const c of T.chapters){const q=(t-c.t+.12)/.42;if(c.t>0&&q>-1&&q<1)L.back(x,W/2+q*2700,H/2,2.9,{rot:-.12+q*.25,c:L.P.red})}
  let k=0;if(t<.2)k=1-t/.2;if(t>T.dur-.9)k=(t-T.dur+.9)/.9;if(k>0){x.fillStyle=`rgba(12,8,8,${clamp(k)})`;x.fillRect(0,0,W,H)}}
module.exports={frame,C,T};
if(mode=='sheet'){const from=+(a||0),n=+(b||24),L0=T.shots.slice(from,from+n);const cols=5,cw=480,ch=270,[c,y]=cv(cols*cw,Math.ceil(L0.length/cols)*ch);L0.forEach((s,i)=>{const f=process.env.AT?+process.env.AT:.78;frame(s.start+(s.end-s.start)*f);y.drawImage(C,(i%cols)*cw,(i/cols|0)*ch,cw,ch);y.fillStyle='#fff';y.strokeStyle='#000';y.lineWidth=4;y.font='20px PH';const q=(from+i)+' '+s.name;y.strokeText(q,(i%cols)*cw+8,(i/cols|0)*ch+22);y.fillText(q,(i%cols)*cw+8,(i/cols|0)*ch+22)});fsx.writeFileSync(outp,c.toBuffer('image/jpeg',86))}
if(mode=='frame'){frame(+a);fsx.writeFileSync(outp,C.toBuffer('image/png'))}
if(mode=='video'){const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${W}x${H}`,'-r',FPS,'-i','-','-c:v','libx264','-preset',process.env.PRESET||'veryfast','-crf',process.env.CRF||'19','-pix_fmt','yuv420p','-g','150','-threads','2',outp],{stdio:['pipe','inherit','inherit']});(async()=>{for(let i=+a;i<+b;i++){frame(i/FPS);const buf=Buffer.from(C.data());if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r))}ff.stdin.end()})();ff.on('close',c=>process.exit(c))}
