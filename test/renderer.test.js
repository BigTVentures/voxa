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
    window:{voxa},navigator:{mediaDevices:{enumerateDevices:async()=>[]}},
    document:{querySelector:q=>nodes[q.slice(1)],addEventListener(){},createElement:()=>({append(){}})},
    ResizeObserver:class {observe(){}},Option:class{},devicePixelRatio:1,setInterval(){},console
  });
  const run=script=>vm.runInContext(script,context);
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
