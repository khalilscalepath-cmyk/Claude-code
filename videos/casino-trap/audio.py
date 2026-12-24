"""Everything you hear except the voice: original score + sound effects, synthesised from scratch (no samples, no licences).
usage: audio.py work_dir music & audio.py work_dir sfx ; then audio.py work_dir mix   -> music.wav, sfx.wav, mix.wav (48 kHz stereo)"""
import sys,json,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly
from functools import lru_cache
W=sys.argv[1]; PART=sys.argv[2]; T=json.load(open(W+'/timeline.json')); SR=48000; N=int(T['dur']*SR)+SR; R=np.random.default_rng(7)
mus=np.zeros((N,2)); fx=np.zeros((N,2))
def bp(x,lo,hi,o=2): return sosfilt(butter(o,[lo,hi],'band',fs=SR,output='sos'),x)
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x)
tt=lambda d:np.arange(int(d*SR))/SR
noise=lambda d:R.standard_normal(int(d*SR))
def put(buf,x,t,g=1,pan=0):
    i=int(t*SR)
    if i<0: x=x[-i:]; i=0
    n=min(len(x),N-i)
    if n<=0: return
    a=(pan+1)*np.pi/4; buf[i:i+n,0]+=x[:n]*g*np.cos(a)*1.2; buf[i:i+n,1]+=x[:n]*g*np.sin(a)*1.2
