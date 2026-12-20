'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const manifest = require('./package.json');

if (process.platform !== 'win32') throw Error('Build on Windows.');
const runtime = path.dirname(require('electron'));
const output = path.join(__dirname, 'dist');
fs.mkdirSync(output, { recursive:true });
const staging = fs.mkdtempSync(path.join(output, 'stage-'));
const resources = path.join(staging, 'resources');
const name = 'Voxa-Local-' + manifest.version + '-' + process.arch + '.zip';

try {
  if (fs.readFileSync(path.join(runtime,'version'),'utf8').trim() !== manifest.devDependencies.electron)
    throw Error('Unexpected Electron version.');
  fs.cpSync(runtime, staging, { recursive:true, filter:src => path.basename(src) !== 'default_app.asar' });
  fs.renameSync(path.join(staging,'electron.exe'),path.join(staging,'Voxa Local.exe'));
  fs.copyFileSync(path.join(__dirname,'native','VoxaKeys.exe'),path.join(resources,'VoxaKeys.exe'));
  fs.mkdirSync(path.join(resources,'app'));
  for (const file of manifest.windowsFiles)
    fs.copyFileSync(path.join(__dirname,file),path.join(resources,'app',file));
  execFileSync(path.join(process.env.SystemRoot,'System32','tar.exe'),
    ['-a','-cf',path.join(output,name),'-C',staging,'.'], { windowsHide:true });
  console.log('Built ' + name);
} finally {
  if (path.dirname(staging) === output && path.basename(staging).startsWith('stage-'))
    fs.rmSync(staging, {recursive:true,force:true});
}
