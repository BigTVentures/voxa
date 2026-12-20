'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createEngine, preferences, whisper } = require('../privacy');
const wav = Buffer.alloc(120);
wav.write('RIFF');
const files = { exe:'C:\\Whisper Tools\\whisper-cli.exe',model:'C:\\Models\\small & good.bin' };
const key = 'dummy_key_for_tests_only';
function fakeCloud() {
  const calls=[];
  const request = async (url, options) => {
    calls.push({url,options});
    return {ok:true,text:async()=>' hello ',json:async()=>({choices:[{message:{content:'done'}}]})};
  };
  return {calls,request};
}
test('new sessions default to offline processing and never fall back', async () => {
  const {calls,request}=fakeCloud();
  const engine=createEngine({request,local:async()=>{throw Error('missing model')}});
  assert.equal(engine.cloud(),false);
  await assert.rejects(engine.transcribe(files,wav,'en','local'),/missing model/);
  await assert.rejects(engine.transcribe(files,wav,'en','groq'));
  await assert.rejects(engine.chat('private'));
  assert.equal(calls.length,0);
});
test('local audio uses stdin, literal arguments, and no shell', async () => {
  const result=await whisper(files,wav,'auto',(exe,args,opts,cb)=>{
    assert.equal(exe,files.exe);
    assert.deepEqual(args,['-m',files.model,'-l','auto','-f','-','-of','voxa-console','-nt','-np']);
    assert.equal(opts.shell,false);
    return {stdin:{on(){},end(data){assert.equal(data,wav);cb(null,'hello\n')}}};
  });
  assert.equal(result,'hello');
  for (const exe of ['cmd.exe','C:\\Temp\\random.exe','\\\\host\\share\\whisper-cli.exe'])
    assert.throws(()=>whisper({...files,exe},wav,'en'));
});
test('audio consent excludes text, dictionary prompts and redirects',async()=>{
  const {calls,request}=fakeCloud();
  const engine=createEngine({request});
  engine.enable(key,false);
  assert.equal(await engine.transcribe(files,wav,'en','groq'),'hello');
  await assert.rejects(engine.chat('private'));
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://api.groq.com/openai/v1/audio/transcriptions');
  const {body,redirect}=calls[0].options;
  assert.equal(redirect,'error');
  assert.deepEqual([...body.keys()],['model','response_format','language','file']);
  assert.deepEqual(Buffer.from(await body.get('file').arrayBuffer()),wav);
});
test('revocation aborts requests and blocks new ones',async()=>{
  const {calls,request}=fakeCloud();
  const engine=createEngine({request});
  engine.enable(key,true);
  assert.equal(await engine.chat('explicit'),'done');
  assert.equal(calls[0].url,'https://api.groq.com/openai/v1/chat/completions');
  const pending=engine.chat('in flight');
  engine.disable();
  assert.equal(calls[1].options.signal.aborted,true);
  await assert.rejects(pending);
  await assert.rejects(engine.chat('private'));
  await assert.rejects(engine.transcribe(files,wav,'en','groq'));
  assert.equal(calls.length,2);
});
test('errors exclude credentials, request bodies and server output',async()=>{
  const engine=createEngine({request:async()=>{throw Error(key)}});
  engine.enable(key,true);
  await assert.rejects(engine.chat('private'),e=>!e.message.includes(key)&&!e.message.includes('private'));
});
test('settings discard legacy secrets, commands, session consent and history by default',()=>{
  const cfg={engine:'groq',groqKey:key,aiClean:true,localCmd:'legacy',lang:'en'};
  const hist=[{raw:'personal'}];
  const saved=preferences({cfg,hist});
  assert.deepEqual(saved.cfg,{lang:'en'});
  assert.deepEqual(saved.hist,[]);
  assert.equal(preferences({cfg:{remember:true},hist:Array(550).fill(hist[0])}).hist.length,500);
});
test('runtime manifest contains only local code and no legacy desktop bridge',()=>{
  const manifest=require('../package.json');
  for(const file of manifest.windowsFiles){
    if(!/\.(js|html)$/.test(file))continue;
    const src=fs.readFileSync(file,'utf8');
    assert.doesNotMatch(src,/powershell|ExecutionPolicy|localStorage|\.wav['"]\s*;|window\.claude|fonts\.googleapis|childProcess\.exec/i);
  }
  const page=fs.readFileSync('index.html','utf8');
  assert.match(page,/default-src 'none'; script-src 'self'/);
  const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  const renderer=fs.readFileSync('renderer.js','utf8');
  for(const [,id] of renderer.matchAll(/\$\('#(\w+)'\)/g))assert.ok(ids.includes(id),id);
});
