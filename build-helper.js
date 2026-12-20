'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
execFileSync(compiler, ['/nologo','/optimize+','/target:exe','/out:native\\VoxaKeys.exe','native\\VoxaKeys.cs'],
  { cwd:__dirname, windowsHide:true, stdio:'inherit' });
