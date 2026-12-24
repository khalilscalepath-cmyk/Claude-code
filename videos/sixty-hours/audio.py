"""Score and sound effects for "Sixty Hours", synthesised from scratch (no samples, no licences). usage: audio.py work_dir key_times.json"""
import sys,json,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly,fftconvolve
W=sys.argv[1];K=json.load(open(sys.argv[2]));T=json.load(open(W+'/timeline.json'));SR=48000;N=int(T['dur']*SR);R=np.random.default_rng(7)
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
def string(m,d,a=1.2,r=1.6,bright=1.):
    t=tt(d);x=np.zeros(len(t))
    for q in(-.006,-.002,.003,.007):
        f=hz(m)*(1+q);ph=2*np.pi*f*t+R.random()*6.28+.35*np.sin(2*np.pi*(4.6+q*60)*t+R.random()*6)
        for k in range(1,int(min(14,7000/f))):x+=np.sin(k*ph)/k**(2.1-.5*bright)
    return x*env(len(t),a,r)*.09
def piano(m,d=4.5,v=1.):
    t=tt(d);f=hz(m);x=sum(np.sin(2*np.pi*f*k*np.sqrt(1+.0004*k*k)*t+k)*np.exp(-t*(.55+.28*k)*(f/220)**.4)/k**(1.5-.3*v) for k in range(1,11));return (x+.12*flt(nz(d),900,'low')*np.exp(-t*50))*env(len(t),.002,.5)*.4
def sub(f0,f1,d,dec=2.5):t=tt(d);f=f1+(f0-f1)*np.exp(-t*9);return np.tanh(1.8*np.sin(2*np.pi*np.cumsum(f)/SR))*np.exp(-t*dec)*env(len(t),.003,.2)
def boom(d=3.2):return sub(95,34,d,1.5)+.5*flt(nz(d),[60,420],'band')*np.exp(-tt(d)*4)
def noise(d,lo,hi,a=.5,r=.8):return flt(nz(d),[lo,hi],'band')*env(int(d*SR),a,r)
def riser(d,lo=200,hi=5000):t=tt(d);x=nz(d);return (flt(x,[lo,hi],'band')*(t/d)**3+.25*np.sin(2*np.pi*np.cumsum(120*2**(t/d*2.2))/SR)*(t/d)**2.5)*env(len(t),.05,.03)
def groan(d=3.,f=70):t=tt(d);p=f*(1+.12*np.sin(2*np.pi*.35*t+1)+.05*np.sin(2*np.pi*1.7*t));x=np.sign(np.sin(2*np.pi*np.cumsum(p)/SR))*.4+np.sin(2*np.pi*np.cumsum(p*2.76)/SR);return flt(x,[90,900],'band')*env(len(t),.6,1.2)
def heart(v=1):return np.r_[sub(75,46,.22,14),np.zeros(int(.1*SR)),.7*sub(68,42,.26,14)]*v
def bub(n,d):
    x=np.zeros(int((d+.2)*SR))
    for _ in range(n):f=R.uniform(260,1100);q=R.uniform(.03,.09);t=tt(q);b=np.sin(2*np.pi*np.cumsum(f*(1+1.2*t/q))/SR)*np.exp(-t*30)*env(len(t),.002,.01);i=int(R.random()*d*SR);x[i:i+len(b)]+=b*R.uniform(.2,1)
    return x
def breath(d=1.5,out=True):return noise(d,280 if out else 900,1500 if out else 3600,.12,.5)*(1 if out else .5)
def tick():t=tt(.05);return flt(nz(.05),[1800,6000],'band')*np.exp(-t*170)+.4*np.sin(2*np.pi*1250*t)*np.exp(-t*110)
def metal(f=310,d=1.8):t=tt(d);return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(3+k))/(k**.6) for k in(1,2.32,3.87,5.1))*env(len(t),.001,.2)*.4
def pad(ms,a,b,g=1,at=1.2,rl=1.8,br=1.):
    for i,m in enumerate(ms):put(mus,string(m,b-a+rl*.6,at,rl,br),a,g,(-1)**i*.35,.5)
