# Try it here

Click into this line and go through it with the arrow keys. The marks of **bold**, *italic*, `code` and [a link](https://commonmark.org) show where the cursor is, and only there.

Everything on the left is worked out from the file on the right. Write on either side: the right one is what another app sees.

## Marks that start a line

- [ ] Click a box: one character changes in the file
- [ ] Press Enter at the end of an item, and Backspace at its start
- [x] Tab and Shift+Tab move an item one level

1. Add an item after this one
2. The numbers below it follow
3. And nothing else does

## A board

Click the board, and drag a shape. The first time, every shape gets a position. After that, one shape is one line.

```board
# A line that nobody changes stays as it is, this one too.
diamond weather "Saturday's weather?"
round-rect hike "Hike to the lake"
round-rect museum "The train museum"
capsule dinner "Dinner at Lina's" fill=yellow-soft
weather -> hike "dry"
weather -> museum "rain"
hike -> dinner
museum -> dinner
```

Then close it with Escape and undo. What you did on the board and what you typed are in one history.

## A table

| Way to show | Example | Edited |
| :-- | :-- | :-- |
| Marks in a line | **bold** | as text |
| Source block | a diagram | as text, where it stands |
| Object | this table | on the drawing itself |

## A diagram

Its drawing is worked out from its text, so a click shows the text.

```mermaid
flowchart LR
  text[The file] --> screen[The screen]
  cursor[The cursor] --> screen
```

```js
// Only the fences come and go here.
const shown = plan(text, cursor);
```

> What this page can't draw, it shows as written. The note "Every kind of Markdown", in the menu above, has the rest.
