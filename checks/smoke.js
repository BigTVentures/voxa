'use strict';
// Run with Electron in a disposable profile, using synthetic audio and no API account.
const { app, dialog, BrowserWindow, safeStorage } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const root=path.resolve(__dirname,'../dist');
fs.mkdirSync(root,{recursive:true});
const profile=fs.mkdtempSync(path.join(root,'test-'));
app.setPath('userData',profile);
app.setPath('sessionData',profile);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
const fixture = process.env.GITHUB_ACTIONS === 'true' && process.env.VOXA_TEST_DIR;
if (fixture) app.commandLine.appendSwitch('use-file-for-fake-audio-capture',path.join(fixture,'jfk.wav'));
app.commandLine.appendSwitch('disable-background-networking');
app.disableHardwareAcceleration();
let requests=0, allow=false;
global.fetch=async()=>{requests++;throw Error('Unexpected request')};
dialog.showMessageBox=async()=>({response:allow?1:0});
dialog.showOpenDialog=async()=>({filePaths:[]});
dialog.showErrorBox=(_,msg)=>{ console.error(msg);app.exit(1) };
const stop=setTimeout(()=>{console.error('Timeout');app.exit(1)},120000);
app.on('browser-window-created',(_,window)=>{
  window.hide();
  const wc=window.webContents;
  wc.on('preload-error',(_,file,error)=>console.error(file,error));
  wc.on('console-message',(_,info)=>{if(info.level==='error')console.error(info.message)});
  wc.once('did-finish-load',async()=>{
    if(!wc.getURL().endsWith('/index.html'))return;
    try{
      const run=script=>wc.executeJavaScript(script,true);
      await wait(400);
      assert.equal(await run('document.getElementById("notice").textContent'),'');
      assert.equal(await run('document.getElementById("privacy").textContent'),'Local Whisper');
      assert.equal(await run('typeof window.require + typeof window.claude'),'undefinedundefined');
      assert.equal(await run('typeof window.voxa.exec'),'undefined');
      assert.equal(await run('window.voxa.enableGroq("test_only_dummy_key_12345",true)'),false);
      await assert.rejects(run('window.voxa.polish("test")'));
      await assert.rejects(run('window.voxa.command("test")'));
      // Cloud consent uses only dummy credentials and simulated responses.
      allow=true;
      assert.equal(await run('window.voxa.enableGroq("test_only_dummy_key_12345",false)'),true);
      await assert.rejects(run('window.voxa.polish("test")'));
      await run('window.voxa.disableGroq()');
      const length=await run('(async()=>{const end=await microphone();await new Promise(r=>setTimeout(r,900));return end(false).bytes.length})()');
      assert.ok(length>1000,'empty synthetic recording');
      await run('window.voxa.save({cfg:{lang:"en",groqKey:"dummy-secret",engine:"groq"},hist:[{raw:"sensitive"}],dict:[{from:"testmarker",to:"hello"}]})');
      const stored=fs.readFileSync(path.join(profile,'preferences.enc'));
      assert.equal(stored.includes('testmarker'),false);
      const {result}=await safeStorage.decryptStringAsync(stored);
      assert.ok(result.includes('testmarker'));
      assert.doesNotMatch(result,/sensitive|dummy-secret|groq/);
      assert.equal(await run('(async()=> (await window.voxa.load()).state.cfg.lang)()'),'en');
      if (fixture) {
        const folder=fixture;
        const selected=[process.env.VOXA_TEST_CLI,path.join(folder,'tiny.en.bin')];
        dialog.showOpenDialog=async()=>({filePaths:[selected.shift()]});
        await run('document.getElementById("choose").onclick()');
        for(let i=0;i<50 && !await run('listening');i++) await wait(100);
        assert.equal(await run('listening'),true,'Windows talk key listener failed to start');
        await run('window.voxa.listen([])');
        console.log('PASS Windows keyboard helper started and stopped');
        const audio=fs.readFileSync(path.join(folder,'jfk.wav')).toString('base64');
        const text=await run('window.voxa.transcribe(Uint8Array.from(atob("'+audio+'"),c=>c.charCodeAt(0)),"en","local")');
        assert.match(text,/your country/i);
        assert.equal(fs.readdirSync(process.cwd()).some(n=>/^(?:voxa-console|-)\./.test(n)),false);
        console.log('PASS real whisper.cpp transcription of public JFK sample');
        // Exercise the full button -> Chromium microphone -> PCM -> CLI -> UI path.
        await run('document.getElementById("talk").click()');
        assert.equal(await run('phase'),'rec');
        await wait(12500);
        await run('document.getElementById("talk").click()');
        for(let i=0;i<300 && await run('phase')!=='idle';i++) await wait(200);
        assert.equal(await run('phase'),'idle');
        assert.equal(await run('document.getElementById("notice").textContent'),'');
        assert.match(await run('document.getElementById("live").textContent'),/your country/i);
        assert.equal(await run('st.hist.length'),1);
        await run('document.getElementById("talk").click()');
        await wait(600);
        await run('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))');
        for(let i=0;i<30 && await run('phase')!=='idle';i++) await wait(100);
        assert.equal(await run('phase'),'idle');
        assert.equal(await run('st.hist.length'),1,'cancelled recording was saved');
        await run('save()');
        const data=await safeStorage.decryptStringAsync(fs.readFileSync(path.join(profile,'preferences.enc')));
        assert.deepEqual(JSON.parse(data.result).hist,[]);
        console.log('PASS microphone button to local transcript, Escape cancellation and private history');
      }
      assert.equal(requests,0);
      assert.equal(BrowserWindow.getAllWindows().length,2);
      console.log('PASS Electron startup, isolation, consent, synthetic microphone, encrypted round trip and zero API requests');
      clearTimeout(stop); app.exit(0);
    }catch(e){console.error(e);app.exit(1)}
  });
});
require('../main');
