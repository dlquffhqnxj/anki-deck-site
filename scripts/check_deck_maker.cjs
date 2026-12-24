const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");
const { loadBuilder } = require("./deck_maker_release.cjs");

const html = readFileSync(join(__dirname, "../deck-maker/index.html"), "utf8");
const context = vm.createContext({ TextEncoder, TextDecoder, crypto: webcrypto });
for (const name of ["profiles.js", "card.js", "factory.js", "projects.js"]) {
  const start = '<script data-bundle="' + name + '">';
  const at = html.indexOf(start);
  assert.notEqual(at, -1, name);
  const body = html.slice(at + start.length, html.indexOf("</script>", at));
  vm.runInContext(body, context, { filename: name });
}
const { AnkiOpsProjects: projects, AnkiOpsFactory: factory, AnkiOpsCard: cards } = context;

function project() {
  return projects.blank(factory.validateJob({
    name: "문법", product: "test-grammar", model: "lab-quiz", version: "1.0.0-RC1", level: "N3"
  }));
}
function row(id, prompt) {
  return { id, level: "N3", prompt, optionA: "하나", optionB: "둘", correct: "B", answer: "둘", explanation: "풀이" };
}
const states = items => Array.from(items, item => item.state);

test("partial imports retain existing fields, identifiers, and unselected corrections", () => {
  const p = project();
  p.notes = [row("a", "첫 문제"), row("b", "둘째 문제")];
  const [patch] = factory.pastedNotes("NoteID\tExplanation\na\t수정 근거", p.job.model, true, "", true);
  const items = projects.plan(p, [patch, row("c", "셋째 문제"), row("b", "둘째 문제")]);
  assert.deepEqual(states(items), ["edit", "add", "same"]);
  const all = projects.merge(p, items, [0]);
  assert.deepEqual(Array.from(all, note => note.id), ["a", "b", "c"]);
  assert.equal(all[0].explanation, "수정 근거");
  assert.equal(all[0].level, "N3");
  assert.equal(all[0].optionB, "둘");
  assert.equal(projects.merge(p, items, [])[0].explanation, "풀이");
  assert.equal(projects.plan(p, [{id: "a", optionB: "새 정답"}])[0].row.answer, "새 정답");
});

test("duplicate, ambiguous, and out-of-scope input cannot overwrite cumulative notes", () => {
  const p = project();
  p.notes = [row("a", "첫 문제")];
  const items = projects.plan(p, [
    row("", "첫 문제"), row("", "새 문제"), row("external", "새 문제"),
    {...row("a", "첫 문제"), level: "N2"}
  ]);
  assert.deepEqual(states(items), ["same", "add", "same", "scope"]);
  assert.equal(projects.merge(p, items, [0, 2, 3]).length, 2);
  const conflicting = projects.plan(p, [
    {...row("a", "첫 문제"), explanation: "수정 1"},
    {...row("a", "첫 문제"), explanation: "수정 2"}
  ]);
  assert.deepEqual(states(conflicting), ["conflict", "conflict"]);
  assert.equal(projects.merge(p, conflicting, [0, 1])[0].explanation, "풀이");
});

test("deck identity is stable across releases and separate across projects", () => {
  const p = project();
  assert.equal(projects.key({...p.job, version: "1.1.0"}), p.key);
  assert.notEqual(projects.key({...p.job, product: "another-deck"}), p.key);
  const versions = ["1.0.0-RC2", "1.0.0-preview.10", "1.0.0", "1.0.0-RC10"];
  assert.equal(projects.latestVersion(versions.map(version => ({version}))), "1.0.0");
  assert.equal(projects.next("1.0.0-preview.9"), "1.0.0-preview.10");
  assert.equal(projects.next("1.0.0-RC9"), "1.0.0-RC10");
  assert.equal(projects.next("1.0.0"), "1.0.1-RC1");
});

