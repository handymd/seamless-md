# Tests

The examples in the [specification](../SPEC.md) are the tests. This prints them as JSON, with Node.js 22 or later and no packages:

```sh
node tests/examples.mjs > examples.json
```

Each has the `section` and the `line` it stands in, and is one of two kinds:

| Kind | Fields | What to check |
|---|---|---|
| `show` | `before`, `shows` | open `before` with the cursor at `\|`; the characters on screen are `shows` |
| `keys` | `before`, `keys`, `after` | open `before`, press each of `keys`; the text, the cursor and the selection are as in `after` |

A key is `{"press": "Shift+Down"}`, or `{"type": "x"}` for typed text. `Mod` is ⌘ on a Mac and Ctrl elsewhere. The [conventions](../SPEC.md#2-conventions) explain `|`, `«` and `⏎`.

Put a block of your own in place of these three:

- `{board}`: a board, such as `` ```board⏎rect a 0,0 140x56 "A"⏎``` ``
- `{diagram}`: a block your editor draws from its source, such as a Mermaid diagram
- `{code}`: a code block
- `{table}`: a table

When only an object is selected, accept the cursor at either end of it.

The rules without an example need a hand or a test of your own. [The evaluation](../evaluate/README.md) has cases for them that can be tried in any editor. The ones most worth a test are these:

- Opening a note, going through it with the arrow keys and saving gives the same bytes.
- Opening a board, panning it and closing it gives the same bytes, also for a board without positions.
- Moving one shape changes one line.
- Undo after closing a board takes back what was done on it.

## The playground's tests

`npm test` runs these on the [playground](../playground/), without a browser:

| File | What it checks |
|---|---|
| `documents.mjs` | that the specification has every section of CommonMark and GitHub's Markdown, and the evaluation as many cases as it says |
| `playground.mjs` | every example of the specification and of the evaluation |
| `board.mjs` | what each action on a board writes, and that no other line changes |
| `cells.mjs` | what typing in a cell or a property writes, also in a quotation or an item: the table stays a table, and the cell says what was typed |
| `formula.mjs` | that `$$` brings its other half, that half of a formula is drawn at each step of writing it, and that a click on a drawing finds its source |
| `random.mjs` | keys pressed at random: the cursor is never in a hidden mark, going somewhere changes nothing, one key doesn't take a block away, and undo gives the note back |
