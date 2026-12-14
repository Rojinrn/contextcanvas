import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderMarkdown} from '../src/markdown.mjs';

test('Markdown preview parses headings, nested blocks, aligned tables and read-only tasks', () => {
  const html = renderMarkdown([
    '# Guide *one*', '', '## Details', '', '> First line', '>', '> Second **paragraph**', '',
    '1. Parent', '   - [x] Nested task', '   - [ ] Still open', '   - \\[x] Example marker',
    '', '| Name | Value |', '| :--- | ---: |', '| a | `10` |'
  ].join('\n'));
  assert.match(html, /<h1 [^>]+>Guide <em>one<\/em><\/h1>/);
  assert.match(html, /<h2 [^>]+>Details<\/h2>/);
  assert.match(html, /<blockquote>\s*<p>First line<\/p>\s*<p>Second <strong>paragraph<\/strong><\/p>/);
  assert.match(html, /<ol>\s*<li>Parent\s*<ul>/);
  assert.match(html, /<input type="checkbox"[^>]+disabled checked> Nested task/);
  assert.match(html, /<input type="checkbox"[^>]+disabled> Still open/);
  assert.equal((html.match(/<input /g) ?? []).length, 2);
  assert.match(html, /<th style="text-align:right">Value<\/th>/);
  assert.match(html, /<td style="text-align:right"><code>10<\/code><\/td>/);
});

test('fences use the selected language and safely fall back to plain text', () => {
  const source = [
    '~~~JS title=example', 'const value = "<tag>";', '~~~', '',
    '~~~json', '{"value": true}', '~~~', '',
    '~~~unknown-language', '<svg>', '~~~', '',
    '~~~', '<strong>literal</strong>', '~~~', '',
    '~~~js', 'const ' + 'x'.repeat(32_768), '~~~',
  ].join('\n');
  const html = renderMarkdown(source);
  assert.match(html, />js<\/div><pre[^>]+><code><span class="hljs-keyword">const<\/span>/);
  assert.match(html, /hljs-string">&quot;&lt;tag&gt;&quot;/);
  assert.match(html, /hljs-literal"><span class="hljs-keyword">true/);
  assert.match(html, />unknown-language<\/div><pre[^>]+><code>&lt;svg&gt;/);
  assert.match(html, />Plain text<\/div><pre[^>]+><code>&lt;strong&gt;literal&lt;\/strong&gt;/);
  assert.match(html, />js<\/div><pre[^>]+><code>const x{100}/);
});

test('only explicit HTTP(S) and scanned document links become interactive', () => {
  const html = renderMarkdown([
    '# A title', '# A title', '', '[Jump](#a-title-1)', '[Other](../AGENTS.md#quick-start)',
    '[Unknown](../private.html)', '[Credentials](https://name:secret@example.com)',
    '[HTTPS](https://example.com/guide "Example")', '[Unsupported](mailto:test@example.com)',
  ].join('\n'), {path: 'docs/guide.md', hasFile: path => path === 'AGENTS.md'});
  assert.match(html, /id="reader-heading-a-title-1"/);
  assert.match(html, /href="#" data-reader-path="docs\/guide.md" data-reader-heading="reader-heading-a-title-1"/);
  assert.match(html, /href="#" data-reader-path="AGENTS.md" data-reader-heading="reader-heading-quick-start"/);
  assert.match(html, /<a href="https:\/\/example.com\/guide" title="Example" target="_blank" rel="noopener noreferrer">HTTPS<\/a>/);
  assert.equal((html.match(/<a href=/g) ?? []).length, 3);
});

test('Markdown cannot create executable HTML, dangerous links or fetchable resources', () => {
  const html = renderMarkdown([
    '<script>danger</script>', '<img src="https://example.com/raw.png">', '',
    '![Offline image](https://example.com/remote.png)',
    '![Inline image](data:image/png;base64,abc)', '',
    '[script](jAvAsCrIpT:alert(1)) [entity](jav&#x61;script:alert(1))',
    '[control](java&#9;script:alert(1)) [file](file:///tmp/test.md)',
    '[protocol-relative](//example.com/test) [data](data:text/html,test)',
    '[reference][bad]', '', '[bad]: javascript:alert(1)', '',
    '~~~html', '</script><img src=x onerror=alert(1)>', '~~~'
  ].join('\n'));
  assert.match(html, /&lt;script&gt;danger&lt;\/script&gt;/);
  assert.match(html, /Offline image/);
  assert.match(html, /Inline image/);
  assert.doesNotMatch(html, /<(?:script|img|svg|iframe)\b|<a href=|<[^>]+\son\w+=/i);
});
