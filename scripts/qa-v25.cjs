/* Deterministic V2.5 tests: no private corpus or user records. */
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const source=fs.readFileSync(process.argv[2]||path.resolve(__dirname,'../daily/jlpt/study-v25.js'),'utf8');
const start=source.indexOf('const V25Core='),end=source.indexOf('const V24Core =',start);
const V=vm.runInNewContext(source.slice(start,end)+'\nV25Core');
const q={id:'N1-gquiz-01',level:'N1',category:'문형 선택',correct:2,stem:'例'};
const now=Date.now(),row={date:'2026-12-24',revision:'r2',count:300,questions:[q],records:{answers:{[q.id]:{choice:2,firstChoice:0,graded:true}},marks:{}},meta:{[q.id]:{reason:'문법 혼동',due:now-1}}};
const a=V.aggregate([row,{date:'2026-12-23',revision:'base',count:300}],now);
assert.equal(a.total,600);assert.equal(a.answered,1);assert.equal(a.graded,1);assert.equal(a.correct,0);assert.equal(a.due.length,1);assert.equal(a.due[0].revision,'r2');assert.equal(V.aggregate([{...row,meta:{[q.id]:{due:now+10000}}}],now).due.length,0);
const f=Array.from({length:3000},(_,i)=>({id:'F'+String(i+1).padStart(4,'0'),pattern:i?'テスト'+i:'～に際して',meaning:'fixture',grade:'B',category:'fixture'})).concat(Array.from({length:100},(_,i)=>({id:'P'+String(i+1).padStart(3,'0'),pattern:'段落'+i,meaning:'fixture',grade:'P',category:'fixture'})));
const raw={format:'jlpt-expression-index',version:1,sourceVersion:'3.9.0',entries:f};
const idx=V.expressionIndex(raw);assert.equal(idx.rows.length,3100);assert.equal(V.expressionMatches(idx,['に際して'])[0].id,'F0001');assert.equal(V.expressionMatches(idx,['に際している']).length,0);assert.throws(()=>V.expressionIndex({...raw,entries:[...f.slice(0,3099),f[0]]}));
const e={date:row.date,revision:'r2',id:q.id,reps:3,lapses:1,reviewCount:4,cardCount:1,lastReview:now-100};
const snapshot={format:'jlpt-anki-snapshot',version:1,captured:now,entries:[e,{...e,revision:'r1',reps:5},{...e,reps:-1},{...e,date:'2026-01-01'}]};
const got=V.cleanBridge(snapshot,new Set([row.date]));assert.equal(Object.keys(got).length,2);assert.equal(got[V.bridgeKey(e)].reps,3);const newer=V.cleanBridge({...snapshot,captured:now+1,entries:[{...e,reps:7}]},new Set([row.date]));
assert.equal(V.mergeBridge(newer,got)[V.bridgeKey(e)].reps,7);assert.equal(V.mergeBridge(got,newer)[V.bridgeKey({...e,revision:'r1'})].reps,5);
console.log('V2.5 core PASS: first-vs-latest, due, 3100 ID validation, revision-separated bridge, monotonic merge');
