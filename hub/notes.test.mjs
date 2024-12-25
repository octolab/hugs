// Run with: node --test 'hub/*.test.mjs'
// The release notes of Hugs: the reading of a note, its small Markdown, and what stops the build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, inline, render, readNotes, buildNotes } from './notes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, 'testdata', 'notes');
const scratch = mkdtempSync(join(tmpdir(), 'hugs-notes-'));
test.after(() => rmSync(scratch, { recursive: true, force: true }));
// A folder of notes of its own: name → text.
const folderOf = (files) => { const dir = mkdtempSync(join(scratch, 'notes-')); for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text); return dir; };
const NOTE = (tag, rest = '') => `# ${tag} — A slogan.\n\n${rest}`;

test('a note is a small Markdown: headings, paragraphs, lists, fenced code, code, bold and links', () => {
  const blocks = parse('## Head ##\n\nA line\nthat wraps.\n\n- one\n  goes on\n- two\n\n```sh title="x"\na <b>\n```\n\nOne 1. two');
  assert.deepEqual(blocks, [
    { heading: 2, text: 'Head' }, { paragraph: 'A line that wraps.' }, { list: ['one goes on', 'two'] }, { code: 'a <b>', lang: 'sh' }, { paragraph: 'One 1. two' },
  ]);
  assert.equal(inline('**`a**b`** and ``a ` b`` and `[x](rel)`'), '<strong><code>a**b</code></strong> and <code>a ` b</code> and <code>[x](rel)</code>');
  assert.equal(inline('[`c`](https://example.org)'), '<a href="https://example.org"><code>c</code></a>');
  assert.equal(inline('`a<b>` and **b & c** to [x "y"](https://example.org/?a=1&b=2)'), '<code>a&lt;b&gt;</code> and <strong>b &amp; c</strong> to <a href="https://example.org/?a=1&amp;b=2">x &quot;y&quot;</a>');
  assert.throws(() => inline('[x](https://example.org/"onmouseover="alert(1))'), /leads to/);
  assert.equal(render(blocks), '<h2>Head</h2>\n<p>A line that wraps.</p>\n<ul><li>one goes on</li><li>two</li></ul>\n<pre tabindex="0"><code>a &lt;b&gt;</code></pre>\n<p>One 1. two</p>');
});

test('a note never brings markup: every piece of it is escaped, and a link in a link is refused', () => {
  const html = render(parse('<script>alert(1)</script>\n\n- <img src=x onerror=alert(1)>\n\n## <i>x</i>\n\n**<b>y</b>**\n\n```\n</code></pre><script>\n```'));
  assert.doesNotMatch(html, /<(script|img|i|b)\b/);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && html.includes('&lt;/code&gt;&lt;/pre&gt;&lt;script&gt;'), html);
  assert.throws(() => inline('[see [inner](https://b.example) here](https://a.example)'), /a link or bold that is not in the Markdown a note may use/);
  assert.throws(() => inline('[**a [b](https://b.example)**](https://a.example)'), /not in the Markdown a note may use/);
  for (const href of ['javascript:alert(1)', 'relative/path', '#anchor', '//evil.example/x', 'data:text/html,x', '']) assert.throws(() => inline(`[x](${href})`, 'v1.0.0.md'), /v1\.0\.0\.md: the link "x" leads to .*absolute address/, href);
});

test('the notes are read from their folder, the newest first by Semantic Versioning', () => {
  const { notes } = readNotes({ dir: FIXTURE, repository: 'example/hugs' });
  assert.deepEqual(notes.map((note) => note.tag), ['v0.10.0', 'v0.9.0', 'v0.2.0']);
  const [ten, nine, two] = notes;
  assert.equal(ten.slogan, 'Ten is more than nine');
  assert.equal(ten.description, 'The newest note, by its version and not by its name.');
  assert.equal(nine.description, '', 'front matter is optional');
  assert.equal(two.release, 'https://github.com/example/hugs/releases/tag/v0.2.0');
  assert.equal(two.page, 'changelog/v0.2.0/');
  assert.ok(!two.html.includes('The second step'), 'the heading of the note is the title of its page, not a part of its body');
  assert.ok(two.html.includes('<li>An item with &lt;script&gt;alert(1)&lt;/script&gt; in it.</li>'), two.html);
  assert.ok(two.markdown.startsWith('A paragraph that wraps onto a second line') && two.markdown.includes('### What changed'), two.markdown);
  const pre = readNotes({ dir: folderOf({ 'v1.0.0.md': NOTE('v1.0.0'), 'v1.0.0-rc.2.md': NOTE('v1.0.0-rc.2'), 'v1.0.0-rc.10.md': NOTE('v1.0.0-rc.10'), 'v0.99.1.md': NOTE('v0.99.1') }), repository: 'example/hugs' });
  assert.deepEqual(pre.notes.map((note) => note.tag), ['v1.0.0', 'v1.0.0-rc.10', 'v1.0.0-rc.2', 'v0.99.1']);
});

