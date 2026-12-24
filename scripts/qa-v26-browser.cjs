/* Localhost Chromium smoke test — isolated synthetic records only. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=http.createServer((req,res)=>{try{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1),p=path.resolve(root,rel);
 if(!p.startsWith(root+path.sep)||!fs.statSync(p).isFile())throw Error('404');res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);}catch{res.statusCode=404;res.end('not found')}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/daily/jlpt/index-v26.html?date=2026-12-24';
 const browser=await chromium.launch({headless:true});const results={scope:'Chromium synthetic only',screens:[]};
 try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const a=JSON.parse(fs.readFileSync(path.join(root,'daily/jlpt/editions/2026-12-24-r1.json'))),b=JSON.parse(fs.readFileSync(path.join(root,'daily/jlpt/r2-part1.json')));
 const old=new Map(a.quizzes.core.map(q=>[q.id,q])),same=b.quizzes.core.find(q=>q.level==='N1'&&JSON.stringify([q.stem,q.options,q.correct])===JSON.stringify([old.get(q.id).stem,old.get(q.id).options,old.get(q.id).correct])),
 changed=b.quizzes.core.find(q=>q.level==='N1'&&JSON.stringify([q.stem,q.options,q.correct])!==JSON.stringify([old.get(q.id).stem,old.get(q.id).options,old.get(q.id).correct]));
 assert(same&&changed);const time=Date.now();const oldData={answers:{[same.id]:{choice:0,graded:true,time},[changed.id]:{choice:1,graded:true,time}},marks:{[same.id]:{checked:true,time}},retries:{[same.id]:{choice:0,count:2,time}},exams:{N1:{profile:'jlpt-written-wb2-2018-v1',phase:'done',part:0,position:0,deadline:time,started:time-5000,time,answers:{[same.id]:0}}}};
 const legacyR2={answers:{[same.id]:{choice:2,graded:true,time:time-10}},marks:{},retries:{},exams:{N2:{profile:'jlpt-written-wb2-2018-v1',phase:'done',part:0,position:0,deadline:time,started:time-5000,time,answers:{'N2-gquiz-01':1}}}};
 const daily={version:1,last:{day:1,time},days:{1:{choices:Array(30).fill(0),graded:true,best:30,time}}};
 const fixed={version:4,last:{day:1,time},days:{1:{choices:Array(20).fill(0),graded:true,best:20,time}}};
 const prior={answers:{'N1-gquiz-01':{choice:2,graded:true,time}},marks:{},retries:{},exams:{}};
 await context.addInitScript(({oldData,legacyR2,daily,fixed,prior})=>{if(!sessionStorage.getItem('v24-seeded')){localStorage.setItem('jlpt-study:2026-12-24:records:1',JSON.stringify(oldData));localStorage.setItem('jlpt-study:2026-12-24:records:r2-20261224:1',JSON.stringify(legacyR2));localStorage.setItem('jlpt-daily-grammar-progress:2026-12-24',JSON.stringify(daily));localStorage.setItem('jlpt-grammar-course:4',JSON.stringify(fixed));localStorage.setItem('jlpt-study:2026-12-23:records:1',JSON.stringify(prior));sessionStorage.setItem('v24-seeded','1');}},{oldData,legacyR2,daily,fixed,prior});
 await context.addInitScript(()=>{if(!sessionStorage.getItem('v26-seeded')){const time=Date.now();for(let n=1;n<=22;n++){const day='2026-12-'+String(n).padStart(2,'0'),key='jlpt-study:'+day+(n>=19&&n<=21?':records:r4:1':':records:1');localStorage.setItem(key,JSON.stringify({answers:{'N1-gquiz-01':{choice:n%4,graded:true,time}},marks:{'N1-gquiz-01':{checked:true,time}},retries:{'N1-gquiz-01':{choice:n%4,count:2,time}},exams:{}}));}sessionStorage.setItem('v26-seeded','1');}});
 const t=Date.now();await page.goto(url);await page.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:60000});
 await page.locator('#v24-dashboard').waitFor();await page.locator('[data-level=N1]').click();await page.locator('[data-view=core]').click();
 const q=id=>page.locator('[data-question="'+id+'"]');
 await q(changed.id).waitFor();assert.equal(await q(same.id).locator('input[type=radio]:checked').getAttribute('value'),'2');assert.equal(await q(changed.id).locator('input[type=radio]:checked').count(),0);
 await q(changed.id).locator('label.choice').nth(0).click();
 await q(changed.id).locator('[data-v24-reason]').selectOption('문법 혼동');
 const stored=await page.evaluate(()=>({old:JSON.parse(localStorage.getItem('jlpt-study:2026-12-24:records:1')),r2:JSON.parse(localStorage.getItem('jlpt-study:2026-12-24:records:v24:r2:1')),meta:JSON.parse(localStorage.getItem('jlpt-v24-review:2026-12-24:r2'))}));
 assert.deepEqual(stored.old,oldData);assert.equal(stored.r2.answers[changed.id].choice,0);assert.equal(stored.meta[changed.id].reason,'문법 혼동');
 await page.locator('#v24-focus').click();assert.equal(await page.locator('.question:not([hidden]):not(.v24-focus-hide)').count(),1);await page.locator('#v24-focus').click();
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:900});await page.waitForTimeout(250);const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);results.screens.push({width,overflow});}
 assert(results.screens.every(x=>!x.overflow),'V2.6 horizontal overflow: '+JSON.stringify(results.screens));
 // Cumulative analytics use canonical edition, never duplicate earlier changed answers.
 const analysisRequests=[];const capture=r=>analysisRequests.push(r.url());page.on('request',capture);const scanStart=Date.now();
 await page.locator('#v25-analysis-open').click();
 await page.locator('#v25-summary').filter({hasText:'7200'}).waitFor({timeout:30000});
 assert((await page.locator('#v25-summary').innerText()).includes('24회차'));
 page.off('request',capture);results.analysis_ms=Date.now()-scanStart;results.analysis_requests=analysisRequests.filter(u=>u.includes('/editions/')).length;
 await page.locator('#v25-period').selectOption('7');
 assert((await page.locator('#v25-summary').innerText()).includes('2100'));
 await page.locator('#v25-level').selectOption('N1');
 assert((await page.locator('#v25-summary').innerText()).includes('700'));
 await page.locator('#v25-analysis-dialog button', {hasText:'닫기'}).click();
 // Local-only synthetic expression index; private corpus never enters the web repository.
 const entries=Array.from({length:3000},(_,i)=>({id:'F'+String(i+1).padStart(4,'0'),pattern:i?'テスト'+i:same.options[same.correct],meaning:'Synthetic fixture',grade:'B',category:'fixture'})).concat(Array.from({length:100},(_,i)=>({id:'P'+String(i+1).padStart(3,'0'),pattern:'段落'+i,meaning:'fixture',grade:'P',category:'fixture'})));
 await page.locator('#v25-expression-open').click();
 await page.locator('#v25-expression-load').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'jlpt-expression-index',version:1,sourceVersion:'3.9.0',entries}))});
 await page.locator('#v25-expression-status').filter({hasText:'3100개 ID'}).waitFor();
 await page.locator('#v25-expression-search').fill('F0001');
 await page.locator('#v25-expression-list').filter({hasText:'F0001'}).waitFor();
 await page.locator('#v25-expression-dialog button',{hasText:'닫기'}).click();
 const snap={format:'jlpt-anki-snapshot',version:1,captured:time,entries:[{date:'2026-12-24',revision:'r2',id:same.id,reps:3,lapses:1,reviewCount:4,cardCount:1,lastReview:time-100}]};
 await page.locator('#v25-anki-open').click();await page.locator('#v25-anki-load').setInputFiles({name:'synthetic-anki.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snap))});
 await page.locator('#v25-anki-result').filter({hasText:'1개 ID 검증'}).waitFor();
 assert((await page.locator('#v25-anki-list').innerText()).includes('반복 3'));
 await page.locator('#v25-anki-dialog button',{hasText:'닫기'}).click();
 // Original R1 route still exposes changed answer and remains intact.
 const r1page=await context.newPage();await r1page.goto(url+'&rev=r1');
 await r1page.locator('#rev-name').filter({hasText:'R1 원본'}).waitFor({timeout:60000});
 await r1page.locator('[data-level=N1]').click();await r1page.locator('[data-view=core]').click();
 assert.equal(await r1page.locator('[data-question="'+changed.id+'"] input[type=radio]:checked').getAttribute('value'),'1');
 await r1page.close();
 await page.locator('#course-open').click();
 await page.locator('.v26-grammar-qa').filter({hasText:'단원 품질 검수'}).waitFor({timeout:30000});
 assert((await page.locator('.v26-grammar-qa').innerText()).includes('구조 통과'));
 assert((await page.locator('.v26-grammar-qa').innerText()).includes('보충 해설 5'));
 await page.locator('.v26-grammar-qa summary').click();
 assert((await page.locator('.v26-grammar-qa').innerText()).includes('저는 학생입니다'));
 await page.locator('#course-exit').click();
 results.grammar='PASS';
 // Backward-compatible migration: export with V2.5 and restore into V2.6.
 await page.goto(url.replace('index-v26.html','index-v25.html'));await page.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:60000});
 // Backup restores through the original ZIP importer with the revision supplement.
 await page.locator('#record-open').click();const [download]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#backup-save').click()]);
 const filename=path.join(path.dirname(process.argv[2]||'/tmp/jlpt-v26.json'),'jlpt-v26-synthetic.zip');await download.saveAs(filename);
 const target=await browser.newContext({viewport:{width:1440,height:900}}),other=await target.newPage();other.on('pageerror',e=>errors.push(e.message));await other.goto(url);await other.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:60000});
 await other.locator('#record-open').click();await other.locator('#backup-open').click();await other.locator('#edition-files').setInputFiles(filename);
 await other.waitForFunction(()=>document.querySelector('#import-status li')?.textContent.includes('회차 등록'),{},{timeout:120000});
 const restored=await other.evaluate(()=>({r1:JSON.parse(localStorage.getItem('jlpt-study:2026-12-24:records:1')),r2:JSON.parse(localStorage.getItem('jlpt-study:2026-12-24:records:v24:r2:1')),meta:JSON.parse(localStorage.getItem('jlpt-v24-review:2026-12-24:r2'))}));
 assert.equal(restored.r1.answers[changed.id].choice,1);assert.equal(restored.r2.answers[changed.id].choice,0);assert.equal(restored.meta[changed.id].reason,'문법 혼동');
 assert.equal(restored.r1.retries[same.id].count,2);assert.equal(restored.r1.marks[same.id].checked,true);
 assert.equal(restored.r1.exams.N1.phase,'done');assert.equal(restored.r2.exams.N2.phase,'done');assert(!restored.r2.exams.N1);
 const extras=await other.evaluate(()=>({daily:JSON.parse(localStorage.getItem('jlpt-daily-grammar-progress:2026-12-24')),fixed:JSON.parse(localStorage.getItem('jlpt-grammar-course:4')),prior:JSON.parse(localStorage.getItem('jlpt-study:2026-12-23:records:1'))}));
 assert.equal(extras.daily.days[1].best,30);assert.equal(extras.fixed.days[1].best,20);assert.equal(extras.prior.answers['N1-gquiz-01'].choice,2);
 const restoredRows=await other.evaluate(()=>Array.from({length:22},(_,i)=>{const n=i+1,day='2026-12-'+String(n).padStart(2,'0'),key='jlpt-study:'+day+(n>=19&&n<=21?':records:r4:1':':records:1');return JSON.parse(localStorage.getItem(key)||'null')}));
 for(let i=0;i<22;i++){const r=restoredRows[i];assert(r,'missing record date '+(i+1));assert.equal(r.answers['N1-gquiz-01'].choice,(i+1)%4,'date '+(i+1));assert.equal(r.marks['N1-gquiz-01'].checked,true);assert.equal(r.retries['N1-gquiz-01'].count,2);}
 results.all24='PASS';results.v25_to_v26='PASS';

 results.prior='PASS';results.retry_mark='PASS';results.mock='PASS';results.daily='PASS';results.fixed='PASS';

 const restoredBridge=await other.evaluate(()=>JSON.parse(localStorage.getItem('jlpt-v25-anki-snapshot:1')));assert.equal(Object.values(restoredBridge)[0].reps,3);results.analysis='PASS';results.expression='PASS';results.bridge='PASS';results.r1='PASS';
 const touch=[];for(const name of ['iPhone 13','iPad Mini']){
  const ctx=await browser.newContext({...devices[name]}),p=await ctx.newPage();await p.goto(url);await p.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:60000});await p.locator('#course-open').tap();await p.locator('.v26-grammar-qa').waitFor({timeout:30000});const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert(!overflow,name+' touch viewport overflows');touch.push({device:name,engine:'Chromium emulation',overflow});await ctx.close();
 }
 results.touch=touch;
 const benchmark=[];for(const version of ['25','26','26','25','25','26']){
  const ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage();
  await ctx.addInitScript(()=>{if(!sessionStorage.getItem('bench-seeded')){const time=Date.now();for(let n=1;n<=23;n++){const day='2026-12-'+String(n).padStart(2,'0'),key='jlpt-study:'+day+(n>=19&&n<=21?':records:r4:1':':records:1');localStorage.setItem(key,JSON.stringify({answers:{'N1-gquiz-01':{choice:n%4,graded:true,time}},marks:{},retries:{},exams:{}}));}sessionStorage.setItem('bench-seeded','1');}});
  const start=Date.now();
  await p.goto(url.replace('index-v26.html','index-v'+version+'.html'));await p.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:60000});await p.locator('#v25-analysis-open').waitFor();
  const boot=Date.now()-start,ts=Date.now();await p.locator('#v25-analysis-open').click();await p.locator('#v25-summary').filter({hasText:'7200'}).waitFor({timeout:30000});
  const scan=Date.now()-ts;benchmark.push({version,boot_ms:boot,scan_ms:scan});await ctx.close();
 }
 results.benchmark=benchmark;
 assert.deepEqual(errors,[]);results.status='PASS';results.backup='PASS';results.elapsed_ms=Date.now()-t;await target.close();await context.close();fs.unlinkSync(filename);
 }finally{await browser.close();server.close();if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2));console.log('JLPT V2.6 browser:',JSON.stringify(results));}
})().catch(e=>{server.close();console.error(e);process.exitCode=1});
