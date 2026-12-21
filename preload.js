const { contextBridge, ipcRenderer } = require('electron');
const call = channel => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('voxa', {
  openDocument: call('openDocument'),
  saveDocument: call('saveDocument'),
  transform: call('transform'),
  cancelTransform: call('cancelTransform'),
  onProgress: fn => ipcRenderer.on('document-progress', (_, value) => fn(value)),
  dirty: value => ipcRenderer.send('document-dirty',value),
  load: call('load'),
  save: call('save'),
  chooseWhisper: call('chooseWhisper'),
  enableGroq: call('enableGroq'),
  disableGroq: call('disableGroq'),
  transcribe: call('transcribe'),
  polish: call('polish'),
  command: call('command'),
  listen: call('listen'),
  paste: call('paste'),
  indicator: call('indicator'),
  onKey: fn => { ipcRenderer.on('talk-key', (_, value) => fn(value)); }
});
