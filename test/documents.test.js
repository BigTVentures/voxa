'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {splitText,transform} = require('../documents');
const key = 'dummy_key_for_tests_only';
const text = 'One topic. Then another. 📜\n\n'.repeat(4200);
function setup(approved=true) {
  const calls=[], progress=[], controller=new AbortController();
  const options={
    confirm:async()=>approved, progress:item=>progress.push(item),signal:controller.signal,
    request:async (url,opts)=>{
      const body=JSON.parse(opts.body);
      calls.push({url,body});
      return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'## Part '+calls.length}}]})};
    }
  };
  return {options,calls,progress,controller};
}
test('large Unicode documents split without losing text or cutting emoji',()=>{
  for(const input of [text,'🎙'.repeat(50001),'x'.repeat(123456)]){
    const parts=splitText(input,9999);
    assert.equal(parts.join(''),input);
    assert.ok(parts.every(p=>p.length<=9999 && p.isWellFormed()));
  }
});
test('document requests require approval, correct mode, length and key',async()=>{
  const {calls,options}=setup(false);
  const input={text,mode:'summary',key};
  assert.equal(await transform(input,options),null);
  for(const change of [{key:''},{text:' '},{mode:'unknown'},{text:'x'.repeat(500001)}])
    await assert.rejects(transform({...input,...change},options));
  assert.equal(calls.length,0);
});
test('Markdown receives every part only as data and preserves output order',async()=>{
  const {calls,options}=setup();
  const output=await transform({text,mode:'markdown',key},options);
  assert.equal(calls.map(c=>c.body.messages[1].content).join(''),text);
  assert.ok(calls.every(c=>c.url.endsWith('/chat/completions') && c.body.messages[0].role==='system'));
  assert.equal(output,calls.map((_,i)=>'## Part '+(i+1)).join('\n\n'));
});
test('long summaries include a consolidation pass',async()=>{
  const {calls,options}=setup();
  const result=await transform({text,mode:'summary',key},options);
  assert.equal(calls.length,splitText(text).length+1);
  assert.ok(calls.at(-1).body.messages[1].content.includes('## Part 1'));
  assert.equal(result,'## Part '+calls.length);
});
test('cancellation and incomplete model output never return a partial result',async()=>{
  const {calls,options,controller}=setup();
  const request=options.request;
  options.request=async(...args)=>{const res=await request(...args);controller.abort();return res};
  await assert.rejects(transform({text,mode:'markdown',key},options));
  assert.equal(calls.length,1);
  const error=setup();
  error.options.request=async()=>({ok:true,json:async()=>({choices:[{finish_reason:'length',message:{content:'cut off'}}]})});
  await assert.rejects(transform({text,mode:'summary',key},error.options));
});
