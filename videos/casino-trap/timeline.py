"""script.json + voice clips + word times -> timeline.json (shots, chapters, words) + narration.wav + captions.srt"""
import json,re,sys,numpy as np,soundfile as sf
W=sys.argv[1]; b=json.load(open(W+'/script.json')); al={}
for i in(0,1): al.update(json.load(open(f'{W}/al.{i}.json')))
GAP=.34; LEAD=.35; t=LEAD; sr=24000; parts=[np.zeros(int(LEAD*sr))]; beats=[];shots=[];chap=[];srt=[]
norm=lambda s:re.sub(r'[^a-z0-9]','',s.lower().replace('ü','u'))
for j,x in enumerate(b):
    a,_=sf.read(f'{W}/vo/{j:03d}.wav'); d=len(a)/sr; g=x.get('gap',GAP)
    if j+1<len(b) and 'ch' in b[j+1]: g=max(g,.7)
    if j==len(b)-1: g=8.5
    if 'ch' in x: chap.append({'t':round(t if j else 0,3),'name':x['ch']})
    tw=x['t'].split(); st=list(al[str(j)]['starts']); st[0]=0.0 if st[0] is None else st[0]
    # fill unknown word times by character-weighted interpolation between known neighbours
    k=0
    while k<len(st):
        if st[k] is None:
            p=k-1; n=k
            while n<len(st) and st[n] is None: n+=1
            end=st[n] if n<len(st) else d-.12
            wt=[len(re.sub(r'\W','',tw[q]))+1.5+(4 if tw[q][-1] in '.!?' else 2 if tw[q][-1]==',' else 0) for q in range(p,n)]
            c=st[p]
            for q in range(p,n-1): c+=(end-st[p])*wt[q-p]/sum(wt); st[q+1]=c
            k=n
        else: k+=1
    words=[{'w':norm(w),'t':round(t+s,3)} for w,s in zip(tw,st)]
    beats.append({'words':words,'t':round(t,3),'text':x['t']})
    def cue(f):
        f=[norm(w) for w in f.split()]
        for i in range(len(words)-len(f)+1):
            if all((words[i+q]['w'].startswith(f[q]) if q==len(f)-1 else words[i+q]['w']==f[q]) for q in range(len(f))): return words[i]['t']
        raise SystemExit(f'cue not found: {f} in {x["t"]}')
    for q,s in enumerate(x['s']):
        if q==0: at=t-.12 if j else 0
        elif len(s)>2 and s[2] is None: at=t+d+.35
        else: at=cue(s[2])-.1
        shots.append({'name':s[0],'o':s[1],'beat':j,'start':round(at,3)})
    # captions: chunks of <= 42 chars
    line=[];
    for i,w in enumerate(tw):
        line.append(i)
        if len(' '.join(tw[q] for q in line))>38 or w[-1] in '.!?' or i==len(tw)-1:
            e=words[i+1]['t'] if i+1<len(tw) else t+d
            srt.append((words[line[0]]['t'],e,' '.join(tw[q] for q in line))); line=[]
    parts+=[a,np.zeros(int(g*sr))]; t+=d+g
for i,s in enumerate(shots): s['end']=shots[i+1]['start'] if i+1<len(shots) else round(t,3)
f=lambda v:'%02d:%02d:%02d,%03d'%(v//3600,v%3600//60,v%60,round(v%1*1000)%1000)
open(W+'/captions.srt','w').write('\n'.join(f'{i+1}\n{f(a)} --> {f(b)}\n{s}\n' for i,(a,b,s) in enumerate(srt)))
sf.write(W+'/narration.wav',np.concatenate(parts),sr)
json.dump({'dur':round(t,3),'shots':shots,'beats':beats,'chapters':chap},open(W+'/timeline.json','w'))
L=[s['end']-s['start'] for s in shots]
print('dur %.1fs = %d:%02d'%(t,t//60,t%60),len(shots),'shots; longest',sorted([(round(l,1),s['name']) for l,s in zip(L,shots)])[-8:],'shortest',sorted([(round(l,1),s['name']) for l,s in zip(L,shots)])[:5])
