/* Offline, read-only analysis of one exported study record. No network or storage writes. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const core=require('../assets/study-core.js');
const browser={window:{}};
for(const name of ['study-data.js','study-courses.js','study-retention-data.js'])
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets',name),'utf8'),browser,{filename:name});
const courses=browser.window.STUDY_COURSES;
const count=rows=>({n:rows.length,correct:rows.filter(x=>x.correct).length,rate:rows.length?rows.filter(x=>x.correct).length/rows.length:null,small_sample:rows.length<8});
function report(raw,bank,asOf=Date.now()){
 if(raw.schemaVersion!==1||raw.bankVersion!==bank.version)throw Error('Unsupported study backup version');
 const events=core.validateEvents(raw.events,bank).filter(e=>e.at<=asOf);
 const stats=core.stats(events,bank,asOf), first=stats.first, unaided=stats.unaided;
 const questions=new Map(core.allQuestions(bank).map(q=>[q.id,q])),pending=new Map();
 const episodes={attempted:0,passed:0,failed:0,due_pending:0,waiting:0,unavailable:0};
 for(const e of events){
  const anchor=pending.get(e.concept);
  if(e.mode==='retest'){
   if(!anchor||e.at-anchor.at<core.RETEST_INTERVAL||e.questionId===anchor.questionId)continue;
   episodes.attempted++;
   if(core.retestPassed(e,questions.get(e.questionId))){episodes.passed++;pending.delete(e.concept);}
   else{episodes.failed++;pending.set(e.concept,e);}
  }else if(!anchor&&(!e.correct||e.confidence!=='sure'))pending.set(e.concept,e);
 }
 for(const a of pending.values()){
  if(!(bank.retests||[]).some(q=>q.concept===a.concept&&q.id!==a.questionId)){episodes.unavailable++;continue;}
  if(asOf-a.at>=core.RETEST_INTERVAL)episodes.due_pending++;else episodes.waiting++;
 }
 return {scope:'one voluntary local study backup; descriptive, not causal evidence',subject:bank.id,bank_version:bank.version,
  as_of:new Date(asOf).toISOString(),all_events:events.length,first_daily_core:count(first),unaided_first_daily_core:count(unaided),
  hinted_first_daily_core:first.length-unaided.length,confidence:Object.fromEntries(['sure','unsure','guess'].map(c=>[c,count(unaided.filter(e=>e.confidence===c))])),
  concept:stats.concepts.map(c=>({id:c.id,n:c.attempts,correct:c.correct,small_sample:c.small})),
  retest:{...episodes,matured:episodes.attempted+episodes.due_pending,pass_rate_among_attempted:episodes.attempted?episodes.passed/episodes.attempted:null},
  inference:'No causal learning-effect or population estimate; missing retests are not failures; n < 8 flagged.'};
}
function selfTest(){
 const now=Date.now(), t=now-9*86400000;
 for(const bank of courses){
  const q=bank.questions[0], v=bank.retests.find(x=>x.concept===q.concept);
  const event=(q,id,changed)=>({id,bankVersion:bank.version,questionId:q.id,selected:q.answer,confidence:'sure',hint:false,mode:'practice',at:t,activeMs:1000,...changed});
  const wrong=q.options.find(x=>x[0]!==q.answer)[0];
  const base={schemaVersion:1,bankVersion:bank.version,events:[event(q,'wrong',{selected:wrong}),event(q,'retry',{at:t+1000,mode:'retry'})]};
  const waiting=report(base,bank,now);assert.equal(waiting.unaided_first_daily_core.n,1);assert.equal(waiting.unaided_first_daily_core.correct,0);assert.equal(waiting.retest.due_pending,1);
  const passed=report({...base,events:[...base.events,event(v,'early',{at:t+86400000,mode:'retest'}),event(v,'mature',{at:t+8*86400000,mode:'retest'})]},bank,now);
  assert.equal(passed.retest.attempted,1);assert.equal(passed.retest.passed,1);assert.equal(passed.retest.due_pending,0);
  assert.throws(()=>report({...base,bankVersion:'bad'},bank,now));
  assert.equal(report({...base,events:[]},bank,now).unaided_first_daily_core.rate,null);
 }
 console.log('PASS: synthetic metrics for all three subjects; retry, early retest, due pending, mature retest, empty and wrong version.');
}
if(require.main===module){
 if(process.argv[2]==='--self-test')selfTest();
 else {
  const [,,subject,file]=process.argv,bank=courses.find(c=>c.id===subject);
  if(!bank||!file)throw Error('Usage: node scripts/study_metrics_report.cjs japanese|toeic|electrical exported.json');
  console.log(JSON.stringify(report(JSON.parse(fs.readFileSync(file,'utf8')),bank),null,2));
 }
}
module.exports={report};