GR,HELM,BK=K['grab'],K['helm'],K['black']
# ---- score. Hook: D drone, one repeating high note, total silence before the grab
pad([26,38],0,GR-1.35,.95,.3,1.0,.7);pad([45,50],2.6,K['pov']+.2,.5,1.5,1.2)
for i in range(6):put(mus,piano(74 if i%2==0 else 73,3,.6),.5+i*1.15,.30,.25,.7)
put(mus,string(86,1.2,.6,.4,1.3),K['hand']-.4,.32,.2,.8)
put(mus,boom(),GR,1.15,0,.5);[put(mus,string(m,1.7,.02,1.3,1.6),GR,.8,p,.5) for m,p in((50,-.4),(51,.4),(57,0),(62,.5),(63,-.5))]
put(fx,riser(K['back']-BK+.15,300,7000),BK-.1,.55,0,.3);put(mus,sub(70,40,1.4),K['back']+.1,.8)
# warm, plain kitchen theme, then the storm
for i,(d,m) in enumerate([(0,62),(.42,65),(.84,69),(1.26,67)]):put(mus,piano(m,3),K['cook']+.1+d,.42,-.1+.1*i,.4)
pad([50,57,65],K['cook'],K['five']+.3,.38,.6,.9)
t=K['five']-.05;i=0
while t<K['roll']-.05:put(mus,sub(82,44,.5,6),t,.5+.35*(t>K['wave']));put(mus,string([38,38,41,38,43,38,44,45][i%8],.36,.02,.2,1.6),t,.75,.2*(-1)**i);i+=1;t+=.36
pad([50,53,58],K['wave'],K['roll']+.1,.75,1.2,.4,1.3);put(fx,riser(K['roll']-K['wave'],120,3000),K['wave'],.55,0,.3)
put(mus,boom(),K['roll']+.02,1.1,0,.5);pad([26,38,44],K['roll'],K['lights'],.6,.1,.6,1.2);put(mus,sub(60,32,2),K['lights'],.9)
pad([38,45,51],K['lights']+.2,K['sink']+.3,.6,.8,.7,1.4)
for a,ms in((K['sink'],[50,57,62,65]),(K['sink']+1.45,[48,55,60,64]),(K['sink']+2.9,[46,53,58,62])):pad(ms,a,a+1.6,.62,.5,1.3)
put(mus,boom(3.5),K['bed']-.75,.9,0,.6);put(mus,string(38,3.,1,1.4,.5),K['bed'],.6,0,.5)
for i,m in enumerate([69,74,72]):put(mus,piano(m,4,.5),K['cabin']+.1+i*.62,.30,.15,.9)
# waiting: heartbeat and a clock, thinning out to nothing
pad([33,45],K['wait'],K['light']-.6,.42,1,1.4,.5)
t=K['wait']+.2
while t<K['light']-.45:put(mus,heart(),t,.55);t+=.92
for i,(a) in enumerate((K['h1'],K['h10'],K['h30'])):put(fx,metal(300-40*i),a,.12,0,.9);put(mus,piano(62-2*i,3.5,.5),a,.36,0,.7)
for i in range(22):put(fx,tick(),K['rise']+(K['light']-.75-K['rise'])*(1-(1-i/22)**1.5),.10+.006*i,(-1)**i*.3,.2)
# the light: silence, then hope
for i,m in enumerate([74,81]):put(mus,piano(m,5,.5),K['light']+.2+i*.75,.42,.1,1)
pad([50,57,62],K['light']+.5,K['reach']+.2,.42,1.3,.8)
pad([43,50,55,59,62],K['reach'],K['meet']+.1,.6,1.3,.5);put(mus,boom(2.6),K['meet'],.7,0,.5);pad([38,50,57,62,66,69,74],K['meet']-.02,K['line']+.5,.62,.12,1.7,1.1)
for i,(d,ms) in enumerate([(0,[43,50,58,62]),(1.65,[41,48,57,60]),(3.1,[38,45,53,57])]):pad(ms,K['line']+d,K['line']+d+1.75,.5,.6,1.2,.7)
for i in range(11):put(mus,piano([74,72,70,69,67,65,64,62,60,58,57][i],3,.4),K['line']+1.35+i*(K['only']-K['line']-1.2)/11,.20,(-1)**i*.4,.9)
for d,m in((.1,62),(1.,65),(1.9,64)):put(mus,piano(m,4,.5),K['shore']+d,.36,0,.7)
pad([46,53,58],K['shore'],K['diver']-.1,.38,1,1.)
pad([43,50,59,62,67],K['diver']-.1,K['dip'],.6,.7,1.1,1.1);[put(mus,piano(m,3),K['diver']+.1+i*.36,.30,.1,.6) for i,m in enumerate([67,71,74,79,78,74,71])]
pad([45,52,57,61,64],K['dip'],K['dip']+1.9,.55,.6,1);G2=K['hand2']-.95
pad([38,50,57,62,66],G2,T['dur']-.3,.72,.25,2.0,1.1);pad([69,74,78],G2+.3,T['dur']-.3,.36,1.0,2,1.1);put(mus,boom(2.2),G2,.42,0,.4)
for i,m in enumerate([62,66,69,74,78,81]):put(mus,piano(m,4.5),G2+.1+i*.42,.38,-.3+.12*i,.6)
# ---- effects
put(fx,noise(GR+1.7,40,220,.3,.6),0,.55);put(fx,noise(GR+1.5,220,800,.3,.6),0,.05)
for a,o in((.05,0),(1.3,1),(3.1,0),(4.4,1),(6.0,0),(7.0,1)):
    put(fx,breath(1.2,bool(o)),a,.20 if o else .14,0,.15)
    if o:put(fx,bub(34,1.2),a+.1,.16,.15,.2)
