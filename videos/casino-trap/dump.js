const s=require('./script.js');require('fs').writeFileSync(process.argv[2],JSON.stringify(s));
console.log(s.length,'lines',s.map(b=>b.t).join(' ').split(/\s+/).length,'words',s.reduce((a,b)=>a+b.s.length,0),'shots')