test("review missions cover every card type and respect deck-level settings", () => {
  for (const [model, spec] of Object.entries(cards.MODELS)) {
    const job = factory.validateJob({...project().job, model});
    const disabled = {...job, learning: cards.learningProfile(model, {included: {records: false}})};
    const fields = new Set([...cards.fieldList(model),"CardFlag","Tags"]);
    for (let ordinal = 0; ordinal < spec.types.length; ordinal++) {
      for (const side of [false, true]) {
        const template = cards.ankiCard(job, ordinal, side).split("<script>")[0];
        assert.match(template, /data-r-panel/);
        for (const token of template.matchAll(/{{[#/^]?([^{}]+)}}/g)) {
          assert.ok(fields.has(token[1]), model + " contains an unknown field " + token[1]);
        }
        assert.doesNotMatch(cards.ankiCard(disabled, ordinal, side).split("<script>")[0], /data-r-panel/);
      }
    }
  }
});

test("native features keep the Anki field layout and only expose the answer tools on the back", () => {
  const job = factory.validateJob({...project().job,model:"lab-kanji"});
  const note = {id:"one",level:"N3",concept:" JP_読む * ",reading:"まいにち",
    example:"<ruby>毎日<rt>まいにち</rt></ruby>、水を飲みます。",tags:"기존::태그"};
  const linked = {linkedConcept:note.concept.trim()};
  const tag = "AnkiOps::Concept::JP%5F%E8%AA%AD%E3%82%80%20%2A";
  assert.ok(cards.noteTags(note).includes(tag));
  assert.ok(cards.noteTags(note).includes("기존::태그"));
  assert.ok(cards.noteTags(linked).includes(tag));
  assert.equal(job.learning.included.nativeTts,false);
  assert.doesNotMatch(cards.fieldsFor(note,job).SourceText,/\[anki:tts/);

  const enabled = factory.validateJob({...job,learning:{included:{nativeTts:true}}});
  const front = cards.previewCard(note,enabled,0,false);
  const answer = cards.previewCard(note,enabled,0,true);
  assert.doesNotMatch(front,/id="answer"|data-concept-panel|\[anki:tts/);
  assert.match(answer,/id="answer"/);
  assert.match(answer,/data-concept-panel/);
  assert.match(answer,/\[anki:tts lang=ja_JP\]まいにち\[\/anki:tts\]/);
  assert.match(answer,/\[anki:tts lang=ja_JP\]毎日、水を飲みます。\[\/anki:tts\]/);
  assert.match(cards.ankiCard(enabled,0,true),/data-native-flag="{{CardFlag}}"/);
  assert.ok(!cards.fieldList(job.model).includes("LinkedConceptID"));
});

test("Anki tag restoration matches GUIDs and retains the current maker tags", () => {
  const header = "#separator:tab\n#guid column:1\n#notetype column:2\n#tags column:4\n";
  const type = "표본 [sample]";
  const before = header + 'kept\t' + type + '\t"예문\t열"\tleech 개인::복습 AnkiOps::Concept::OUTDATED\n' +
    'missing\t' + type + '\t문제\t개인::다른노트\n';
  const after = header + 'kept\t' + type + '\t"예문\n줄"\tAnkiOps::Concept::CURRENT\n' +
    'new\t' + type + '\t새로운노트\tAnkiOps\n';
  const restored = factory.restoreTags(before,after,type);
  assert.equal(restored.count,1);
  assert.match(restored.text,/kept\t표본 \[sample\]\tAnkiOps::Concept::CURRENT leech 개인::복습\n/);
  assert.doesNotMatch(restored.text,/OUTDATED|missing|새로운노트|예문/);
  assert.throws(() => factory.restoreTags("일반 텍스트",after,type),/GUID/);
  assert.throws(() => factory.restoreTags(before,after,"다른 노트 유형"),/노트 유형/);
  assert.equal(factory.restoreTags(before,before,type).count,0);
});

test("learning design check finds notes missing explanations for comparison or recall", () => {
  const a = row("a", "객관식");
  const gaps = projects.feedbackGaps([a, {...a, id: "b", trap: "보기의 차이"}, {id: "c", prompt: "회상"}]);
  assert.deepEqual(Array.from(gaps.options, note => note.id), ["a"]);
  assert.deepEqual(Array.from(gaps.recall, note => note.id), ["c"]);
});

test("the displayed version, offline filename, and changelog match the producer", () => {
  const version = factory.VERSION;
  assert.ok(html.includes('<span class="version">v' + version + '</span>'));
  assert.ok(html.includes('Anki_Deck_Operations_v' + version + '.html'));
  const changelog = readFileSync(join(__dirname, "../deck-maker/CHANGELOG.md"), "utf8");
  assert.ok(changelog.split('\n').find(line => line.startsWith('## v')).startsWith('## v' + version + ' ·'));
});

test("RULE-06 records match across both deck models and evidence edits preserve APKG and HTML", async () => {
  const temp = mkdtempSync(join(tmpdir(),"deck-rule06-"));
  try {
    const {factory:builder,sampleFor} = loadBuilder(temp);
    for (const model of ["lab-kanji","kr-quiz"]) {
      const sample = sampleFor(model);
      const args = {job:sample.job,input:sample.tsv,name:"test.tsv",createdAt:Date.UTC(2026,10,27)};
      const build = await builder.build(args);
      const manifest = JSON.parse(build.files["manifest.json"]);
      const run = JSON.parse(build.files["RUN.json"]);
      assert.equal(run.operatingStandard.version,"1.3.0");
      assert.deepEqual(run.operatingStandard,manifest.operatingStandard);
      assert.equal(run.operatingStandard.ankiNative.answerAnchor,"answer");
      assert.deepEqual(run.operatingStandard.ankiNative.filterPresets,["today","exam","fsrs","leech"]);
      assert.deepEqual(run.verification,manifest.verification);
      assert.equal(run.verification.gates.find(gate => gate.id === "IMPORT").status,"NOT_TESTED");
      assert.equal(run.verification.automated.find(gate => gate.id === "PREVIEW_PARITY").status,"PASS");
      assert.equal(run.operatingStandard.modules.find(module => module.id === "review.native_filter_helper").features.filter.defaultActive,true);

      const verified = await builder.updateEvidence(build,{PREVIEW:{status:"PARTIAL",evidence:"검수 기록 갱신 회귀 시험"}});
      const verifiedManifest = JSON.parse(verified.files["manifest.json"]);
      assert.deepEqual(JSON.parse(verified.files["RUN.json"]).verification,verifiedManifest.verification);
      assert.deepEqual(JSON.parse(verified.files["QA.json"]).gates,verifiedManifest.verification.gates);
      for (const name of [build.apkgName,"preview.html"]) {
        assert.equal(verifiedManifest.files[name].sha256,manifest.files[name].sha256);
      }

      const moved = sample.rows.map((row,i) => model === "kr-quiz" && i === 0 ? {...row,part:"어휘·문맥"} : row);
      const updated = await builder.build({
        ...args, job:{...sample.job,mode:"update",version:"1.0.0-RC2"}, priorBytes:verified.archive,
        input:builder.authorSource(moved,model), createdAt:args.createdAt + 86400000,
      });
      const after = JSON.parse(updated.files["manifest.json"]);
      assert.deepEqual(after.identities.map(item => [item.nid,item.guid,item.cards]),
        manifest.identities.map(item => [item.nid,item.guid,item.cards]));
      assert.equal(after.dataset.counts.total.added,0);
      if (model === "kr-quiz") {
        assert.equal(after.dataset.counts.total.movedIn,1);
        assert.equal(after.dataset.counts.total.movedOut,1);
        assert.equal(after.dataset.counts.total.questions,sample.rows.length);
      }
    }
  } finally {
    rmSync(temp,{recursive:true,force:true});
  }
});

test("exact retests retain both NoteIDs and support different passages under a shared stem", () => {
  const p = project();
  p.notes = [
    {...row("original", "필자의 의도는?"), passage:"첫 번째 글"},
    {...row("variant", "필자의 의도는?"), passage:"다른 관점의 글"}
  ];
  const change = projects.setPair(p, "original", "variant", "역접");
  assert.equal(change.notes[0].id, "original");
  assert.equal(change.notes[1].retestFor, "original");
  assert.equal(change.notes[1].studyRole, "retest");
  assert.equal(change.notes[1].concept, "역접");
  assert.equal(change.learning.included.retest, true);
  const source = factory.authorSource(change.notes, p.job.model);
  assert.ok(source.split("\n")[0].includes("RetestFor"));
  const removed = projects.removePair({...p, notes: change.notes}, "variant");
  assert.equal(removed.notes.length, 2);
  assert.equal(removed.notes[1].studyRole, "");
  assert.equal(removed.learning.included.retest, false);
});

test("authoring refuses the same stimulus, conflicting concept, or a retest claimed by another source", () => {
  const a=row("a","같은 질문"), b=row("b","같은 질문"), other=row("c","다른 질문");
  assert.match(factory.pairProblem(a,b),/질문이나 지문/);
  assert.match(factory.pairProblem(a,a),/다른 노트/);
  assert.match(factory.pairProblem({...a,concept:"문법"},{...other,concept:"어휘"}),/개념 ID/);
  assert.match(factory.pairProblem(a,{...other,retestFor:"other"}),/다른 원문항/);
  assert.match(factory.pairProblem(a,{...other,studyRole:"보충"}),/사용 중/);
});

test("the exported retest bank names each source and carries the distinct reading passage", async () => {
  const p=project();
  p.notes=["first", "other", "retest-1", "retest-2"].map((id, index) => ({
    ...row(id, "필자의 의도는?"), passage:"지문 " + index, optionC:"셋", optionD:"넷"
  }));
  for (const [source, target] of [["first", "retest-1"], ["other", "retest-2"]]) {
    const update=projects.setPair(p, source, target, "독해");
    p.notes=update.notes;
    p.job.learning=update.learning;
  }
  async function inspect(notes) {
    return factory.inspect({input:new TextEncoder().encode(factory.authorSource(notes,p.job.model)), name:"source.tsv", job:p.job});
  }
  const good=await inspect(p.notes);
  assert.equal(good.errors,0);
  assert.deepEqual(Array.from(good.bank.questions,q=>[q.id,q.retestFor,q.passage]),[
    ["retest-1","first","지문 2"],["retest-2","other","지문 3"]
  ]);
  const broken=await inspect(p.notes.map(n=>n.id==="retest-1"?{...n,retestFor:"missing"}:n));
  assert.ok(broken.errors>0);
});

test("the ten contrast notes validate and an existing pair accumulates its sources", async () => {
  const p = projects.starterProject();
  assert.equal(p.notes.length, 10);
  assert.equal(new Set(p.notes.map(note => note.id)).size, 10);
  const clean = await factory.inspect({input: new TextEncoder().encode(factory.authorSource(p.notes, p.job.model)),
    name: "contrast.tsv", job: p.job});
  assert.equal(clean.errors, 0);
  const example = JSON.parse(p.notes[0].contrast);
  assert.equal(p.notes.filter(note => JSON.parse(note.contrast).items.length === 2).length, 10);
  const reversed = {...example, choices: [...example.choices].reverse(),
    items: example.items.map(item => ({...item, correct: 1 - item.correct}))};
  const first = projects.missionCard(p, reversed, ["one"]);
  p.notes[0] = first;
  const second = projects.missionCard(p, example, ["two", "one"]);
  assert.equal(first.id, second.id);
  assert.deepEqual(JSON.parse(second.contrast).origins, ["one", "two"]);
  const broken = JSON.parse(second.contrast);
  broken.items[1].clues[0] = "없는 단서";
  assert.throws(() => projects.missionCard(p, broken), /단서/);
  assert.match(cards.fieldsFor(p.notes[0], p.job).Explanation, /<template data-note-practice>/);
});

test("typing uses authored alternatives or distinct readings from the same deck", () => {
  const rows = [{id: "a", word: "学校", reading: "がっこう"}, {id: "b", word: "電車", reading: "でんしゃ"}];
  cards.Practice.prepare(rows, {model: "lab-word"}, cards.plain);
  assert.equal(cards.Practice.kana("ｶﾞｯｺｳ"), "がっこう");
  assert.equal(new Set(rows[0]._recall.choices).size, 2);
  assert.ok(rows[0]._recall.choices.includes("でんしゃ"));
  const only = [{id: "a", word: "学校", reading: "がっこう"}];
  cards.Practice.prepare(only, {model: "lab-word"}, cards.plain);
  assert.equal(only[0]._recall.choices.length, 0);
  const [verb, ordinary] = ["동사 활용", "문법"].map(category => ({
    id: category, category, prompt: "書く의 て형", optionA: "書いて", optionB: "書って", correct: "A"}));
  cards.Practice.prepare([verb, ordinary], {model: "kr-quiz"}, cards.plain);
  assert.equal(verb._recall.answers[0], "書いて");
  assert.equal(ordinary._recall, undefined);
});

test("version evidence replaces older per-device snapshots and retains the denominator", () => {
  const p = project();
  const snapshot = (device, v, rev, n, total) => ({
    kind: "anki-author-feedback", schema: 1, deck: [p.job.product, p.job.model, p.job.level, false, p.job.name], device,
    rows: [{id: "q1", ord: 0, v, rev, total, pairs: [{a: "まで", b: "までに", n}], typed: {solo: 0}}]
  });
  function importSnapshot(s) {return projects.mergeFeedback(p, projects.readFeedback(JSON.stringify(s), p));}
  const first = snapshot("desk1", "1.0.0-RC1", 5, 4, 5);
  assert.equal(importSnapshot(first), 1);
  assert.equal(importSnapshot(first), 0);
  assert.equal(importSnapshot(snapshot("desk1", "1.0.0-RC1", 3, 2, 3)), 0);
  importSnapshot(snapshot("desk1", "1.0.0-RC2", 3, 2, 3));
  importSnapshot(snapshot("ipad2", "1.0.0-RC2", 1, 1, 1));
  const evidence = projects.evidence(p).notes.get("q1"), key = JSON.stringify(["まで", "までに"]);
  assert.deepEqual([evidence.get("1.0.0-RC1").pairs.get(key), evidence.get("1.0.0-RC1").total], [4, 5]);
  assert.deepEqual([evidence.get("1.0.0-RC2").pairs.get(key), evidence.get("1.0.0-RC2").total], [3, 4]);
  assert.throws(() => projects.readFeedback(JSON.stringify({...first, deck: ["different"]}), p), /다른 덱/);
  assert.throws(() => importSnapshot(snapshot("desk1", "1.0.0-RC2", 4, 4, 3)), /횟수/);
});

test("live authoring uses production defaults without changing cumulative data", () => {
  const p=project();
  const original=row("retained","원문항");
  p.notes=[original];
  const draft={prompt:"완성된 질문",level:"N3",optionA:"하나",optionB:"둘",optionC:"셋",optionD:"넷",correct:"B",explanation:"풀이"};
  const preview=factory.draftCard(p,draft);
  assert.equal(preview.row.answer,"둘");
  assert.equal(preview.row.indexKey,"0002");
  assert.equal(preview.job.cardTotal,2);
  assert.equal(draft.answer,undefined);
  assert.equal(factory.draftCard(p,original).job.cardTotal,1);
  const partial=factory.draftCard({...p,job:{...p.job,model:"lab-kanji"}},{kanji:"学"});
  assert.equal(partial.row.kanji,"学");
  assert.equal(partial.job.cardTotal,6);
});

test("one web study attempt can change its grade without double-counting an answer or a distractor", () => {
  const make = (token, started, outcome, pairs = []) => ({deck: "deck", id: "note", ord: 0, token, started, at: started, outcome, pairs});
  const wrong = make("one", 1, "wrong", [["まで", "までに"]]);
  const aided = make("one", 1, "aided");
  const again = make("two", 2, "correct");
  const solo = make("two", 2, "solo");
  const card = projects.recordStudy(null, null, wrong);
  assert.equal(card.pairs[0].n, 1);
  projects.recordStudy(card, wrong, wrong);
  assert.equal(card.counts.wrong, 1);
  projects.recordStudy(card, wrong, aided);
  assert.equal(card.pairs.length, 0);
  assert.equal(card.counts.wrong, 0);
  assert.equal(card.reason, "aided");
  projects.recordStudy(card, null, again);
  assert.equal(card.due, true);
  projects.recordStudy(card, again, solo);
  assert.equal(card.due, false);
  assert.equal(card.counts.solo, 1);
  projects.recordStudy(card, aided, make("one", 1, "guess"));
  assert.equal(card.due, false);
  assert.equal(card.outcome, "solo");
});

test("versioned study feedback stays scoped and shares a device identity with repeated imports", () => {
  const p = project(), scope = [p.job.product, p.job.model, p.job.level, !!p.job.sample, p.job.name];
  const local = {"anki-ops-feedback-device-v1": JSON.stringify("device-test")};
  Object.defineProperty(local, "getItem", {value(key) { return this[key] ?? null; }});
  function write(deck, id) {
    const value = {id, ord: 0, v: "1.0.0-RC1", total: 3, rev: 3, pairs: [{a:"A", b:"B", n:2}], typed:{}};
    local["anki-ops-attempts-v1:" + encodeURIComponent(JSON.stringify(deck)) + ":" + id] = JSON.stringify(value);
  }
  write([...scope.slice(0,-1), "다른 덱"], "outside");
  assert.equal(projects.localFeedback(p,local), null);
  write(scope, "q1");
  const report = projects.localFeedback(p,local);
  assert.equal(report.rows.length, 1);
  assert.equal(projects.mergeFeedback(p,report), 1);
  assert.equal(projects.mergeFeedback(p,report), 0);
  assert.equal(projects.evidence(p).notes.get("q1").get("1.0.0-RC1").total, 3);
});

test("a saved edition predating learning settings can reopen as an editable project", () => {
  const job = {...project().job, name: "JLPT N5 제작 표본", model: "kanji", level: "N5", version: "0.1.0-RC1", sample: true};
  delete job.learning;
  const p = projects.blank(job);
  const note = {id: "n5-01", level: "N5", kanji: "学", answer: "배울 학", word: "学校", reading: "がっこう"};
  const record = {key: "job-old", createdAt: 1700000000000,
    result: {run: {id: "old", studioVersion: "0.1.0", job, dataset: {notes: 1, cards: 3}}, rows: [note]}};
  projects.addEdition(p, record);
  p.draft = {kanji: "海"};
  const loaded = projects.readProject(p);
  assert.equal(loaded.job.learning.included.records, true);
  assert.ok(loaded.job.learning.appearance);
  assert.equal(loaded.key, p.key);
  assert.equal(loaded.head, record.key);
  assert.equal(loaded.notes[0].id, note.id);
  assert.equal(loaded.draft.kanji, "海");
  assert.equal(loaded.next, "0.1.0-RC2");
  assert.equal(record.result.run.job.learning, undefined);
  assert.equal(p.job.learning, undefined);
  const partial = projects.readProject({...p, job: {...job, learning: {included: {records: false}, opened: {ruby: false}}}});
  assert.equal(partial.job.learning.included.records, false);
  assert.equal(partial.job.learning.included.recovery, false);
  assert.equal(partial.job.learning.opened.ruby, false);
  assert.deepEqual(projects.readProject(partial).job.learning, partial.job.learning);
});

test("release notes compare actual fields, retain per-grade card counts and keep answers on the back", async () => {
  const temp = mkdtempSync(join(tmpdir(),"release-notes-"));
  try {
    const {factory:builder,sampleFor} = loadBuilder(temp);
    const model = "lab-kanji";
    const sample = sampleFor(model);
    const args = {name:"notes.tsv",job:{...sample.job,level:""},input:sample.tsv,createdAt:Date.UTC(2026,11,3)};
    const first = await builder.build(args);
    const afterRows = sample.rows.map((row,i) => i ? row : {...row,level:"N4",answer:"하루 {{Answer}} [개정]"});
    afterRows.push({...sample.rows[1],id:"another-note",kanji:"森",word:"森林",reading:"しんりん"});
    const update = await builder.build({...args,job:{...args.job,mode:"update",version:"1.1.0",expected:afterRows.length},
      input:builder.authorSource(afterRows,model),priorBytes:first.archive,createdAt:args.createdAt + 86400000});
    const report = update.run.releaseNotes;
    assert.deepEqual(report,JSON.parse(update.files["manifest.json"]).releaseNotes);
    assert.equal(await builder.digest(readFileSync(join(__dirname,"../deck-maker/RULE-06-RELEASE-REPORTING.md"))),
      update.run.operatingStandard.releaseReporting.sha256);
    for (const [key,value] of Object.entries({previousCards:6,cards:9,previousNotes:2,notes:3,updatedNotes:1,addedCards:3,unchangedNotes:1}))
      assert.equal(report[key],value,key);
    assert.deepEqual(report.levels,[{level:"N5",before:6,after:6},{level:"N4",before:0,after:3}]);
    const row = update.rows[0], job = update.run.job;
    const cells = row._releaseChanges.find(ch => ch[2] === afterRows[0].answer);
    assert.equal(cells[1],sample.rows[0].answer);
    const source = globalThis.AnkiOpsCard;
    for (const ord of [0,1,2]) {
      const front = source.previewCard(row,job,ord,false,update.bank);
      const back = source.previewCard(row,job,ord,true,update.bank);
      assert.match(front,/<summary>업데이트 노트<\/summary>/);
      assert.doesNotMatch(front.split("<details data-release-notes>")[1].split("</details>")[0],/data-release-current|하루|data-release-source/);
      assert.match(back,/template data-release-source/);
      assert.match(back,/날 일<\/td><td>하루 &#123;&#123;Answer&#125;&#125; &#91;개정]/);
    }
    assert.match(update.files["UPDATE_NOTES.html"],/급수·영역별 수량/);
    assert.match(update.files["UPDATE_NOTES.txt"],/단독 설치 9장/);
    assert.doesNotMatch(first.files["UPDATE_NOTES.html"],/이 노트에서 바뀐/);
    const repeated = await builder.build({...args,job:{...args.job,mode:"update",version:"1.2.0",expected:3},
      input:builder.authorSource(afterRows,model),priorBytes:update.archive,createdAt:args.createdAt + 2*86400000});
    assert.equal(repeated.run.releaseNotes.updatedNotes,0);
    assert.ok(repeated.rows.every(item => !item._releaseChanges));
  } finally { rmSync(temp,{recursive:true,force:true}); }
});

test("all quiz models reject answer-number/text conflicts and normalize explicit index answers", async ()=>{
  for(const model of ["quiz","lab-quiz","kr-quiz"]){
    const job={name:"QA",product:"qa-quiz",version:"1.0.0-RC1",model,level:"N3"};
    const row={id:"qa1",level:"N3",prompt:"Choose the right value.",optionA:"alpha",optionB:"beta",optionC:"gamma",optionD:"delta",correct:"A",answer:"beta",explanation:"Synthetic reason",distractors:"Synthetic explanations",source:"Synthetic QA"};
    const scan=async v=>factory.inspect({job,input:factory.authorSource([v],model),name:"qa.tsv"});
    const bad=await scan(row);
    assert.equal(bad.quality.status,"FAIL");assert.ok(bad.issues.some(i=>i.code==="ANSWER_MISMATCH"&&i.noteId==="qa1"));
    const good=await scan({...row,answer:"1"});assert.equal(good.errors,0);assert.equal(good.rows[0].answer,"alpha");
    const textAnswer=await scan({...row,correct:"",answer:"beta"});assert.equal(textAnswer.errors,0);assert.equal(textAnswer.rows[0].correct,"B");
    const a=await scan({...row,optionA:"beta",optionB:"A word",answer:"A word",correct:"B"});assert.equal(a.errors,0);assert.equal(a.rows[0].correct,"B");
  }
});

test("card QA audits beyond 500 issues, and source/answer-leak warnings never claim semantic PASS", async ()=>{
  const job={name:"QA",product:"qa-recall",version:"1.0.0-RC1",model:"recall"};
  const rows=Array.from({length:650},(_,i)=>({id:"qa"+i,prompt:"Original answer visible "+i,answer:"Original answer",explanation:"synthetic"}));
  rows[0].id="bad id";rows[649].id="bad id";
  const scan=await factory.inspect({job,input:factory.authorSource(rows,"recall"),name:"qa.tsv"});
  assert.equal(scan.quality.inspected,650);assert.ok(scan.issues.length>500);assert.ok(scan.issues.some(i=>i.line===651&&i.type==="error"));assert.equal(scan.quality.semantic,"NOT_TESTED");
  assert.ok(scan.issues.some(i=>i.code==="ANSWER_LEAK_REVIEW"));assert.ok(scan.issues.some(i=>i.code==="SOURCE_MISSING"));
});

test("multi-sheet workbook audits header row 6, maps compact choices, preserves source IDs and blocks external identity updates", async ()=>{
  const temp=mkdtempSync(join(tmpdir(),"deck-master-audit-"));
  try{
    const {factory:b}=loadBuilder(temp);
    const Excel=require(join(temp,"vendor/exceljs.min.js"));
    const book=new Excel.Workbook();
    const admin=book.addWorksheet("IDENTITY_MAP");admin.addRow(["NoteID","AnkiGUID","NoteTypeID"]);admin.addRow(["x","old","42"]);
    const sheet=book.addWorksheet("MCQ_NOTES");sheet.getCell("A2").value="Synthetic fixture title";sheet.getCell("A4").value="Only test data";
    sheet.getRow(6).values=["NoteID","JLPT","PromptJP","Choices","CorrectIndex","CorrectAnswer","CorrectReason","ChoiceReasons","VerificationStatus","SourceRef","AnkiGUID","NoteTypeID"];
    sheet.addRow(["m-1","N3","Choose.", "alpha||beta||gamma||delta",2,"beta","synthetic","a||b||c||d","InternalRuleReviewPending","synthetic source","old-guid",123]);
    const other=book.addWorksheet("VOCAB_MCQ");
    other.addRow(["NoteID","JLPT","PromptJP","Choice1","Choice2","Choice3","Choice4","CorrectIndex","CorrectAnswer","CorrectReason"]);
    other.addRow(["m-2","N3","Another question.","a","b","c","d",1,"a","synthetic"]);
    const input=await book.xlsx.writeBuffer(); const job={name:"QA",product:"qa-master",model:"lab-quiz",version:"1.0.0-RC1",mode:"new"};
    const audit=await b.auditWorkbook(input,"lab-quiz");
    assert.equal(audit.length,3);assert.equal(audit.find(x=>x.sheet==="MCQ_NOTES").headerRow,6);assert.ok(audit.find(x=>x.sheet==="MCQ_NOTES").combinedChoices);assert.equal(audit[0].compatible,false);
    await assert.rejects(b.inspect({job,input,name:"master.xlsx"}),/시트/);
    const select={...job,sheetSelection:"MCQ_NOTES"};
    const scan=await b.inspect({job:select,input,name:"master.xlsx"});assert.equal(scan.errors,0);assert.equal(scan.rows[0].line,7);assert.equal(scan.rows[0].id,"m-1");assert.equal(scan.rows[0].answer,"beta");assert.equal(scan.quality.status,"PARTIAL");
    await assert.rejects(b.inspect({job:{...select,mode:"update"},input,name:"master.xlsx"}),/기존 덱 업데이트 금지/);
    const build=await b.build({job:select,input,name:"master.xlsx",createdAt:Date.UTC(2026,11,24)});
    const run=JSON.parse(build.files["RUN.json"]),manifest=JSON.parse(build.files["manifest.json"]);
    assert.deepEqual(run.operatingStandard.policy,manifest.operatingStandard.policy);
    assert.equal(run.operatingStandard.policy.rendererBaseline,"1.3.0");assert.equal(run.operatingStandard.policy.status,"PARTIAL");
    assert.equal(run.source.sheet,"MCQ_NOTES");assert.equal(run.source.sheetAudit.length,3);
    const output=new Excel.Workbook();await output.xlsx.load(build.files["MASTER.xlsx"]);
    assert.equal(output.getWorksheet("SOURCE_ITEMS").getCell("A2").value,"m-1");
    assert.equal(output.getWorksheet("SOURCE_ITEMS").getCell("B2").value,"MCQ_NOTES");
    assert.equal(output.getWorksheet("SOURCE_ITEMS").getCell("F2").value,"old-guid");
    assert.ok(output.getWorksheet("CARD_QUALITY").rowCount>1);
    assert.ok(output.getWorksheet("MASTER_AUDIT").rowCount===4);
    assert.notEqual(manifest.identities[0].guid,"old-guid");
  }finally{rmSync(temp,{recursive:true,force:true});}
});

test("producer minor rolls into the next major without rewriting product release versions",()=>{
 assert.equal(factory.nextProducerVersion("0.14.0"),"1.1.0");
 assert.equal(factory.nextProducerVersion("1.1.0"),"1.2.0");
 assert.equal(factory.nextProducerVersion("1.9.0"),"2.1.0");
 assert.equal(factory.compareReleases("1.10.0","1.9.0"),1);
});

test("seven subject models produce valid candidate APKGs without changing old field lists", async () => {
 const temp=mkdtempSync(join(tmpdir(),"subject-v12-"));
 try {
  const {factory:b,sampleFor}=loadBuilder(temp);
  for(const model of ["toeic-vocab","toeic-rc","jlpt-vocab","jlpt-grammar","jlpt-choice","electrical-concept","electrical-cbt"]){
   const sample=sampleFor(model);
   const built=await b.build({input:sample.tsv,name:"sample.tsv",job:sample.job,createdAt:Date.UTC(2026,11,24)});
   assert.equal(built.run.dataset.notes,1,model);
   assert.equal(built.run.dataset.cards,1,model);
   assert.equal(built.run.operatingStandard.model.id,model);
   assert.equal(built.result.automated.find(v=>v.id==="STATIC").status,"PASS");
  }
  assert.equal(cards.fieldList("lab-kanji").includes("Audio"),false);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test("local image/audio validation, package roundtrip and update preserve identity; invalid media blocks build",async()=>{
 const temp=mkdtempSync(join(tmpdir(),"media-v12-"));
 try {
  const {factory:b,sampleFor}=loadBuilder(temp);
  // Small original transparent testing PNG. WAV is a silent PCM test fixture, not generated content.
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8//8/AwMDEwMDAwMDAwAkBgMB/DXemwAAAABJRU5ErkJggg==","base64");
  const wav=Buffer.from("524946462600000057415645666d74201000000001000100401f0000803e00000200100064617461020000000000","hex");
  const sample=sampleFor("toeic-vocab");
  const row={...sample.rows[0],image:"fixture.png",audio:"fixture.wav",audioOrigin:"Synthetic silence test fixture"};
  const args={input:b.authorSource([row],sample.job.model),name:"sample.tsv",job:sample.job,createdAt:Date.UTC(2026,11,24),mediaFiles:[{name:"fixture.png",data:png},{name:"fixture.wav",data:wav}]};
  const first=await b.build(args);
  assert.equal(first.result.media.length,2);
  assert.equal(first.result.media[0].sha256,await b.digest(png));
  assert.match(first.files["preview.html"],/data:image\/png;base64,/);
  assert.match(first.files["preview.html"],/data:audio\/wav;base64,/);
  assert.equal(JSON.parse(first.files["manifest.json"]).media.length,2);
  const next=await b.build({...args,mediaFiles:[],job:{...sample.job,mode:"update",version:"1.0.0-RC2"},createdAt:args.createdAt+1000,priorBytes:first.archive});
  const ids=x=>JSON.parse(x.files["manifest.json"]).identities.map(({id,nid,guid,cards})=>({id,nid,guid,cards}));
  assert.deepEqual(ids(first),ids(next));
  assert.equal(next.result.media.length,2);
  const sameNameDifferentBytes=await b.inspect({...args,job:{...sample.job,mode:"update",version:"1.0.0-RC2"},priorBytes:first.archive,mediaFiles:[{name:"fixture.png",data:Buffer.concat([png,Buffer.from([0])])}]});
  assert.ok(sameNameDifferentBytes.errors>0);
  assert.match(sameNameDifferentBytes.issues.find(i=>i.code==="MEDIA").message,/동일 파일명/);
  for(const mediaFiles of [[],[{name:"fixture.png",data:wav},{name:"fixture.wav",data:wav}], [...args.mediaFiles,{name:"orphan.png",data:png}], [...args.mediaFiles,{name:"fixture.png",data:png}]]){
   const inspect=await b.inspect({...args,mediaFiles});assert.ok(inspect.errors>0);
  }
  const unsafe=await b.inspect({...args,input:b.authorSource([{...row,image:"https://example.org/a.png"}],sample.job.model)});assert.ok(unsafe.errors>0);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
