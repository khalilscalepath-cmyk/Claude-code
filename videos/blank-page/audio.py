"""Score and sound effects for "The Blank Page", synthesised from scratch (no samples, no licences).
usage: audio.py work_dir long|short   reads <name>.json, <name>_shots.json, voice_<name>.wav; writes <name>_mix.wav"""
import sys,json,numpy as np,soundfile as sf,functools
from scipy.signal import butter,sosfilt,fftconvolve
W,NM=sys.argv[1:3];D=json.load(open(f'{W}/{NM}.json'));SH=json.load(open(f'{W}/{NM}_shots.json'));SR=48000;N=int(D['dur']*SR);R=np.random.default_rng(3)
mus=np.zeros((N+SR*8,2));fx=np.zeros((N+SR*8,2));wet=np.zeros((N+SR*8,2))
flt=lambda x,f,b:sosfilt(butter(2,f,b,fs=SR,output='sos'),x)
tt=lambda d:np.arange(int(d*SR))/SR
nz=lambda d:R.standard_normal(int(d*SR));hz=lambda m:440*2**((m-69)/12)
def env(n,a,r):
    e=np.ones(n);a=max(1,min(int(a*SR),n//2));r=max(1,min(int(r*SR),n-a));e[:a]=np.sin(np.linspace(0,np.pi/2,a))**2;e[n-r:]*=np.cos(np.linspace(0,np.pi/2,r))**2;return e
def put(b,x,t,g=1,pan=0,rv=0):
    i=int(t*SR)
    if i<0:x=x[-i:];i=0
    n=min(len(x),len(b)-i);a=(pan+1)*np.pi/4
    if n>0:
        s=np.stack([x[:n]*g*np.cos(a),x[:n]*g*np.sin(a)],1)*1.3;b[i:i+n]+=s
        if rv:wet[i:i+n]+=s*rv
# instruments
@functools.lru_cache(None)
def pluck(m,d=.34,b=1.):
    t=tt(d+.25);f=hz(m);return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(6+4.5*k/b))/k for k in range(1,12) if f*k<9000)*env(len(t),.003,.1)*.3
@functools.lru_cache(None)
def bass(m,d=.22):t=tt(d);f=hz(m);return np.tanh(1.6*(np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t)+.18*np.sin(6*np.pi*f*t)))*np.exp(-t*7)*env(len(t),.004,.06)*.55
@functools.lru_cache(None)
def piano(m,d=4.,v=.6):
    t=tt(d);f=hz(m);x=sum(np.sin(2*np.pi*f*k*np.sqrt(1+.0004*k*k)*t+k)*np.exp(-t*(.55+.28*k)*(f/220)**.4)/k**(1.5-.3*v) for k in range(1,11));return x*env(len(t),.003,.5)*.4
def string(m,d,a=1.2,r=1.6,br=1.):
    t=tt(d);x=np.zeros(len(t))
    for q in(-.006,-.002,.003,.007):
        f=hz(m)*(1+q);ph=2*np.pi*f*t+R.random()*6.28+.3*np.sin(2*np.pi*(4.6+q*60)*t)
        for k in range(1,int(min(11,6000/f))):x+=np.sin(k*ph)/k**(2.2-.5*br)
    return x*env(len(t),a,r)*.09
def pad(ms,a,b,g=1,at=1.2,rl=1.6,br=.8):
    for i,m in enumerate(ms):put(mus,string(m,max(.6,b-a+rl*.6),at,rl,br),a,g,(-1)**i*.35,.5)
