/* Chromium regression, disposable browser state. No personal records. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
 const out=process.argv[2], samples=process.argv[3];fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true}), results=[];
 try{
  for(const subject of ['japanese','toeic','electrical']){
   const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const started=Date.now();
   const url=pathToFileURL(path.resolve(__dirname,'../study.html'));url.searchParams.set('subject',subject);
   await page.goto(url.href);await page.locator('.answer-option').first().waitFor();
   const initialMs=Date.now()-started;
   assert.ok(await page.locator('[data-action=submit]').isDisabled());
   await page.locator('.answer-option').first().click();await page.locator('[data-confidence=sure]').click();await page.locator('[data-action=submit]').click();
   await page.locator('.answer-feedback').waitFor();await page.reload();await page.locator('.answer-feedback').waitFor();
   await page.locator('[data-view=progress]').first().click();
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=export]').click()]);
   const backupPath=path.join(out,subject+'-synthetic.json');await download.saveAs(backupPath);
   const backup=JSON.parse(fs.readFileSync(backupPath,'utf8'));assert.equal(backup.events.length,1);
   await page.locator('#restore-file').setInputFiles(backupPath);await page.locator('.lab-alert').filter({hasText:'기록 0회를 추가'}).waitFor();
   const bad={...backup,events:[{...backup.events[0],questionId:'unknown'}]};
   await page.locator('#restore-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
   await page.locator('.lab-alert').filter({hasText:'맞지 않습니다'}).waitFor();
   const conflict={...backup,events:[{...backup.events[0],at:backup.events[0].at-1}]};
   await page.locator('#restore-file').setInputFiles({name:'conflict.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(conflict))});
   await page.locator('.lab-alert').filter({hasText:'같은 기록 ID의 내용이 달라'}).waitFor();
   const [second]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=export]').click()]);
   const savedAgain=path.join(out,subject+'-preserved.json');await second.saveAs(savedAgain);
   assert.deepEqual(JSON.parse(fs.readFileSync(savedAgain,'utf8')).events,backup.events);
   const layout=[];
   for(const theme of ['light','dark']){
    if(await page.evaluate(()=>document.body.dataset.labTheme)!==theme)await page.locator('[data-action=theme]').click();
    for(const width of [320,375,390,768,1440]){
     await page.setViewportSize({width,height:1000});
     for(const view of ['practice','progress']){
      await page.locator('[data-view='+view+']').first().click();
      const m=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,
       small:[...document.querySelectorAll('button,a,input,select,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&(r.width<44||r.height<44)}).length,
       coreSmall:[...document.querySelectorAll('.lab-text-button,.lab-icon-button,.lab-subjects a,.lab-tabs button,.period-controls button,.confidence button,.lab-button,.answer-option,.concept-confidence label,.evidence-picker summary,.anki-review-help summary,.concept-answer summary,.review-choice')].filter(e=>{const r=e.getBoundingClientRect();return e.checkVisibility()&&r.width>1&&r.height>1&&(r.width<43.5||r.height<43.5)}).map(e=>({tag:e.tagName,class:e.className,text:e.textContent.trim().slice(0,40)}))}));
      layout.push({theme,width,view,overflow:m.scroll>m.width+1,targets_below_44px:m.small,core_targets_below_44px:m.coreSmall});
     }
    }
   }
   await page.setViewportSize({width:390,height:844});await page.locator('[data-view=practice]').first().click();
   await page.keyboard.press('Tab');const keyboard=await page.evaluate(()=>document.activeElement!==document.body);
   await page.setViewportSize({width:1440,height:1000});await page.evaluate(()=>document.documentElement.style.fontSize='200%');
   const text200=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
   await page.evaluate(()=>document.documentElement.style.fontSize='');
   assert.deepEqual(errors,[]);
   results.push({subject,initial_ms:initialMs,layout,keyboard_focus:keyboard,text_200_percent_no_overflow:text200,backup:'PASS'});
   await context.close();
  }
  for(const name of fs.readdirSync(samples).filter(x=>x.endsWith('-preview.html'))){
   const context=await browser.newContext({offline:true}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(pathToFileURL(path.join(samples,name)).href);
   const widths=[];for(const width of [375,768,1440]){await page.setViewportSize({width,height:1000});widths.push({width,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)});}
   assert.deepEqual(errors,[]);results.push({sample:name,offline:true,widths});await context.close();
  }
 }finally{await browser.close();}
 const coreFindings=results.flatMap(r=>(r.layout||[]).flatMap(x=>x.core_targets_below_44px||[]));
 const findings=results.flatMap(r=>(r.layout||r.widths||[]).filter(x=>x.overflow));
 fs.writeFileSync(path.join(out,'browser-report.json'),JSON.stringify({scope:'headless Chromium only, synthetic records; no real device or performance benchmark',status:findings.length?'NeedsReview':'PASS',overflow_findings:findings.length,core_target_findings:coreFindings,results},null,2));
 console.log('Browser coverage: '+JSON.stringify({subjects:3,layout_checks:60,overflow_findings:findings.length,core_target_findings:coreFindings.length,small_target_cases:results.flatMap(r=>r.layout||[]).filter(x=>x.targets_below_44px).length,results:results.map(r=>({subject:r.subject||r.sample,keyboard:r.keyboard_focus,text200:r.text_200_percent_no_overflow,initial_ms:r.initial_ms,overflow:(r.layout||r.widths||[]).filter(x=>x.overflow).length}))}));
 assert.equal(findings.length,0,'Responsive overflow');
 assert.equal(coreFindings.length,0,'Primary study touch targets below 44px: '+JSON.stringify(coreFindings.slice(0,10)));
 require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'qa-v24-browser.cjs'),path.join(out,'jlpt-v24-report.json')],{stdio:'inherit'});
 require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'qa-v25-browser.cjs'),path.join(out,'jlpt-v25-report.json')],{stdio:'inherit'})
})().catch(e=>{console.error(e);process.exitCode=1;});

