"""Free narration with Kokoro-82M (Apache-2.0, runs locally, no key, no credits).
usage: voice.py script.json out_dir model.onnx voices.npz [shard nshards]"""
import sys,json,re,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
sc,out,m,v=sys.argv[1:5]; i,n=(map(int,sys.argv[5:7]) if len(sys.argv)>5 else (0,1))
k=Kokoro(m,v); b=json.load(open(sc))
for j,x in enumerate(b):
    if j%n!=i: continue
    t=x['t']
    for a,c in x.get('say',[]): t=t.replace(a,c)
    a,sr=k.create(t,voice=__import__('os').environ.get('VOICE','am_michael'),speed=x.get('sp',1.06),sentence_pause=.32)
    sf.write(f'{out}/{j:03d}.wav',a,sr)
print('done',i)