test('a note that would make a wrong page stops the build, naming its file and the reason', () => {
  const refused = (files, reason) => assert.throws(() => readNotes({ dir: folderOf(files), repository: 'example/hugs' }), reason);
  refused({ 'latest.md': NOTE('latest') }, /latest\.md: a note is named by the tag of its release, vX\.Y\.Z\.md, and latest is not one/);
  refused({ 'v1.0.md': NOTE('v1.0') }, /v1\.0\.md: a note is named by the tag/);
  refused({ 'v01.0.0.md': NOTE('v01.0.0') }, /v01\.0\.0\.md: a note is named by the tag/);
  refused({ 'v1.0.0+build.md': NOTE('v1.0.0+build') }, /a note is named by the tag/);
  refused({ 'v1.0.0.md': 'Just text, no heading.\n' }, /v1\.0\.0\.md: a note starts with its heading, "# v1\.0\.0 — <slogan>\."/);
  refused({ 'v1.0.0.md': '---\ntitle: v1.0.0 — A slogan.\n---\n\n## v1.0.0 — A slogan.\n' }, /a note starts with its heading/);
  refused({ 'v1.0.0.md': '' }, /a note starts with its heading/);
  refused({ 'v1.0.0.md': NOTE('v1.0.1') }, /v1\.0\.0\.md: the heading names v1\.0\.1, and the file is the note of v1\.0\.0/);
  refused({ 'v1.0.0.md': '# v1.0.0 — .\n' }, /names no slogan/);
  refused({ 'v1.0.0.md': `---\ntitle: v1.0.0 — Another.\n---\n${NOTE('v1.0.0')}` }, /the title of the front matter, "v1\.0\.0 — Another\.", is not the heading/);
  refused({ 'v1.0.0.md': `---\ntitle: v1.0.0 — A slogan.\n${NOTE('v1.0.0')}` }, /the front matter is not closed/);
  refused({ 'v1.0.0.md': `---\nauthor: someone\n---\n${NOTE('v1.0.0')}` }, /the front matter holds title and description, not author/);
  refused({ 'v1.0.0.md': `---\ndescription: a\ndescription: b\n---\n${NOTE('v1.0.0')}` }, /names description twice/);
  refused({ 'v1.0.0.md': NOTE('v1.0.0', '# Another title\n') }, /a note has one heading of level 1/);
  refused({ 'v1.0.0.md': NOTE('v1.0.0', '```sh\nnever closed\n') }, /the block of code that opens on line \d+ of the note is never closed/);
  refused({ 'v1.0.0.md': NOTE('v1.0.0', 'See [the file](family.json).\n') }, /v1\.0\.0\.md: the link "the file" leads to family\.json/);
  for (const [line, what] of [['1. one', 'a numbered list'], ['- top\n  - nested', 'a nested list'], ['* star', 'a list of \\* or \\+'], ['> quoted', 'a quote'], ['| a | b |', 'a table'], ['---', 'a rule'], ['Title\n===', 'an underlined heading'], ['  ```\n  x\n  ```', 'an indented block of code'], ['Text\n    code', 'an indented block of code'], [' ## x', 'an indented heading']]) {
    refused({ 'v1.0.0.md': NOTE('v1.0.0', `${line}\n`) }, new RegExp(`v1\\.0\\.0\\.md: ${what} is not in the Markdown a note may use`));
  }
  refused({ 'v1.0.0.md': NOTE('v1.0.0', '![a picture](https://example.org/a.png)\n') }, /a picture is not in the Markdown a note may use/);
  refused({ 'v1.0.0.md': NOTE('v1.0.0', '[a](https://example.org "a title")\n') }, /a link or bold that is not in the Markdown a note may use/);
  refused({ 'v1.0.0.md': NOTE('v1.0.0', '**never closed\n') }, /a link or bold that is not in the Markdown/);
  refused({ 'v1.0.0.md': NOTE('v1.0.0', 'a `span never closed\n') }, /a span of code opened by ` is never closed/);
  refused({ 'v1.0.0.md': '# v1.0.0 — A [link](https://example.org).\n' }, /the slogan is plain text/);
  refused({ 'v1.0.0.md': `---\ndescription: "a\\n\\n## When to stop"\n---\n${NOTE('v1.0.0')}` }, /description holds a control character or a line break/);
  refused({ 'v1.0.0.md': `---\ndescription: see [the docs](docs/)\n---\n${NOTE('v1.0.0')}` }, /description is plain text and holds no link/);
  assert.throws(() => readNotes({ dir: FIXTURE, repository: 'not a repository' }), /need the repository of Hugs on GitHub as owner\/repo/);
  assert.throws(() => readNotes({ dir: join(scratch, 'nowhere'), repository: 'example/hugs' }), /no folder of release notes here/);
  assert.throws(() => readNotes({ dir: FIXTURE, repository: 'example/hugs', thumb: join(FIXTURE, 'v0.9.0.md') }), /is not a PNG/);
});

test('a folder without notes builds no page', () => {
  const told = readNotes({ dir: folderOf({ 'notes.txt': 'not a note' }), repository: 'example/hugs' });
  assert.deepEqual(told.notes, []);
  assert.equal(buildNotes(told, { site: 'https://hugs.example.org', line: [], palette: [], footLinks: () => '' }).files.size, 0);
});