def sub(f0,f1,d,dec=2.5):t=tt(d);f=f1+(f0-f1)*np.exp(-t*9);return np.tanh(1.8*np.sin(2*np.pi*np.cumsum(f)/SR))*np.exp(-t*dec)*env(len(t),.003,.2)
kick=sub(120,46,.26,14);hat=flt(nz(.05),7000,'high')*np.exp(-tt(.05)*90)*.35
def boom(d=3.):return sub(95,34,d,1.5)+.5*flt(nz(d),[60,420],'band')*np.exp(-tt(d)*4)
# effects
def noise(d,lo,hi,a=.5,r=.8):return flt(nz(d),[lo,hi],'band')*env(int(d*SR),a,r)
def whoosh(d=.32,lo=400,hi=4200):return noise(d,lo,hi,d*.55,d*.4)
def pop(f=520):t=tt(.11);return np.sin(2*np.pi*np.cumsum(f*(1+1.1*t/.11))/SR)*np.exp(-t*32)*env(len(t),.002,.02)
def tick(f=1250):t=tt(.05);return flt(nz(.05),[1800,6000],'band')*np.exp(-t*170)+.4*np.sin(2*np.pi*f*t)*np.exp(-t*110)
def thud():t=tt(.4);return sub(150,58,.4,11)+.55*flt(nz(.4),[200,2600],'band')*np.exp(-t*42)
def scribble(d):
    x=np.zeros(int(d*SR));t0=0
    while t0<d-.09:q=R.uniform(.05,.12);i=int(t0*SR);s=noise(q,1800,6500,.02,.04);x[i:i+len(s)]+=s[:len(x)-i]*R.uniform(.5,1);t0+=q+R.uniform(.0,.03)
    return x