put(fx,groan(2.6,58),3.2,.16,-.4,.9);put(fx,groan(2.2,82),6.3,.12,.4,.9)
put(fx,flt(nz(.35),[180,2600],'band')*np.exp(-tt(.35)*14),GR,.7,0,.2);put(fx,bub(80,1.3),GR+.05,.4,0,.2);put(fx,breath(.5,False),HELM-.45,.35);put(fx,bub(90,.8),HELM,.35)
put(fx,noise(K['five']-K['cook']+.3,60,190,.2,.3),K['cook'],.45);[put(fx,metal(f,.7),K['cook']+a,.06,p,.3) for a,f,p in((.5,900,-.4),(1.1,1240,.4),(1.65,760,-.2))]
rn=K['roll']-K['five'];put(fx,noise(rn+.1,1500,9000,.15,.15),K['five'],.17);put(fx,noise(rn+.1,120,700,.15,.15)*(1+.6*np.sin(tt(rn+.1)*2.6)),K['five'],.42);put(fx,flt(nz(2.6),120,'low')*np.exp(-tt(2.6)*1.2)*env(int(2.6*SR),.1,.6),K['five']+.4,2.2,-.3,.4)
put(fx,noise(1.9,80,2400,1.2,.5),K['roll']-1.35,1.0,-.2,.2);put(fx,groan(2.4,48),K['roll']-.5,.55,.2,.6)
for i in range(16):put(fx,metal(R.uniform(260,1500),.6),K['roll']+R.random()*1.1,R.uniform(.05,.16),R.uniform(-.8,.8),.5);put(fx,flt(nz(.12),[150,1400],'band')*np.exp(-tt(.12)*35),K['roll']+R.random()*1.2,.4,R.uniform(-.8,.8),.3)
[put(fx,flt(nz(.09),[90,3000],'band')*np.exp(-tt(.09)*60),K['lights']+a,.35,.2,.4) for a in(0,.12,.31)]
put(fx,noise(K['sink']-K['sea']+1.0,90,3800,.7,.7),K['sea']-.55,1.05,0,.2)
sd=K['bed']-K['sink'];put(fx,noise(sd+.5,35,260,.4,.8),K['sink'],1.0);put(fx,bub(230,sd),K['sink'],.34,0,.3);put(fx,groan(3.6,44),K['sink']+.3,.55,-.2,.9);put(fx,flt(nz(2),200,'low')*np.exp(-tt(2)*2.4),K['bed']-.72,2.3,0,.4)
put(fx,noise(K['line']-K['bed'],38,170,.5,.6),K['bed'],.42);t=K['cabin']+.3
while t<K['light']+1.2:put(fx,bub(2,.12),t,.30,R.uniform(-.6,.6),1);t+=R.uniform(.45,1.1)
for a in(K['cabin']+.4,K['wait']+.6,K['h10']-.5,K['rise']+.6):put(fx,breath(.7,False),a,.16,0,.5);put(fx,breath(.9),a+.65,.14,0,.5)
put(fx,groan(2.5,64),K['wait']+1.5,.14,.4,1);put(fx,breath(.45,False),K['light']+.75,.30,0,.4);put(fx,noise(.7,200,3000,.05,.5),K['reach'],.5,.2,.2);put(fx,bub(60,1.6),K['reach']+.05,.28);put(fx,flt(nz(.3),[160,2000],'band')*np.exp(-tt(.3)*16),K['meet'],.5)
for a,b,g in((K['line'],K['diver'],.16),(K['dip'],T['dur'],.13)):
    t=a-.1
    while t<b-.8:d=R.uniform(1.6,2.6);d=min(d,b-t+.2);put(fx,noise(d,250,3200,d*.45,d*.5),t,g,R.uniform(-.5,.5));t+=R.uniform(1.0,1.5)
