const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),offline=process.env.V27_OFFLINE_PATH,oldOffline=process.env.V26_OFFLINE_PATH;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=http.createServer((req,res)=>{try{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);let p=offline?(rel.includes('index-v26')?oldOffline:offline):path.resolve(root,rel);if(!p||(!offline&&!p.startsWith(root+path.sep))||!fs.statSync(p).isFile())throw Error('404');res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);}catch{res.statusCode=404;res.end('not found')}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/daily/jlpt/index-v27.html?date=2026-12-24';
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
 const report={scope:'synthetic records Chromium',widths:[]}, errors=[];
 try{
  const c=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  const time=Date.now(),fixed={version:4,last:{day:1,time},days:{1:{choices:Array(20).fill(0),graded:true,best:20,time}}},daily={version:1,last:{day:1,time},days:{1:{choices:Array(30).fill(0),graded:true,best:30,time}}};
  await c.addInitScript(({fixed,daily})=>{if(!sessionStorage.getItem('v27seed')){localStorage.setItem('jlpt-grammar-course:4',JSON.stringify(fixed));localStorage.setItem('jlpt-daily-grammar-progress:2026-12-24',JSON.stringify(daily));for(let n=1;n<=24;n++){const day='2026-12-'+String(n).padStart(2,'0'),key='jlpt-study:'+day+(n>=19&&n<=21?':records:r4:1':':records:1');const t=fixed.last.time;localStorage.setItem(key,JSON.stringify({answers:{'N1-gquiz-01':{choice:n%4,graded:true,time:t}},marks:{'N1-gquiz-01':{checked:true,time:t}},retries:{'N1-gquiz-01':{choice:n%4,count:2,time:t}},exams:{}}))}sessionStorage.setItem('v27seed','1')}},{fixed,daily});
  await p.goto(url.replace('index-v27','index-v26'));await p.locator('#course-open').waitFor();await p.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:90000});
  await p.locator('#record-open').click();
  const [oldZip]=await Promise.all([p.waitForEvent('download',{timeout:120000}),p.locator('#backup-save').click()]);
  const oldPath=path.join(path.dirname(process.argv[2]||'/tmp/v27.json'),'v26-to-v27.zip');await oldZip.saveAs(oldPath);
  await p.goto(url);await p.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:90000});
  await p.locator('#course-open').click();await p.locator('#v27-open').click();await p.locator('#v27-dialog').waitFor();
  assert.match(await p.locator('#v27-overall').innerText(),/0 \/ 19/);
  await p.locator('[data-v27-level=N1]').click();assert.equal(await p.locator('.v27-unit').count(),5);
  await p.locator('#v27-find').fill('なり');assert.equal(await p.locator('.v27-unit').count(),1);await p.locator('[data-v27-unit=N1-X02]').click();
  assert.equal(await p.locator('.v27-pattern').count(),4);await p.locator('[data-v27-mode=quiz]').click();assert.equal(await p.locator('.v27-question').count(),20);
  assert.equal(await p.locator('#v27-grade').isDisabled(),true);
  for(let i=0;i<20;i++)await p.locator('input[data-v27-question="'+i+'"][value="'+(i===0?1:0)+'"]').check();
  await p.locator('#v27-grade').click();assert.match(await p.locator('.v27-actions').innerText(),/점수 19\/20/);assert.equal(await p.locator('.v27-feedback').count(),20);
  await p.locator('#v27-wrong').click();assert.equal(await p.locator('.v27-question').count(),1);
  await p.locator('#v27-wrong').click();
  for(const width of [375,768,1440]){await p.setViewportSize({width,height:900});await p.waitForTimeout(120);const overflow=await p.evaluate(()=>{const d=document.querySelector('#v27-dialog');return d.scrollWidth>d.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1});report.widths.push({width,overflow});assert(!overflow,'V2.7 overflow '+width);}
  await p.locator('#v27-retry').click();assert.equal(await p.locator('#v27-grade').isDisabled(),true);
  const preserved=await p.evaluate(()=>({fixed:JSON.parse(localStorage.getItem('jlpt-grammar-course:4')),daily:JSON.parse(localStorage.getItem('jlpt-daily-grammar-progress:2026-12-24')),ext:JSON.parse(localStorage.getItem('jlpt-grammar-extension:v27:1'))}));
  const historic=await p.evaluate(()=>Array.from({length:24},(_,i)=>{const n=i+1,day='2026-12-'+String(n).padStart(2,'0'),key='jlpt-study:'+day+(n>=19&&n<=21?':records:r4:1':':records:1');return JSON.parse(localStorage.getItem(key)||'null')}));for(let i=0;i<24;i++){const r=historic[i];assert(r,'missing original date '+(i+1));assert.equal(r.answers['N1-gquiz-01'].choice,(i+1)%4);assert.equal(r.marks['N1-gquiz-01'].checked,true);assert.equal(r.retries['N1-gquiz-01'].count,2);}
  assert.deepEqual(preserved.fixed,fixed);assert.deepEqual(preserved.daily,daily);assert.equal(preserved.ext.entries['N1-X02'].best,19);assert.equal(preserved.ext.entries['N1-X02'].completed,true);
  await p.reload();await p.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:90000});await p.locator('#course-open').click();await p.locator('#v27-open').click();assert.match(await p.locator('#v27-overall').innerText(),/1 \/ 19/);await p.locator('#v27-close').click();await p.locator('#course-exit').click();
  const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('jlpt-grammar-extension:v27:1')));
  await p.locator('#record-open').click();await p.locator('#backup-open').click();await p.locator('#edition-files').setInputFiles(oldPath);await p.waitForFunction(()=>document.querySelector('#import-status li')?.textContent.includes('회차 등록'),{},{timeout:120000});
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('jlpt-grammar-extension:v27:1'))),before);report.v26_to_v27='PASS';await p.locator('#import-dialog button',{hasText:'닫기'}).click();await p.locator('#record-open').click();
  const [zip]=await Promise.all([p.waitForEvent('download',{timeout:120000}),p.locator('#backup-save').click()]);const file=path.join(path.dirname(process.argv[2]||'/tmp/v27.json'),'v27-synthetic.zip');await zip.saveAs(file);
  const target=await browser.newContext({viewport:{width:1440,height:900}}),other=await target.newPage();other.on('pageerror',e=>errors.push(e.message));await other.goto(url);await other.locator('#rev-name').filter({hasText:'R2 개정판'}).waitFor({timeout:90000});await other.locator('#record-open').click();await other.locator('#backup-open').click();await other.locator('#edition-files').setInputFiles(file);
  await other.waitForFunction(()=>document.querySelector('#import-status li')?.textContent.includes('회차 등록'),{},{timeout:120000});
  const after=await other.evaluate(()=>({fixed:JSON.parse(localStorage.getItem('jlpt-grammar-course:4')),daily:JSON.parse(localStorage.getItem('jlpt-daily-grammar-progress:2026-12-24')),ext:JSON.parse(localStorage.getItem('jlpt-grammar-extension:v27:1'))}));assert.equal(after.fixed.days[1].best,20);assert.equal(after.daily.days[1].best,30);assert.deepEqual(after.ext,before);
  const restoredRows=await other.evaluate(()=>Array.from({length:24},(_,i)=>{const n=i+1,day='2026-12-'+String(n).padStart(2,'0'),key='jlpt-study:'+day+(n>=19&&n<=21?':records:r4:1':':records:1');return JSON.parse(localStorage.getItem(key)||'null')}));for(let i=0;i<24;i++){const r=restoredRows[i];assert(r,'missing restored date '+(i+1));assert.equal(r.answers['N1-gquiz-01'].choice,(i+1)%4);assert.equal(r.marks['N1-gquiz-01'].checked,true);assert.equal(r.retries['N1-gquiz-01'].count,2);}report.all24='PASS';report.daily_restore='PASS';
  assert.deepEqual(errors,[]);report.v27_restore='PASS';report.grade_retry_reload='PASS';report.original_keys='PASS';report.status='PASS';console.log(JSON.stringify(report));
  await target.close();await c.close();
 }finally {await browser.close();server.close();}
 fs.writeFileSync(process.argv[2]||'/tmp/jlpt-v27-report.json',JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);server.close();process.exit(1)});
