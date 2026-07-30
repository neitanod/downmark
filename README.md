> **English** · [Castellano](README.es.md)

# downmark

Markdown to a **node tree**, not to HTML. No dependencies.

```js
import { parse, walkText, toHTML } from 'downmark'

parse('hello **world**')
// [ { type: 'paragraph', children: [
//     { type: 'text', value: 'hello ' },
//     { type: 'strong', children: [ { type: 'text', value: 'world' } ] } ] } ]
```

## Why it exists

Almost every small markdown library returns a string of HTML. That is enough for a blog
and not enough for an app where the markdown is written by a user, for two reasons that
are discovered late:

**1. Rendering a string of HTML forces you to inject it.** In Vue that means `v-html`; in
React, `dangerouslySetInnerHTML`. The second name is honest: any text a user writes can
run JavaScript with the session of whoever reads it. A node tree is rendered with
components, and there is nothing to inject.

**2. Transforming the result becomes surgery on markup.** The concrete case that motivated
this library: in a conversations app, `#38` in a message has to become a link to task 38.
With a string of HTML you would have to find `#38` with a text replacement —and break it
whenever it lands inside an attribute or a URL—. With a tree you transform only the text
nodes:

```js
const withLinks = walkText(parse(message), (text) => {
  // return the nodes that replace this text, or null to leave it as is
})
```

And you get for free something a text replacement cannot: **`walkText` does not visit code
nodes**, so a `#38` between backticks stays literal — which is the correct behavior,
because there you are displaying text.

## API

| | |
|---|---|
| `parse(md)` | full markdown → array of block nodes |
| `parseInline(line)` | a single line → array of inline nodes |
| `walkText(nodes, fn)` | transforms the text nodes; returns a new tree |
| `toHTML(nodes)` | convenience for those who do not render with components |
| `escapeHTML(s)` | the escaping used by `toHTML` |

### Nodes

Blocks: `paragraph`, `heading` (with `level`), `codeblock` (with `lang` and `value`),
`bullet`, `ordered`, `item`, `quote`, `hr`, `table` (with `align`, `header` and `row`
rows of `cell` cells).
Inline: `text` (with `value`), `code` (with `value`), `strong`, `em`, `link` (with
`href`).

Every node that contains others carries `children`.

## What it supports

Headings, paragraphs, bold, italics, inline code, fenced code with language, bulleted and
numbered lists, nested lists by indentation, quotes, horizontal rules, links, autolinks
and **tables** (with per-column alignment and escaped pipes).

## What it does NOT support, on purpose

- **Raw HTML.** A `<script>` in the markdown comes out as visible text. It is the only
  reason `toHTML` can be offered without it being a trap.
- Footnotes, task lists. They can be added; they were not in 95% of what we write.

## Decisions that look like details

Each one came out of a case that looked wrong:

- **Inline code is resolved first.** Inside backticks, `**this**` is literal asterisks.
  Resolving it last would force undoing what the other rules already marked.
- **The earliest match across all rules wins**, not the first rule that matches. Applying
  them in order, `` **a** `b` `` would give a different result depending on which rule is
  tried first.
- **`_` is not italics inside a word.** In `variable_name` there is no italics, and
  treating it that way ruins any technical message.
- **`**` before `*`.** Otherwise, `**bold**` reads as italics of `*bold*`.
- **The horizontal rule is evaluated before lists**, because `---` and `***` also match
  the bullet pattern.
- **An unclosed fence runs to the end of the document.** That is what someone typing
  expects; treating it as a paragraph would show the backticks and lose the formatting of
  what was already written.
- **`parseList` returns where the document continues** instead of mutating a shared
  counter: with a counter by reference, a nested list that consumes badly leaves the outer
  loop re-reading lines and duplicating content.
- **An `href` that is not `http(s)`, `mailto:` or relative is neutralized to `#`.** A link
  with the `javascript:` scheme runs code when tapped: it is the oldest form of XSS there
  is.
- **A node of an unknown type is ignored** instead of breaking: whoever extends the parser
  should not have to touch `toHTML` for the rest to keep working.
- **A table needs its separator line to exist.** Without requiring it, `option a | option
  b` or `ls | grep x` would turn into a table.
- **The table is evaluated before lists and paragraphs.** Its separator (`---|---`) also
  matches the horizontal rule pattern, and the header row matches no other block — so a
  preceding paragraph would swallow the whole table.
- **Rows are normalized to the header width.** A short row would leave missing columns; a
  long one would break the alignment.
- **Alignment is emitted from a closed list**, not with text from the markdown: a `style`
  built with user text is an injection vector.

## Tests

```bash
npm test    # node --test, no dependencies
```

The tests are written as cases, not as coverage: each one is either a text that rendered
wrong or a concrete injection vector.

## License

MIT — see [LICENSE](LICENSE).
