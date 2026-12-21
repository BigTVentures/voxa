'use strict';

const { execFile } = require('node:child_process');
const path = require('node:path');
const languages = new Set(['en','es','fr','de','pt','ko','ja','zh','auto']);

// Persist only positive preferences. Cloud consent and credentials expire at exit.
function preferences(input = {}) {
  const c = input.cfg || {};
  const cfg = {};
  for (const k of ['holdKeys','mic','mode','custom','wake','lang','hands','autoPaste','remember']) {
    if (Object.hasOwn(c, k)) cfg[k] = c[k];
  }
  const { dict, snips, hist, use } = input;
  return { cfg, dict, snips, use, hist: cfg.remember === true && Array.isArray(hist) ? hist.slice(0,500) : [] };
}

function validateLocal({ exe, model }) {
  const local = p => typeof p === 'string' && /^[A-Za-z]:\\/.test(p) && !/[\0\r\n]/.test(p);
  if (!local(exe) || path.win32.basename(exe).toLowerCase() !== 'whisper-cli.exe' ||
      !local(model) || !/\.bin$/i.test(model)) {
    throw Error('Choose whisper-cli.exe and a local .bin model in Settings.');
  }
}

function whisper(files, bytes, language, run = execFile) {
  validateLocal(files);
  if (!languages.has(language)) throw Error('Unsupported language.');
  return new Promise((resolve, reject) => {
    // With stdin, recent whisper.cpp builds inherit "-" as the output name
    // and suppress console segments. Override the base name only. No file
    // format flags are enabled, so even older CLIs leave no transcript on disk.
    const child = run(files.exe, ['-m',files.model,'-l',language,'-f','-','-of','voxa-console','-nt','-np'],
      { shell:false, windowsHide:true, timeout:180000, maxBuffer:1024*1024 },
      (err, stdout) => {
        if (err) reject(Error('Local Whisper failed. Check the executable, model and language.'));
        else resolve(stdout.trim());
      });
    child.stdin.on('error', () => reject(Error('Whisper could not read the recording.')));
    child.stdin.end(bytes);
  });
}

function createEngine({ request = fetch, local = whisper } = {}) {
  let active = null;
  function disable() {
    active?.controller.abort();
    active = null;
  }
  function enable(key, allowText) {
    if (typeof key !== 'string' || !/^[\w-]{20,256}$/.test(key)) throw Error('Enter a valid Groq key.');
    disable();
    active = { key, allowText:allowText === true, controller:new AbortController() };
  }
  async function post(route, body, json = false) {
    if (!active || (json && !active.allowText)) throw Error('Cloud access is off.');
    const { key, controller } = active;
    const headers = { Authorization:'Bearer ' + key };
    if (json) headers['Content-Type'] = 'application/json';
    try {
      const res = await request('https://api.groq.com/openai/v1/' + route, {
        method:'POST', headers, body, redirect:'error',
        signal:AbortSignal.any([controller.signal, AbortSignal.timeout(60000)])
      });
      if (!res.ok) throw Error();
      const choice = json ? (await res.json()).choices[0] : null;
      if (choice?.finish_reason && choice.finish_reason !== 'stop') throw Error();
      const text = json ? choice.message.content : await res.text();
      if (controller.signal.aborted) throw Error();
      return text.trim();
    } catch {
      throw Error('Groq request failed or was cancelled. Check your connection and key.');
    }
  }
  return {
    enable, disable,
    cloud: () => !!active,
    textAllowed: () => !!active?.allowText,
    async transcribe(files, bytes, lang, engine) {
      if (!(bytes instanceof Uint8Array) || bytes.length < 44 || bytes.length > 20000000 ||
          Buffer.from(bytes.subarray(0,4)).toString() !== 'RIFF' || !languages.has(lang)) throw Error('Invalid recording.');
      if (engine === 'local' && !active) return local(files, bytes, lang);
      if (engine !== 'groq' || !active) throw Error('Engine changed. Record again.');
      const form = new FormData();
      form.set('model','whisper-large-v3-turbo');
      form.set('response_format','text');
      if (lang !== 'auto') form.set('language',lang);
      form.set('file',new Blob([bytes],{type:'audio/wav'}),'voice.wav');
      return post('audio/transcriptions',form);
    },
    async chat(prompt, big, instruction) {
      if (typeof prompt !== 'string' || prompt.length > 64000) throw Error('Text too long.');
      return post('chat/completions',JSON.stringify({
        model:big ? 'openai/gpt-oss-120b' : 'openai/gpt-oss-20b',
        temperature:0.2, reasoning_effort:'low', max_completion_tokens:instruction ? 8192 : 2000,
        messages:[...(instruction ? [{role:'system',content:instruction}] : []),{role:'user', content:prompt}]
      }),true);
    }
  };
}

module.exports = { createEngine, preferences, validateLocal, whisper };
