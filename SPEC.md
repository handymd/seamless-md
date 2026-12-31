# Seamless Markdown: how it is edited

**Status:** draft of version 1, 2026-12-30. The [playground](playground/) and the development version of [handy.md](https://handy.md) pass every example. Details can change until version 1 is published.

**Contents**

1. [What Seamless Markdown is](#1-what-seamless-markdown-is)
2. [Conventions](#2-conventions)
3. [One text](#3-one-text)
4. [Which marks show, and why](#4-which-marks-show-and-why)
   - [Two questions](#41-two-questions) and [five classes](#42-five-classes)
   - Every kind of Markdown: [words](#43-words), [inline marks](#44-inline-marks), [line marks](#45-line-marks), [source blocks](#46-source-blocks), [objects](#47-objects)
   - [What a code block's language does](#48-what-a-code-blocks-language-does), and [a kind that isn't listed](#49-a-kind-that-isnt-listed)
5. [Inline marks](#5-inline-marks)
6. [Line marks](#6-line-marks)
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

Appendix A. [Index by the specifications](#appendix-a-index-by-the-specifications)

## 1. What Seamless Markdown is

Seamless Markdown is a way of editing Markdown: what you see on screen depends on the Markdown in the file and where the cursor is. The editor works on that file directly and keeps no separate formatted copy.

It has five rules:

- **You edit the formatted text itself.** There is no preview pane, and no switching between editing and reading.
- **A mark shows when you need it, and only then.** Where the formatted text can't tell you what a mark says, or let you change it, the mark comes back at the cursor: the asterisks of a bold phrase, the address of a link, the source of a diagram. Where it can, the mark stays away: a box stands for a to-do's `[ ]`, a bar for a quotation's `>`, a grid for a table's `|`. [Section 4](#4-which-marks-show-and-why) goes through every kind.
- **Only what the cursor touches opens up.** Other formatting on the same line stays as it is.
- **The file is never reformatted.** Opening it, moving the cursor and saving change nothing. An edit changes that spot and what follows from it, such as the numbers of the list items after it.
- **Hidden marks don't get in the way.** One press of an arrow key moves the cursor one step, and deleting never leaves half a mark behind.

| Kind of editor | Marks and the file |
|---|---|
| Source editor | Marks always show. Some have a preview beside the text, or switch the whole note between writing and reading. The file is what you typed |
| WYSIWYG | Marks never show. Some editors rewrite the whole Markdown file when they save |
| Live preview | Marks hide, and come back at the cursor. Which ones come back, how much opens with them, and what a save changes differ from editor to editor |
| Seamless Markdown | Live preview with those three settled. A mark comes back where the formatted text isn't enough, only what the cursor touches opens, and the file is what you typed |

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
- `{board}`, `{diagram}` and `{code}` each stand for a whole board, diagram or code block, from its opening fence to its closing one. `{table}` stands for a table, from its first `|` to its last.
- `«{board}|` is a board selected. The cursor may be at either end then, as nothing on screen shows which.
- In a `show` example, the text and the cursor are on the left, and what is on screen is on the right.
- In a `keys` example, the text before is on the left, the keys pressed in turn are in `[ ]`, and the text after is on the right. Typed text is in quotes. `Mod` is ⌘ on a Mac and Ctrl elsewhere.

## 3. One text

An editor holds one document, which is the text.

1. What is on screen MUST be worked out from three things: the text, the cursor or the selection, and the view state. The view state is what only concerns how you look at the note, such as folds, the scroll position and a board's zoom.
2. An editor MUST NOT keep a formatted document of its own and make Markdown from it. A cache kept for speed is fine, as long as it can be thrown away and worked out from the text again.
3. Every edit is a change to the text: typing, a shortcut, a change in a table's cell, a shape dragged on a board.

So when two editors have the same file, or a person and an AI app take turns at it, neither loses what the other wrote.

## 4. Which marks show, and why

Some of Markdown's marks come back when the cursor is near, and others never do: the asterisks of a bold phrase do, and a quotation's `>` doesn't. This section says which are which, and why.

### 4.1 Two questions

A mark has two jobs. It **says** something, such as that a line is quoted. And it is what you **change** when it should say something else. So ask two questions about each kind of Markdown:

1. Does what is drawn say everything that the mark says?
2. Can you change it right there, on what is drawn?

**When both answers are yes, the mark has nothing left to do, and it stays away. When one is no, it comes back at the cursor.**

| Kind | 1. Does the drawing say it all? | 2. Can you change it there? | The mark |
|---|---|---|---|
| Bold, `**a**` | No. Bold letters don't show where the bold ends, so you can't tell whether the next letter will be bold | Only with a shortcut | comes back |
| Link, `[a](address)` | No. The address isn't on screen | No | comes back |
| Quotation, `> a` | Yes. The bar says that the line is quoted, and two bars that it is quoted twice | Yes. Backspace at the start of its words takes one away | stays away |
| To-do, `- [ ] a` | Yes. The box says that it is a to-do, and whether it is done | Yes. Click the box | stays away |
| Table, `\| a \| b \|` | Yes. The grid says where each cell starts and ends | Yes. Write in the cell | stays away |
| Mermaid diagram | Yes | No. A program decides where the boxes go, so moving one has nothing in the file to change | comes back |
| Board | Yes | Yes. Each shape is a line of the file, so moving one changes that line | stays away |

### 4.2 Five classes

The answers, and whether the thing is part of a line or a block of its own, give four classes:

| | The marks come back | The marks stay away |
|---|---|---|
| **Part of a line** | **Inline marks**: bold, links, code in a line | **Line marks**: headings, lists, to-dos, quotations |
| **A block of its own** | **Source blocks**: code, Mermaid diagrams, formulas | **Objects**: tables, pictures, properties, boards |

The fifth is **words**: text that has nothing to draw, and always shows as it is written.

| Class | What comes back | How it is changed | Rules |
|---|---|---|---|
| **Words** | nothing was hidden | by typing | |
| **Inline marks** | the marks of the one element that the cursor touches | the marks are text while they show | [section 5](#5-inline-marks) |
| **Line marks** | nothing. The mark is drawn as a sign: a dot, a box, a bar, a larger size | with keys at the start of the words, or on the sign | [section 6](#6-line-marks) |
| **Source blocks** | the whole source, when the cursor goes in | the source is text while it shows | [section 7](#7-source-blocks) |
| **Objects** | nothing | on the drawing: in a cell, on a shape | [section 8](#8-objects), and [section 9](#9-boards) for boards |

1. An editor MUST give each kind of Markdown it supports the class it has in 4.3 to 4.7. Only [section 16](#16-conformance) makes exceptions.
2. A kind has the same class everywhere: in a paragraph, an item, a quotation or a table's cell.
3. What an editor can't draw, it MUST show as written. It can't leave it out.

### 4.3 Words

**Always as written.** Either there is no mark, or nothing could be drawn in its place that says as much.

| Kind | In the file | On screen |
|---|---|---|
| Text | `a` | as it is |
| End of a line | a line break in a paragraph | a new line, where the file has one. An editor doesn't join the lines as a web page does, or the cursor would have no place that matches the file |
| Line break by hand | two spaces, or `\`, at the end of a line | a new line. The `\` shows |
| Empty line | an empty line | an empty line, where the cursor can be |
| Bare address | `https://example.com` | the address, which can be followed |
| Tag | `#tag` | the tag, often in a color of its own |
| Comment | `<!-- a -->` | as written, faint. Hidden, nobody would know that it is there |
| A link's address | `[name]: address` | as written. The line says nothing else |
| A footnote's text | `[^1]: a` | as written |
| A mark that does nothing | `2 * 3`, `$5`, `**a` | as written. It is only a character |
| What the editor doesn't support | | as written |

```show
a| https://example.com b => a https://example.com b
a| <!-- b --> c => a <!-- b --> c
a| $5 and $6 => a $5 and $6
a|⏎⏎[n]: https://example.com => a⏎⏎[n]: https://example.com
```

### 4.4 Inline marks

**They come back at the cursor.** An inline mark goes around some words and changes how they look. The look doesn't say where it starts and ends, or what it was made from. So when the cursor touches the element, its marks show, and you see what the next letter will be part of.

Only that one element opens, since the others are as clear as they were.

| Kind | In the file, and at the cursor | On screen, with the cursor elsewhere | What the screen alone doesn't say |
|---|---|---|---|
| Bold | `**a**` `__a__` | **a** | where it ends |
| Italic | `*a*` `_a_` | *a* | where it ends |
| Strikethrough | `~~a~~` | ~~a~~ | where it ends |
| Highlight | `==a==` | the words, highlighted | where it ends |
| Code | `` `a` `` | the code, in its own font | where it ends |
| HTML around words | `<u>` `<sub>` `<sup>` `<kbd>` `<mark>` `<b>` `<i>` `<s>` | the words, formatted | where it ends, and which tag it is |
| Link | `[a](address "title")` | the words | the address and the title |
| Link with its address elsewhere | `[a][name]` `[a][]` `[a]` | the words, if the name has an address | the name |
| Address in brackets | `<https://example.com>` | the address | where it ends |
| Link to a note | `[[Note]]` `[[Note\|words]]` | the note's name, or the words | which note it is |
| Footnote | `[^1]` | the name, raised, if there is such a footnote | that it is a footnote, and not a power |
| Callout's name | `[!NOTE]` | the name | how it is written |
| Formula in a line | `$a^2$` | the formula, drawn | its LaTeX |
| Line break by tag | `<br>` | a new line | that the line goes on in the file |
| Entity | `&copy;` `&#169;` | the character | the name or the number |
| Emoji by name | `:smile:` | the emoji | the name |
| Escape | `\*` | the character. Its `\` MAY show | why the character does nothing |

```show
a| _b_ ***c*** d => a b c d
a| ~~b~~ ==c== d => a b c d
a| `b` c => a b c
a| [b](https://example.com "title") c => a b c
a| [b][n] c⏎⏎[n]: https://example.com => a b c⏎⏎[n]: https://example.com
a [b|][n] c⏎⏎[n]: https://example.com => a [b][n] c⏎⏎[n]: https://example.com
a| <https://example.com> b => a https://example.com b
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
```

### 4.5 Line marks

**They are drawn as a sign, and stay so.** A line mark says what the whole line is. It stands before the words, so there is never a doubt whether the next letter is inside it. The sign says what the mark says, and takes its place: a bar is a `>`, and a box is a `[ ]`.

Showing the mark as well would only cost something. Every line of a list or a quotation has one, so the words would jump on each line that the cursor goes through.

| Kind | In the file | On screen | How it is changed |
|---|---|---|---|
| Quotation | `> a` | a bar for each level, also beside a line that goes on with it and has no `>` of its own | Backspace at the start of the words takes one level away |
| Callout | `> [!NOTE]`, then `> a` | a bar, and the name, which is an [inline mark](#44-inline-marks) | as a quotation |
| To-do | `- [ ] a` `- [x] a` | a box, empty or checked | click the box |
| Bullet | `- a` `* a` `+ a` | a dot. Which of the three it is makes no difference, and the file keeps it | Backspace takes it away |
| Number | `1. a` `1) a` | the number | the numbers after an edit follow |
| Level of an item | the spaces before its mark | how far in it is | Tab and Shift+Tab |
| Heading | `# a` to `###### a` | larger words | Backspace takes it away |
| `#` after a heading's words | `# a #` | nothing, or as written | as text, when the cursor touches the heading |
| Heading with a line under it | `a`, then `===` or `---` | larger words | as the heading above, or on the line under it |
| Line across | `---` `***` `___` | a line | the first Backspace after it selects it, and the second deletes it |

Three of them say a little less than the others, or have no words to stand before. For these an editor MAY show the mark while the cursor is on the line:

- **A heading**, since a size says only roughly which of six levels it is.
- **The line under a heading**, since it is a line of the file with nothing else on it. It shows when the cursor touches the heading.
- **A line across**, for the same reason.

```keys
* a| [Enter] => * a⏎* |
+ a| [Enter] => + a⏎+ |
1) a| [Enter] => 1) a⏎2) |
> [!NOTE]⏎> a| [Enter] => > [!NOTE]⏎> a⏎> |
---⏎|b [Backspace] => «---|⏎b
```

### 4.6 Source blocks

**The whole source comes back when the cursor goes in.** What is drawn was worked out from the text by a program. Nothing in the drawing can be moved by hand, since the file has no place to write that down. What a person changes is the words, so the words come back.

They come back all at once, unlike inline marks: a box in a diagram isn't one piece of its source that could open alone. While the source of a formula is open, its drawing stays beside it ([section 7](#7-source-blocks)).

| Kind | In the file | On screen, with the cursor elsewhere | Why the source is needed |
|---|---|---|---|
| Code | between ` ``` ` or `~~~`, of three or more | the code in its colors. It is its own source, so only the fences come and go | the fence says which language it is |
| Code by indentation | four spaces before each line | the code. It has no fences | |
| Mermaid diagram | a `mermaid` code block | the diagram | a program placed the boxes |
| Formula | between `$$`, or a `math` code block | the formula | a program placed the signs |
| HTML block | `<details>`, `<div>` and others | drawn, or as written | its tags don't show |

```keys
> ```⏎> a|⏎> ``` [Enter] => > ```⏎> a⏎> |⏎> ```
> ```⏎> a⏎> |b⏎> ``` [Backspace] => > ```⏎> a|b⏎> ```
> ```⏎> a⏎> ```|⏎> b [Delete] => > ```⏎> a⏎> ```⏎> |b
```

### 4.7 Objects

**They stay drawn, and are edited on the drawing.** Each part of an object is one piece of its text: a cell is what stands between two `|`, and a shape on a board is one line. So whatever is changed on the drawing, the editor knows what to write, and where.

Its source would be of less use than the drawing. The `|` of a table seldom line up, and nobody wants to move a shape by editing its coordinates.

| Kind | In the file | On screen | A part of it, and its text |
|---|---|---|---|
| Table | rows with `\|` | a grid | a cell is what stands between two `\|` |
| Picture | `![a](address)` | the picture | it is one part, and is selected, moved and deleted whole |
| Properties | YAML between `---` at the start of the note | names and values | a value is the rest of its line |
| Board | a `board` code block | the drawing | a shape or a connection is one line |
| Another note or file | `![[Note]]` | what is in it | it is one part, as a picture is |

A block in a quotation or an item has the same class as elsewhere. The marks before its lines belong to the quotation or the item, and stay there.

### 4.8 What a code block's language does

A fence says only that its words aren't Markdown. The first word after it, the language, says what they are, and that decides what shows:

| The language | Class | What shows |
|---|---|---|
| none, or one that is read as text, such as `js` or `python` | source block | the code, since the code is what a reader wants to see |
| one that a program draws, such as `mermaid` or `math` | source block | the drawing, since the text describes a drawing. The source comes back at the cursor |
| one that records what a hand arranged, such as `board` | object | the drawing, which is edited itself |

1. An editor MUST go by the language, and MUST NOT guess from the words. So Mermaid's text in a block called `text` stays text, which is how a note can show it.
2. A language the editor can't draw shows as code.
3. A block without its closing fence SHOULD show as code until it has one. Somebody may still be typing it.
4. The drawing MUST NOT be saved in the note. It is worked out from the text each time.

### 4.9 A kind that isn't listed

Every editor adds something of its own. Ask the two questions of 4.1:

- A color written as `#ff8800` and shown with a small square beside it: nothing is hidden, so it is **words**.
- A date such as `@today`, shown as "Monday": the screen doesn't say how it is written. It is part of a line, so it has **inline marks**.
- A priority such as `(A)` at the start of a to-do, shown as a colored flag that can be clicked: a **line mark**.
- A chart worked out from numbers in a code block: nobody can drag a bar without inventing a number, so it is a **source block**.
- A calendar in which each event is a line, and dragging an event changes the date in its line: an **object**.

## 5. Inline marks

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

8. A formula in a line shows its source, and its drawing stays beside it, as [section 7](#7-source-blocks) says.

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

## 6. Line marks

A line mark says what its line is. It is drawn as a sign, such as a dot, a box or a bar, or it makes a heading larger, and it stays so while the cursor is on the line. [Section 4.5](#45-line-marks) lists them, and says why.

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

9. A mark drawn as a dot, a number, a box or a bar SHOULD stay so while the cursor is on its line. For a heading, the line under one and a line across, the editor MAY show the mark then. A mark that shows is ordinary text, edited as section 5 says.

## 7. Source blocks

1. While the cursor is elsewhere, the result shows: code in its colors, a diagram or a formula drawn.
2. When the cursor goes in, the source MUST show in the same place. When it leaves, the result shows again. For a code block the result is the code itself, and only the fences come and go.
3. In a note just opened with the cursor in a block, the block SHOULD stay drawn until the person moves the cursor.
4. When the source has a mistake and can't be drawn, the editor MUST say what is wrong or show the source. It can't leave an empty space.
5. A key pressed outside a block MUST NOT break its fences. With a broken fence, the rest of the note would turn into code.

```keys
{code}⏎|b [Backspace] => {code}|⏎b
```

6. One key pressed outside a block shown as a drawing MUST NOT delete it. The first press selects it, and the second deletes it. The first press MAY open its source instead.

```keys
{diagram}⏎|b [Backspace] => «{diagram}|⏎b
a|⏎{diagram}⏎b [Delete] => a⏎«{diagram}|⏎b
```

7. Marks inside a block's source are the block's own words. Typing there MUST NOT make bold, lists or links.

LaTeX is hard to write without seeing what it becomes. So the drawing of a formula stays while its source is open. This isn't a preview of the note: it shows the one formula that the cursor is in, and goes when the cursor leaves.

8. While the source of a formula is open, the editor SHOULD show its drawing beside it, and draw it again as the source changes. This goes for a formula in a line as well. A diagram MAY have its drawing beside its source too, but is often too large for it.
9. A drawing beside its source SHOULD NOT move the text, neither when it appears nor when it changes. It can float over the words around it. It SHOULD NOT cover the cursor, or the words that an input method offers.
10. While a formula is half written and can't be drawn, its last drawing SHOULD stay, and the editor SHOULD wait for a pause before it says what is wrong. It MAY close what is still open, such as a brace, to draw what is there. What it adds for that MUST NOT go into the text.
11. A click on a sign in the drawing of a formula SHOULD put the cursor at that sign in the source, whether the source was open or not.

## 8. Objects

An object is always drawn. It doesn't turn into source when the cursor comes near, for the reasons in [section 4.7](#47-objects). It has three states:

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
7. What the drawing leaves out, such as a picture's address and its description, SHOULD be there to see and change while the object is selected. The source view always has it (section 14).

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
5. GitHub's Markdown reads a line right under a table as one more row, also when it has no `|`. Words written on that line MUST get an empty line above them, so that every app reads them as what they are: text below the table.

```keys
{table}⏎|⏎b ["x"] => {table}⏎⏎x|⏎b
{table}⏎| ["x"] => {table}⏎⏎x|
```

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

An editor MAY replace what was just typed, such as an address that becomes a link, or add what closes it, such as the second `$$` of a formula. That MUST be a step of undo of its own, so that the person can have what they typed.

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

- whether a heading's `#`, the line under a heading and a line across show their marks while the cursor is on them
- how a code block's fences look when they show
- whether the drawing beside a formula's source is above it or below it, and whether a formula as plain as `$x$` has one
- the color and the size of marks that show, and whether they are animated
- the shortcuts, and the tools for boards
- whether an object opens at the first press, or is selected first
- what Enter and Tab do in a table
- whether the `\` of an escape such as `\*` hides
- which characters show as another, such as `->` as an arrow
- whether an HTML block, and a tag that isn't in section 4.4, is drawn or shows as written

## 16. Conformance

For each kind of Markdown it supports, an editor follows every MUST and MUST NOT of the sections about it. There are three levels, by what is supported:

| Level | What it covers |
|---|---|
| **Text** | sections 3 to 7 and 10 to 14. Tables and pictures may show as source blocks |
| **Objects** | also section 8 |
| **Boards** | also section 9, and it is a [core renderer](https://github.com/handymd/board/blob/main/SPEC.md#16-conformance) and a writer of the Board format |

Say it as "Seamless Markdown version 1, boards". An editor doesn't have to support every kind in section 4. It says which ones it leaves out, and those show as written.

The `show` and `keys` examples are the tests. [`tests/examples.mjs`](tests/examples.mjs) gives them as JSON; see [`tests/README.md`](tests/README.md). Where an editor doesn't have a key or a kind of Markdown, leave that example out and say so.

To find out where an editor stands without running its code, use [the evaluation](evaluate/README.md). It has cases to try in any editor, and prompts for an AI agent that tries them.

## Appendix A. Index by the specifications

Every section of [CommonMark 0.31.2](https://spec.commonmark.org/0.31.2/) and of the extensions in [GitHub's Markdown](https://github.github.com/gfm/) that is about something you can write, and the class it has here.

| In the specification | Class | See |
|---|---|---|
| **CommonMark** | | |
| Tabs | words, or part of the mark they stand before | [4.5](#45-line-marks) |
| Backslash escapes | inline marks | [4.4](#44-inline-marks) |
| Entity and numeric character references | inline marks | [4.4](#44-inline-marks) |
| Thematic breaks | line marks | [4.5](#45-line-marks) |
| ATX headings | line marks | [4.5](#45-line-marks) |
| Setext headings | line marks | [4.5](#45-line-marks) |
| Indented code blocks | source blocks | [4.6](#46-source-blocks) |
| Fenced code blocks | source blocks, or objects | [4.8](#48-what-a-code-blocks-language-does) |
| HTML blocks | source blocks, or words | [4.6](#46-source-blocks) |
| Link reference definitions | words | [4.3](#43-words) |
| Paragraphs | words | [4.3](#43-words) |
| Blank lines | words | [4.3](#43-words) |
| Block quotes | line marks | [4.5](#45-line-marks) |
| List items | line marks | [4.5](#45-line-marks) |
| Lists | line marks | [4.5](#45-line-marks) |
| Code spans | inline marks | [4.4](#44-inline-marks) |
| Emphasis and strong emphasis | inline marks | [4.4](#44-inline-marks) |
| Links | inline marks | [4.4](#44-inline-marks) |
| Images | objects | [4.7](#47-objects) |
| Autolinks | inline marks | [4.4](#44-inline-marks) |
| Raw HTML | inline marks. Comments are words | [4.4](#44-inline-marks) |
| Hard line breaks | words | [4.3](#43-words) |
| Soft line breaks | words | [4.3](#43-words) |
| Textual content | words | [4.3](#43-words) |
| **GitHub's extensions** | | |
| Tables | objects | [4.7](#47-objects) |
| Task list items | line marks | [4.5](#45-line-marks) |
| Strikethrough | inline marks | [4.4](#44-inline-marks) |
| Autolinks | words | [4.3](#43-words) |
| Disallowed Raw HTML | words | [4.3](#43-words) |
| Footnotes | inline marks. Their texts are words | [4.4](#44-inline-marks) |
| Alerts | line marks. Their names are inline marks | [4.4](#44-inline-marks) |
| Formulas | inline marks, or source blocks | [4.4](#44-inline-marks), [4.6](#46-source-blocks) |
| Mermaid diagrams | source blocks | [4.8](#48-what-a-code-blocks-language-does) |
| **What many notes add** | | |
| Highlights, links to notes, emoji by name | inline marks | [4.4](#44-inline-marks) |
| Tags | words | [4.3](#43-words) |
| Properties | objects | [4.7](#47-objects) |
| Boards | objects | [4.7](#47-objects), [section 9](#9-boards) |
| Other notes in a note | objects | [4.7](#47-objects) |
