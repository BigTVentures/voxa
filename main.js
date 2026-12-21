'use strict';

const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, clipboard, safeStorage, screen } = require('electron');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: wait } = require('node:timers/promises');
const { transform } = require('./documents');
const { createEngine, preferences, validateLocal } = require('./privacy');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }
const engine = createEngine();
const page = path.join(__dirname, 'index.html');
const pageURL = pathToFileURL(page).href;
const icon = path.join(__dirname, 'tray.png');
const settings = path.join(app.getPath('userData'), 'preferences.enc');
let win, tray, indicator, keys, pending, files = {}, quitting = false;
let writes = Promise.resolve();
let canSave = false;

function show() { win?.show(); win?.focus(); }
app.on('second-instance', show);
function trusted(contents) {
  return !!win && !win.isDestroyed() && contents === win.webContents && contents.getURL() === pageURL;
}
function handle(name, action) {
  ipcMain.handle(name, (event, ...args) => {
    if (!trusted(event.sender) || event.senderFrame !== win.webContents.mainFrame) throw Error('Untrusted window.');
    return action(...args);
  });
}
async function confirm(message, detail) {
  const { response } = await dialog.showMessageBox(win, {
    type:'question', message, detail, buttons:['Cancel','Allow'], defaultId:0, cancelId:0
  });
  return response === 1;
}

let documentDirty = false, job;
ipcMain.on('document-dirty',(event, value) => {
  if (trusted(event.sender) && event.senderFrame === win.webContents.mainFrame) documentDirty = value === true;
});
const filters = [{name:'Markdown',extensions:['md']},{name:'Plain text',extensions:['txt']}];
function checkDocument(file) {
  if (!/\.(md|txt)$/i.test(file) || file.slice(2).includes(':')) throw Error('Choose a Markdown or text file.');
}
handle('openDocument', async () => {
  const {filePaths} = await dialog.showOpenDialog(win,{title:'Open transcript',properties:['openFile'],filters});
  const file = filePaths[0];
  if (!file) return null;
  checkDocument(file);
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size > 32 * 1024 * 1024) throw Error('Choose a text file up to 32 MB.');
  return { name:path.basename(file), text:new TextDecoder('utf-8',{fatal:true}).decode(await fs.readFile(file)) };
});
handle('saveDocument',async (text, kind) => {
  if (typeof text !== 'string' || !['transcript','summary','markdown','notes'].includes(kind)) throw Error('Invalid document.');
  const {filePath} = await dialog.showSaveDialog(win,{
    title:'Save as plain text or Markdown',filters,defaultPath:kind+'.md'
  });
  if (!filePath) return null;
  checkDocument(filePath);
  const temp = path.join(path.dirname(filePath),'.voxa-'+require('node:crypto').randomUUID()+'.tmp');
  try {
    await fs.writeFile(temp,text,{encoding:'utf8',flag:'wx'});
    await fs.rename(temp,filePath);
  } catch {
    await fs.unlink(temp).catch(()=>{});
    throw Error('Could not save. Check the folder and try again.');
  }
  return path.basename(filePath);
});
handle('transform',async input => {
  if (job) throw Error('An AI request is already running.');
  job = new AbortController();
  try {
    return await transform(input,{confirm, signal:job.signal, progress:label => {
      if (trusted(win?.webContents)) win.webContents.send('document-progress',label);
    }});
  } catch (error) {
    if (job.signal.aborted) return null;
    throw error;
  } finally { job = null; }
});
handle('cancelTransform',()=>job?.abort());

