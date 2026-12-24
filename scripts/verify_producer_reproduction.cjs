/* Read-only production-tool regression: original small QA samples, not a published deck. */
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const {createHash}=require("node:crypto");
const {loadBuilder}=require("./deck_maker_release.cjs");
const hash=x=>createHash("sha256").update(typeof x==="string" ? x : Buffer.from(x)).digest("hex");
const compare=(a,b)=>{
  assert.deepEqual(Object.keys(a.files).sort(),Object.keys(b.files).sort());
  const results={};
  for(const name of Object.keys(a.files).sort()){
    const x=hash(a.files[name]),y=hash(b.files[name]);assert.equal(x,y,"output changed: "+name);results[name]=x;
  }
  assert.equal(hash(a.archive),hash(b.archive),"archive changed");
  return {files:results,archive_sha256:hash(a.archive)};
};
const toeicRows=[
  {level:"N5",id:"qa-rc-p5",category:"Part 5",prompt:"The office will open ___ Monday.",optionA:"on",optionB:"in",optionC:"at",optionD:"of",correct:"A",explanation:"Use on before a day.",distractors:"B: months; C: clock times; D: possession.",source:"Original synthetic QA fixture"},
  {level:"N5",id:"qa-rc-p6",category:"Part 6",prompt:"Notice: The library will be closed on Friday. It will ___ on Saturday.",optionA:"reopen",optionB:"reopened",optionC:"reopening",optionD:"reopens",correct:"A",explanation:"A modal is followed by the base form.",distractors:"B: past; C: -ing; D: third-person.",source:"Original synthetic QA fixture"},
  {level:"N5",id:"qa-rc-p7",category:"Part 7",prompt:"Memo: The training begins at 9 a.m. in Room B. Where does the training take place?",optionA:"Room B",optionB:"Room A",optionC:"Online",optionD:"Lobby",correct:"A",explanation:"The memo explicitly states Room B.",distractors:"B/C/D: not stated.",source:"Original synthetic QA fixture"}
];
(async()=>{
 const out=path.resolve(process.argv[2]||"producer-reproduction");
 assert.ok(!fs.existsSync(out),"output must be a new directory");
 fs.mkdirSync(out,{recursive:true});
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"qa-producer-"));
 try{
  const {factory,sampleFor}=loadBuilder(tmp), kanji=sampleFor("lab-kanji");
  const cases=[{label:"kanji-n5",job:kanji.job,tsv:kanji.tsv},{label:"toeic-rc-shaped-shared-quiz",job:{name:"English RC synthetic QA",product:"qa-rc-shaped",model:"quiz",mode:"new",version:"1.0.0-RC1",level:"N5",expected:toeicRows.length,sample:true},tsv:factory.authorSource(toeicRows,"quiz")}];
  const time=Date.UTC(2026,11,24), results=[];
  for(const c of cases){
   const seed=await factory.build({job:c.job,input:c.tsv,name:"seed.tsv",createdAt:time});
   const master=Buffer.from(seed.files["MASTER.xlsx"]);
   const baseArgs={job:c.job,input:master,name:"MASTER.xlsx",createdAt:time};
   const base=await factory.build(baseArgs);
   await new Promise(r=>setTimeout(r,2100));
   const duplicate=await factory.build(baseArgs);
   const baseEvidence=compare(base,duplicate);
   const checkpoint=path.join(out,c.label+"-checkpoint.zip");
   fs.writeFileSync(checkpoint,base.archive);
   const nextArgs={...baseArgs,job:{...c.job,mode:"update",version:"1.0.0-RC2"},priorBytes:fs.readFileSync(checkpoint),createdAt:time+86400000};
   const updated=await factory.build(nextArgs);
   const resumed=await factory.build({...nextArgs,priorBytes:fs.readFileSync(checkpoint)});
   const nextEvidence=compare(updated,resumed);
   const old=JSON.parse(base.files["manifest.json"]), newer=JSON.parse(updated.files["manifest.json"]);
   assert.deepEqual(newer.identities.map(x=>[x.nid,x.guid,x.cards]),old.identities.map(x=>[x.nid,x.guid,x.cards]),"stable identities");
   fs.writeFileSync(path.join(out,c.label+"-baseline.apkg"),base.files[base.apkgName]);
   fs.writeFileSync(path.join(out,c.label+"-candidate.apkg"),updated.files[updated.apkgName]);
   fs.writeFileSync(path.join(out,c.label+"-preview.html"),updated.files["preview.html"]);
   results.push({case:c.label,scope:c.label.includes("toeic")?"English RC mechanics fixture; N5 is a required synthetic generic-quiz selector, not a TOEIC classification":"synthetic QA only",model:c.job.model,notes:base.run.dataset.notes,cards:base.run.dataset.cards,
    master_sha256:hash(master),base:baseEvidence,update_replayed_from_checkpoint:nextEvidence,
    stable_identity:"PASS",actual_production_master:"NOT_TESTED"});
  }
  fs.writeFileSync(path.join(out,"RUN.json"),JSON.stringify({status:"PASS",runtime:process.version,producer_sha256:hash(fs.readFileSync(path.join(__dirname,"../deck-maker/index.html"))),
   replay_scope:"restart from intact prior archive and identical input, not arbitrary mid-process continuation",cases:results},null,2));
  console.log("PASS: two synthetic models, identical MASTER -> APKG / TSV / XLSX / HTML / RUN / manifest / candidate archive; deterministic update replay.");
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e.issues||e);process.exitCode=1;});
