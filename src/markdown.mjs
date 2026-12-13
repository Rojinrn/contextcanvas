import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/common';

const markdown = new MarkdownIt({html: false, linkify: false});
const {escapeHtml, unescapeAll} = markdown.utils;
const projectOrigin = 'https://contextcanvas.invalid';

const defaultValidate = markdown.validateLink;
markdown.validateLink = href => defaultValidate(href)
  && !/[\u0000-\u0020\u007f\\]/.test(href)
  && !href.startsWith('//')
  && (!/^[a-z][a-z\d+.-]*:/i.test(href) || /^https?:\/\//i.test(href));

// Images, including data URLs, are text. Rendering a scanned document must never load assets.
markdown.renderer.rules.image = (tokens, index, options, env, renderer) =>
  escapeHtml(renderer.renderInlineAsText(tokens[index].children, options, env));

markdown.renderer.rules.link_open = (tokens, index, options, {path, hasFile}, renderer) => {
  const link = tokens[index];
  const href = link.attrGet('href');
  try {
    if (/^https?:\/\//i.test(href)) {
      const url = new URL(href);
      if (url.username || url.password) return '<a>';
      link.attrSet('href', url.href);
      link.attrSet('target', '_blank');
      link.attrSet('rel', 'noopener noreferrer');
    } else {
      const base = projectOrigin + '/' + path.split('/').map(encodeURIComponent).join('/');
      const url = new URL(href, base);
      const target = decodeURIComponent(url.pathname.slice(1));
      if (url.origin !== projectOrigin || (target !== path && !hasFile(target))) return '<a>';
      link.attrSet('href', '#');
      link.attrSet('data-reader-path', target);
      if (url.hash) link.attrSet('data-reader-heading', 'reader-heading-' + decodeURIComponent(url.hash.slice(1)));
    }
  } catch {
    return '<a>';
  }
  return renderer.renderToken(tokens, index, options);
};

// GFM task markers apply only to the opening paragraph of a list item.
markdown.core.ruler.before('inline', 'reader_tasks', ({tokens}) => {
  for (let i = 2; i < tokens.length; i++) {
    const [item, paragraph, inline] = [tokens[i - 2], tokens[i - 1], tokens[i]];
    if (item.type !== 'list_item_open' || paragraph.type !== 'paragraph_open' || inline.type !== 'inline') continue;
    const marker = /^\[([ xX])\](?:[ \t]+|\n|$)/.exec(inline.content);
    if (!marker) continue;
    inline.content = inline.content.slice(marker[0].length);
    item.attrSet('class', 'task-item');
    item.meta = {checked: marker[1] !== ' '};
  }
});

markdown.renderer.rules.list_item_open = (tokens, index, options, env, renderer) => {
  const open = renderer.renderToken(tokens, index, options);
  const task = tokens[index].meta;
  if (!task) return open;
  return open + (task.checked
    ? '<input type="checkbox" class="task-box" aria-label="Completed task" disabled checked> '
    : '<input type="checkbox" class="task-box" aria-label="Incomplete task" disabled> ');
};

markdown.core.ruler.after('inline', 'reader_headings', ({tokens}) => {
  const ids = new Set();
  const nextSuffix = new Map();
  for (let i = 0; i < tokens.length; i++) {
    const heading = tokens[i];
    if (heading.type !== 'heading_open') continue;
    const title = tokens[i + 1].children.map(child => child.content).join('');
    const slug = title.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replace(/ /g, '-') || 'section';
    let id = slug;
    let suffix = nextSuffix.get(slug) ?? 1;
    while (ids.has(id)) id = slug + '-' + suffix++;
    nextSuffix.set(slug, suffix);
    ids.add(id);
    heading.attrSet('id', 'reader-heading-' + id);
    heading.attrSet('tabindex', '-1');
  }
});

markdown.renderer.rules.table_open = () => '<div class="reader-table" role="region" aria-label="Table" tabindex="0"><table>\n';
markdown.renderer.rules.table_close = () => '</table></div>\n';

markdown.renderer.rules.fence = (tokens, index) => {
  const {content, info} = tokens[index];
  const language = unescapeAll(info).trim().split(/\s+/, 1)[0].toLowerCase();
  // Large fences remain readable without running a grammar over the entire block.
  const highlight = content.length <= 32_768 && language && hljs.getLanguage(language);
  const code = highlight ? hljs.highlight(content, {language, ignoreIllegals: true}).value : escapeHtml(content);
  const label = /^[a-z\d_+#.-]{1,32}$/.test(language) ? escapeHtml(language) : 'Plain text';
  return `<div class="reader-code"><div class="code-language">${label}</div><pre tabindex="0" aria-label="Code block"><code>${code}</code></pre></div>\n`;
};

export function renderMarkdown(source, {path = '', hasFile = () => false} = {}) {
  return markdown.render(source, {path, hasFile});
}
