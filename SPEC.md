# Seamless Markdown: how it is edited

**Status:** draft of version 1, 2026-12-28. The [playground](playground/) passes every example, and [handy.md](https://handy.md) all but two, about the edges of a code block in a quotation ([A.3](#a3-blocks)). Details can change until version 1 is published.

**Contents**

1. [What Seamless Markdown is](#1-what-seamless-markdown-is)
2. [Conventions](#2-conventions)
3. [One text](#3-one-text)
4. [Five ways to show](#4-five-ways-to-show)
5. [Marks in a line](#5-marks-in-a-line)
6. [Marks that start a line](#6-marks-that-start-a-line)
7. [Source blocks](#7-source-blocks)
8. [Objects](#8-objects)
9. [Boards](#9-boards)
10. [The file](#10-the-file)
11. [Undo](#11-undo)
12. [Keeping the page still](#12-keeping-the-page-still)
13. [Touch and pen](#13-touch-and-pen)
14. [The source view and read-only](#14-the-source-view-and-read-only)
15. [What is up to each editor](#15-what-is-up-to-each-editor)
16. [Conformance](#16-conformance)

Appendix A. [Every kind of Markdown](#appendix-a-every-kind-of-markdown)

## 1. What Seamless Markdown is

Seamless Markdown is a way of editing Markdown: what you see on screen depends on the Markdown in the file and where the cursor is. The editor works on that file directly and keeps no separate formatted copy.

It has five rules:

- **You edit the formatted text itself.** There is no preview pane, and no switching between editing and reading.
- **You can change every mark.** Marks such as bold and links appear when the cursor touches them. The marks that start a heading or a list item are added and removed with keys. Tables and boards are edited in place. The source of the whole note is always there to see.
- **Only what the cursor touches opens up.** Other formatting on the same line stays as it is.
- **The file is never reformatted.** Opening it, moving the cursor and saving change nothing. An edit changes that spot and what follows from it, such as the numbers of the list items after it.
- **Hidden marks don't get in the way.** One press of an arrow key moves the cursor one step, and deleting never leaves half a mark behind.

| Kind of editor | Marks and the file |
|---|---|
| Source editor | Marks always show. The file is what you typed |
| WYSIWYG | Marks never show. Some editors rewrite the whole Markdown file when they save |
| Seamless Markdown | Marks show where the cursor is. The file is what you typed |

A board is edited in the same way. In the file it is lines of text, and on screen it is a drawing. You change the drawing, and the editor changes only the lines for what you changed. So this specification covers more than the marks in text: it says how each thing in a note shows, how it opens, and how it is written back.

It is about editing only. [CommonMark](https://commonmark.org) and the extensions an editor supports decide how Markdown is read, and the [Board format](https://github.com/handymd/board) decides how a board is.

## 2. Conventions

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as described in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119).

- The **text** is the Markdown in the file, character for character.
- The **cursor** is where the next character goes when nothing is selected. It is a place in the text.
- A **selection** is the text from its start to the cursor.
- An **element** is some words with their marks, such as `**bold**`.

The examples are tests, one a line:

- `|` is the cursor. With a selection, `«` is where it started and `|` is its other end.
- `⏎` is a line break.
- `{board}`, `{diagram}` and `{code}` each stand for a whole board, diagram or code block, from its opening fence to its closing one.
- `«{board}|` is a board selected. The cursor may be at either end then, as nothing on screen shows which.
- In a `show` example, the text and the cursor are on the left, and what is on screen is on the right.
- In a `keys` example, the text before is on the left, the keys pressed in turn are in `[ ]`, and the text after is on the right. Typed text is in quotes. `Mod` is ⌘ on a Mac and Ctrl elsewhere.

## 3. One text

An editor holds one document, which is the text.

1. What is on screen MUST be worked out from three things: the text, the cursor or the selection, and the view state. The view state is what only concerns how you look at the note, such as folds, the scroll position and a board's zoom.
2. An editor MUST NOT keep a formatted document of its own and make Markdown from it. A cache kept for speed is fine, as long as it can be thrown away and worked out from the text again.
3. Every edit is a change to the text: typing, a shortcut, a change in a table's cell, a shape dragged on a board.

So when two editors have the same file, or a person and an AI app take turns at it, neither loses what the other wrote.

## 4. Five ways to show

An editor gives each kind of Markdown one way to show:

| Way | Examples | How it shows | How it is edited |
|---|---|---|---|
| **Words** | the text itself | as it is | by typing |
| **Marks in a line** | bold, italic, links, code and formulas in a line | only what they do | the marks appear when the cursor touches them, and are edited as text |
| **Marks that start a line** | headings, lists, to-dos, quotes | as a dot, a box, a bar or a larger size | added and removed with keys; a to-do's box can be clicked |
| **Source blocks** | code blocks, Mermaid diagrams, formulas on their own lines | as the result | the source shows when the cursor goes in, and is edited as text |
| **Objects** | tables, pictures, properties, boards | always drawn | on the drawing itself |

Whether a block is a source block or an object depends on what its text records:

- **The drawing is worked out from the text**: a source block. A program lays out a Mermaid diagram, and what a person edits is the words, so the source shows when the cursor goes in.
- **The text records what a hand arranged**: an object. Each line of a board records where a shape is. Nobody wants to move a shape by editing its coordinates, so a board stays drawn and is edited as a drawing.

What an editor can't draw, it MUST show as written. It can't leave it out.

[Appendix A](#appendix-a-every-kind-of-markdown) goes through every kind of Markdown and says which way is its own.

## 5. Marks in a line

### 5.1 Only what is touched opens

The cursor **touches** an element when it is anywhere from right before its first mark to right after its last one, both ends included.

1. An element the cursor touches MUST show all of its marks.
2. An element it doesn't touch MUST hide its marks and show only what they do, also on the same line.

```show
a| **b** c => a b c
a |**b** c => a **b** c
a **b**| c => a **b** c
a **b** |c => a b c
a| [site](https://example.com) => a site
a [si|te](https://example.com) => a [site](https://example.com)
**a**| *b* `c` => **a** b c
```

3. An element inside another counts on its own: touching the outer one doesn't open the inner one.

```show
a **b *c|* d** => a **b *c* d**
a **b| *c* d** => a **b c d**
```

4. With a selection, what counts is what its two ends touch. An element that is selected whole, with both ends outside it, doesn't open.

```show
«a **b** c| => a b c
a **«b** c| => a **b** c
```

5. With several cursors, what any of them touches opens.
6. Marks do the same wherever they are: in a heading, an item, a quotation or a table's cell, and over more than one line.

```show
- a| **b** => - a b
a| **b⏎c** d => a b⏎c d
a **b|⏎c** d => a **b⏎c** d
```

7. A mark that does nothing is only a character, and shows. This includes one whose other half isn't typed yet.

```show
a| **b c => a **b c
2| * 3 * 4 => 2 * 3 * 4
a| [b] c => a [b] c
```

### 5.2 Moving and typing

1. Marks that show are ordinary characters. An arrow key passes them one at a time, and they can be typed and deleted.
2. Marks that are hidden MUST NOT take a step of their own. The cursor MUST NOT stop where it can't be seen.

```keys
a |**b** c [Right] => a *|*b** c
a **b*| c ["*"] => a **b**| c
a | c ["**b**"] => a **b**| c
```

3. The formatting shows as soon as the last mark is typed. The marks hide only when the cursor leaves.

### 5.3 With a selection

1. When a deleted selection cuts into an element, what is left of the element MUST keep its formatting, and so its marks.

```keys
x «a **bo|ld** b [Backspace] => x |**ld** b
x a **bo«ld** b| [Backspace] => x a **bo|**
```

2. When all the words of an element are deleted, an empty pair of marks SHOULD NOT stay behind.

```keys
a **«b|** c [Backspace] => a | c
```

3. A command such as bold, used again, takes the formatting away. The same words stay selected.

```keys
a «b| c [Mod+B] => a **«b|** c
a **«b|** c [Mod+B] => a «b| c
```

4. Typing over a selection follows the same rules as deleting it.

```keys
a **«b|** c ["x"] => a **x|** c
a «**b**| c ["x"] => a x| c
```

### 5.4 Across lines

1. Enter inside an element SHOULD leave both halves formatted, each with marks of its own. An element reaches over a line break only inside one paragraph, so in a list this is a MUST.

```keys
- **a|b** [Enter] => - **a**⏎- **|b**
```

2. When two lines become one, the marks that started the second line go with the line break. They mean nothing in the middle of a line.

```keys
a|⏎- b [Delete] => a|b
a|⏎## b [Delete] => a|b
```

### 5.5 Links

1. A link shows its words, and its address when the cursor touches it. So a plain click on a link edits it.
2. There MUST be a way to follow a link without changing the text, such as Mod and a click. In a read-only note a click follows it.

### 5.6 Input methods

Chinese, Japanese and Korean are written through an input method, which composes a word before it goes into the text.

1. Marks showing or hiding, and a file that changes, MUST NOT interrupt what is being composed.
2. The keys an input method uses, such as Enter to take a word, MUST NOT reach the rules of this specification.

## 6. Marks that start a line

A mark that starts a line says what the line is, not what it says. It is drawn as a dot, a box or a bar, or it makes a heading larger.

1. While such a mark is drawn or hidden, its characters MUST NOT be places for the cursor. From the end of the line above, the cursor takes one step to the start of this line's words.

```keys
text|⏎- item [Right] => text⏎- |item
text⏎- |item [Left] => text|⏎- item
```

2. Typing the mark turns the line into that kind. Backspace at the start of the words takes the mark away and leaves the words.

```keys
|a ["- "] => - |a
- |a [Backspace] => |a
## |a [Backspace] => |a
```

3. Enter goes on with the next item. On an empty item it ends the list.

```keys
- a| [Enter] => - a⏎- |
- a⏎- | [Enter] => - a⏎|
- [ ] a| [Enter] => - [ ] a⏎- [ ] |
> a| [Enter] => > a⏎> |
```

4. Tab and Shift+Tab change the level of an item, and the items under it go with it. The first item of a list has nothing to go under, and stays.

```keys
- a⏎- |b [Tab] => - a⏎  - |b
- a⏎  - |b [Shift+Tab] => - a⏎- |b
- a⏎- b|⏎  - c [Tab] => - a⏎  - b|⏎    - c
- |a [Tab] => - |a
```

5. In a list whose numbers count up, the numbers after an item added or removed change with it. Numbers that don't count up, such as years or `1.` on every item, MUST NOT change.

```keys
1. a|⏎2. b [Enter] => 1. a⏎2. |⏎3. b
1. a|⏎1. b [Enter] => 1. a⏎1. |⏎1. b
1. a⏎2. |b⏎3. c [Tab] => 1. a⏎   1. |b⏎2. c
```

6. A click on a to-do's box changes `[ ]` to `[x]`, or back, and nothing else. The cursor SHOULD NOT move.

7. A line can start with several marks, such as an item in a quotation. Enter goes on with all of them, and Backspace takes away the innermost.

```keys
> - a| [Enter] => > - a⏎> - |
> - |a [Backspace] => > |a
> > |a [Backspace] => > |a
```

8. Where an item or a heading can be folded, the fold is view state. When the cursor or a selection goes into it, it opens. A key pressed next to a fold MUST NOT delete what can't be seen: the first press opens it.

An editor MAY show the mark while the cursor is on its line, such as a heading's `#`. A mark that shows is ordinary text, edited as section 5 says.

## 7. Source blocks

1. While the cursor is elsewhere, the result shows: code in its colors, a diagram or a formula drawn.
2. When the cursor goes in, the source MUST show in the same place. When it leaves, the result shows again. For a code block the result is the code itself, and only the fences come and go.
3. In a note just opened with the cursor in a block, the block SHOULD stay drawn until the person moves the cursor.
4. When the source has a mistake and can't be drawn, the editor MUST say what is wrong or show the source. It can't leave an empty space.
5. A key pressed outside a block MUST NOT break its fences. With a broken fence, the rest of the note would turn into code.

```keys
{code}⏎|b [Backspace] => {code}|⏎b
```

6. One key pressed outside a block shown as a drawing MUST NOT delete it. The first press selects it, and the second deletes it.

```keys
{diagram}⏎|b [Backspace] => «{diagram}|⏎b
a|⏎{diagram}⏎b [Delete] => a⏎«{diagram}|⏎b
```

7. Marks inside a block's source are the block's own words. Typing there MUST NOT make bold, lists or links.

## 8. Objects

An object is always drawn. It doesn't turn into source when the cursor comes near. It has three states:

| State | How it looks | What the keyboard acts on | How to go on |
|---|---|---|---|
| **Drawn** | the drawing, table or picture | the text | go to it with an arrow key, or click it |
| **Selected** | outlined, with no cursor | the whole object | open it, or go past it |
| **Open** | edited where it is | what is in the object | Escape, or a click outside it |

### 8.1 Going to it

1. The cursor MUST NOT stop inside an object's source.
2. An arrow key that comes to an object on lines of its own SHOULD select it, and the next press goes past it. For a picture, the cursor MAY stop right before or after it, as it does with a large character.

```keys
a|⏎{board}⏎b [Down] => a⏎«{board}|⏎b
a|⏎{board}⏎b [Down Down] => a⏎{board}⏎|b
a|⏎{board}⏎b [Right] => a⏎«{board}|⏎b
a⏎{board}⏎|b [Up] => a⏎«{board}|⏎b
```

3. A selection MUST hold all of an object or none of it.

```keys
a|⏎{board}⏎b [Shift+Down Shift+Down] => a«⏎{board}⏎b|
```

### 8.2 With it selected

1. One key pressed outside an object MUST NOT delete it. The first press selects it, and the second deletes it.

```keys
a⏎{board}⏎|b [Backspace] => a⏎«{board}|⏎b
a⏎{board}⏎|b [Backspace Backspace] => a⏎|b
a|⏎{board}⏎b [Delete] => a⏎«{board}|⏎b
```

2. Typing with a hand-drawn object selected MUST NOT replace it. The words go on a new line below it, also while an input method is composing them.
3. Enter opens a line below it.

```keys
a⏎«{board}|⏎b ["x"] => a⏎{board}⏎x|⏎b
a⏎«{board}|⏎b [Enter] => a⏎{board}⏎|⏎b
```

4. There MUST be a way to write before an object that starts the note, after one that ends it, and between two that stand together. Properties are the exception: they only count at the start of the note, so nothing goes before them.

```keys
a⏎«{board}| [Down] => a⏎{board}⏎|
«{board}|⏎b [Up] => |⏎{board}⏎b
```

5. Copying a selected object gives its Markdown.
6. In a quotation or an item, a line the editor makes next to an object starts with the same marks, so that it stays in there. So does a line it adds to the object.

### 8.3 Opening it

1. An object MUST open where it is, without a switch to another view first. An editor MAY offer a larger view as well.
2. While an object is open, the text has no cursor, and no marks show anywhere else. **Only one place is edited at a time.**
3. Keys go to the open object. A command that means nothing there, such as a heading's shortcut on a board, MUST NOT change the text around it.
4. Each press of Escape goes back one level, and the last one goes back to the text.
5. After that, the cursor is on a line next to the object, which stays drawn. After a click outside the object, the cursor is where the click was.

### 8.4 Objects made of text

A table's cells and the values of properties are text themselves, so they needn't be selected and opened first:

1. A click puts the cursor where it was clicked. An arrow key goes from the text straight into the nearest cell, and out again at the other end.
2. The words in a cell are edited as section 5 says: the marks the cursor touches show, and the other cells stay as they are.
3. The editor MUST escape what would break the structure. A `|` typed in a cell is `\|` in the file and still `|` on screen. A property's value that YAML would read as something else gets quotes.
4. A value the editor can't edit in place, such as a list in a property, shows as written and MUST stay as it is.

## 9. Boards

A [board](https://github.com/handymd/board) is a `board` code block with one item a line: shapes, sticky notes, pictures, handwriting, mind maps and the lines between them. All of section 8 holds for it. This section is about an open board, and how what a hand does on the drawing becomes text.

### 9.1 What each action writes

| What you do | In the text |
|---|---|
| Open, close, select, pan, zoom | nothing changes |
| Move or resize an item | the position and the size in its line |
| Change the words in a shape | the words in quotes in its line |
| Change a color, a line's style or a text size | the options at the end of its line |
| Draw a new item, or connect two | one more line |
| Delete an item | its line goes, and so do its connections and its place in a group |

1. A line that wasn't changed MUST stay the same, character for character. This includes comments, blank lines and lines that can't be read.
2. [Section 14 of the Board format](https://github.com/handymd/board/blob/main/SPEC.md#14-writing-a-board-back) says how a changed line is written.

For example, `fix` dragged to the right:

```diff
 rect start 0,0 140x56 "Start"
 # ask Lina first
-rect fix 0,120 140x56 "Fix it"
+rect fix 200,120 140x56 "Fix it"
 start -> fix "yes"
```

3. A board can be written without positions, and the editor then places its items. Looking at it, opening it and panning it MUST NOT write those positions into the text. The first time a person arranges something, the positions the editor worked out are written too, since from then on a person decides where things are.

```diff
-capsule start "Start"
+capsule start 40,20 72x40 "Start"
 start -> fix "yes"
+round-rect fix 0,112 72x40 "fix"
```

### 9.2 One action is one change

1. A drag, some words typed in a shape, or a new color is one change from beginning to end. The text MUST be up to date when the action ends.
2. During the action the drawing follows the hand. The text MAY wait.
3. Escape in the middle of a drag puts the drawing back and leaves the text as it was.

### 9.3 The keyboard on a board

1. On an open board, letters MAY be shortcuts for tools. Writing starts with a double-click on a shape, or with a key the editor chooses.
2. While writing, the words are ordinary text with a cursor and a selection. A person sees the words, not how the file writes them: a line break is a line break and not `\n`, and a quote is a quote and not `\"`.
3. Escape goes from the inside out. It first ends the writing, then lets go of what is selected, then leaves the board.

### 9.4 Lines that can't be read

1. A line that can't be read MUST stay in the text, and the rest is drawn.
2. The editor SHOULD say how many lines can't be read, and where the first one is.
3. A board with nothing to draw shows as a card that says so, and can still be opened. This includes an empty board.
4. A board MUST NOT turn into source in the note because of a mistake. The source view is there for editing its source (section 14).

### 9.5 Changed somewhere else

While a board is open, another app, another device or an AI app may change the file.

1. The editor MUST draw the board from the new text. It MUST NOT write its own older copy over it.
2. What was selected SHOULD stay selected if it is still there. Items are matched by name.
3. If the editor can't tell which board it was, it leaves the board and goes back to the text.

## 10. The file

### 10.1 Looking doesn't change it

Opening, moving the cursor, selecting, scrolling, folding, zooming, going to the source view and saving MUST NOT change the text. Line endings, spaces at the end of a line, a byte order mark, and whether the last line ends with a line break stay as they were.

### 10.2 What an edit may change

An edit may change only:

1. The place the person edited.
2. What follows from it, which is only:
   - the numbers of the items after it in an ordered list (section 6)
   - escapes and quotes that keep the meaning, such as `\|` in a cell
   - blank lines that keep a new block apart from the paragraphs around it
   - the connections and the group members of an item deleted from a board (section 9)

Everything else MUST stay the same, character for character. An editor MUST NOT also change the list markers, realign a table, turn `_italic_` into `*italic*`, or wrap lines again.

An editor MAY replace what was just typed, such as an address that becomes a link. That MUST be a step of undo of its own, so that the person can have what they typed.

### 10.3 What stays out of it

View state MUST NOT be written to the file. The same goes for what an editor adds when it shows the text, such as the space between Chinese and Latin letters, or an arrow drawn for `->`.

### 10.4 Copying

The plain text of a copy MUST be the Markdown that was selected. When the selection cuts into an element, an editor MAY add the marks that are missing. It MAY also put formatted text on the clipboard for other apps.

### 10.5 Changed by another app

When another app has changed the file, the editor MUST show the new text or let the person choose. It MUST NOT overwrite it silently. The cursor SHOULD stay next to the words it was at.

### 10.6 Pasting

1. Pasted text is Markdown, and goes in as it is. Formatted text from another app MAY be turned into Markdown first.
2. In a code block, and in the source of a diagram or a formula, it goes in as plain text. In a cell or a shape's words, the editor escapes it (section 8.4).
3. Pasting is one step of undo.

### 10.7 Finding and replacing

1. Finding looks through the text. When it goes to a match that is hidden, in marks, a fold or a block's source, that place MUST open or be outlined, so that the person sees where the match is.
2. Replacing changes the matches and nothing else, and is one step of undo.

## 11. Undo

1. A note MUST have one undo history. Typing, changes in cells, to-dos checked and what is done on boards are all in it, and are undone in the order they happened.
2. One action on a board is one step (section 9.2). Words typed in one go are one step.
3. Undo puts back both the text and the selection from before the change.

```keys
a «b| c [Mod+B Mod+Z] => a «b| c
```

4. While an object is open, undo MAY stop at that object's own steps, so that the text doesn't change out of sight. Once the object is closed, those steps are still in the same history.
5. What another app changed SHOULD NOT be undone by undo.

## 12. Keeping the page still

Marks take up room when they show, so the words after a bold phrase move a little to the right. That comes with this way of editing, and this specification doesn't ask for them to stay still. But:

1. A click MUST put the cursor at the character that was under the pointer when it was clicked, even if the marks that then show move that character.
2. While a person drags to select, source blocks and objects SHOULD NOT switch between drawing and source. They can when the button is released.
3. A click SHOULD NOT scroll the note. When a block above it becomes taller or shorter, the line that was clicked SHOULD stay under the pointer.
4. An object SHOULD be as high open as it is drawn, so that the text below it doesn't move.

## 13. Touch and pen

1. Scrolling with a finger, pinching and the start of a long press MUST NOT move the cursor. A tap counts when the finger lifts.
2. While nobody is writing and the keyboard is down, marks SHOULD NOT show, and there is no cursor.
3. A finger that slides over a board that isn't open scrolls the note.
4. The first tap on an object MAY select it and the second open it.
5. A pen MAY draw on a board right away, without opening it first.

## 14. The source view and read-only

1. An editor MUST be able to show the source of the whole note. Nothing is hidden, drawn or folded there.
2. The source view has the same text, the same cursor and the same undo history as the usual view.
3. In a read-only note everything is drawn, and nothing opens when the cursor touches it. Selecting and copying work as usual.

## 15. What is up to each editor

Good editors differ here, and this specification doesn't ask them to be the same:

- whether a heading's `#` and other marks that start a line show while the cursor is on it
- how a code block's fences look when they show
- the color and the size of marks that show, and whether they are animated
- the shortcuts, and the tools for boards
- whether an object opens at the first press, or is selected first
- what Enter and Tab do in a table
- whether the `\` of an escape such as `\*` hides
- which characters show as another, such as `->` as an arrow
- whether HTML that isn't in appendix A is drawn or shows as written

## 16. Conformance

For each kind of Markdown it supports, an editor follows every MUST and MUST NOT of the sections about it. There are three levels, by what is supported:

| Level | What it covers |
|---|---|
| **Text** | sections 3 to 7 and 10 to 14. Tables and pictures may show as source blocks |
| **Objects** | also section 8 |
| **Boards** | also section 9, and it is a [core renderer](https://github.com/handymd/board/blob/main/SPEC.md#16-conformance) and a writer of the Board format |

Say it as "Seamless Markdown version 1, boards". An editor doesn't have to support every kind in appendix A. It says which ones it leaves out, and those show as written.

The `show` and `keys` examples are the tests. [`tests/examples.mjs`](tests/examples.mjs) gives them as JSON; see [`tests/README.md`](tests/README.md). Where an editor doesn't have a key or a kind of Markdown, leave that example out and say so.

## Appendix A. Every kind of Markdown

This is each kind of Markdown that [CommonMark](https://spec.commonmark.org), [GitHub](https://github.github.com/gfm/) and widely used extensions have, and the way it shows (section 4). An editor that supports a kind follows this. How the kind is written, and what counts as one, is for those specifications to say.

### A.1 In a line

| Kind | In the file | On screen, with the cursor elsewhere |
|---|---|---|
| Bold, italic | `**a**` `__a__` `*a*` `_a_` | the words, formatted |
| Strikethrough, highlight | `~~a~~` `==a==` | the words, formatted |
| Code | `` `a` `` | the code |
| Link | `[a](address "title")` | the words |
| Link with its address elsewhere | `[a][name]` `[a][]` `[a]` | the words, if the name has an address |
| Address | `<https://example.com>` | the address |
| Bare address | `https://example.com` | as written, and it can be followed |
| Link to a note | `[[Note]]` `[[Note\|words]]` | the note's name, or the words |
| Footnote | `[^1]` | the name, raised, if there is a footnote |
| Formula | `$a^2$` | drawn |
| Picture | `![a](address)` | an object (section 8) |
| HTML around words | `<u>` `<sub>` `<sup>` `<kbd>` `<mark>` `<b>` `<i>` `<s>` | the words, formatted |
| Line break | `<br>` | a new line |
| Entity | `&copy;` `&#169;` | the character |
| Escape | `\*` | the character, with or without its `\` |
| Comment | `<!-- a -->` | as written, faint. Hiding it would leave it out |
| Tag | `#tag` | as written, colored |

```show
a| _b_ ***c*** d => a b c d
a| ~~b~~ ==c== d => a b c d
a| `b` c => a b c
a| [b](https://example.com "title") c => a b c
a| [b][n] c⏎⏎[n]: https://example.com => a b c⏎⏎[n]: https://example.com
a [b|][n] c⏎⏎[n]: https://example.com => a [b][n] c⏎⏎[n]: https://example.com
a| <https://example.com> b => a https://example.com b
a| https://example.com b => a https://example.com b
a| [[Trip]] b => a Trip b
a [[Trip]]| b => a [[Trip]] b
|a[^1] b⏎⏎[^1]: c => a1 b⏎⏎[^1]: c
a[^1]| b⏎⏎[^1]: c => a[^1] b⏎⏎[^1]: c
H<sub>2</sub>O| => H2O
a| <u>b</u> <kbd>K</kbd> c => a b K c
a <u>b|</u> c => a <u>b</u> c
a| <br> b => a ⏎ b
a| &copy; b => a © b
a &copy;| b => a &copy; b
a| <!-- b --> c => a <!-- b --> c
a| $5 and $6 => a $5 and $6
```

### A.2 At the start of a line

| Kind | In the file | On screen |
|---|---|---|
| Heading | `# a` to `###### a` | larger |
| Heading with a line under it | `a`, then `===` or `---` | larger. The line under it shows when the cursor touches the heading |
| Bullet | `- a` `* a` `+ a` | a dot |
| Number | `1. a` `1) a` | the number |
| To-do | `- [ ] a` `- [x] a` | a box |
| Quotation | `> a` | a bar |
| Callout | `> [!NOTE]` | its name, which shows as written when the cursor touches it |
| Footnote's text | `[^1]: a` | as written |
| A link's address | `[name]: address` | as written |

The next item keeps the mark the list has:

```keys
* a| [Enter] => * a⏎* |
+ a| [Enter] => + a⏎+ |
1) a| [Enter] => 1) a⏎2) |
> [!NOTE]⏎> a| [Enter] => > [!NOTE]⏎> a⏎> |
```

### A.3 Blocks

| Kind | In the file | Way |
|---|---|---|
| Code | between ` ``` ` or `~~~`, of three or more | source block |
| Code by indentation | four spaces before each line | source block that has no fences to hide |
| Diagram | a `mermaid` code block | source block |
| Formula | between `$$`, or a `math` code block | source block |
| Line across | `---` `***` `___` | source block, drawn as a line |
| Table | rows with `\|` | object |
| Picture on its own line | `![a](address)` | object |
| Properties | YAML between `---` at the start of the note | object |
| Board | a `board` code block | object |
| HTML block | `<details>`, `<div>` and others | source block, or as written |

A block in a quotation or an item is the same kind of block, and is edited in the same way. The marks before its lines belong to the quotation or the item, and stay there.

```keys
---⏎|b [Backspace] => «---|⏎b
> ```⏎> a|⏎> ``` [Enter] => > ```⏎> a⏎> |⏎> ```
> ```⏎> a⏎> |b⏎> ``` [Backspace] => > ```⏎> a|b⏎> ```
> ```⏎> a⏎> ```|⏎> b [Delete] => > ```⏎> a⏎> ```⏎> |b
```