handle('load', async () => {
  engine.disable();
  let state = {};
  try {
    const encrypted = await fs.readFile(settings);
    const { result } = await safeStorage.decryptStringAsync(encrypted);
    const saved = JSON.parse(result);
    state = preferences(saved);
    for (const name of ['dict','snips','use']) {
      if (!Array.isArray(state[name])) state[name] = [];
    }
    if (saved.files?.exe) {
      validateLocal(saved.files);
      files = saved.files;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw Error('Could not open encrypted preferences. Existing data was preserved.');
  }
  if (app.isPackaged) {
    const folder = path.join(process.resourcesPath,'Whisper');
    const bundled = { exe:path.join(folder,'whisper-cli.exe'), model:path.join(folder,'tiny.en.bin') };
    const available = async pair => {
      if (!pair.exe || !pair.model) return false;
      try { await Promise.all([fs.access(pair.exe), fs.access(pair.model)]); return true; }
      catch { return false; }
    };
    if (!await available(files) && await available(bundled)) files = bundled;
  }
  canSave = true;
  return { state, files };
});
function persist(state) {
  if (!canSave) throw Error('Preferences unavailable.');
  const data = JSON.stringify({ ...preferences(state), files });
  writes = writes.catch(() => {}).then(async () => {
    if (process.platform !== 'win32' || !await safeStorage.isAsyncEncryptionAvailable()) throw Error('Windows encryption is unavailable.');
    const encrypted = await safeStorage.encryptStringAsync(data);
    await fs.writeFile(settings + '.new', encrypted);
    await fs.rename(settings + '.new', settings);
  });
  return writes;
}
handle('save', persist);
handle('chooseWhisper', async () => {
  const choose = async (title, ext) => (await dialog.showOpenDialog(win, {
    title, properties:['openFile'], filters:[{ name:title, extensions:[ext] }]
  })).filePaths[0];
  const exe = await choose('Choose a trusted whisper-cli.exe', 'exe');
  if (!exe) return files;
  const model = await choose('Choose a Whisper model', 'bin');
  if (!model) return files;
  validateLocal({ exe, model });
  if (await confirm('Run this local Whisper executable for dictation?', exe + '\nModel: ' + model + '\nOnly use a trusted copy of whisper.cpp.')) {
    files = { exe, model };
  }
  return files;
});

handle('enableGroq', async (key, text) => {
  const detail = 'Groq will receive your recordings and language setting.' +
    (text === true ? ' AI cleanup can also send transcripts, dictionary terms, expanded snippets and instructions. Selected text requires separate confirmation.' : ' AI cleanup and Command Mode will stay off.');
  if (!await confirm('Use Groq until you switch back or quit?', detail)) return false;
  engine.enable(key, text);
  return true;
});
handle('disableGroq', () => engine.disable());
handle('transcribe', (bytes, lang, mode) => engine.transcribe(files, bytes, lang, mode));
handle('polish', (prompt, big) => engine.chat(prompt, big));

function stopKeys() {
  const old = keys;
  keys = null;
  old?.kill();
  pending?.(false);
}
handle('listen', codes => {
  if (!Array.isArray(codes) || codes.length > 3 || codes.some(n => !Number.isInteger(n) || n < 1 || n > 254)) {
    throw Error('Invalid talk key.');
  }
  stopKeys();
  if (!codes.length) return;
  const bin = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname,'native'), 'VoxaKeys.exe');
  const proc = spawn(bin, codes.map(String), { windowsHide:true, stdio:['pipe','pipe','ignore'] });
  keys = proc;
  const send = value => { if (trusted(win?.webContents)) win.webContents.send('talk-key',value); };
  const ended = () => {
    if (proc !== keys) return;
    stopKeys();
    send('stopped');
  };
  proc.once('error', ended);
  proc.once('exit', ended);
  proc.stdin.on('error', ended);
  createInterface({ input:proc.stdout }).on('line', line => {
    if (keys !== proc) return;
    if (['down','up','ready'].includes(line)) send(line);
    if (line === 'changed' || line === 'ok') pending?.(line === 'ok');
  });
});
function shortcut(name) {
  if (!keys || pending) return false;
  return new Promise(resolve => {
    const timer = setTimeout(() => stopKeys(), 1500);
    pending = ok => { clearTimeout(timer); pending = null; resolve(ok); };
    keys.stdin.write(name + '\n');
  });
}
handle('paste', async text => {
  if (!keys || typeof text !== 'string' || !text || text.length > 100000) return false;
  clipboard.writeText(text);
  return shortcut('paste');
});
handle('command', async instruction => {
  if (!engine.textAllowed() || typeof instruction !== 'string') throw Error('Groq text processing is off.');
  // Capture before bringing up the confirmation window. Never send without approval.
  clipboard.clear();
  if (!await shortcut('copy')) throw Error('Active window changed. Command cancelled.');
  await wait(200);
  const selection = clipboard.readText();
  if (selection.length > 40000) throw Error('Selection too long.');
  const preview = selection ? 'Selected text (' + selection.length + ' characters):\n' + selection.slice(0,500) +
    (selection.length > 500 ? '\n… Only the first 500 characters are shown.' : '') : 'No selected text.';
  if (!await confirm('Send this command and any selected text to Groq?', instruction.slice(0,300) + '\n\n' + preview)) return null;
  return engine.chat('Return only the requested text.\nInstruction: ' + instruction + '\nSelected text:\n' + selection, true);
});
handle('indicator', recording => {
  if (recording === 'idle' && keys?.stdin.writable) keys.stdin.write('reset\n');
  if (recording !== true) return indicator.hide();
  const { x,y,width,height } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  indicator.setPosition(Math.round(x+(width-170)/2),y+height-75);
  indicator.showInactive();
});

