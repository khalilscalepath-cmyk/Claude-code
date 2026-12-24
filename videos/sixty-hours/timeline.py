"""Voice clips + word times -> one timeline (starts of every word, captions)."""
import json,soundfile as sf,numpy as np
b=json.load(open('script.json'));al={}
for i in(0,1): al.update(json.load(open(f'al.{i}.json')))
t=.35;out=[];buf=np.zeros((int(75*24000),),'float32')
for j,x in enumerate(b):
    a,sr=sf.read(f'vo/{j:03d}.wav',dtype='float32');e=np.where(abs(a)>.008)[0];s0=max(0,e[0]-600);a=a[s0:e[-1]+2400];d=len(a)/sr
    i=int(t*sr);buf[i:i+len(a)]+=a;w=x['t'].split();st=al[str(j)]['starts'];st=[None if q is None else max(0,q-s0/sr) for q in st]
    st[0]=st[0] if st[0] is not None else 0
    k=[i for i,q in enumerate(st) if q is not None];st=list(np.interp(range(len(w)),k+([len(w)] if k[-1]<len(w)-1 else []),[st[i] for i in k]+([d] if k[-1]<len(w)-1 else [])))
    out.append(dict(t0=round(t,3),t1=round(t+d,3),words=[[u,round(t+q,3)] for u,q in zip(w,st)]));t+=d+x['gap']
json.dump(dict(dur=round(t,2),beats=out),open('timeline.json','w'));sf.write('narration.wav',buf[:int(t*24000)],24000)
print(round(t,2));[print(j,o['t0'],o['t1'],al[str(j)]['heard']) for j,o in enumerate(out)]
