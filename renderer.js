'use strict';
const api = window.voxa;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MODES=[
 {id:'clean',n:'Clean',d:'Removes ums and repeats, fixes punctuation. Keeps your words.',p:'Clean up this dictated text: remove filler words (um, uh, like, you know), false starts and repetitions, fix punctuation, capitalization and obvious mis-hearings. Keep the speaker\'s wording, tone and meaning. If the speaker corrects themselves ("no wait, I mean…"), keep only the correction.'},
 {id:'email',n:'Email',d:'Polished, friendly and professional, with paragraphs.',p:'Turn this dictated text into a polished, friendly, professional email body. Use short paragraphs. Keep every fact and request. Do not invent a subject, names or a signature that were not said.'},
 {id:'chat',n:'Chat',d:'Short and casual for Slack, Discord or texts.',p:'Turn this dictated text into a short, casual chat message for Slack or a text. Lowercase is fine, no greeting or sign-off, keep it brief and natural.'},
 {id:'prompt',n:'AI prompt',d:'Clear, structured instructions for Claude Code, Cursor or ChatGPT.',p:'Turn this dictated text into a clear, well-structured prompt for an AI coding assistant. Keep every requirement, file name and technical term exactly. Use short paragraphs or a numbered list of steps where it helps. Do not add requirements that were not said.'},
 {id:'notes',n:'Notes',d:'Bullet points you can scan later.',p:'Turn this dictated text into concise bullet-point notes using "- " bullets. Keep every fact, number, name and action item.'},
 {id:'custom',n:'Custom',d:'Your own instructions, below.',p:''},
 {id:'raw',n:'Raw',d:'Exactly what the engine heard. No AI.',p:''}];
const st = {
  cfg:{engine:'local', holdKeys:['ControlLeft','AltLeft'], mic:'', mode:'clean', autoPaste:false,
    aiClean:false, remember:false, custom:'', wake:'Voxa', lang:'en', hands:false},
  hist:[], dict:[], snips:[], use:[]
};
let files={}, phase='idle', ready=false, listening=false, switching=false;
function notice(message='') {
  $('#notice').hidden=!message;
  $('#notice').textContent=message;
}
function save() {
  return api.save(st).catch(()=>notice('Could not save encrypted preferences. Your changes are in memory only.'));
}
function toast(m){notice(m)}
/* ---------- UI ---------- */
$('#nav').onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#nav button').forEach(x=>x.setAttribute('aria-current',x===b));$$('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+b.dataset.v));if(b.dataset.v==='history')renderHist()};
function words(s){return (s.trim().match(/\S+/g)||[]).length}
function weekStart(){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.getTime()}
const LIM={h:7200,d:28800};
function fmtDur(ms){const m=Math.ceil(ms/60000);return m>=60?Math.floor(m/60)+'h '+(m%60)+'m':m+'m'}
function renderUsage(){const now=Date.now();st.use=(st.use||[]).filter(u=>u.t>now-864e5);
 for(const [k,w,id] of [['h',36e5,'uh'],['d',864e5,'ud'],['h',36e5,'sh'],['d',864e5,'sd']]){const a=st.use.filter(u=>u.t>now-w);const used=a.reduce((x,u)=>x+u.secs,0);const pct=Math.min(100,used/LIM[k]*100);
  const bar=$('#'+id+'Bar');bar.style.width=pct+'%';bar.classList.toggle('hi',pct>=80);
  const fmt=x=>x>=60?(x/60).toFixed(1)+' min':Math.round(x)+' s';
  $('#'+id+'Txt').textContent=fmt(used)+' / '+fmt(LIM[k])+(a.length?' · frees up in '+fmtDur(a[0].t+w-now):'')}}
