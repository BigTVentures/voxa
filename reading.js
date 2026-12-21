'use strict';

// Render Markdown locally. Raw HTML stays text, and even valid links and
// images are inert so reading a note can't fetch resources or open a URL.
const renderMarkdown = (() => {
  const md = markdownit({html:false, linkify:false, typographer:false});
  const rules = md.renderer.rules;
  rules.link_open = () => '<span class="md-link">';
  rules.link_close = () => '</span>';
  rules.image = (tokens,i) => '<span class="md-image">' +
    md.utils.escapeHtml(tokens[i].content || 'Image') + '</span>';
  rules.table_open = () => '<div class="md-table"><table>';
  rules.table_close = () => '</table></div>';
  md.core.ruler.after('inline','task-markers',state => {
    const tokens = state.tokens;
    for (let i=2; i<tokens.length; i++) {
      const inline = tokens[i], item = tokens[i-2];
      if (inline.type !== 'inline' || tokens[i-1].type !== 'paragraph_open' ||
          item.type !== 'list_item_open') continue;
      const first = inline.children[0];
      if (first?.type !== 'text') continue;
      const marker = first.content.match(/^\[([ xX])\](?:\s+|$)/);
      if (!marker) continue;
      first.content = first.content.slice(marker[0].length);
      const task = new state.Token('task_marker','',0);
      task.checked = marker[1] !== ' ';
      item.attrSet('class',task.checked ? 'md-task done' : 'md-task');
      inline.children.unshift(task);
    }
  });
  rules.task_marker = (tokens,i) => tokens[i].checked
    ? '<span role="img" aria-label="Completed" class="md-check">✓</span>'
    : '<span role="img" aria-label="To do" class="md-check"></span>';
  return text => md.render(text);
})();

function markdownView(area, preview, sourceButton, readingButton, onChange) {
  let reading = false, position = 0, sourcePosition = 0;
  function show(read, reset=false) {
    if (!reset && reading === read) return;
    if (reset) position = sourcePosition = 0;
    else if (reading) position = preview.scrollTop;
    else sourcePosition = area.scrollTop;
    if (read) {
      try {
        // Only the HTML-disabled Markdown parser may supply this markup.
        preview.innerHTML = renderMarkdown(area.value);
        if (!area.value.trim()) preview.textContent = 'Your transcript will appear here.';
      } catch {
        preview.textContent = area.value;
      }
    } else {
      preview.replaceChildren();
    }
    reading = read;
    sourceButton.setAttribute('aria-pressed',String(!read));
    readingButton.setAttribute('aria-pressed',String(read));
    area.hidden = read;
    preview.hidden = !read;
    if (read) preview.scrollTop = position;
    else area.scrollTop = sourcePosition;
    onChange?.(read);
  }
  sourceButton.onclick = () => show(false);
  readingButton.onclick = () => show(true);
  return {
    show,
    refresh() {
      if (!reading) return;
      const follow = preview.scrollHeight - preview.scrollTop - preview.clientHeight < 32;
      const previous = preview.scrollTop;
      show(true,true);
      preview.scrollTop = follow ? preview.scrollHeight : previous;
      sourcePosition = area.scrollHeight;
    }
  };
}