put(fx,noise(.8,200,5000,.02,.7),K['diver']-.05,.6);put(fx,bub(150,2.6),K['diver']+.05,.30);put(fx,noise(K['dip']-K['diver'],40,240,.2,.3),K['diver'],.5);put(fx,breath(1.2,False),K['diver']+.5,.12);put(fx,breath(1.1),K['diver']+1.7,.16)
put(fx,flt(nz(.12),[250,2200],'band')*np.exp(-tt(.12)*40),G2,.4)
# silence just before the grab
def duck(b,a,c,g=.06):i,j=int(a*SR),int(c*SR);r=int(.25*SR);b[i:i+r]*=np.linspace(1,g,r)[:,None];b[i+r:j]*=g
for b in(mus,fx,wet):duck(b,GR-1.15,GR-.005,.10);duck(b,K['light']-.55,K['light']-.02,.12)
# ---- hall reverb, voice, mix
L=int(2.6*SR);ir=np.stack([flt(R.standard_normal(L),[140,5200],'band')*np.exp(-np.arange(L)/SR*2.6) for _ in(0,1)],1);ir/=np.sqrt((ir**2).sum(0));w=np.stack([fftconvolve(wet[:N,i],ir[:,i])[:N] for i in(0,1)],1)
v,sr=sf.read(W+'/narration.wav');v=resample_poly(v,SR//sr,1)[:N];v=np.r_[v,np.zeros(N-len(v))];v=flt(v,70,'high');v=v+.16*flt(v,220,'low')+.12*flt(v,3500,'high');v/=np.sqrt(np.mean(v[abs(v)>.01]**2));v=np.tanh(v*.14*1.5)/1.5
e=np.clip(flt(abs(v),3,'low')/.045,0,1);rm=lambda b,g:b*g/np.sqrt(np.mean(b**2));M=rm(mus[:N],.062)+rm(w,.022);F=rm(fx[:N],.042)
vr=fftconvolve(v,ir[:int(.5*SR),0]*np.exp(-np.arange(int(.5*SR))/SR*9))[:N];x=M*(1-.5*e)[:,None]+F*(1-.55*e)[:,None]+v[:,None]+.05*vr[:,None]
f=int(.05*SR);x[:f]*=np.linspace(0,1,f)[:,None];f=int(.5*SR);x[-f:]*=np.linspace(1,0,f)[:,None];sf.write(W+'/mix.wav',x,SR,subtype='FLOAT');print('peak',round(float(abs(x).max()),2),'bed under voice',round(20*np.log10(np.sqrt(np.mean(((M*(1-.5*e)[:,None]+F*(1-.55*e)[:,None])[e>.8])**2))/np.sqrt(np.mean(v[e>.8]**2))),1),'dB')