setInterval(()=>{try{renderUsage()}catch{}},30000);
function renderStats(){renderUsage();
 {const d0=new Date();d0.setHours(0,0,0,0);const td=st.hist.filter(h=>h.t>=d0.getTime()),wk=st.hist.filter(h=>h.t>=weekStart());const mins=a=>{const m=a.reduce((x,h)=>x+h.secs,0)/60;return m<10?m.toFixed(1):Math.round(m)};
  const u=$('#ustats');if(u)u.innerHTML=[[td.length,'dictations today'],[td.reduce((x,h)=>x+h.words,0),'words today'],[mins(td)+' min','talked today'],[wk.reduce((x,h)=>x+h.words,0),'words this week'],[st.hist.reduce((x,h)=>x+h.words,0),'words all time']].map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join('')}const ws=weekStart(),wk=st.hist.filter(h=>h.t>=ws);const w=wk.reduce((a,h)=>a+h.words,0);
 const tw=st.hist.reduce((a,h)=>a+h.rw,0),ts=st.hist.reduce((a,h)=>a+h.secs,0);
 $('#sWords').textContent=w.toLocaleString();$('#sWpm').textContent=ts>3?Math.round(tw/(ts/60)):0;
 const saved=Math.max(0,st.hist.reduce((a,h)=>a+h.words/40-h.secs/60,0));$('#sSaved').textContent=saved>=60?(saved/60).toFixed(1)+'h':Math.round(saved)+'m';
 $('#sCount').textContent=st.hist.length}
function when(t){const d=new Date(t);return d.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' · '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}
function entryHTML(h){const m=MODES.find(x=>x.id===h.mode);return `<div class="entry"><p>${esc(h.out)}</p><div class="acts"><button data-copy="${esc(h.t)}">Copy</button><button data-del="${esc(h.t)}" aria-label="Delete">✕</button></div><div class="meta">${esc(when(h.t))} · ${esc(m?m.n:h.mode)} · ${esc(h.words)} words · ${h.secs.toFixed(1)}s</div></div>`}
function renderRecent(){const r=st.hist.slice(0,4);$('#recent').innerHTML=r.length?r.map(entryHTML).join(''):'<div class="empty">Nothing yet. Your first dictation shows up here.</div>';renderStats()}
function renderHist(){const q=$('#q').value.toLowerCase();const r=st.hist.filter(h=>!q||h.out.toLowerCase().includes(q)||h.raw.toLowerCase().includes(q));$('#hist').innerHTML=r.length?r.map(entryHTML).join(''):'<div class="empty">'+(q?'No matches.':'No history yet.')+'</div>'}
$('#q').oninput=renderHist;
document.addEventListener('click',async e=>{const c=e.target.closest('[data-copy]'),d=e.target.closest('[data-del]');
 if(c){const h=st.hist.find(x=>x.t==c.dataset.copy);try{await navigator.clipboard.writeText(h.out);c.textContent='Copied'}catch{c.textContent='Select & copy'}setTimeout(()=>c.textContent='Copy',1400)}
 if(d){st.hist=st.hist.filter(x=>x.t!=d.dataset.del);save();renderRecent();renderHist()}});
function renderChips(){$('#chips').innerHTML=MODES.map(m=>`<button ${styleLock(m)} class="chip" data-mode="${m.id}" aria-pressed="${st.cfg.mode===m.id}">${m.n}</button>`).join('');
 $('#modes').innerHTML=MODES.map(m=>`<button ${styleLock(m)} class="mode" data-mode="${m.id}" aria-pressed="${st.cfg.mode===m.id}"><b>${m.n}</b><span>${m.d}</span></button>`).join('')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(!b||b.disabled)return;st.cfg.mode=b.dataset.mode;save();renderChips()});
