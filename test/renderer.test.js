'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

async function setup() {
  const nodes={}, calls=[];
  for(const [,id] of fs.readFileSync('index.html','utf8').matchAll(/\bid="([^"]+)"/g)){
    nodes[id]={value:'',style:{},classList:{toggle(){}},setAttribute(){},scrollIntoView(){},options:[],replaceChildren(){},append(){},add(){},
      getContext:()=>({scale(){},clearRect(){},fillRect(){}})};
  }
  const voxa={
    load:async()=>({files:{},state:{cfg:{engine:'groq',aiClean:true}}}),
    dirty(){},onProgress(){},save:async()=>{},onKey(){},listen:async()=>{},
    enableGroq:async(key,text)=>{calls.push(['enable',text]);return true},
    disableGroq:async()=>{calls.push(['disable'])},
    command:async()=>{calls.push(['command']);return null},
    polish:async()=>{calls.push(['polish']);return 'test'}
  };
  const context=vm.createContext({
    markdownit:require('markdown-it/browser'),window:{voxa},navigator:{mediaDevices:{enumerateDevices:async()=>[]}},
    document:{querySelector:q=>nodes[q.slice(1)],addEventListener(){},createElement:()=>({append(){}})},
    ResizeObserver:class {observe(){}},Option:class{},devicePixelRatio:1,setInterval(){},console
  });
  const run=script=>vm.runInContext(script,context);
  run(fs.readFileSync('reading.js','utf8'));
  run(fs.readFileSync('editor.js','utf8'));
  await run(fs.readFileSync('renderer.js','utf8'));
  assert.equal(nodes.notice.textContent||'','');
  return {nodes,calls,run};
}
test('startup ignores legacy cloud flags, keeps paste and history persistence off',async()=>{
  const {nodes,calls,run}=await setup();
  assert.equal(nodes.privacy.textContent,'Local Whisper');
  assert.equal(nodes.autoPaste.checked,false);
  assert.equal(nodes.remember.checked,false);
  await run("finish('Hey Voxa, write a confidential note',3,true)");
  assert.equal(calls.length,0);
  assert.match(nodes.live.textContent,/confidential note/);
});
test('Groq audio and text opt-ins are independent and reversible',async()=>{
  const {nodes,calls,run}=await setup();
  nodes.groqKey.value='dummy';
  nodes.aiClean.checked=false;
  await nodes.enable.onclick();
  assert.equal(nodes.groqKey.value,'');
  await run("finish('Hey Voxa, format this',1,true)");
  assert.deepEqual(calls,[['enable',false]]);
  await nodes.disable.onclick();
  nodes.aiClean.checked=true;
  await nodes.enable.onclick();
  await run("finish('Hey Voxa, format this',1,true)");
  assert.equal(calls.at(-1)[0],'command');
  assert.equal(nodes.notice.textContent,'Command cancelled.');
  await nodes.disable.onclick();
  await run("finish('Hey Voxa, back to private notes for this meeting',2,true)");
  assert.equal(calls.at(-1)[0],'disable');
  assert.equal(nodes.privacy.textContent,'Local Whisper');
  assert.equal(nodes.aiClean.checked,false);
});
test('microphone conversion yields mono 16 kHz WAV data in memory',async()=>{
  const {run}=await setup();
  const {bytes,secs}=run('toWav([new Float32Array(48000)],48000)');
  assert.equal(secs,1);
  assert.equal(bytes.length,32044);
  assert.equal(Buffer.from(bytes).readUInt32LE(24),16000);
});
test('Documents appends in order without external paste, commands, or history',async()=>{
  const {nodes,run,calls}=await setup();
  nodes.docText.value='Idea';
  await run(`
    st.cfg.autoPaste=true;
    api.transcribe=async bytes=>bytes;
    const session=documentSession();
    session.enqueue({bytes:'Hey Voxa, first',secs:51});
    session.finish({bytes:'second',secs:3},false)
  `);
  assert.equal(nodes.docText.value,'Idea\n\nHey Voxa, first\n\nsecond');
  assert.equal(run('st.hist.length'),0);
  assert.deepEqual(calls,[]);
  await run("documentSession().finish({bytes:'cancelled',secs:2},true)");
  assert.doesNotMatch(nodes.docText.value,/cancelled/);
});
test('long microphone streams split on pauses and at the hard duration bound',async()=>{
  const {run}=await setup();
  run('const clips=[]; const audio=segmentAudio(16000,w=>clips.push(w.secs))');
  run('audio.add(new Float32Array(40*16000).fill(0.3));audio.add(new Float32Array(8000))');
  assert.equal(run('clips[0]'),40.5);
  run('audio.add(new Float32Array(60*16000).fill(0.4))');
  assert.equal(run('clips[1]'),60);
  assert.equal(run('audio.flush().secs'),0);
});
test('AI drafts are separate and cancelled saves keep unsaved edits',async()=>{
  const {nodes,run}=await setup();
  nodes.docText.value='Keep this transcript.';
  nodes.docKey.value='dummy_key_for_tests_only';
  run("api.transform=async()=> '## Result';api.saveDocument=async()=>null");
  await nodes.docStructure.onclick();
  assert.equal(nodes.docKey.value,'');
  assert.equal(nodes.docOutput.value,'## Result');
  assert.equal(nodes.docText.value,'Keep this transcript.');
  await nodes.docSave.onclick();
  assert.match(nodes.docName.textContent,/Unsaved/);
  run("api.saveDocument=async()=> 'journal.md'");
  await nodes.docSave.onclick();
  assert.equal(nodes.docName.textContent,'journal.md');
});
test('Format notes activates after recording and keeps the original without any API request',async()=>{
  const {nodes,run,calls}=await setup();
  const original='Budget review. We decided to order two desks. Action item: Call Mia. Is Friday available?';
  nodes.docText.value=original;
  run("editor.status(true,false,'rec',true)");
  assert.equal(nodes.docFormat.disabled,true);
  run("editor.status(true,false,'busy',true)");
  assert.equal(nodes.docFormat.disabled,true);
  run("editor.status(true,false,'idle',false)");
  assert.equal(nodes.docFormat.disabled,false);
  nodes.docFormat.onclick();
  assert.equal(nodes.docText.value,original);
  assert.equal(nodes.docResult.hidden,false);
  assert.match(nodes.docOutput.value,/## Decisions\n\n- We decided/);
  assert.match(nodes.docOutput.value,/## Action items\n\n- \[ \] Action item: Call Mia/);
  assert.match(nodes.docOutput.value,/## Open questions\n\n- Is Friday available\?/);
  assert.deepEqual(calls,[]);
  run('window.confirm=()=>false');
  nodes.docOutput.value='My edited result';
  nodes.docFormat.onclick();
  assert.equal(nodes.docOutput.value,'My edited result');
});
test('offline outline handles existing headings, checked tasks and repeated sections',async()=>{
  const {nodes}=await setup();
  nodes.docText.value='## Repairs\n- [x] Roof\n- [ ] Door\n## Next week\nSchedule a visit.';
  nodes.docFormat.onclick();
  assert.equal(nodes.docOutput.value,'# Notes\n\n## Repairs\n\n### Action items\n\n- [x] Roof\n- [ ] Door\n\n## Next week\n\n- Schedule a visit.');
});
test('Groq summary opens in Reading, round trips source edits and saves the Markdown verbatim',async()=>{
  const {nodes,run,calls}=await setup();
  nodes.docText.value='Original dictated words.';
  nodes.docKey.value='dummy';
  run("api.transform=async()=>{ globalThis.sent=(globalThis.sent||0)+1; return '# Agenda\\n\\n**Review** the draft.' }; api.saveDocument=async text=>{globalThis.written=text;return 'Summary.md'}");
  await nodes.docSummary.onclick();
  assert.equal(nodes.docOutput.hidden,true);
  assert.equal(nodes.resultPreview.hidden,false);
  assert.match(nodes.resultPreview.innerHTML,/<h1>Agenda<\/h1>/);
  assert.match(nodes.resultPreview.innerHTML,/<strong>Review<\/strong>/);
  nodes.resultSource.onclick();
  assert.equal(nodes.docOutput.hidden,false);
  assert.equal(nodes.docOutput.value,'# Agenda\n\n**Review** the draft.');
  nodes.docOutput.value+='\n\n- [x] Revise';
  nodes.docOutput.oninput();
  nodes.resultReading.onclick();
  assert.match(nodes.resultPreview.innerHTML,/aria-label="Completed"/);
  await nodes.resultSave.onclick();
  assert.equal(run('written'),nodes.docOutput.value);
  assert.equal(run('sent'),1);
  assert.equal(nodes.docText.value,'Original dictated words.');
  assert.deepEqual(calls,[]);
});
test('independent transcript preview updates on dictation and resets on New',async()=>{
  const {nodes,run}=await setup();
  nodes.docText.value='## Budget';
  nodes.docReading.onclick();
  assert.match(nodes.docPreview.innerHTML,/<h2>Budget/);
  assert.equal(nodes.docHeading.hidden,true);
  run("editor.append('More **notes**')");
  assert.match(nodes.docPreview.innerHTML,/<strong>notes/);
  nodes.docFormat.onclick();
  nodes.resultSource.onclick();
  assert.equal(nodes.docText.hidden,true);
  assert.equal(nodes.docOutput.hidden,false);
  run('window.confirm=()=>true');
  nodes.docNew.onclick();
  assert.equal(nodes.docText.hidden,false);
  assert.equal(nodes.docHeading.hidden,false);
  assert.equal(nodes.docResult.hidden,true);
  assert.equal(nodes.docPreview.hidden,true);
});
test('Markdown renders code, tasks, tables and quotes with no active resources or raw HTML',async()=>{
  const {run}=await setup();
  const render=run('renderMarkdown');
  const html=render('> Quote\n\n- [ ] Send\n- [x] Done\n\n|A|B|\n|---|---|\n|1|2|\n\n    <b>code</b>\n\n<script>alert(1)</script>\n\n[site](https://example.com) ![alt](https://example.com/image) <img src=x> [bad](javascript:alert(1))');
  for(const token of ['<blockquote>','aria-label="To do"','aria-label="Completed"','<table>','<pre><code>','&lt;script&gt;','md-link','md-image']) assert.ok(html.includes(token),token);
  assert.doesNotMatch(html,/<(?:script|img|a|iframe|object)\b|<[^>]*\s(?:src|href)=/i);
  assert.match(render('    - [x] plain code'),/\[x\] plain code/);
});
test('the checked-in page references the same browser bundle as the Windows packager',()=>{
  const file=require.resolve('markdown-it/browser');
  const relative=require('node:path').relative(process.cwd(),file).replaceAll('\\','/');
  assert.ok(fs.readFileSync('index.html','utf8').includes('src="'+relative+'"'));
});
