/* Localhost Chromium smoke test — isolated synthetic records only. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=http.createServer((req,res)=>{try{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1),p=path.resolve(root,rel);
 if(!p.startsWith(root+path.sep)||!fs.statSync(p).isFile())throw Error('404');res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);}catch{res.statusCode=404;res.end('not found')}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/daily/jlpt/index-v24.html?date=2026-12-24';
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
 assert(results.screens.every(x=>!x.overflow),'V2.4 horizontal overflow: '+JSON.stringify(results.screens));
 // Backup restores through the original ZIP importer with the revision supplement.
 await page.locator('#record-open').click();const [download]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#backup-save').click()]);
 const filename=path.join(path.dirname(process.argv[2]||'/tmp/jlpt-v24.json'),'jlpt-v24-synthetic.zip');await download.saveAs(filename);
 const target=await browser.newContext({viewport:{width:1440,height:900}}),other=await target.newPage();other.on('pageerror',e=>errors.push(e.message));await other.goto(url);await other.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:60000});
 await other.locator('#record-open').click();await other.locator('#backup-open').click();await other.locator('#edition-files').setInputFiles(filename);
 await other.waitForFunction(()=>document.querySelector('#import-status li')?.textContent.includes('회차 등록'),{},{timeout:120000});
 const restored=await other.evaluate(()=>({r1:JSON.parse(localStorage.getItem('jlpt-study:2026-12-24:records:1')),r2:JSON.parse(localStorage.getItem('jlpt-study:2026-12-24:records:v24:r2:1')),meta:JSON.parse(localStorage.getItem('jlpt-v24-review:2026-12-24:r2'))}));
 assert.equal(restored.r1.answers[changed.id].choice,1);assert.equal(restored.r2.answers[changed.id].choice,0);assert.equal(restored.meta[changed.id].reason,'문법 혼동');
 assert.equal(restored.r1.retries[same.id].count,2);assert.equal(restored.r1.marks[same.id].checked,true);
 assert.equal(restored.r1.exams.N1.phase,'done');assert.equal(restored.r2.exams.N2.phase,'done');assert(!restored.r2.exams.N1);
 const extras=await other.evaluate(()=>({daily:JSON.parse(localStorage.getItem('jlpt-daily-grammar-progress:2026-12-24')),fixed:JSON.parse(localStorage.getItem('jlpt-grammar-course:4')),prior:JSON.parse(localStorage.getItem('jlpt-study:2026-12-23:records:1'))}));
 assert.equal(extras.daily.days[1].best,30);assert.equal(extras.fixed.days[1].best,20);assert.equal(extras.prior.answers['N1-gquiz-01'].choice,2);
 results.prior='PASS';results.retry_mark='PASS';results.mock='PASS';results.daily='PASS';results.fixed='PASS';

 assert.deepEqual(errors,[]);results.status='PASS';results.backup='PASS';results.elapsed_ms=Date.now()-t;await target.close();await context.close();fs.unlinkSync(filename);
 }finally{await browser.close();server.close();if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2));console.log('JLPT V2.4 browser:',JSON.stringify(results));}
})().catch(e=>{server.close();console.error(e);process.exitCode=1});
