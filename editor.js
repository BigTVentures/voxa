'use strict';

// Produce a local, editable outline. Each sentence is retained once.
function formatNotes(text) {
  const segmenter = new Intl.Segmenter('en',{granularity:'sentence'});
  const sections = [];
  let section;
  function start(heading) {
    section = {heading,notes:[],decisions:[],tasks:[],questions:[]};
    sections.push(section);
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.match(/^#{1,6}\s+(.+)/);
    if (heading) { start(heading[1]); continue; }
    if (!section) start('');
    const item = line.replace(/^(?:[-*+]|\d+[.)])\s+/,'');
    const sentences = item !== line ? [{segment:item}] : segmenter.segment(item);
    for (const {segment} of sentences) {
      const sentence = segment.trim();
      if (!sentence) continue;
      if (/^\[[ xX]\]\s/.test(sentence)) section.tasks.push('- '+sentence);
      else if (/[?？]$/.test(sentence)) section.questions.push('- '+sentence);
      else if (/^(?:action item|to[ -]?do|task|next step|remind me to|remember to|follow up|(?:i|we) (?:need|have) to)\b/i.test(sentence))
        section.tasks.push('- [ ] '+sentence);
      else if (/^(?:decision|(?:we|i|the team) (?:decided|agreed|approved))\b/i.test(sentence))
        section.decisions.push('- '+sentence);
      else section.notes.push('- '+sentence);
    }
  }
  const output = ['# Notes'];
  for (const group of sections) {
    if (group.heading) output.push('## '+group.heading);
    if (group.notes.length) output.push(group.notes.join('\n'));
    for (const [label,items] of [['Decisions',group.decisions],['Action items',group.tasks],['Open questions',group.questions]]) {
      if (items.length) output.push((group.heading ? '### ' : '## ')+label+'\n\n'+items.join('\n'));
    }
  }
  return output.join('\n\n');
}