def bell(f,d=1.6):t=tt(d);return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(2.5+k))/k**.8 for k in(1,2.76,5.4))*env(len(t),.001,.2)*.4
def ring(d=1.):t=tt(d);return (np.sin(2*np.pi*1210*t)+np.sin(2*np.pi*1545*t)+.5*np.sin(2*np.pi*2890*t))*(.55+.45*np.sign(np.sin(2*np.pi*23*t)))*env(len(t),.005,.18)*.25
def siren(d):t=tt(d);f=520+230*np.sin(2*np.pi*.62*t-1.4);p=2*np.pi*np.cumsum(f)/SR;return flt(np.sin(p)+.45*np.sin(2*p)+.3*np.sin(3*p),[350,3200],'band')*env(len(t),.12,.5)
def beep(f=880,d=.12):t=tt(d);return np.sin(2*np.pi*f*t)*env(len(t),.004,.02)
def ping():t=tt(1.2);return np.sin(2*np.pi*1040*t)*np.exp(-t*5)*env(len(t),.003,.1)
def click():t=tt(.06);return flt(nz(.06),[900,5000],'band')*np.exp(-t*110)
def riser(d,lo=200,hi=4000):t=tt(d);return (flt(nz(d),[lo,hi],'band')*(t/d)**3+.2*np.sin(2*np.pi*np.cumsum(120*2**(t/d*2))/SR)*(t/d)**2.5)*env(len(t),.05,.03)
def breath(d=1.3):return noise(d,300,1600,.15,.7)
P=lambda t,g=.34,f=520,p=0:(put(fx,pop(f),t,g,p,.15))
# ---- effects follow the pictures
for i,s in enumerate(SH):
    n,t,d,o=s['scene'],s['t'],s['d'],s['o'];E=t+d
    if i and n not in('score','frozen','guess','waitFace','exhale','asks','nothing','emptyChair','lastPage','home'):put(fx,whoosh(.26+.1*(i%3)),t-.15,.13+.04*(i%2),(-1)**i*.5,.1)
    if n=='emptyPage':
        put(fx,whoosh(.25,900,6000),t,.14);[put(fx,thud(),t+.52+k*.7,.10) for k in range(int(max(0,(d-.6)/.7)))]
        if o['ring']<d:put(fx,scribble(.45),t+o['ring'],.42,.1)
    if n=='interrogate' and not i:put(fx,noise(d,60,240,.2,.4),t,.12)
    if n=='hands':[put(fx,whoosh(.25),t+o[k],.3,p) for k,p in(('a',-.5),('b',.5))];P(t+o['a']+.15,.3,480,-.4);P(t+o['b']+.15,.3,560,.4);P(t+o['e'],.45,700);P(t+o['e']+.35,.3,900)
    if n=='reprimand':put(fx,thud(),t+o['hit'],1.15,0,.3)
    if n=='endWorld':put(fx,riser(d-.05,90,2600),t,.5);[put(fx,whoosh(.8,200,2200),t+.15+k*.22,.18,.3*(k-2)) for k in range(5)]
    if n=='takeChair':put(fx,noise(.5,300,1500,.2,.2),t+d*.6,.12);P(t+.28,.42,430)
    if n=='titlePage':put(fx,scribble(1.25),t+.35,.4,.1)
    if n=='outside':put(fx,noise(d+.4,200,900,.8,.8),t,.12);[put(fx,beep(4300,.05)*.5,t+.4+k*.55+j*.07,.05,.6) for k in range(int(d/.55)) for j in range(3)];P(t+.92,.3)
    if n=='intro':[P(t+a,.36,440+90*k,.3) for k,a in enumerate(o.get('tags',[]))];('year' in o) and P(t+.17,.45,400)
    if n in('bunker','satWatch','bored','wiring'):put(fx,noise(d,80,300,.2,.2),t,.09)
    if n=='satWatch':[put(fx,beep(1400),t+.3+k*.8,.05,-.3,.5) for k in range(int(d/.8))];put(fx,whoosh(.5),t+o['beam'],.2)
    if n=='bored':[put(fx,tick(),t+.2+k*.55,.26,.4) for k in range(int(d/.55))]
    if n=='jobCard':P(t+.12,.4,420,-.4);P(t+o['b'],.45,560,.4);put(fx,ring(.35),t+o['b'],.16,.4);put(fx,scribble(.4),t+o['c'],.4);put(fx,scribble(.5),t+o['e'],.4)
    if n=='airliner':put(fx,noise(o['gone']+1.,90,900,.6,1.),t,.42,-.1);P(t+.32,.3);put(fx,boom(2.4),t+o['gone']+.1,.4,0,.5)
    if n=='quarter':[put(fx,tick(1000),t+k*.45,.3) for k in range(int(d/.45))];put(fx,thud(),t+.5,.4)
    if n=='siren':
        e=next((q['t'] for q in SH[i:] if q['scene']=='globeArc'),E);put(fx,siren(e-t+.5),t-.05,.62,0,.35)
    if n=='redRoom':put(fx,riser(o['hit'],150,3000),t,.4);put(mus,boom(),t+o['hit'],1.5,0,.5);put(fx,thud(),t+o['hit'],1.2,0,.4)
    if n=='globeArc':[(put(fx,thud(),t+a,.75,0,.3),put(fx,beep(740+80*k,.1),t+a,.2,0,.3),put(fx,whoosh(.9,200,2400),t+a,.22,.3)) for k,a in enumerate(o['at'])]
    if n=='sure':[put(fx,beep(1800,.018),t+k*.045,.07,.2) for k in range(int(1.1/.045))];[put(fx,beep(500+40*k,.03),t+.75+k*.035,.1) for k in range(14)];[put(fx,beep(990,.14),t+1.4+k*.45,.12) for k in range(3) if 1.4+k*.45<d]
    if n=='timer':[put(fx,tick(1500),t+k*.16,.2,(-1)**k*.3) for k in range(int(d/.16))]
    if n=='choice':P(t+o['at'],.45,430,-.4);P(t+o['at']+.16,.45,600,.4);[put(fx,tick(900),t+o['at']+.5+k*.5,.32) for k in range(int(max(0,(d-o['at']-.5)/.5)))]
    if n in('frozen','guess','waitFace','exhale') and s['t']>.1:put(fx,breath(1.2),t+.15,.10,0,.2)
    if n=='fryPan':put(fx,flt(nz(d+.1),3000,'high')*(1+.5*np.sin(tt(d+.1)*60))*env(int((d+.1)*SR),.08,.15),t,.32)
    if n=='crewStands':[put(fx,noise(.3,250,1400,.05,.2),t+.1+k*.07,.24,R.uniform(-.7,.7),.3) for k in range(9)]
    if n=='stare':put(mus,sub(60,40,1.4),t,.6)
    if n=='bother':P(t+.02,.4,380,.4);put(fx,scribble(.4),t+.5,.35,.4);P(t+.92,.35,760,.5)
    if n=='score':
        if o.get('fresh'):put(fx,scribble(.6),t,.4)
        elif o.get('even'):put(fx,thud(),t+.3,.95,0,.3)
        else:put(fx,scribble(.3),t+.02,.42);put(fx,whoosh(.14,900,5000),t+.12,.4)
    if n=='satPing':[P(t+o['a']+k*.17,.42,500+70*k,.4) for k in range(5)]
    if n=='orders':put(fx,noise(.5,1500,6000,.2,.2),t+.5,.12);put(fx,thud(),t+.95,.6)
    if n=='silos':put(fx,riser(1.6,300,5000),t+.1,.25);P(t+1.12,.45,430);put(fx,thud(),t+o['five'],.6,0,.3);[put(fx,scribble(.2),t+o['five']+.1+k*.09,.25,.4*(k-2)/2) for k in range(5)];P(t+o['five']+.52,.5,640)
    if n=='wiring':[put(fx,click(),t+R.random()*d,.2,.5) for k in range(14)];P(t+.82,.4)
    if n=='gates':[put(fx,beep(500+30*k,.035),t+o['go']+.8*(k/30)**.5,.17,(-1)**k*.4,.2) for k in range(30)];put(fx,whoosh(.9,200,5000),t+o['go'],.6);put(fx,thud(),t+o['go']+.87,1.,0,.3);P(t+.17,.35)
    if n=='half':P(t+.12,.45,420,-.6);P(t+.32,.45,620,.6);put(fx,whoosh(.35,900,7000),t,.35)
    if n=='scope':
        [put(fx,ping(),t+.25+k*1.5,.18,0,.9) for k in range(int(d/1.5)+1) if .25+k*1.5<d]
        if o.get('none'):P(t+o['none'],.35,400)
    if n=='horizon':P(t+.52,.3,700,-.3);P(t+o['b'],.4,360,.5)
    if n=='cards':[put(fx,whoosh(.25,900,6000),t+.1+k*.25,.35,-.5+k) for k in(0,1)]
    if n=='fireBack':[put(fx,noise(1.8,70,1800,.15,1.2),t+k*.07,.26,-.6+.2*k,.2) for k in range(7)]
    if n=='relax':[put(fx,bell(2400+300*k,.5),t+.5+k*.5,.10,.2) for k in range(2)];[put(fx,flt(whoosh(1.4,500,2500),900,'high'),t+.2+k*.3,.12,.5) for k in range(4)]
    if n=='pickUp':put(fx,click(),t+.45,.9);put(fx,bell(1300,.5),t+.46,.16);put(fx,whoosh(.4),t+.5,.25)
    if n=='report':P(t+o['at'],.45,480,.4)
    if n=='sitWait':put(mus,sub(55,38,2),t,.7)
    if n=='waitFace':[put(fx,tick(),t+.1+k*.5,.3,.3,.3) for k in range(int(d/.5))]
    if n=='redDrains':put(fx,noise(1.6,120,1200,.2,1.3),t+o['at'],.35,0,.4)
    if n=='goodNews':put(fx,thud(),t+o['secret'],1.15,0,.3)
    if n=='sunCloud':
        if o['a']<d:put(fx,whoosh(.5,1500,9000),t+o['a'],.3,-.4,.4);put(fx,whoosh(.5,1500,9000),t+o['b'],.3,.4,.4);put(fx,bell(1760),t+o['a']+.5,.16,0,.8);put(fx,beep(990,.12),t+o['b']+.5,.2,.6);put(fx,beep(990,.12),t+o['b']+.7,.2,.6)
        P(t+o['tag'],.35) if 'tag' in o else 0
    if n=='mirror':[put(fx,bell(f,1.2),t+.2+k*.65,.10,.3,.8) for k,f in enumerate((2093,2637,2349,2794)) if .2+k*.65<d]
    if n=='flashes':[put(fx,bell(f,.9),t+.15+k*.24,.16,-.4+.2*k,.8) for k,f in enumerate((1976,2349,2637,2093,2960))]
    if n=='flashes':put(fx,scribble(.25),t+o['war'],.5);[put(fx,whoosh(.4,300,2000),t+o['war']+.3+k*.07,.2,-.5+.25*k) for k in range(5)]
    if n=='medal':put(fx,bell(1568,1.8),t+.3,.22,.4,.6);put(fx,bell(2349,1.8),t+.42,.16,.4,.6)
    if n=='citation':put(fx,scribble(1.05),t+o['w'],.42);[put(fx,scribble(.16)*1.4,t+o['w']+1.35+k*.14,.6) for k in(0,1)]
    if n=='leaves':[put(fx,thud(),t+.2+k*.39,.26*(1-k*.12),0,.9) for k in range(int(d/.39))];P(t+.12,.35)
    if n=='potatoes':[put(fx,noise(.3,300,2500,.03,.2),t+.35+k*1.57,.4) for k in range(int(d/1.57)+1)];put(fx,noise(d,1200,4200,.5,.5),t,.03)
    if n=='home' and o.get('years'):[put(fx,click(),t+.2+k*(d*.75)/11,.3) for k in range(11)]
    if n=='ringing':
        for k in range(int(d/1.257)+1):
            a=t+k*1.257-.04;q=min(.74,E-a);(q>.2) and put(fx,ring(q),max(t,a),.42,0,.5)
        P(t+.22,.35)
    if n=='emptyChair':[put(fx,tick(800),t+.4+k*1.,.16,-.3,.8) for k in range(int(d))];P(t+.92,.22,380)
    if n=='lastPage':[put(fx,scribble(q),t+a,.5,.05,.15) for a,q in((o['a'],1.5),(o['b'],.7),(o['c'],1.15))]
