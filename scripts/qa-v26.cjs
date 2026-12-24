const fs=require('fs'),path=require('path'),assert=require('assert/strict'),vm=require('vm');
const root=path.resolve(__dirname,'..'),s=fs.readFileSync(path.join(root,'daily/jlpt/study-v26.js'),'utf8');
const start=s.indexOf('const V25Core='),end=s.indexOf('const V24Core =',start);
const {V25Core,V26Core}=vm.runInNewContext(s.slice(start,end)+'\n({V25Core,V26Core})');
const raw={format:'jlpt-expression-index',version:1,sourceVersion:'3.9.0',entries:Array.from({length:3100},(_,i)=>({id:i<3000?'F'+String(i+1).padStart(4,'0'):'P'+String(i-2999).padStart(3,'0'),pattern:i===0?'NあってのN':i===1?'～あっての':'表現'+i,meaning:'例',grade:'B',category:'文法'}))};
const idx=V25Core.expressionIndex(raw);
assert.deepEqual(Array.from(V25Core.expressionMatches(idx,['あっての']),r=>r.id),['F0002']);
assert.deepEqual(Array.from(V26Core.candidates(idx,['あっての']),r=>r.id),['F0001']);
assert.equal(V26Core.candidates(idx,['あって']).length,0);assert.equal(V26Core.candidates(idx,['という']).length,0);
let lessons=0,points=0,questions=0;
for(const lv of ['N5','N4','N3','N2','N1']){
 const x=JSON.parse(fs.readFileSync(path.join(root,'daily/jlpt/grammar/'+lv+'-v1.8.0.json'),'utf8'));
 for(const l of x){lessons++;points+=l.points.length;questions+=l.quiz.length;assert.equal(l.quiz.length,20);for(const q of l.quiz){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert(q.explanation);if(q.kind==='order')assert.equal(q.sequence[q.star],q.options[0]);else assert.equal(q.wrong.length,3);}}
}
assert.equal(lessons,188);assert.equal(points,755);assert.equal(questions,3760);
console.log('V2.6 core PASS: candidate/confirmed separation + fixed grammar 188/755/3760 structural');