function createEditor({api, $, words, toggle, configure}) {
  const source = $('#docText'), result = $('#docOutput'), key = $('#docKey');
  const transcriptView = markdownView(source,$('#docPreview'),$('#docSource'),$('#docReading'),read=>{
    for (const id of ['docHeading','docBullet','docTask']) $('#'+id).hidden = read;
  });
  const resultView = markdownView(result,$('#resultPreview'),$('#resultSource'),$('#resultReading'));
  let name = 'Untitled', saved = '', savedResult = '', kind = 'summary';
  let busy = false, processing = false, recording = false, opening = false, ready = false;
  const message = value => { $('#docStatus').textContent = value; };
  const unsaved = () => source.value !== saved || result.value !== savedResult;
  function update() {
    api.dirty(unsaved() || recording || processing);
    $('#docName').textContent = name + (source.value !== saved ? ' • Unsaved' : '');
    const count = words(source.value);
    $('#docCount').textContent = count.toLocaleString() + (count === 1 ? ' word' : ' words');
    $('#resultTitle').textContent = ({summary:'Summary',markdown:'Structured Markdown',notes:'Formatted notes'})[kind] +
      (result.value !== savedResult ? ' • Unsaved' : '');
    for (const id of ['docNew','docOpen']) $('#'+id).disabled = recording || processing || opening;
    for (const id of ['docFormat','docSummary','docStructure']) $('#'+id).disabled = recording || processing || opening || !source.value.trim();
    $('#docCancel').hidden = !processing;
    key.disabled = processing;
    $('#docTalk').disabled = processing || opening || busy;
    source.readOnly = opening || processing;
    result.readOnly = processing;
    for (const id of ['docHeading','docBullet','docTask']) $('#'+id).disabled = source.readOnly;
  }
  function status(isReady, cloud, phase, target) {
    ready = isReady;
    recording = target && phase !== 'idle';
    const active = recording && phase === 'rec';
    $('#docEngine').textContent = cloud ? 'Groq • audio sent to cloud' : 'Local Whisper';
    $('#docState').textContent = active ? 'Listening…' : recording ? 'Finishing transcription…' : '';
    $('#docTalk').textContent = active ? '■ Stop' : ready ? '● Dictate' : 'Set up microphone';
    $('#docTalk').setAttribute('aria-pressed', String(active));
    busy = phase !== 'idle' && !active;
    update();
  }
  function append(text) {
    if (!text.trim()) return;
    const before = source.value;
    const separator = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    source.value = before + separator + text.trim();
    source.scrollTop = source.scrollHeight;
    transcriptView.refresh();
    update();
  }
  function reset(file) {
    name = file?.name || 'Untitled';
    source.value = file?.text || '';
    saved = source.value;
    savedResult = result.value = key.value = '';
    $('#docResult').hidden = true;
    resultView.show(false,true);
    transcriptView.show(/\.md$/i.test(name),true);
    message('');
    update();
  }
  function canReplace() {
    return !unsaved() || window.confirm('Discard the unsaved transcript or formatted result?');
  }
  $('#docNew').onclick = () => { if (canReplace()) reset(); };
  $('#docOpen').onclick = async () => {
    if (!canReplace()) return;
    opening = true;
    update();
    try {
      const file = await api.openDocument();
      if (file) reset(file);
    } catch (error) { message(error.message); }
    finally { opening = false; update(); }
  };
  async function save(asResult) {
    const text = (asResult ? result : source).value;
    try {
      const filename = await api.saveDocument(text,asResult ? kind : 'transcript');
      if (!filename) return;
      if (asResult) savedResult = text;
      else { name = filename; saved = text; }
      message('Saved ' + filename);
      update();
    } catch (error) { message(error.message); }
  }
  $('#docSave').onclick = () => save(false);
  $('#resultSave').onclick = () => save(true);
  async function copy(area) {
    try { await navigator.clipboard.writeText(area.value); message('Copied.'); }
    catch { message('Select the text and press Ctrl+C to copy.'); }
  }
  $('#docCopy').onclick = () => copy(source);
  $('#resultCopy').onclick = () => copy(result);
  for (const [id,prefix] of [['docHeading','## '],['docBullet','- '],['docTask','- [ ] ']]) {
    $('#'+id).onclick = () => {
      const start = source.value.slice(0,source.selectionStart).lastIndexOf('\n')+1;
      const a = source.selectionStart, b = source.selectionEnd;
      source.setRangeText(prefix,start,start,'preserve');
      source.setSelectionRange(a + prefix.length,b + prefix.length);
      source.focus();
      update();
    };
  }
  source.oninput = result.oninput = update;
  $('#docTalk').onclick = () => ready ? toggle() : configure();
  function canReplaceResult() {
    return result.value === savedResult || window.confirm('Replace the unsaved result with a new draft?');
  }
  function showResult(mode,output) {
    kind = mode;
    result.value = output;
    savedResult = '';
    $('#docResult').hidden = false;
    resultView.show(true,true);
    update();
    $('#docResult').scrollIntoView({block:'nearest'});
    message('Review the result before saving. Your transcript is unchanged.');
  }
  $('#docFormat').onclick = () => {
    if (!recording && !processing && source.value.trim() && canReplaceResult())
      showResult('notes',formatNotes(source.value));
  };
  api.onProgress(message);
  async function generate(mode) {
    if (processing || recording || !source.value.trim()) return;
    if (!key.value.trim()) { message('Enter a Groq API key for this request.'); key.focus(); return; }
    if (!canReplaceResult()) return;
    processing = true;
    update();
    message('Waiting for approval…');
    try {
      const input = {key:key.value.trim(),mode,text:source.value};
      key.value = '';
      const output = await api.transform(input);
      if (output === null) { message('Cancelled.'); return; }
      showResult(mode,output);
    } catch (error) { message(error.message); }
    finally { processing = false; update(); }
  }
  $('#docSummary').onclick = () => generate('summary');
  $('#docStructure').onclick = () => generate('markdown');
  $('#docCancel').onclick = () => api.cancelTransform();
  return { status, append, available:()=>!opening && !processing };
}
