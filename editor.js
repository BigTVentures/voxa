'use strict';

function createEditor({api, $, words, toggle, configure}) {
  const source = $('#docText'), result = $('#docOutput'), key = $('#docKey');
  let name = 'Untitled', saved = '', savedResult = '', kind = 'summary';
  let busy = false, processing = false, recording = false, opening = false, ready = false;
  const message = value => { $('#docStatus').textContent = value; };
  const unsaved = () => source.value !== saved || result.value !== savedResult;
  function update() {
    api.dirty(unsaved() || recording || processing);
    $('#docName').textContent = name + (source.value !== saved ? ' • Unsaved' : '');
    const count = words(source.value);
    $('#docCount').textContent = count.toLocaleString() + (count === 1 ? ' word' : ' words');
    $('#resultTitle').textContent = (kind === 'summary' ? 'Summary' : 'Structured Markdown') +
      (result.value !== savedResult ? ' • Unsaved' : '');
    for (const id of ['docNew','docOpen']) $('#'+id).disabled = recording || processing || opening;
    for (const id of ['docSummary','docStructure']) $('#'+id).disabled = recording || processing || opening || !source.value.trim();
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
    update();
  }
  function reset(file) {
    name = file?.name || 'Untitled';
    source.value = file?.text || '';
    saved = source.value;
    savedResult = result.value = key.value = '';
    $('#docResult').hidden = true;
    message('');
    update();
  }
  function canReplace() {
    return !unsaved() || window.confirm('Discard the unsaved transcript or AI result?');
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
  api.onProgress(message);
  async function generate(mode) {
    if (processing || recording || !source.value.trim()) return;
    if (!key.value.trim()) { message('Enter a Groq API key for this request.'); key.focus(); return; }
    if (result.value !== savedResult && !window.confirm('Replace your unsaved AI result if the new request succeeds?')) return;
    processing = true;
    update();
    message('Waiting for approval…');
    try {
      const input = {key:key.value.trim(),mode,text:source.value};
      key.value = '';
      const output = await api.transform(input);
      if (output === null) { message('Cancelled.'); return; }
      kind = mode;
      result.value = output;
      savedResult = '';
      $('#docResult').hidden = false;
      $('#docResult').scrollIntoView({block:'nearest'});
      message('Review the result before saving. Your transcript is unchanged.');
    } catch (error) { message(error.message); }
    finally { processing = false; update(); }
  }
  $('#docSummary').onclick = () => generate('summary');
  $('#docStructure').onclick = () => generate('markdown');
  $('#docCancel').onclick = () => api.cancelTransform();
  return { status, append, available:()=>!opening && !processing };
}
