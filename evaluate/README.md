# Evaluate an editor

This finds out whether an editor is a Seamless Markdown editor, and where it falls short. It needs only the editor, not its code.

- **With an AI agent** that can use the editor: give it [the first prompt](#prompt-1-try-the-editor).
- **By hand**: go through [the cases](#the-cases). There are 48, in seven groups.
- **With the editor's code**: give an agent [the second prompt](#prompt-2-read-the-code), or run the [examples of the specification](../tests/README.md) as tests.

## Before you start

1. **The editor.** Write down its name, its version and the system it runs on. If it has a mode that hides marks, often called live preview, turn it on.
2. **How you see three things.** Try each once before the first case:
   - **The screen**: what a person sees, so look at a picture of it. In a web page, marks that are hidden are often still in the HTML.
   - **The file**: the saved file, or else the editor's source view. Say which one you used. For an editor without files, such as a page, "save" means nothing, and `diff` is a comparison of the text before and after.
   - **The cursor**: type `x` to see where it is, then undo. If no marks ever come back, check that the editor has the keyboard: in a window or a tab behind another, many editors show a note as if nobody were writing in it.
3. **Each case starts with a new note** that has only the text of the case. Loading it with a script is as good as opening a file. Typing it isn't, since many editors change what is typed. Text that was pasted may still be selected: press Right once, or click in it, before you start.
4. **Placing the cursor**: click into the words, then go the rest of the way with the arrow keys. Where that can't be exact, place it in the source view, if the cursor keeps its place when you leave that view.
5. **Two notes to open**: [`kinds.md`](../playground/notes/kinds.md) has every kind of Markdown, and [`odd.md`](odd.md) is valid Markdown that is oddly written. Take their text from GitHub's raw view, not from the page that shows them formatted.

The examples are written like this:

- `|` is the cursor. It isn't in the text: put the cursor there. With a selection, `«` is where it started and `|` is its other end.
- `⏎` is a line break.
- `{board}`, `{diagram}`, `{code}` and `{table}` stand for a whole block. [Their texts](#the-blocks) are below the cases.
- `a => b`: with the cursor as in `a`, the characters on screen are those of `b`. Formatting isn't written there. Signs are written as their marks, so a dot is `- ` and a bar is `> `.
- `a [Keys] => b`: after those keys, the text and the cursor are as in `b`. Text to type is in quotes. `Mod` is ⌘ on a Mac and Ctrl elsewhere.

Some editors rewrite a text as they open it. That is what F1 finds. In the other cases, compare with the text as it was after opening.

A case with several examples passes when all of them do. A case marked **SHOULD** is worth telling, but doesn't count against the editor.

## The cases

### A. At rest

Open `kinds.md` and put the cursor at its very end. Go through the whole note.

**A1. Inline marks are hidden.** Bold, italics, links and code in a line are formatted. None of their `*`, `` ` `` or `[` show, and a link that has words doesn't show its address.

**A2. Line marks are signs.** Headings are larger and have no `#`. Bullets are dots, to-dos are boxes, and quotations have a bar and no `>`.

**A3. Source blocks show their result.** The diagram and the formula are drawn, and code is in its own font. The block called `text` shows its text and isn't drawn.

**A4. Objects are drawn.** The table is a grid with no `|` or `---`, and the picture is a picture.

**A5. Nothing is missing.** What the editor can't draw shows as written. Look for the comment, the line that starts with `[gfm]:`, the block of HTML, and the tags in a line, such as `<u>` and `<br>`: they are formatted, or they show.

### B. Inline marks come back

**B1. They show when the cursor touches the element, at either end of it, and only then.**

```show
a| **b** c => a b c
a |**b** c => a **b** c
a **b**| c => a **b** c
a **b** |c => a b c
```

**B2. Only the element that is touched opens.** The others on the line stay as they are, and so does one around it or inside it.

```show
**a**| *b* `c` => **a** b c
a **b *c|* d** => a **b *c* d**
a **b| *c* d** => a **b c d**
```

**B3. A link shows its address.** Try the second example twice: go into the link with the arrow keys, and click its words. A plain click doesn't follow the link.

```show
a| [site](https://example.com) => a site
a [si|te](https://example.com) => a [site](https://example.com)
```

**B4. It is the same in a list and a quotation.**

```show
- a| **b** => - a b
- a **b**| => - a **b**
> a **b**| => > a **b**
```

**B5. Hidden marks take no step of their own.** One press of an arrow key moves the cursor one character that shows, or changes what shows.

```keys
a |**b** c [Right] => a *|*b** c
```

**B6. What is typed is formatted at once.**

```keys
a | c ["**b**"] => a **b**| c
```

**B7. Deleting never leaves half a pair.**

```keys
x «a **bo|ld** b [Backspace] => x |**ld** b
x a **bo«ld** b| [Backspace] => x a **bo|**
- **a|b** [Enter] => - **a**⏎- **|b**
```

**B8. A formula in a line shows its source.** Write `a $x^2$ b`. It is drawn while the cursor is elsewhere, and shows `$x^2$` when the cursor touches it.

### C. Line marks stay away

**C1. SHOULD: the sign stays when the cursor is on its line.** Click into the words of a bullet, a to-do and a quotation in `kinds.md`. The dot, the box and the bar stay, and the words don't move.

**C2. A click on a box checks the to-do.** In the file, `[ ]` becomes `[x]` and nothing else changes. `[X]` is the same mark.

**C3. Backspace at the start of the words takes the mark away.** An editor may show a heading's `#` while the cursor is on the line. There it is text, and Backspace takes one `#`. That passes too.

```keys
- |a [Backspace] => |a
## |a [Backspace] => |a
> > |a [Backspace] => > |a
```

**C4. Typing the mark makes one.**

```keys
|a ["- "] => - |a
|a ["> "] => > |a
|a ["## "] => ## |a
```

**C5. Enter goes on with the list, and ends it on an empty item.**

```keys
- a| [Enter] => - a⏎- |
- [ ] a| [Enter] => - [ ] a⏎- [ ] |
> a| [Enter] => > a⏎> |
- a⏎- | [Enter] => - a⏎|
```

**C6. Tab moves an item, and the items under it go with it.**

```keys
- a⏎- |b [Tab] => - a⏎  - |b
- a⏎- b|⏎  - c [Tab] => - a⏎  - b|⏎    - c
```

**C7. Numbers follow an edit, but only if they counted up before.**

```keys
1. a|⏎2. b [Enter] => 1. a⏎2. |⏎3. b
1. a|⏎1. b [Enter] => 1. a⏎1. |⏎1. b
```

**C8. The cursor goes past a line mark in one step.**

```keys
text|⏎- item [Right] => text⏎- |item
text⏎- |item [Left] => text|⏎- item
```

### D. Source blocks

**D1. The source comes back in the same place.** Click the diagram in `kinds.md`. Its whole source shows where the drawing was. Move the cursor out, and it is drawn again.

**D2. A mistake is told.** Change the diagram's source so that it can't be drawn, for example with a line `A --> [[[`, and leave it. The editor says what is wrong or shows the source. It doesn't leave an empty space.

**D3. The language decides.** Change the word `mermaid` after the fence to `text`, and leave the block. It shows its text.

**D4. A key pressed outside a block doesn't break its fences.** The cursor may end anywhere in the block.

```keys
{code}⏎|b [Backspace] => {code}|⏎b
```

**D5. One key doesn't delete a drawing.** The first press may also open its source.

```keys
{diagram}⏎|b [Backspace] => «{diagram}|⏎b
```

**D6. In a code block, marks are only characters.** Type `**a**` in one. All of it shows, and nothing turns bold.

**D7. SHOULD: a formula stays drawn while it is written.** Click the formula in `kinds.md`. Its drawing is beside its source. Change the `3` to a `4`, then take the last `}` away: the drawing follows, and the words below don't move. It is the same for a formula in a line, such as `a $\frac{1}{2}$ b`.

### E. Objects

E1 to E6 are for editors with tables, and E7 to E9 for editors with [boards](https://github.com/handymd/board).

**E1. A cell is edited where it is.** Click a cell and type a word. No `|` shows. In the file only that row's line is different, and only in that cell.

**E2. A bar typed in a cell stays in it.** Type `|` in a cell. It is `\|` in the file and `|` on screen, and the table has as many cells as before.

**E3. Inline marks come back in a cell too.** Click a cell that has bold words. Its marks show, and those in other cells don't.

**E4. The keyboard goes in and out.** From the line above a table, press Down until the cursor is below the table. It never stops in the line of dashes, and never gets stuck.

**E5. One key doesn't delete an object.** With the cursor in the empty line right under a table, press Backspace once. Do the same at the start of the line after a picture. Both are still there, and no text has moved into them.

**E6. There is a place to write around an object.** In a note with nothing but a table, write a line above it and a line below it: once with the keyboard alone, and once by clicking there. The words are text, and don't become part of the table. In the file, there is an empty line between the table and the words below it.

```keys
{table}⏎|⏎b ["x"] => {table}⏎⏎x|⏎b
```

**E7. A drag writes one line.** Drag a shape of `{board}`. In the file, only that shape's line is different.

**E8. Looking at a board writes nothing.** Open a board, select a shape, pan and zoom if the editor can, and close it. The file is the same.

**E9. Typing doesn't replace a board that is selected.**

```keys
a⏎«{board}|⏎b ["x"] => a⏎{board}⏎x|⏎b
```

### F. The file

**F1. Looking changes nothing.** Open `odd.md`. Go from the top to the bottom with the arrow keys, click in a few places, select everything, go to the source view and back, and save. The file has the same bytes: `cmp before.md after.md` says nothing.

**F2. An edit changes its own line.** Type one letter in the line that starts with "Edit this line", and save. `diff before.md after.md` shows that line and no other.

**F3. Windows' line endings stay.** Do F1 and F2 with a copy of `odd.md` whose lines end with CR LF.

**F4. Copying gives Markdown.** Select `**b** c` from its first mark, copy it, and paste it into a plain text field, or read the clipboard. It is `**b** c`. This replaces what was on the clipboard.

**F5. Another app's change isn't lost.** With a note open, change one line of its file in another program. The editor shows the new text or asks what to do. It never saves over it silently.

### G. Undo and the page

**G1. Undo puts back the text and the selection.**

```keys
a «b| c [Mod+B Mod+Z] => a «b| c
```

**G2. There is one history.** Type a word in a paragraph, check a to-do, then change a cell. Three undos take back the cell, the to-do and the word, in that order.

**G3. A click lands where it pointed.** Write `Some **bold** words, **more** of them, and an end`, and put the cursor in another line. Click between two letters of "end" and type `x`. It is between those two letters.

**G4. SHOULD: a click doesn't scroll the note.** In `kinds.md`, put the cursor in the diagram and click a line below it. The line stays under the pointer when the diagram is drawn again.

**G5. The source of the whole note can be shown.** Every mark is there, and undo takes back what was done before the switch too.

**G6. An input method isn't interrupted.** With a Chinese, Japanese or Korean input method, compose a word inside a bold phrase. It arrives whole. This needs a person at the keyboard. Events that only imitate an input method don't count.

### The blocks

`{board}`

````markdown
```board
rect a 0,0 140x56 "A"
rect b 0,120 140x56 "B"
a -> b
```
````

`{diagram}` is one the editor draws. For an editor with Mermaid:

````markdown
```mermaid
flowchart LR
  A --> B
```
````

`{code}`

````markdown
```js
console.log("hi");
```
````

`{table}`

```markdown
| A | B |
| --- | --- |
| 1 | 2 |
```

## The result

Each case has one of four results:

| Result | When |
|---|---|
| **pass** | you did it, and saw what the case says |
| **fail** | you did it, and saw something else |
| **not supported** | the editor doesn't have that kind of Markdown, and shows it as written |
| **not tried** | you couldn't do it, or couldn't see the outcome |

The verdict follows from the cases that aren't marked SHOULD:

| Verdict | When |
|---|---|
| **Seamless Markdown, text** | no case in A to D, F and G fails |
| **Seamless Markdown, objects** | nor does any of E1 to E6 |
| **Seamless Markdown, boards** | nor does any of E7 to E9 |
| **Not Seamless Markdown yet** | a case in A to D, F or G fails. Say which |

Say how the cases of the levels above went as well: boards can be right where tables aren't. With cases not tried, the verdict is only "as far as it was tried". A kind that isn't supported doesn't count against an editor, but a verdict of "objects" needs tables, and one of "boards" needs boards.

What fails says a good deal about the editor:

| What fails | What it probably is |
|---|---|
| A1 and A2 | a source editor that colors its Markdown |
| all of B, and nothing in A | a WYSIWYG editor: marks never come back |
| B1 or B2 | live preview by line: the whole line opens, not the element |
| C1 | live preview with one rule for every mark, where a `>` comes back as a `**` does |
| F1 or F2 | an editor that keeps a document of its own, and writes Markdown from it |

## Prompt 1: try the editor

For an agent that can use a browser or a computer. Put the editor in the first line.

```text
Evaluate this editor as a Seamless Markdown editor: <name, and its address or app>.

1. Read https://raw.githubusercontent.com/handymd/seamless-md/main/evaluate/README.md. It has the cases, how they are written, and how to reach a verdict. When a case isn't clear, https://raw.githubusercontent.com/handymd/seamless-md/main/SPEC.md has the rules behind it. The two notes to open are https://raw.githubusercontent.com/handymd/seamless-md/main/playground/notes/kinds.md and https://raw.githubusercontent.com/handymd/seamless-md/main/evaluate/odd.md.
2. Find out how to put text in a note, place the cursor, and read the file back in this editor. Try all three on a small note before the first case, and tell me how you do each.
3. Try every case from A1 to G6 in the editor itself, with real keys and clicks. Don't answer from its documentation, its code, or what similar editors do.
4. For each case, look at the screen and at the file, then give the result: pass, fail, not supported or not tried.
   - Judge what shows from a picture of the screen. Hidden marks can still be in a page's HTML.
   - A pass needs something you saw. If you couldn't see it, the case is "not tried".
   - When a case fails, do it again in a new note, to rule out a slip of your own.
5. Use test notes only. Don't change other notes, sign in, or pay for anything.

Report in this order:
- The verdict in one sentence, and the numbers of passes, fails, not supported and not tried.
- Each failed case: what it asks, what happened instead, the smallest text that shows it, and the section of the specification.
- For each of the five classes (words, inline marks, line marks, source blocks, objects), whether the editor treats it as the specification does, and what it does otherwise.
- A table of all the cases: the result, and in a few words what you did and saw.
- What you couldn't try, and why.
```

## Prompt 2: read the code

For an agent that has the editor's repository. It finds what the first prompt can only see by luck, such as a file rewritten in a rare case.

```text
Review this repository's Markdown editor against Seamless Markdown.

1. Read https://raw.githubusercontent.com/handymd/seamless-md/main/SPEC.md, above all sections 3 to 8 and 10.
2. List every kind of Markdown the editor supports. For each, find the code that decides when its marks or its source show, and name the class it gives the kind: words, inline marks, line marks, source block or object. Compare that with sections 4.3 to 4.7.
3. Then answer each question with the file and the line that decide it:
   - Is the Markdown text the only document, or is it written out from another model (section 3)?
   - What can change the text without an edit: opening, saving, folding, a plugin that formats (section 10.1)?
   - Does an edit write only its own range (section 10.2)? Look at lists, tables and properties.
   - What decides that the cursor touches an element: its range, its line or its block (section 5.1)?
   - Where can the cursor stop inside hidden text (sections 5.2, 6 and 8.1)?
   - What can one press of Backspace or Delete next to a block take away (sections 7 and 8.2)?
   - Is there one undo history for the text and for what is drawn (section 11)?
4. For each problem, write a test that fails, in the way this repository writes tests. The examples of the specification can be used as they are: tests/examples.mjs in that repository prints them as JSON.
5. Don't fix anything yet.

Report the problems, those that can lose or change someone's text first. For each: the rule and its section, the file and the line, the smallest text that shows it, and the test. Then list the kinds whose class differs, and what you couldn't tell from the code.
```
