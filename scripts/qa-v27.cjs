const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),s=fs.readFileSync(path.join(root,'daily/jlpt/study-v27.js'),'utf8');
const start=s.indexOf('const V27Course=')+'const V27Course='.length,end=s.indexOf(';\nconst V27_KEY',start);
const units=JSON.parse(s.slice(start,end));assert.equal(units.length,19);
const ids=new Set(),points=new Set(),qs=new Set(),solutions=new Set(),counts={};
for(const u of units){
 assert(!ids.has(u.id));ids.add(u.id);counts[u.level]=(counts[u.level]||0)+1;
 assert.equal(u.points.length,4);assert.equal(u.questions.length,20);assert.equal(u.passages.length,2);
 for(const p of u.points){assert(p.id.startsWith(u.id+'-P'));assert(!points.has(p.id));points.add(p.id);for(const k of ['form','rule','gloss','usage','example','translation'])assert(p[k]);}
 const kinds={};
 for(const q of u.questions){
  assert(q.id.startsWith(u.id+'-Q'));assert(!qs.has(q.id));qs.add(q.id);assert(u.points.some(p=>p.id===q.point));assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert.equal(q.wrong.length,3);for(const k of ['prompt','solution','translation','explanation'])assert(q[k]);
  kinds[q.kind]=(kinds[q.kind]||0)+1;
  if(q.kind==='form')assert.equal(q.prompt.replace('□',q.options[0]),q.solution);
  if(q.kind==='order')assert.equal(q.parts[2],q.options[0]);
  if(q.kind==='text')assert.equal(q.solution,u.passages[q.passage].solution);
  else{assert(!solutions.has(q.solution));solutions.add(q.solution);}
 }
 assert.deepEqual(kinds,{form:12,order:4,text:4});
}
assert.deepEqual(counts,{N5:2,N4:3,N3:4,N2:5,N1:5});assert.equal(points.size,76);assert.equal(qs.size,380);
console.log('V2.7 structural QA PASS: 19 extension units, 76 points, 380 IDs, references, solutions, options, original fixed course version unchanged in separate V2.6 checks');
