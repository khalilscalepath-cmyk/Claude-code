"""Writes .srt subtitles from the word times. usage: srt.py work_dir out_dir"""
import json,sys
W,O=sys.argv[1:3];f=lambda t:'%02d:%02d:%02d,%03d'%(t//3600,t//60%60,t%60,round(t%1*1000)%1000)
for n in('long','short'):
    w=json.load(open(f'{W}/{n}.json'))['words'];L=[];c=[]
    for i,x in enumerate(w):
        c.append(x);s=' '.join(q[0] for q in c)
        if x[0][-1] in '.!?' or len(s)>38 and x[0][-1]==',' or len(s)>58 or i==len(w)-1:L.append((c[0][1],c[-1][2],s[0].upper()+s[1:] if not L or L[-1][2][-1] in '.!?' else s));c=[]
    open(f'{O}/blank-page-{n}.srt','w').write('\n'.join(f'{i+1}\n{f(a)} --> {f(min(b+.3,L[i+1][0] if i+1<len(L) else b+1))}\n{s}\n' for i,(a,b,s) in enumerate(L)))