# ---- score, one idea per part of the story. 108 beats a minute, D minor
B=60/108;sec={};pre=None
for w in D['words']:
    if w[3]!=pre:sec.setdefault(w[3],[]).append([w[1],0]);pre=w[3]
    sec[w[3]][-1][1]=w[2]
spans=[];keys=sorted((a,b,k) for k,v in sec.items() for a,b in v)
for i,(a,b,k) in enumerate(keys):spans.append((k,a-.1 if i else 0,keys[i+1][0]-.1 if i+1<len(keys) else D['dur']))
S=lambda n:[q for q in SH if q['scene']==n]
hold=[(q['t']+q['o']['at']-.05,q['t']+q['d']+.05) for q in S('choice')]+[(q['t'],q['t']+q['d']) for q in S('frozen')+S('waitFace')+S('exhale')+S('guess')]+[(q['t']+q['o']['c']-.5,D['dur']) for q in S('lastPage')]+[(q['t']+q['o']['b']-1.1,q['t']+q['o']['b']+1.4) for q in S('nothing')]
quiet=lambda t:any(a<=t<b for a,b in hold)
def groove(a,b,roots,arp,g=1,drum=1,hats=1,low=1):
    st=B/2;n=int((b-a)/st)
    for i in range(n):
        t=a+i*st
        if quiet(t):continue
        r=roots[(i//8)%len(roots)];put(mus,bass(r-12+(12 if i%8 in(3,6) else 0)),t,.62*g*low,0)
        if i%2==0 or i%8 in(3,7):put(mus,pluck(r+12+arp[i%len(arp)]),t,.34*g,.45*(-1)**i,.35)
        if drum and i%4==0:put(mus,kick,t,.62*g)
        if hats and i%2==1:put(mus,hat,t,.34*g,.2)
for k,a,b in spans:
    if k=='c1':groove(a+.1,min(b,(S('endWorld') or [dict(t=b)])[0]['t']),[38,38,34,36],[0,7,3,12,7,3,10,7],.8,0,1);[pad([38,45,50,53],q['t']+q['d'],b,.45,.5) for q in S('endWorld')]
    if k=='s1':pad([26,38,45],a,b,.6,.1);groove(a+.05,b,[38,38,34,36],[0,7,3,12],.75,1,1)
    if k=='c2':pad([38,45,53],a,b,.34);groove(a+B*4,(S('airliner') or [dict(t=b)])[0]['t'],[38,41,34,36],[0,3,7,10,12,10,7,3],.62,0,1);[pad([34,41,46,50],q['t'],b,.55,.6) for q in S('airliner')]
    if k in('c3','c4'):pad([26,38,44],a,b,.5,.4,1.,1.2);groove(a if NM=='short' else a+2.6,b,[38,38,39,38],[0,1,7,0,6,7],.95,1,1)
    if k=='c5':groove(a,b,[38,38,41,36,34,34,36,38],[0,7,3,10,7,12,3,7],.95,1,1);pad([50,57],a,b,.22)
    if k=='c6':pad([26,38,45,51],a,b,.55,.8,1.2,1.);groove(a,b,[38,39],[0,7,1,8],.72,0,1)
    if k=='c7':
        pad([33,45],a,b,.32,1.2,1.4,.5);[pad([50,57,62,66],q['t']+.05,q['t']+q['d'],.55,.5,1.4) for q in S('exhale')];[pad([43,50,59,62,67],q['t'],q['t']+q['o']['secret'],.6,.6,.3) for q in S('goodNews')]
    if k=='c8':pad([43,50,59,66],a,(a+b)/2,.5,.8);pad([45,52,57,64],(a+b)/2,b,.5,.8);[put(mus,pluck(m,.5,1.6),a+.2+i*B,.34,(-1)**i*.4,.8) for i,m in enumerate(([74,78,81,86,81,78]*6)[:int((b-a)/B)])]
    if k=='c9':
        h=(S('home') or [dict(t=b)])[0]['t']
        if h>a+1:groove(a,h,[38,34,36,33],[0,3,7,10],.6,0,1)
        for i in range(int((b-h)/(2*B))):
            t=h+i*2*B
            if not quiet(t):put(mus,piano([62,65,69,67,65,64,62,60][i%8]),t,.40,(-1)**i*.2,.7);(i%2==0) and put(mus,piano([38,34,41,36][(i//2)%4]),t,.42,-.2,.5)
        pad([46,53,58],h,b,.26)
        for q in S('nothing'):[put(mus,piano(m,5.),q['t']+q['o']['b']+1.4+j*.03,.34,0,.8) for j,m in enumerate((46,53,62,65))]
    if k=='c10':
        for i in range(int((b-a)/(2*B))):
            t=a+i*2*B
            if not quiet(t):put(mus,piano([69,67,65,64,62,65,64,62][i%8]),t,.40,(-1)**i*.25,.9);(i%2==0) and put(mus,piano([38,34,31,33][(i//2)%4]),t,.44,-.2,.6)
        pad([38,50,57],a,b-5,.30)
        put(mus,piano(74,6.),D['dur']-2.3,.38,.1,1.);put(mus,piano(50,6.),D['dur']-2.3,.38,-.1,1.)
def duck(b,a,c,g):
    i,j,r=int(a*SR),int(c*SR),int(.06*SR);b[i:i+r]*=np.linspace(1,g,r)[:,None];b[i+r:j-r]*=g;b[j-r:j]*=np.linspace(g,1,r)[:,None]
for a,c in hold:
    if c<D['dur']-.1:duck(mus,max(0,a),c,.35);duck(wet,max(0,a),c,.5)
# ---- hall, voice, mix
L=int(2.2*SR);ir=np.stack([flt(R.standard_normal(L),[160,5200],'band')*np.exp(-np.arange(L)/SR*3) for _ in(0,1)],1);ir/=np.sqrt((ir**2).sum(0));w=np.stack([fftconvolve(wet[:N,i],ir[:,i])[:N] for i in(0,1)],1)
v=sf.read(f'{W}/voice_{NM}.wav')[0][:N];v=np.r_[v,np.zeros(N-len(v))];v=flt(v,75,'high');v=v+.12*flt(v,220,'low')+.10*flt(v,3500,'high');v/=np.sqrt(np.mean(v[abs(v)>.01]**2));v=np.tanh(v*.14*1.4)/1.4
e=np.clip(flt(abs(v),3,'low')/.045,0,1);M=mus[:N]*.22+w*.12;F=fx[:N]*.36
x=M*(1-.42*e)[:,None]+F*(1-.42*e)[:,None]+v[:,None];x[-int(.6*SR):]*=np.linspace(1,0,int(.6*SR))[:,None]
db=lambda q:20*np.log10(np.sqrt(np.mean(q**2))+1e-9)
print(NM,'peak',round(float(abs(x).max()),2),'voice',round(db(v[e>.8]),1),'music',round(db((M*(1-.42*e)[:,None])[e>.8]),1),'fx',round(db((F*(1-.42*e)[:,None])[e>.8]),1))
sf.write(f'{W}/{NM}_mix.wav',x,SR,subtype='FLOAT')