function renderRows(){
 $('#dictRows').innerHTML=st.dict.map((d,i)=>`<div class="row"><input value="${esc(d.from)}" data-d="${i}" data-k="from"><input value="${esc(d.to)}" data-d="${i}" data-k="to"><button data-dx="${i}">Remove</button></div>`).join('')||'<div class="empty">No words yet.</div>';
 $('#snipRows').innerHTML=st.snips.map((d,i)=>`<div class="row"><input value="${esc(d.trigger)}" data-s="${i}" data-k="trigger"><input value="${esc(d.text)}" data-s="${i}" data-k="text"><button data-sx="${i}">Remove</button></div>`).join('')||'<div class="empty">No snippets yet.</div>'}
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.d){st.dict[t.dataset.d][t.dataset.k]=t.value;save()}if(t.dataset.s){st.snips[t.dataset.s][t.dataset.k]=t.value;save()}});
document.addEventListener('click',e=>{const a=e.target.closest('[data-dx]'),b=e.target.closest('[data-sx]');if(a){st.dict.splice(+a.dataset.dx,1);save();renderRows()}if(b){st.snips.splice(+b.dataset.sx,1);save();renderRows()}});
$('#dictAdd').onsubmit=e=>{e.preventDefault();st.dict.unshift({from:$('#dFrom').value.trim(),to:$('#dTo').value.trim()});$('#dFrom').value=$('#dTo').value='';save();renderRows()};
$('#snipAdd').onsubmit=e=>{e.preventDefault();st.snips.unshift({trigger:$('#sTrig').value.trim(),text:$('#sText').value});$('#sTrig').value=$('#sText').value='';save();renderRows()};
function styleLock(m) {
  return !st.cfg.aiClean && !['raw','clean'].includes(m.id) ? 'disabled title="Requires Groq text processing"' : '';
}
function status(){
  const c=st.cfg, cloud=c.engine==='groq';
  ready=cloud||!!(files.exe&&files.model);
  $('#engDot').classList.toggle('on',ready);
  editor.status(ready,cloud,phase,!!docSession);
  const label=cloud ? (c.aiClean?'Groq · audio and text':'Groq · audio only') : 'Local Whisper';
  $('#engLbl').textContent=$('#privacy').textContent=label;
  $('#paths').textContent=files.exe ? files.exe+' · '+files.model : 'Choose whisper-cli.exe and a .bin model from a trusted local installation.';
  $('#keyLbl').textContent=listening?'Hold '+c.holdKeys.map(keyName).join(' + '):'Hotkey inactive';
  $('#disable').hidden=!cloud;
  $('#cloudOptions').hidden=cloud;
  $('#choose').disabled=cloud||switching||phase!=='idle';
  for(const id of ['usage','usageSet','usageTitle']) $('#'+id).hidden=!cloud;
  const banner=$('#banner');
  banner.replaceChildren();
  if(!ready||cloud){
    const box=document.createElement('div'), p=document.createElement('p'), b=document.createElement('button');
    box.className='banner';
    p.textContent=cloud?label+' enabled until you switch back or quit.':'Set up Local Whisper to start offline dictation.';
    b.textContent='Settings';
    b.onclick=()=>$('[data-v=settings]').click();
    box.append(p,b);banner.append(box);
  }
  if(!c.aiClean && c.mode!=='raw') c.mode='clean';
  renderChips();
}
async function switchEngine(change) {
  if(phase!=='idle'||switching)return;
  switching=true;
  notice();
  try { await change(); }
  catch(e){notice(e.message)}
  finally {switching=false;status();startWatcher()}
}
$('#choose').onclick=()=>switchEngine(async()=>{
  files=await api.chooseWhisper();
  await save();
});
$('#enable').onclick=()=>switchEngine(async()=>{
  const key=$('#groqKey').value.trim(), text=$('#aiClean').checked;
  $('#groqKey').value='';
  if(await api.enableGroq(key,text)){
    st.cfg.engine='groq';st.cfg.aiClean=text;
    $('#cloudOptions').open=false;
  }
});
$('#disable').onclick=()=>switchEngine(async()=>{
  await api.disableGroq();
  st.cfg.engine='local';st.cfg.aiClean=false;$('#aiClean').checked=false;
});
async function renderMics(){
  const sel=$('#micSel');
  sel.replaceChildren(new Option('System default',''));
  try {
    const devices=await navigator.mediaDevices.enumerateDevices();
    for(const d of devices.filter(d=>d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default'))
      sel.add(new Option(d.label||'Microphone '+sel.length,d.deviceId));
    if(st.cfg.mic&&![...sel.options].some(o=>o.value===st.cfg.mic))
      sel.add(new Option('Selected mic unavailable',st.cfg.mic));
    sel.value=st.cfg.mic;
  } catch { notice('Microphone list unavailable. Check Windows microphone access.'); }
}
function bindSettings(){
  const c=st.cfg;
  for(const [id,k] of [['lang','lang'],['wake','wake'],['customTxt','custom']]){
    $('#'+id).value=c[k];
    $('#'+id).onchange=e=>{c[k]=e.target.value.trim();$('#wakeEx').textContent=c.wake;save()};
  }
  $('#wakeEx').textContent=c.wake;
  for(const k of ['autoPaste','hands','remember']){
    $('#'+k).checked=c[k];
    $('#'+k).onchange=e=>{c[k]=e.target.checked;save()};
  }
  $('#clear').onclick=()=>{st.hist=[];$('#live').textContent='';renderRecent();renderHist();save()};
  $('#micSel').onchange=e=>{c.mic=e.target.value;save()};
  $('#micRef').onclick=renderMics;
  renderMics();
}
/* ---------- waveform ---------- */
const cv=$('#wave');let an=null,raf=0;
function draw(){const W=cv.clientWidth,H=cv.clientHeight,dpr=devicePixelRatio||1;cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);g.clearRect(0,0,W,H);
 const n=Math.max(16,Math.floor(W/7));let data=null;if(an){data=new Uint8Array(an.fftSize);an.getByteTimeDomainData(data)}
 for(let i=0;i<n;i++){let v=.04;if(data){let s=0;const a=Math.floor(i*data.length/n),z=Math.floor((i+1)*data.length/n);for(let j=a;j<z;j++)s=Math.max(s,Math.abs(data[j]-128)/128);v=Math.max(.04,Math.min(1,s*2.4))}
  else if(phase==='rec'){v=.12+.35*Math.abs(Math.sin(Date.now()/180+i*.6))}else if(phase==='busy'){v=.08+.1*Math.abs(Math.sin(Date.now()/300-i*.3))}
  const h=v*H;g.fillStyle=phase==='rec'?'#ff2e93':phase==='busy'?'#ff8cc6':'#5a3d4d';g.fillRect(i*7,(H-h)/2,4,h)}
 if(phase!=='idle')raf=requestAnimationFrame(draw)}
new ResizeObserver(()=>{if(phase==='idle')draw()}).observe(cv);
const VK={ControlLeft:0xA2,ControlRight:0xA3,AltLeft:0xA4,AltRight:0xA5,ShiftLeft:0xA0,ShiftRight:0xA1,MetaLeft:0x5B,MetaRight:0x5C,Space:0x20,CapsLock:0x14,Tab:9,Enter:13,NumpadEnter:13,Backspace:8,Delete:0x2E,Insert:0x2D,Home:0x24,End:0x23,PageUp:0x21,PageDown:0x22,ArrowLeft:0x25,ArrowUp:0x26,ArrowRight:0x27,ArrowDown:0x28,ScrollLock:0x91,Pause:0x13,NumLock:0x90,ContextMenu:0x5D,Semicolon:0xBA,Equal:0xBB,Comma:0xBC,Minus:0xBD,Period:0xBE,Slash:0xBF,Backquote:0xC0,BracketLeft:0xDB,Backslash:0xDC,BracketRight:0xDD,Quote:0xDE,NumpadMultiply:0x6A,NumpadAdd:0x6B,NumpadSubtract:0x6D,NumpadDecimal:0x6E,NumpadDivide:0x6F};
function vkOf(c){if(VK[c])return VK[c];let m;if(m=/^F(\d+)$/.exec(c))return 0x6F+ +m[1];if(m=/^Key([A-Z])$/.exec(c))return m[1].charCodeAt(0);if(m=/^Digit(\d)$/.exec(c))return 0x30+ +m[1];if(m=/^Numpad(\d)$/.exec(c))return 0x60+ +m[1];return 0}
const KN={BracketLeft:'[',BracketRight:']',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`'};
function keyName(c){const m=/^(Control|Alt|Shift|Meta)(Left|Right)$/.exec(c);if(m)return m[2]+' '+(m[1]==='Meta'?'Win':m[1]==='Control'?'Ctrl':m[1]);return KN[c]||c.replace(/^(Key|Digit)/,'')}
function showKey(){const b=$('#keyCap');if(b)b.textContent=st.cfg.holdKeys.map(keyName).join(' + ')}
const isModCode=c=>/^(Control|Alt|Shift|Meta)(Left|Right)$/.test(c);
$('#keyCap').onclick=()=>{
 if(phase!=='idle'||switching)return;
 switching=true;api.listen([]);listening=false;
 const b=$('#keyCap'),down=new Set();b.textContent='Press your key now…';b.focus();let done=false;
 const end=ok=>{if(done)return;done=true;removeEventListener('keydown',onD,true);removeEventListener('keyup',onU,true);
  if(ok){const ks=[...down].filter(vkOf).slice(0,3);if(ks.length){st.cfg.holdKeys=ks;save();notice()}else toast("That key can't be used. Try another.")}
  switching=false;startWatcher();showKey();status()};
 const onD=e=>{e.preventDefault();e.stopPropagation();if(e.repeat)return;if(e.code==='Escape'){down.clear();return end(false)}
  down.add(e.code);b.textContent=[...down].map(keyName).join(' + ');if(!isModCode(e.code))setTimeout(()=>end(true),120)};
 const onU=e=>{e.preventDefault();e.stopPropagation();if(down.size&&[...down].every(isModCode))end(true)};
 addEventListener('keydown',onD,true);addEventListener('keyup',onU,true)};

function startWatcher(){
  listening=false;
  api.listen(ready?st.cfg.holdKeys.map(vkOf).filter(Boolean):[]).catch(()=>notice('Unable to register talk key.'));
}
function toWav(chunks,rate){const len=chunks.reduce((a,c)=>a+c.length,0),all=new Float32Array(len);let o=0;for(const c of chunks){all.set(c,o);o+=c.length}
 const ratio=rate/16000,n=Math.floor(len/ratio),pcm=new Int16Array(n);
 for(let i=0;i<n;i++){const a=Math.floor(i*ratio),z=Math.min(len,Math.floor((i+1)*ratio));let s=0;for(let j=a;j<z;j++)s+=all[j];s/=Math.max(1,z-a);pcm[i]=Math.max(-1,Math.min(1,s))*0x7fff}
 const b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
 new Uint8Array(b,44).set(new Uint8Array(pcm.buffer));return {bytes:new Uint8Array(b),secs:n/16000}}
/* ---------- processing ---------- */
const FILL=/\b(um+|uh+|erm|uhm|you know|i mean|sort of|kind of)\b[,.]?\s*/gi;
function applyDict(s){for(const d of st.dict){if(!d.from)continue;s=s.replace(new RegExp('\\b'+d.from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','gi'),d.to)}return s}
function applySnips(s){for(const n of st.snips){if(!n.trigger)continue;const re=new RegExp('\\b'+n.trigger.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b[.!]?','gi');s=s.replace(re,n.text)}return s}
function basic(s){s=s.replace(FILL,'').replace(/\s+([,.!?])/g,'$1').replace(/\s{2,}/g,' ').trim();if(!s)return s;s=s[0].toUpperCase()+s.slice(1);if(!/[.!?]$/.test(s))s+='.';return s}
const SMART='Also: if the speaker corrects themselves ("actually", "I mean", "no wait", "scratch that"), keep only the corrected version. If they list things with number or sequence words ("one … two …", "first … second …"), format them as a numbered list with one item per line. Keep the tokens [[NL]] and [[NP]] exactly as written.';
const NEEDAI=/\b(actually|i mean|no wait|scratch that|rather)\b|\b(one|first)\b.*\b(two|second)\b/i;
function voiceCmds(s){
 s=s.replace(/[\s,.]*\bnew\s+paragraph\b[\s,.]*/gi,' [[NP]] ').replace(/[\s,.]*\b(new\s+line|next\s+line)\b[\s,.]*/gi,' [[NL]] ');
 return s.trim();
}
function fixTokens(s){return s.replace(/\s*\[\[NP\]\]\s*/g,'\n\n').replace(/\s*\[\[NL\]\]\s*/g,'\n').replace(/(\n)([a-z])/g,(m,a,b)=>a+b.toUpperCase()).trim()}

async function finish(raw,secs,hotkey){
  const c=st.cfg;
  const wake=c.wake.replace(/[^\w]/g,'');
  const wk=new RegExp('^\\s*(hey|ok|okay)[,]?\\s+'+wake+'\\b[,.!]?\\s*','i');
  let out;
  if(hotkey && c.engine==='groq' && c.aiClean && wake && wk.test(raw)){
    out=await api.command(raw.replace(wk,''));
    if(out===null){notice('Command cancelled.');return}
  } else {
    let s=applySnips(applyDict(voiceCmds(raw))), trail='';
    s=s.replace(/(\[\[N[PL]\]\]\s*)+$/,m=>{trail=m.includes('NP')?'\n\n':'\n';return ''});
    if(c.mode==='raw')out=s;
    else if(!c.aiClean || c.engine!=='groq' || (c.mode==='clean' && words(s)<7 && !NEEDAI.test(s)))out=basic(s);
    else {
      const instr=c.mode==='custom'?c.custom:MODES.find(m=>m.id===c.mode).p;
      const prompt=[instr,'Spelling: '+st.dict.map(d=>d.to).join(', '),SMART,
        'Return only the final text. Preserve snippets and URLs.',s].join('\n');
      try { out=applyDict(await api.polish(prompt,['custom','email'].includes(c.mode))); }
      catch {notice('Groq cleanup failed. Used local formatting.');out=basic(s)}
    }
    out=fixTokens(out)+trail;
  }
  if(!out)return;
  const h={t:Date.now(),raw,out,words:words(out),rw:words(raw),secs,mode:c.mode};
  st.hist.unshift(h);st.hist=st.hist.slice(0,500);
  if(c.engine==='groq')st.use.push({t:h.t,secs});
  renderRecent();renderHist();save();
  $('#live').textContent=out;
  if(hotkey && c.autoPaste && !await api.paste(out))notice('Could not paste into the original window. Copy from History.');
}


// Cut near pauses, with a hard bound for uninterrupted speech.
function segmentAudio(rate, emit) {
  let chunks = [], samples = 0, quiet = 0;
  function flush() {
    const wav = toWav(chunks,rate);
    chunks = [];
    samples = quiet = 0;
    return wav;
  }
  return {
    add(block) {
      chunks.push(block);
      samples += block.length;
      if (!emit) return;
      quiet = block.some(v=>Math.abs(v) > 0.018) ? 0 : quiet + block.length;
      if (samples >= rate*60 || (samples >= rate*40 && quiet >= rate*0.35)) emit(flush());
    },
    flush
  };
}

function documentSession() {
  const {engine,lang} = st.cfg;
  let queue = Promise.resolve(), cancelled = false, pending = 0, failed = false, heard = false;
  function enqueue(wav) {
    if (!wav || wav.secs < .25 || cancelled) return;
    pending++;
    queue = queue.then(async () => {
      if (cancelled || failed) return;
      const raw = await api.transcribe(wav.bytes,lang,engine);
      if (cancelled || !raw) return;
      const paragraph = fixTokens(applySnips(applyDict(voiceCmds(raw))));
      editor.append(paragraph);
      heard = true;
      if (engine === 'groq') {
        st.use.push({t:Date.now(),secs:wav.secs});
        renderUsage(); save();
      }
    }).catch(error=>{
      failed = true;
      notice('Document transcription stopped. Earlier paragraphs are preserved. '+error.message);
      if (phase === 'rec') stop(true);
    }).finally(()=>{pending--;});
    if (pending >= 4 && phase === 'rec') {
      notice('Transcription is catching up. Recording stopped. Resume once the remaining paragraphs appear.');
      stop();
    }
  }
  return {
    enqueue,
    async finish(wav,cancel) {
      cancelled = cancel;
      if (!cancel) enqueue(wav);
      await queue;
      if (!heard && !cancelled && !failed) notice('No speech detected.');
    }
  };
}

let docSession;
const editor = createEditor({
  api,$,words, toggle:()=>phase==='rec'?stop():start(false,true),
  configure:()=>$('[data-v=settings]').click()
});

let capture, limit, hotkey=false, locked=false, downAt=0, lastTap=-Infinity;
function ui(){
  editor.status(ready,st.cfg.engine==='groq',phase,!!docSession);
  const active=phase==='rec';
  const t=$('#talk');
  t.classList.toggle('rec',active);
  t.classList.toggle('busy',phase==='busy');
  t.setAttribute('aria-label',active?'Stop dictation':'Start dictation');
  $('#state').textContent=active?'Listening…':phase==='busy'?'Working…':'Ready to listen';
  for(const id of ['enable','disable','choose','keyCap','micSel','lang','hands','autoPaste'])
    $('#'+id).disabled=phase!=='idle'||(id==='choose'&&st.cfg.engine==='groq');
  cancelAnimationFrame(raf);draw();
}
async function microphone(emit){
  const stream=await navigator.mediaDevices.getUserMedia({audio:{
    channelCount:1,echoCancellation:true,noiseSuppression:true,
    ...(st.cfg.mic?{deviceId:{exact:st.cfg.mic}}:{})
  }});
  let context;
  const release=()=>{
    stream.getTracks().forEach(t=>t.stop());
    an=null;
    if(context)context.close().catch(()=>{});
  };
  try {
    context=new AudioContext();
    await context.resume();
    const source=context.createMediaStreamSource(stream);
    const processor=context.createScriptProcessor(4096,1,1), audio=segmentAudio(context.sampleRate,emit);
    processor.onaudioprocess=e=>audio.add(new Float32Array(e.inputBuffer.getChannelData(0)));
    an=context.createAnalyser();an.fftSize=1024;
    source.connect(an);source.connect(processor);processor.connect(context.destination);
    renderMics();
    return cancel=>{
      processor.disconnect();source.disconnect();release();
      processor.onaudioprocess=null;
      if(!cancel)return audio.flush();
    };
  }catch(error){release();throw error}
}
function start(fromKey,documentTarget=false){
  if(phase!=='idle'||switching)return;
  if(!ready){$('[data-v=settings]').click();return}
  const target = documentTarget || (fromKey && document.hasFocus() && $('#v-documents').classList.contains('on'));
  if (target && !editor.available()) {notice('Finish the current document operation first.');return;}
  docSession = target ? documentSession() : null;
  hotkey=fromKey;locked=false;phase='rec';notice();ui();
  capture=microphone(docSession?.enqueue);
  capture.catch(()=>{if(phase==='rec')stop(true)});
  api.indicator(true);
  limit=setTimeout(()=>stop(),docSession ? 3600000 : 600000);
}
async function stop(cancel=false){
  if(phase!=='rec')return;
  clearTimeout(limit);
  phase='busy';ui();
  try{
    const end=await capture;
    const wav=end(cancel);
    api.indicator(false);
    if(docSession){await docSession.finish(wav,cancel);return}
    if(cancel)return;
    if(wav.secs<.4){if(!hotkey)notice('Recording too short.');return}
    const raw=await api.transcribe(wav.bytes,st.cfg.lang,st.cfg.engine);
    if(raw)await finish(raw,wav.secs,hotkey);
    else notice('No speech detected.');
  }catch(e){notice('Dictation failed. '+e.message)}
  finally{api.indicator('idle');phase='idle';capture=null;docSession=null;locked=false;hotkey=false;ui()}
}
api.onKey(event=>{
  if(event==='ready'){listening=true;status();return}
  if(event==='stopped'){
    listening=false;if(hotkey)stop(true);
    notice('Talk key unavailable. You can still click the microphone.');status();return;
  }
  const now=performance.now();
  if(event==='down'){
    if(phase==='rec'&&locked){stop();return}
    if(phase!=='idle')return;
    downAt=now;
    start(true);
    locked=st.cfg.hands && now-lastTap<700;
    lastTap=-Infinity;
  }else if(event==='up'&&hotkey&&phase==='rec'&&!locked){
    if(st.cfg.hands&&now-downAt<300){lastTap=now;stop(true)}
    else stop();
  }
});
$('#talk').onclick=()=>phase==='rec'?stop():start(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop(true)});
(async()=>{
  const saved=await api.load();
  files=saved.files;
  const {cfg,...rest}=saved.state;
  Object.assign(st.cfg,cfg,{engine:'local',aiClean:false});
  Object.assign(st,rest);
  bindSettings();showKey();renderRows();renderRecent();status();draw();startWatcher();
})().catch(e=>notice(e.message));
