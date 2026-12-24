"""Transcribe each narration clip -> word times (for shot sync, captions, and a pronunciation check)."""
import sys,json,re,difflib,numpy as np,soundfile as sf
from faster_whisper import WhisperModel
def load(f):
    a,sr=sf.read(f,dtype='float32'); n=int(len(a)*16000/sr); return np.interp(np.arange(n)*sr/16000,np.arange(len(a)),a).astype('float32')
if __name__=='__main__':
    sc,vo,out,i,n=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]),int(sys.argv[5])
    m=WhisperModel('base.en',compute_type='int8',cpu_threads=2);b=json.load(open(sc));r={}
    norm=lambda s:re.sub(r'[^a-z0-9]','',s.lower())
    for j,x in enumerate(b):
        if j%n!=i: continue
        seg,_=m.transcribe(load(f'{vo}/{j:03d}.wav'),word_timestamps=True,beam_size=3)
        hw=[(w.word.strip(),w.start,w.end) for s in seg for w in s.words]
        tw=x['t'].split(); A=[norm(w) for w in tw];B=[norm(w[0]) for w in hw]; t=[None]*len(tw)
        for a,c,k in difflib.SequenceMatcher(None,A,B,autojunk=False).get_matching_blocks():
            for q in range(k): t[a+q]=round(float(hw[c+q][1]),3)
        r[j]={'starts':t,'heard':' '.join(w[0] for w in hw)}
    json.dump(r,open(f'{out}.{i}.json','w'))
