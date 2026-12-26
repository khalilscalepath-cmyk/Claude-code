"""Cuts the narration takes into the long and short edits, adds the pauses, writes voice wav + word times.
usage: timeline.py takes_dir out_dir   (takes_dir holds c1..c10,s1 .wav and words.json)"""
import sys,json,numpy as np,soundfile as sf,re
D,O=sys.argv[1:3];SR=48000;W=json.load(open(D+'/words.json'));norm=lambda s:re.sub(r"[^a-z0-9' -]",'',s.lower())
def find(k,phrase,frm=0):
    p=norm(phrase).split();w=[norm(x[0]) for x in W[k]]
    for i in range(frm,len(w)-len(p)+1):
        if w[i:i+len(p)]==p:return i,i+len(p)-1
    raise SystemExit(f'not found {k}: {phrase}')
# (take, first words, last words, {phrase: extra pause after it}, pause after the piece)
LONG=[
('c1',None,None,{"paperwork":.12,"empty":.15,"third hand":.35,"reprimand":.45,"was":.1,"of the world":.75,"for him":.2,"the chair":.35},.8),
('c2',None,None,{"stanislav petrov":.2,"colonel":.1,"moscow":.25,"america":.35,"sick":.4,"say so":.3,"that's it":.15,"the job":.5,"for it":.2},1.0),
('c3',None,None,{"past twelve":.55,"on it":.35,"launch":.8,"states":.3,"can be":.25,"twenty minutes":.45,"the phone":1.5,"move":.35,"frying pan":.4},1.1),
('c4',None,None,{"another one":.25,"and another":.3,"missiles":.8,"answer":1.3},.9),
('c5',None,None,{"score":.45,"for real":.35,"two":.3,"three":.45,"column":.35,"silos":.3,"send five":.45,"for glitch":.35,"it is":.15,"checks":.05,"quickly":.2,"three all":.35},1.0),
('c6',None,None,{"settle it":.2,"left":.45,"rather make":.55,"at nothing":.55,"relax":.9,"the phone":.3,"false alarm":.7,"know that":.35,"a guess":.6},1.3),
('c7',None,None,{"minutes":.9,"radar":.4,"here yet":1.1,"fifteen":1.5,"minutes in":.35,"has happened":.5,"at all":1.0},1.0),
('c8',None,None,{"the sun":.3,"sensor":.35,"mirror":.35,"a cloud":.7},1.4),
('c9',None,None,{"reward":.35,"the logbook":.35,"upstairs":.25,"what it's for":.4,"instead":.6,"the army":.35,"stretch":.5,"no idea":.55,"asks him":.45,"did you do":1.0,"he says":.4},1.6),
('c10',None,None,{"seventeen":.45,"birthday":.45,"either":1.0,"so":.35,"the page":.7,"eighty-three":.35,"midnight":.9},3.2)]
SHORT=[
('s1',None,"what do you tell them",{"midnight":.12,"their way":.2,"one phone":.15},.55),
('s1',"this is nineteen","stanislav petrov",{},.25),
('c3',"petrov doesn't move","looking at him",{"move":.1,"frying pan":.1},.3),
('c4',"because it's the five","bothers him",{},.25),
('c5',"america has about","send five",{"silos":.12},.3),
('c5',"petrov put it","fifty-fifty",{},.35),
('c6',"he picks up","find out",{"false alarm":.25,"know that":.1,"a guess":.2},.5),
('c7',"twenty-three minutes","nothing at all",{"has happened":.2},.5),
('c8',"what the satellite","the sun",{},.15),
('c8',"a few flashes","the war",{"a cloud":.3},.5),
('c9',"for ten years","did nothing",{"no idea":.2,"asks him":.15,"did you do":.7,"he says":.25},1.7)]
SPEED={'c1':1.07}
def build(plan,name,lead):
    out=[np.zeros(int(lead*SR))];words=[];T=lead
    for k,a,b,pauses,after in plan:
        x,_=sf.read(f'{D}/{k}.wav');sp=SPEED.get(k,1);w=W[k]
        i0=find(k,a)[0] if a else 0;i1=find(k,b,i0)[1] if b else len(w)-1
        cuts={}
        for ph,p in pauses.items():
            j=i0
            while True:
                try:q=find(k,ph,j)[1]
                except SystemExit:break
                if q<i1 and (w[q][0][-1] in '.!?,') :cuts[q]=p
                j=q+1
                if j>=i1:break
        def edge(q):  # quietest point between word q and q+1
            lo,hi=w[q][2]-.03,(w[q+1][1] if q+1<len(w) else len(x)/SR)+.02
            if hi-lo<.03:return (lo+hi)/2
            n=int(.012*SR);s=int(lo*SR);best=min(range(s,max(s+1,int(hi*SR)-n),n//3),key=lambda i:np.square(x[i:i+n]).sum());return (best+n/2)/SR
        st=edge(i0-1) if i0>0 else 0;seg=i0
        for q in sorted(cuts)+[i1]:
            en=edge(q) if q+1<len(w) else len(x)/SR
            y=x[int(st*SR):int(en*SR)].copy();f=min(int(.006*SR),len(y)//2);y[:f]*=np.linspace(0,1,f);y[-f:]*=np.linspace(1,0,f)
            if sp!=1:
                import subprocess;sf.write('/tmp/_a.wav',y,SR);subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/_a.wav','-af',f'atempo={sp}','/tmp/_b.wav'],check=True);y=sf.read('/tmp/_b.wav')[0]
            for r in range(seg,q+1):words.append([w[r][0],round(T+(w[r][1]-st)/sp,3),round(T+(w[r][2]-st)/sp,3),k])
            out.append(y);T+=len(y)/SR;p=after if q==i1 else cuts[q];out.append(np.zeros(int(p*SR)));T+=int(p*SR)/SR;st=en;seg=q+1
    v=np.concatenate(out);sf.write(f'{O}/voice_{name}.wav',v,SR);json.dump(dict(dur=round(len(v)/SR,3),words=words),open(f'{O}/{name}.json','w'))
    print(name,round(len(v)/SR,2),len(words))
build(LONG,'long',.25);build(SHORT,'short',.1)