def edge(x,a=.004,r=.02):
    n=len(x); a=min(int(a*SR),n//2); r=min(int(r*SR),n//2); x=x.copy()
    if a: x[:a]*=np.linspace(0,1,a)
    if r: x[-r:]*=np.linspace(1,0,r)
    return x
hz=lambda m:440*2**((m-69)/12)
# ---------------------------------------------------------------- instruments
@lru_cache(None)
def bass(m,d):
    t=tt(d+.15);f=hz(m);x=sum(np.sin(2*np.pi*f*k*t+k)*np.exp(-t*(2.2+k*1.5))/k**1.25 for k in range(1,9)); x+=lp(R.standard_normal(len(t)),900)*np.exp(-t*70)*.35
    return edge(np.tanh(x*1.1),.003,.1)*.55
@lru_cache(None)
def vibe(m,d):
    t=tt(d+1.1);f=hz(m);x=np.sin(2*np.pi*f*t)*np.exp(-t*2.1)+.34*np.sin(2*np.pi*4*f*t)*np.exp(-t*7)+.1*np.sin(2*np.pi*9.9*f*t)*np.exp(-t*22)
    return edge(x*(1+.16*np.sin(2*np.pi*5.2*t)),.002,.3)*.32
@lru_cache(None)
def piano(m,d):
    t=tt(d+1.4);f=hz(m);x=0
    for k in range(1,11):
        fk=f*k*np.sqrt(1+.0004*k*k)
        if fk<9000: x=x+(np.sin(2*np.pi*fk*t+k)+.6*np.sin(2*np.pi*fk*1.0011*t))*np.exp(-t*(1.1+k*.55+f/900))/k**1.45
    x=x+lp(R.standard_normal(len(t)),2200)*np.exp(-t*90)*.12
    g=np.where(t>d,np.exp(-(t-d)*5),1);return edge(x*g,.002,.2)*.26
@lru_cache(None)
def pizz(m,d=.3):
    n=int(SR/hz(m)); L=int(.55*SR); b=lp(R.standard_normal(n+200),3400)[200:]; x=np.zeros(L); 
    y=b-b.mean()
    out=[y]; 
    for _ in range(L//n+1):
        y=(.52*y+.48*np.roll(y,1))*.982; out.append(y)
    x=np.concatenate(out)[:L]; t=tt(len(x)/SR)[:len(x)]
    return edge(x*np.exp(-t*6.5),.002,.1)*.42
@lru_cache(None)
def pad(m,d):
    t=tt(d+.8);f=hz(m);x=0
    for q in(-.006,.0,.007):
        for k in range(1,8): x=x+np.sin(2*np.pi*f*(1+q)*k*t+R.random()*6)/k**1.7
    return edge(x*(1+.12*np.sin(2*np.pi*.31*t)),min(.9,d/3),.8)*.085
@lru_cache(None)
def reed(m,d):
    t=tt(d+.08);f=hz(m);x=0
    for q in(1,1.006):
        for k in range(1,12): x=x+np.sin(2*np.pi*f*q*k*t+.3*np.sin(2*np.pi*5*t))/k**.95*(1 if k%2 else .55)
    return edge(lp(x,2600),.03,.07)*.085
@lru_cache(None)
def chipn(m,d):
    t=tt(d+.05);f=hz(m);x=sum(np.sin(2*np.pi*f*k*t)/k for k in(1,3,5,7,9));return edge(x*np.exp(-t*5),.002,.03)*.2
@lru_cache(None)
def brass(m,d):
    t=tt(d+.12);f=hz(m);x=0
    for k in range(1,13): x=x+np.sin(2*np.pi*f*k*t+.02*k*np.sin(2*np.pi*5.5*t))/k**.8*np.clip(t*(26-k*1.4),0,1)*np.exp(-t*k*.09)
    return edge(x,.01,.1)*.12
def bell(f,d=1.2,g=1):
    t=tt(d);return sum(np.sin(2*np.pi*f*r*t)*a*np.exp(-t*q) for r,a,q in((1,1,4),(2.76,.55,7),(5.4,.35,12),(8.9,.18,20)))*.3*g
KICK=(lambda t:edge(np.sin(2*np.pi*(46*t+18*(1-np.exp(-t*30))/3))*np.exp(-t*9),.002,.05))(tt(.4))
HAT=hp(noise(.09),7500)*np.exp(-tt(.09)*60)*.5; RIDE=(hp(noise(.5),6200)*.35+sum(np.sin(2*np.pi*f*tt(.5)) for f in(5210,6733,8021))*.05)*np.exp(-tt(.5)*9)
BRUSH=bp(noise(.22),900,6500)*np.sin(np.pi*np.clip(tt(.22)/.22,0,1))**1.4*.5; SNARE=(bp(noise(.22),1200,8000)*.7+np.sin(2*np.pi*190*tt(.22))*.5)*np.exp(-tt(.22)*20)
SNAP=bp(noise(.09),1700,3600)*np.exp(-tt(.09)*75)*2.2; TOM=(lambda t:np.sin(2*np.pi*(80*t+14*(1-np.exp(-t*20))/4))*np.exp(-t*6))(tt(.7)); SHK=hp(noise(.07),5200)*np.sin(np.pi*tt(.07)/.07)*.3
TICKC=(lambda t:(np.sin(2*np.pi*2300*t)+np.sin(2*np.pi*3570*t)*.6)*np.exp(-t*230))(tt(.04))
# ---------------------------------------------------------------- score
CH={'m':(0,3,7),'m7':(0,3,7,10),'m9':(3,7,10,14),'7':(0,4,7,10),'M7':(0,4,7,11),'M':(0,4,7),'d':(0,3,6,9),'M9':(4,7,11,14),'6':(0,4,7,9),'m6':(0,3,7,9)}
class Sec:
    def __init__(s,a,b,bpm,ch,g=1,fi=.05,fo=.5): s.a,s.b,s.bpm,s.ch,s.g,s.fi,s.fo=a,b,bpm,ch,g,fi,fo; s.q=60/bpm; s.buf=np.zeros((int((b-a+3)*SR),2)); s.n=int((b-a)/s.q)+1
    def p(s,x,beat,g=1,pan=0):
        i=int(beat*s.q*SR); n=min(len(x),len(s.buf)-i)
        if i<0 or n<=0 or beat*s.q>=s.b-s.a-.02: return
        a=(pan+1)*np.pi/4; s.buf[i:i+n,0]+=x[:n]*g*np.cos(a)*1.2; s.buf[i:i+n,1]+=x[:n]*g*np.sin(a)*1.2
    def c(s,beat,per=4): r,k=s.ch[int(beat//per)%len(s.ch)]; return r,CH[k]
    def done(s):
        t=np.arange(len(s.buf))/SR; L=s.b-s.a; e=np.clip(t/max(s.fi,.001),0,1)*np.clip((L-t)/s.fo+1,0,1)
        i=int(s.a*SR); x=s.buf*e[:,None]; x=reverb(x); x*=.078*s.g/np.sqrt(np.mean(x[int(.1*SR):max(int(L*SR),SR)]**2)+1e-9); n=min(len(x),N-i); mus[i:i+n]+=x[:n]
IR=[np.concatenate([np.zeros(int(.012*SR)),lp(R.standard_normal(int(1.5*SR)),4200)*np.exp(-tt(1.5)*4.2)]) for _ in(0,1)]
def conv(x,h): L=len(x)+len(h); n=1<<int(np.ceil(np.log2(L))); return np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(h,n),n)[:L]
def reverb(x,w=.0085): return np.stack([np.concatenate([x[:,c],np.zeros(len(IR[c]))])+conv(x[:,c],IR[c])*w for c in(0,1)],1)
def swing(s,mel=True,drums=True,comp='vibe',seed=1,dens=.55):
    r=np.random.default_rng(seed);ins={'vibe':vibe,'piano':piano}[comp];last=76
    for b in range(s.n):
        R0,k=s.c(b); nx=s.c(b+1)[0]; w=b%4
        m=R0-12+(0 if w==0 else k[1] if w==1 else k[2] if w==2 else (nx-R0+(1 if r.random()<.5 else -1)))
        while m<33:m+=12
        s.p(bass(m,s.q*.9),b,.9)
        if drums:
            s.p(RIDE,b,.17,.35)
            if w%2: s.p(RIDE,b+.66,.1,.35); s.p(HAT,b,.3,-.3)
            s.p(BRUSH,b,.17 if w%2 else .09,-.15)
        if w in(1,) or (w==2 and r.random()<.35):
            for q in k: s.p(ins(R0+12+q,s.q*.7),b+.66,.25,-.25)
        if mel and (b//8)%2==0 or mel and w>1:
            for o in(0,.66):
                if r.random()<dens*(.9 if o==0 else .6):
                    c=[R0+q+z for q in(*k,14) for z in(12,24,36)]; c=[q for q in c if 67<=q<=86]; last=min(c,key=lambda q:abs(q-last-r.integers(-5,6))+r.random()); s.p(ins(last,s.q*.6),b+o,.42,.25)
def plucky(s,seed=2,mel=(0,None,2,1,None,2,0,None),drums=True,oct=12):
    for b in range(s.n*2):
        h=b/2; R0,k=s.c(h); 
        if b%4==0: s.p(pizz(R0-12 if R0>47 else R0),h,1.0,-.2)
        if b%4==2:
            for q in k[:3]: s.p(pizz(R0+12+q),h,.42,.2)
        q=mel[(b+(b//16)*3)%len(mel)]
        if q is not None: s.p(pizz(R0+oct+12+k[q%len(k)]),h,.62,.35)
        if drums:
            s.p(SHK,h,.35,.4)
            if b%8==4: s.p(SNAP,h,.35,-.3)
def pads(s,per=8,oct=0,g=1):
    for b in range(0,s.n,per):
        R0,k=s.c(b)
        for q in k: s.p(pad(R0+oct+q,s.q*per),b,g,R.uniform(-.5,.5))
        s.p(pad(R0-12+oct,s.q*per),b,g)
def solo(s,ins,notes,g=.8,step=1,pan=0):
    i=0
    while i*step<s.n:
        m=notes[i%len(notes)]
        if m is not None: s.p(ins(m,s.q*step*1.6),i*step,g,pan)
        i+=1
def pulse(s,seed=3,grow=True,tom=True):
    for b in range(s.n*2):
        h=b/2;u=min(1,.35+h/s.n) if grow else .8;R0,k=s.c(h)
        s.p(bass(R0-12 if R0>45 else R0,s.q*.4),h,.6*u)
        s.p(HAT,h,.4*u,.3); 
        if b%2: s.p(HAT,h+.25,.2*u,.3)
        if tom and b%8 in(0,3,6): s.p(TOM,h,.6*u,-.2)
        if b%8==4: s.p(SNARE,h,.22*u)
        if b%4==0 and grow:
            for q in k: s.p(brass(R0+12+q,s.q*.35),h+.5,.28*u,-.1)
# ---------------------------------------------------------------- timeline helpers
SH=T['shots']; BT=T['beats']; st=lambda i:SH[i]['start']; en=lambda i:SH[i]['end']
def idx(name,n=0): return [i for i,s in enumerate(SH) if s['name']==name][n]
def cue(i,frag,n=0):
    import re
    f=[re.sub(r'[^a-z0-9]','',w.lower()) for w in frag.split()]; w=BT[SH[i]['beat']]['words']; c=0
    for a in range(len(w)-len(f)+1):
        if all(w[a+k]['w']==f[k] for k in range(len(f))):
            if c==n: return w[a]['t']
            c+=1
    raise SystemExit(f'cue {frag} not in shot {i} {SH[i]["name"]}')
chap={c['name']:c['t'] for c in T['chapters']}
Am=[(45,'m7'),(50,'m7'),(52,'7'),(45,'m7')]; NOIR=[(50,'m9'),(50,'m9'),(55,'m7'),(57,'7')]; TWO=[(50,'m7'),(55,'7'),(48,'M7'),(57,'7')]
# --- score by scene
def score():
  global s
  def S(a,b,*k,**kw): return Sec(a,b,*k,**kw)
  s=S(0,st(5)-.05,126,[(50,'m'),(50,'m'),(46,'M7'),(57,'7')],1.0,.6,.25);pulse(s);s.done()
  s=S(st(6),st(9)-.35,60,[(50,'m'),(46,'M7')],1.6,1,.4);pads(s,4);solo(s,vibe,[74,None,77,None,76,None,69,None],.5);s.done()
  s=S(st(9),st(10)+1.6,126,[(50,'m6')],1.0,.01,1.4)
  for q in(38,50,57,62,65,69): s.p(brass(q,.35),0,.7); s.p(brass(q+(1 if q>50 else 0),.18),1.5,.5); s.p(brass(q,1.3),2,.8)
  for b in(0,1.5,2): s.p(KICK,b,1.2); s.p(SNARE,b,.7)
  s.p(RIDE,0,1.2);s.p(RIDE,2,1.6);s.done()
  s=S(st(10)+.9,idx and st(18)-.1,112,NOIR,1.0,.8,.4);swing(s,seed=4);s.done()
  s=S(st(20),st(25)-.1,112,Am,.95,.4,.4);swing(s,seed=9,comp='piano');s.done()
  s=S(st(25),st(27)-.2,84,[(48,'M7'),(53,'M7'),(50,'m7'),(55,'7')],1.05,.3,.6);pads(s,4,12,.8)
  for b in range(s.n*3):
      R0,k=s.c(b/3);s.p(vibe(R0+24+(k*2)[b%6%len(k)]+(12 if b%6>3 else 0),.4),b/3,.32,.4*np.sin(b))
  s.done()
  s=S(st(27),st(31)-.1,104,[(43,'6'),(43,'6'),(50,'m7'),(50,'7')],.95,.2,.5);plucky(s);s.done()
  s=S(st(31),st(34),60,[(50,'m'),(46,'M7')],1.4,.6,.5);pads(s,4);s.done()
  s=S(st(34),st(37)-.3,104,[(43,'6'),(48,'6'),(50,'7'),(43,'6')],.9,.2,.4);plucky(s,mel=(0,2,None,1,2,None,3,None));s.done()
  s=S(st(37),st(44)-.2,112,TWO,.95,.3,.6);swing(s,seed=21);s.done()
  s=S(st(44),st(46)-.2,70,[(50,'m')],1.0,.2,.4);solo(s,piano,[50,57,62,65,None,64,62,None],.6);s.done()
  s=S(st(46),st(49)-.1,112,NOIR,.9,.2,.4);swing(s,seed=33,mel=False);s.done()
  s=S(st(49),st(57)-.25,132,[(45,'m'),(45,'m'),(50,'m'),(52,'7'),(45,'m'),(53,'M'),(52,'7'),(52,'7')],1.05,.2,.35)   # 1913: tango
  for b in range(s.n):
      R0,k=s.c(b);u=.55+.45*b/s.n;w=b%4;s.p(bass(R0-(12 if R0>47 else 0)+(7 if w==2 else 0),s.q*.6),b,.8 if w!=1 else .3)
      if w in(0,1,2,3):
          for q in k: s.p(reed(R0+12+q,s.q*.28),b,.32*u,-.2)
      if w==3:
          for q in k: s.p(reed(R0+12+q,s.q*.2),b+.5,.4*u,-.2)
      M=[76,75,76,81,None,79,77,76,74,73,74,77,None,76,74,72];m=M[b%16]
      if m: s.p(reed(m,s.q*.8),b,.7*u,.25)
      if b>s.n*.35: s.p(SNARE,b,.12*u); s.p(TOM,b,.4*u*(w==0))
  s.done()
  s=S(st(57),st(58)-.3,66,[(45,'m')],1.0,.1,.5);solo(s,pizz,[69,None,64,None,72,71,69,None],.9);s.done()
  s=S(st(58),st(62)-.1,120,[(48,'6'),(45,'7'),(50,'m7'),(55,'7')],1.0,.2,.2);plucky(s,mel=(0,1,2,3,None,2,1,None));s.done()
  s=S(st(62),st(64)-.2,108,[(50,'m'),(49,'d'),(48,'M'),(47,'d')],1.0,.1,.2);pulse(s,tom=True);s.done()
  s=S(st(64),st(68)-.3,112,NOIR,.9,.6,.5);swing(s,seed=41,comp='piano',dens=.4);s.done()
  s=S(st(68),st(74)-.2,116,[(53,'M7'),(50,'m7'),(55,'m7'),(48,'7')],.95,.2,.5)                # slot-machine tune
  for b in range(s.n*4):
      h=b/4;R0,k=s.c(h);A=[0,1,2,3,2,1,3,2]
      s.p(chipn(R0+24+k[A[b%8]%len(k)],.1),h,.32,.5*np.sin(b*.7))
      if b%4==0: s.p(bass(R0-12+(7 if b%8 else 0),s.q*.7),h,.8); s.p(KICK,h,.45)
      if b%8==4: s.p(SNAP,h,.5)
      if b%2==0: s.p(SHK,h,.4)
  s.done()
  s=S(st(74),st(75)-.05,60,[(50,'m'),(49,'d')],1.4,.5,.1);pads(s,4);s.done()
  s=S(st(77),st(80)-.4,116,[(53,'M7'),(50,'m7'),(55,'m7'),(48,'7')],.85,.3,.8);plucky(s,mel=(2,None,1,None,3,2,None,0));s.done()
  s=S(st(80),st(84)+.15,92,[(50,'m9'),(46,'M7'),(43,'m9'),(45,'m7')],1.1,1.2,.12)              # the zone: hypnotic loop
  pads(s,8,0,1.1)
  for b in range(s.n*4):
      h=b/4;R0,k=s.c(h,8);s.p(vibe(R0+24+k[(b*3)%len(k)]+(12 if b%5==0 else 0),.15),h,.2+.08*np.sin(b*.11),.7*np.sin(b*.39))
      if b%4==0: s.p(KICK,h,.35)
  s.done()
  s=S(st(88),st(99)-.1,124,[(52,'m7'),(52,'m7'),(57,'7'),(52,'m7'),(48,'7'),(47,'7'),(52,'m7'),(47,'7')],1.0,.4,.5) # Thorp: spy riff
  for b in range(s.n*2):
      h=b/2;R0,k=s.c(h);o=b%8;m=[0,None,0,3,None,5,6,7][o]
      if m is not None: s.p(bass(R0-12+m,s.q*.45),h,.9)
      if b%4==2: s.p(SNAP,h,.7,-.3)
      s.p(HAT,h+(.16 if b%2 else 0),.25,.3)
      if o in(3,) and (b//8)%2: 
          for q in k: s.p(vibe(R0+12+q,.3),h,.3,.3)
      if (b//16)%2 and o in(0,2,3,6): s.p(piano(R0+24+[0,0,3,2,0,0,5,3][o],.25),h,.45,.2)
  s.done()
  s=S(st(100),st(105)-.05,132,[(50,'m'),(50,'m'),(53,'M'),(57,'7')],1.05,.3,.1);pulse(s);s.done()
  s=S(st(105),st(109),140,[(50,'m'),(46,'M'),(53,'M'),(48,'M')],1.05,.05,.8);pulse(s,grow=False)
  for b in range(0,s.n,2):
      R0,k=s.c(b)
      for q in k: s.p(brass(R0+12+q,s.q*.8),b,.3)
  s.done()
  s=S(st(109),st(111),70,[(50,'m9'),(46,'M7')],1.5,.8,.1);pads(s,4);solo(s,vibe,[74,81,77,76],.4);s.done()
  s=S(st(111),st(113)-.02,150,[(50,'m'),(49,'d'),(48,'M'),(47,'d')],1.15,.05,.03);pulse(s,grow=True);s.done()
  # (near silence for the last spin and "Green.")
  s=S(st(116)+.3,st(126)-.2,58,[(50,'m9'),(46,'M7'),(53,'M7'),(48,'M')],1.0,1.5,1.2)           # the watch: lone piano
  solo(s,piano,[62,None,69,None,65,None,64,None,58,None,65,None,62,None,None,None,60,None,69,67,65,None,64,None,60,None,64,None,55,None,None,None],.62,.5);pads(s,8,0,.45);s.done()
  s=S(st(126),st(130)-.2,76,[(53,'M9'),(48,'M7'),(50,'m9'),(46,'M9')],1.05,.8,.9)               # sunrise
  pads(s,4,0,.8)
  for b in range(s.n*2):
      h=b/2;R0,k=s.c(h);s.p(piano(R0+12+(k+tuple(q+12 for q in k))[[0,2,3,5,4,3,2,1][b%8]],.5),h,.42,.3*np.sin(b))
  s.done()
  s=S(st(130),cue(132,'What time')-.3,112,NOIR,.95,.6,.5);swing(s,seed=4,dens=.4);s.done()
  s=S(st(133),T['dur']-.2,112,NOIR,1.1,.02,2.2);swing(s,seed=4);
  for q in(38,50,57,62,65): s.p(brass(q,.3),0,.5)
  s.done()
if PART=='music': score(); np.save(W+'/mus.npy',mus.astype('f4')); sys.exit()
# ---------------------------------------------------------------- sound effects
def click(f=1800,d=.05,g=1): t=tt(d);return (np.sin(2*np.pi*f*t)+.7*np.sin(2*np.pi*f*1.63*t)+.4*np.sin(2*np.pi*f*2.41*t))*np.exp(-t*110)*g
def chipclack(n=4,sp=.05):
    x=np.zeros(int((n*sp+.2)*SR))
    for i in range(n): c=click(R.uniform(2300,3400),.06)*R.uniform(.5,1);j=int((i*sp+R.uniform(0,.015))*SR);x[j:j+len(c)]+=c
    return x*.35
def whoosh(d=.45,lo=300,hi=3200):
    x=noise(d);t=tt(d);o=np.zeros(len(x));K=12
    for k in range(K):
        f=lo*(hi/lo)**(k/(K-1));o+=bp(x,f*.8,f*1.25,1)*np.exp(-((t/d-(.15+.7*k/(K-1)))/.16)**2)
    return edge(o,.02,.05)*.55
def pop(f=520): t=tt(.12);return np.sin(2*np.pi*(f*t+f*1.6*t*t*3))*np.exp(-t*34)*.5
def boom(f=44,d=2.4): t=tt(d);return edge((np.sin(2*np.pi*(f*t+26*(1-np.exp(-t*9))/6))*np.exp(-t*2)+lp(noise(d),170)*np.exp(-t*3)*2.2),.004,.3)*.8
def thud(): t=tt(.6);return (np.sin(2*np.pi*(62*t+20*(1-np.exp(-t*24))/8))*np.exp(-t*9)+lp(noise(.6),420)*np.exp(-t*20)*1.4)*.8
def rolling(d,v0=1,v1=.3):
    """ball running round the wheel: rumble + rattling over the track, slowing down"""
    t=tt(d);u=t/d;v=v0+(v1-v0)*u;ph=np.cumsum(v)/SR;x=bp(noise(d),500,2600)*(.45+.55*np.abs(np.sin(2*np.pi*ph*1.4)))*v+lp(noise(d),240)*1.1*v;return edge(x,.15,.12)*.3
def bounce(n=9):
    x=np.zeros(int(2.4*SR));t=.0;g=.2
    for i in range(n): c=click(R.uniform(2100,2900),.07)*(.95**i);j=int(t*SR);x[j:j+len(c)]+=c;t+=g;g*=.86
    return x*.4
def cheer(d,g=1):
    t=tt(d);x=np.zeros(len(t))
    for _ in range(26):
        f=R.uniform(260,620);vib=np.cumsum(f*(1+.05*np.sin(2*np.pi*R.uniform(3,6)*t+R.random()*6)+.12*np.sin(2*np.pi*R.uniform(.3,.9)*t+R.random()*6)))/SR
        y=sum(np.sin(2*np.pi*vib*k)/k for k in range(1,7));x+=y*np.clip(np.sin(2*np.pi*R.uniform(.25,.7)*t+R.random()*6),0,1)*R.uniform(.2,1)
    x=bp(x,500,3000)*.05
    c=np.zeros(len(t)+4000)
    for _ in range(int(d*95)): j=R.integers(0,len(t));L=700;c[j:j+L]+=R.standard_normal(L)*np.exp(-np.arange(L)/120)*R.uniform(.2,1)
    x+=bp(c[:len(t)],900,3200)*.42+bp(noise(d),350,1500)*.16;return edge(x,.25,.45)*.55*g
def murmur(d):
    x=np.zeros(int(d*SR));t=tt(d)
    for _ in range(9): f=R.uniform(250,900);x+=bp(noise(d),f*.8,f*1.3,1)*np.clip(np.sin(2*np.pi*R.uniform(1.5,4)*t+R.random()*6)+.3*np.sin(2*np.pi*R.uniform(.2,.6)*t),0,1)
    return edge(x,.4,.4)*.16
def slotroom(d):
    """distant casino floor: murmur + random far-off slot chimes"""
    x=murmur(d)*.8
    for _ in range(int(d*1.5)):
        b=R.choice([72,76,79,84,88,91]);q=R.uniform(0,max(.1,d-1))
        for k in range(R.integers(2,5)):
            y=lp(bell(hz(b+[0,4,7,12][k%4]),.5),3000)*R.uniform(.05,.12);j=int((q+k*.09)*SR);n=min(len(y),len(x)-j)
            if n>0:x[j:j+n]+=y[:n]
    return edge(x,.4,.4)
def jingle(ns,sp=.075,d=.8,g=1):
    x=np.zeros(int((len(ns)*sp+d+.1)*SR))
    for i,m in enumerate(ns): y=bell(hz(m),d)*g;j=int(i*sp*SR);x[j:j+len(y)]+=y
    return x
def reelspin(d):
    x=np.zeros(int(d*SR)+3000);t=0
    while t<d-.03: c=click(900,.03)*.32;j=int(t*SR);x[j:j+len(c)]+=c;t+=.045
    return x[:int(d*SR)]+edge(bp(noise(d),200,900),.05,.05)[:int(d*SR)]*.05
def water(d): return edge(bp(noise(d),700,5200)*(.8+.2*np.sin(2*np.pi*.7*tt(d))),.5,.5)*.12
def night(d):
    t=tt(d);x=lp(noise(d),220)*.35;x+=np.sin(2*np.pi*4300*t)*np.clip(np.sin(2*np.pi*17*t),0,1)*np.clip(np.sin(2*np.pi*.45*t),0,1)*.02;return edge(x,.8,.8)*.5
def chirp(): t=tt(.16);return np.sin(2*np.pi*(3300*t+1500*np.sin(2*np.pi*7*t)/20))*np.sin(np.pi*t/.16)*.16
def paper(d=.25): return edge(hp(noise(d),2200)*np.abs(np.sin(tt(d)*37))*np.sin(np.pi*tt(d)/d),.005,.05)*.3
def scribble(d):
    x=bp(noise(d),2500,7000)*np.clip(np.sin(2*np.pi*7.5*tt(d)),0,1)**.6;return edge(x,.02,.05)*.14
def gasp(): t=tt(.6);return bp(noise(.6),900,3500)*np.sin(np.pi*np.clip(t/.6,0,1))**2*.28
def heart(): 
    x=np.zeros(int(.7*SR));
    for a,g in((0,1),(.24,.7)): y=(lambda t:np.sin(2*np.pi*(48*t+6*(1-np.exp(-t*30))/6))*np.exp(-t*13))(tt(.3))*g;j=int(a*SR);x[j:j+len(y)]+=y
    return x*1.1
def buzz(): t=tt(.7);return edge(sum(np.sign(np.sin(2*np.pi*f*t)) for f in(110,117))*np.where((t%.35)<.28,1,0),.01,.05)*.08
def bleep(d):
    x=np.zeros(int(d*SR));t=0
    while t<d-.08: y=edge(np.sin(2*np.pi*R.choice([880,1175,1320,1760,990])*tt(.06)),.003,.02)*.1;j=int(t*SR);x[j:j+len(y)]+=y;t+=R.choice([.08,.12,.16])
    return x
def door(): return np.concatenate([thud()*1.2,np.zeros(100)])
def steps(d,sp=.36):
    x=np.zeros(int((d+.3)*SR));t=0
    while t<d: y=(lp(noise(.09),700)*np.exp(-tt(.09)*45))*.7;j=int(t*SR);x[j:j+len(y)]+=y;t+=sp
    return x
P=lambda x,t,g=1,pan=0:put(fx,x,t,g,pan)
D=lambda i:en(i)-st(i)
def amb(i,j,f,g): P(f(en(j)-st(i)+.3),st(i)-.15,g)
def effects():
  # ambience beds
  amb(0,5,slotroom,.55);amb(2,2,lambda d:cheer(d),.55);P(cheer(3.6),0,.42);P(cheer(3.7),st(5)-.1,.5)
  amb(10,12,slotroom,.3);amb(13,19,slotroom,.45);amb(20,23,slotroom,.25);amb(27,48,slotroom,.33);amb(50,50,murmur,.8);amb(52,52,murmur,1.3);amb(54,54,murmur,1.6)
  amb(58,68,slotroom,.3);amb(69,79,slotroom,.33);amb(82,82,murmur,.15);amb(83,87,slotroom,.3);amb(90,90,murmur,.5);amb(95,95,murmur,.6);amb(97,98,slotroom,.3)
  amb(100,104,slotroom,.4);amb(105,106,lambda d:cheer(d),.3);amb(107,107,lambda d:cheer(d),.65);amb(108,109,murmur,.7);P(cheer(D(111)+D(112)),st(111)-.1,.75)
  amb(116,117,night,.8);amb(119,120,night,.8);amb(125,125,night,.35);amb(24,24,water,.7);amb(126,126,water,.8);amb(130,132,slotroom,.4)
  for i in(125,126,129):
      for k in range(5): P(chirp(),st(i)+.4+k*.62+R.uniform(0,.3),.5,R.uniform(-.8,.8))
  # cold open
  P(chipclack(9),st(0)+.4,.9);P(chipclack(5),st(1)+.1,.8);P(jingle([79,84,88]),st(1)+.35,.5);P(rolling(D(3)+.1,1.3,.8),st(3),.95);P(rolling(D(4),.8,.35),st(4),.95);P(bounce(5),en(4)-.9,.3)
  P(boom(),st(5),.55);P(whoosh(.5),st(6)-.2,.5);P(whoosh(1.0,150,900),st(7)+.2,.4);P(door(),st(7)+1.15,.9);P(rolling(2,.6,.4),st(8),.35);P(boom(40,3),st(9),.8);P(whoosh(.5),st(9)-.35,.6)
  # walk through the video, shot by shot
  P(steps(2.4),st(10)+.2,.6);P(paper(),st(11)+.1,.9);P(whoosh(),st(11)-.15,.4);P(pop(),st(12)+.25,.6);P(pop(660),st(12)+.6,.5);P(pop(800),st(12)+.95,.5)
  P(pop(330),st(15)+.5,.6);P(whoosh(1.2,200,1400),st(16),.35);tick=TICKC*.5
  for i in(18,85):
      for k in range(int(D(i)*2)): P(tick*(1 if k%2 else .7),st(i)+.12+k*.5,1.1)
  P(whoosh(.35),st(18)-.15,.4);P(paper(.4),st(20),1);P(thud(),st(20)+.12,.35)
  for c in('Low','no clocks','no windows'): P(thud(),cue(21,c),.45);P(pop(),cue(21,c),.4)
  P(scribble(D(22)-.3),st(22)+.1,1.2);P(jingle([72,76],.1,.5),st(23)+.3,.35);P(whoosh(.5),st(24)-.2,.4);P(jingle([72,76,79,84,88,91],.07,1.4),st(25)+.1,.35);P(jingle([91,88,84],.1,1),st(26)+.3,.2)
  P(chipclack(4),st(27)+.5,.6)
  for c in('Eighteen',):
      P(pop(500),cue(28,c),.6);P(pop(420),cue(28,c,1),.6)
  P(bell(2100,.9),st(29)+.15,.5);P(rolling(D(31),.5,.3),st(31),.35);P(jingle([85,91],.12,.9),cue(31,'Zero'),.45);P(jingle([85,91],.12,.9),cue(31,'double zero'),.45);P(whoosh(.35),st(32)-.1,.4)
  P(thud(),cue(33,'red loses'),.6);P(thud(),cue(33,'black loses'),.6);P(jingle([84,91],.08,.8),cue(33,'The house'),.5)
  for k in range(19): P(bell(R.uniform(2300,3000),.25),st(34)+.2+k*.055,.13,R.uniform(-.5,.5))
  P(bell(1650,1.4),cue(34,'five cents'),.6)
  for k in range(12): P(bell(R.uniform(1900,2900),.3),st(36)+k*.13,.16,R.uniform(-.8,.8))
  P(boom(50,1.6),st(36),.35);P(whoosh(.4),st(39)-.15,.4);P(jingle([72,76,79],.08),cue(39,'about'),.35);P(rolling(3,.8,.6),st(40)+.3,.35)
  for k in range(8): P(chipclack(2),st(40)+.3+k*.75,.55,R.uniform(-.4,.4))
  P(buzz(),st(41)+1,.55);P(whoosh(.4),st(41)-.15,.4);P(whoosh(.4),st(42)-.15,.35);P(edge(hp(noise(D(43)),4200),.2,.3)*.1,st(43),.8);P(chipclack(16,.045),st(45)+.4,1)
  for k in range(5): P(thud(),cue(46,'Black',k),.5);P(click(700,.08),cue(46,'Black',k),.5)
  P(jingle([61,58],.13,.6),cue(47,'red is due'),.35);P(whoosh(.7,200,1500),st(49)-.3,.6);P(rolling(D(50),1,.6),st(50),.6)
  for i in(51,53,55):
      n=SH[i]['o']['to']-SH[i]['o']['from']+1
      for k in range(n): P(thud(),st(i)+k*D(i)/n,.85);P(bounce(3),st(i)+k*D(i)/n,.5)
  P(boom(),st(55),.75);P(cheer(D(52)),st(52),.22);P(cheer(D(54)),st(54),.3);P(gasp(),st(56),.9);P(chipclack(8,.09),st(52)+.5,.7)
  P(rolling(D(57),.35,.1),st(57),.35);P(jingle([84,88,96],.05,.9),st(58)+.5,.45);P(scribble(1.0),st(59)+.1,1.3);P(scribble(1.3),st(59)+1.2,1.3);P(thud(),cue(59,'The martingale'),.45);P(scribble(.5),cue(59,'The martingale')+.25,1.3)
  for k in range(3): P(jingle([72+2*k,76+2*k,79+2*k],.05,.6),cue(60,'Ten',k),.4);P(chipclack(3),cue(60,'Ten',k),.7)
  P(jingle([72,76,79,84,79,84],.09,1),st(61)+.1,.45);P(cheer(D(61)+.1),st(61),.25)
  for k,c in enumerate(('Ten','Twenty','Forty','Eighty','A hundred and')): P(chipclack(2+2*k),cue(62,c),.8);P(thud(),cue(62,c),.35+.12*k)
  P(boom(46,1.8),cue(62,"and youre down"),.55);P(pop(300),st(63)+.2,.6);P(buzz(),cue(63,'You have'),.6)
  for k in range(30): P(click(1200+k*30,.03),st(65)+.3+k*.05,.18)
  P(thud(),cue(65,'almost nine'),.55);P(thud(),st(66)+.12,.8);P(bell(900,.8),cue(66,'Maximum'),.4)
  P(jingle([72,79,76,84],.09,.7),st(68)+.4,.4);sv=[cue(69,'Seven',0),cue(69,'Seven',1),cue(69,'so close')-.15];P(reelspin(sv[2]-st(69)),st(69),.9)
  for k,q in enumerate(sv): P(thud(),q,.75);P(bell([1047,1319,300][k],.9),q,.45)
  P(jingle([72,71,70,69],.16,.6),sv[2]+.25,.4);P(whoosh(.35),st(71)-.1,.4);P(reelspin(D(71)),st(71),.5);P(bleep(cue(71,'the moment')-st(71)),st(71),.8);P(click(500,.09),cue(71,'press'),.9);P(buzz(),cue(71,'the moment')+.2,.5)
  P(paper(.5),st(72),1.1);P(scribble(2.6),st(72)+.3,1)
  for k in range(32): P(click(1500,.03),cue(72,'A blank')+k*.03,.22)
  P(jingle([88,91,96],.07,1.2),cue(72,'The jackpot'),.5);P(reelspin(D(73)),st(73),.75)
  for k in range(int(D(74)/.55)): P(heart(),st(74)+.2+k*(.8 if st(74)+k*.8<cue(74,'And it') else .8),.45) if st(74)+.2+k*.8<en(74)-.4 else None
  P(jingle([84,88,91,96],.06,1.3),cue(74,'And it'),.5)
  J=jingle([72,76,79,84,88,91,96,91,88,84,88,91,96,100],.085,1.0);P(J,st(75),.75);P(J,st(75)+1.25,.36);P(boom(60,1),st(75),.5);P(cheer(2.2),st(75),.3);P(jingle([91,96,91,96,91,96],.09,.4),st(75)+.2,.4);P(paper(),cue(75,'You bet'),1);P(jingle([76,75,74,73,72],.15,.7),cue(75,'You won thirty'),.5);P(thud(),cue(75,'You won thirty')+.7,.5);P(J,st(76),.16)
  for k in range(9): P(edge(np.sin(2*np.pi*1000*tt(.09)),.005,.02),st(77)+.4+k*.62,.09)
  P(bell(1650,1),st(78)+.4,.5);P(bell(1750,1),st(78)+.75,.5);P(bell(1650,1),cue(78,'twice'),.5)
  P(reelspin(D(79)),st(79),.35);P(paper(.3),st(79)+.2,1)
  for k in range(16): P(paper(.12),st(79)+.4+k*.5,.5,R.uniform(-.7,.7))
  P(jingle([79,84],.08),cue(79,'six hundred'),.4);P(jingle([72,67,60],.16,.9),cue(79,'And about'),.45)
  P(boom(38,3),st(80),.5);P(reelspin(en(83)-st(80)),st(80),.17);P(whoosh(1.2,150,1200),cue(81,'The machine')-.3,.5)
  P(thud(),st(84)+.15,.6);P(thud(),st(84)+.42,.6);P(whoosh(.3),st(85)-.1,.4);P(boom(42,2),st(86),.75);P(gasp(),st(86)+.1,.8);P(paper(),st(87)+.1,.8);P(jingle([67,63,60],.2,.9),st(87)+.5,.35)
  P(whoosh(.4),st(89)-.15,.4);P(scribble(.8),st(89)+.2,1.2)
  for k in range(4): P(paper(.12),st(90)+.35+k*.28,1.2);P(paper(.12),st(95)+.35+k*.28,1.2)
  for k in range(22): P(paper(.06),st(91)+k*.045,.8,(k%13)/8-.7)
  for k in range(20): P(paper(.09),st(92)+.3+k*.09,.7,R.uniform(-.6,.6))
  P(whoosh(.9,150,900),st(93)+.4,.5);P(thud(),st(93)+1.5,.45);P(bleep(D(94)),st(94),.9);P(chipclack(10),st(95)+.4,.8);P(thud(),st(96)+.1,.7);P(paper(.4),st(96)+.05,1)
  for k in range(10): P(paper(.14),st(97)+k*.27,1)
  P(thud(),st(98)+.5,.7);P(whoosh(.6),st(98)+.5,.5);P(steps(2.6,.3),st(100)+.2,.8);P(chipclack(6),st(101)+.5,1);P(rolling(D(101)-.4,1.2,.6),st(101)+.6,.7)
  for i,ns in((102,[72,76,79,84]),(103,[74,78,81,86,90]),(104,[72,76,79,84,88,91,96,100])):
      P(boom(60,1.1),st(i),.75);P(jingle(ns,.06,1),st(i)+.02,.65);P(cheer(D(i)+.3),st(i)-.05,.35+.15*(i-102));P(chipclack(6),st(i)+.12,.8)
  for i in(102,103): P(chipclack(4),st(i)+.55*D(i),.9)
  P(bounce(4),st(103)-.55,.5);P(bounce(4),st(104)-.55,.5);P(chipclack(5),st(105)+.1,.7);P(pop(),st(106)+.2,.5);P(jingle([84,91],.1,1.3),cue(108,'and its two'),.45)
  P(boom(38,3),st(109),.4)
  for k in range(6): P(thud(),st(110)+.2+k*.22,.5+.08*k)
  P(boom(),st(111),.8);P(whoosh(.8,2500,200),st(112)+1.3,.5)
  # last spin: everything else is gone, only the ball and a heartbeat
  P(rolling(D(113)+.1,.8,.16),st(113),1.0)
  for k in range(4): P(heart(),st(113)-.6+k*.72,.9) if st(113)-.6+k*.72<st(114)-.25 else None
  P(bounce(4),st(114)-.62,.8);P(click(1700,.09),st(114)+.0,1);P(boom(34,3.4),st(114)+.62,.55)
  P(edge(lp(noise(1.6),1800),.3,.5)*.18,st(115)+.2,1);P(chipclack(16,.055),st(115)+.45,1);P(bell(1650,2.2),cue(115,'The nickel'),.6)
  P(steps(1,.45),st(116)+1.1,.6);P(lp(cheer(D(118)),900),st(118),.6);P(whoosh(.5),st(118)-.2,.3)
  for k,c in enumerate(('the car','Then the tools')): P(thud(),cue(121,c),.6);P(thud(),cue(121,c)+.55,.8)
  for k in range(5): P(tick,cue(121,'Then this')+.1+k*.5,1)
  P(bell(1300,1.2),st(122)+.25,.45);P(bell(1750,1),st(122)+.45,.3);P(bell(1300,1.2),st(123)+.2,.4)
  for k in range(7): P(tick,st(125)+.6+k*.5,1.2)
  for k in range(38): P(click(2300+k*25,.05),st(127)+.1+k*.05,.16,R.uniform(-.6,.6))
  P(edge(sum(np.sin(2*np.pi*f*tt(1.1)) for f in(440,480)),.02,.05)*.05,st(128)+.4,1);P(edge(sum(np.sin(2*np.pi*f*tt(1.1)) for f in(440,480)),.02,.05)*.05,st(128)+2.3,1)
  P(steps(4.2,.42),st(129)+.1,.45);P(door(),st(130)-.05,.6);P(steps(2.6,.3),st(130)+.2,.7)
  for k in range(5): P(tick,cue(132,'What time')+.75+k*.5,1.3)
  P(boom(40,2.5),st(133),.55)
if PART=='sfx': effects(); np.save(W+'/fx.npy',fx.astype('f4')); sys.exit()
mus=np.load(W+'/mus.npy').astype(float); fx=np.load(W+'/fx.npy').astype(float)
# ---------------------------------------------------------------- mix: music ducks under the voice
v,sr=sf.read(W+'/narration.wav');v=resample_poly(v,SR//sr,1);v=np.concatenate([v,np.zeros(max(0,N-len(v)))])[:N]
v=hp(v,75);v=v+.22*bp(v,2600,6500);v=np.tanh(v*1.5/np.max(np.abs(v))*1.15)*.62
w=int(.05*SR);e=np.sqrt(np.convolve(v**2,np.ones(w)/w,'same'));on=(e>.02).astype(float)
def smooth(x,a,r):  # block envelope follower
    B=240;y=x[:len(x)//B*B].reshape(-1,B).max(1);o=np.zeros(len(y));c=0;ka=1-np.exp(-B/SR/a);kr=1-np.exp(-B/SR/r)
    for i,q in enumerate(y): c+=(q-c)*(ka if q>c else kr);o[i]=c
    return np.interp(np.arange(len(x)),np.arange(len(y))*B,o)
dk=smooth(on,.05,.45)
rms=lambda x:np.sqrt(np.mean(x[np.abs(x).sum(1)>1e-4]**2))
print('raw rms  music %.4f sfx %.4f voice %.4f'%(rms(mus),rms(fx),np.sqrt(np.mean(v[e>.02]**2))))
mus=np.tanh(mus*1.3)/1.3; fx=np.tanh(fx*.95)
M=mus*(1-.62*dk)[:,None]; F=fx*(1-.62*dk)[:,None]; X=M+F+v[:,None]
X=X[:int(T['dur']*SR)]; f=int(1.2*SR); X[-f:]*=np.linspace(1,0,f)[:,None]
sf.write(W+'/music.wav',M[:len(X)],SR);sf.write(W+'/sfx.wav',F[:len(X)],SR);sf.write(W+'/mix.wav',X/max(1,np.abs(X).max()/.98),SR,subtype='PCM_24');print('peak',np.abs(X).max())