app.whenReady().then(() => {
  const base = { sandbox:true, contextIsolation:true, nodeIntegration:false, spellcheck:false, devTools:false };
  win = new BrowserWindow({
    width:1040, height:720, minWidth:380, minHeight:560, icon, autoHideMenuBar:true,
    webPreferences:{ ...base, preload:path.join(__dirname,'preload.js'), backgroundThrottling:false }
  });
  indicator = new BrowserWindow({ width:170,height:42,frame:false,focusable:false,show:false,
    alwaysOnTop:true,skipTaskbar:true,webPreferences:base });
  indicator.setIgnoreMouseEvents(true);
  const session = win.webContents.session;
  session.setPermissionCheckHandler((wc, permission, origin, details) =>
    trusted(wc) && permission === 'media' && details.mediaType === 'audio');
  session.setPermissionRequestHandler((wc, permission, cb, details) =>
    cb(trusted(wc) && permission === 'media' && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio'));
  session.webRequest.onBeforeRequest({ urls:['http://*/*','https://*/*','ws://*/*','wss://*/*'] },
    (_, cb) => cb({ cancel:true }));
  for (const window of [win,indicator]) {
    window.setMenu(null);
    window.webContents.setWindowOpenHandler(() => ({ action:'deny' }));
    window.webContents.on('will-navigate', e => e.preventDefault());
  }
  win.webContents.on('render-process-gone', () => app.quit());
  indicator.loadFile(path.join(__dirname,'indicator.html'));
  win.loadFile(page);
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  tray = new Tray(icon);
  tray.setToolTip('Voxa Local');
  tray.setContextMenu(Menu.buildFromTemplate([{ label:'Open Voxa',click:show },{ label:'Quit',click:() => app.quit() }]));
  tray.on('click',show);
});
app.on('before-quit', e => {
  if (quitting) return;
  e.preventDefault();
  if (documentDirty && win && !win.isDestroyed()) {
    show();
    if (dialog.showMessageBoxSync(win,{
      type:'warning',message:'Quit and discard unsaved document work?',
      detail:'Return to Documents to finish recording or save your transcript and formatted result.',
      buttons:['Keep editing','Discard and quit'],defaultId:0,cancelId:0
    }) !== 1) return;
  }
  quitting = true;
  job?.abort();
  engine.disable();
  stopKeys();
  writes.catch(() => {}).finally(() => app.quit());
});
