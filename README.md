# Seamless Markdown

**A specification of how Markdown is edited when you write in the formatted text itself, and the file stays plain Markdown.**

[Specification](SPEC.md) · [Playground](https://handymd.github.io/seamless-md/playground/) · [Evaluate an editor](evaluate/README.md) · [Tests](tests/README.md) · [Board format](https://github.com/handymd/board) · [handy.md](https://handy.md)

> **Status: draft of version 1.** Details can change until version 1 is published.

What you see depends on the Markdown in the file and where the cursor is. Touch a bold phrase, and its asterisks appear. Move away, and they hide:

| In the file, with the cursor at `▏` | On screen |
|---|---|
| `▏Pack the **tent** and the *map*` | Pack the **tent** and the *map* |
| `Pack the **te▏nt** and the *map*` | Pack the `**tent**` and the *map* |

A drawing works the same way. A [board](https://github.com/handymd/board) is lines of text in the file and a drawing on screen. Drag a shape, and one line changes:

```diff
 rect start 0,0 140x56 "Start"
-rect fix 0,120 140x56 "Fix it"
+rect fix 200,120 140x56 "Fix it"
 start -> fix "yes"
```

## Which marks show, and why

The asterisks of a bold phrase come back at the cursor. A quotation's `>`, a to-do's `[ ]` and a table's `|` never do. Two questions about each mark decide it:

1. Does what is drawn say everything that the mark says?
2. Can you change it right there, on what is drawn?

When both answers are yes, the mark stays away. When one is no, it comes back at the cursor.

| Kind | 1. Does the drawing say it all? | 2. Can you change it there? | The mark |
|---|---|---|---|
| Bold, `**a**` | No. Bold letters don't show where the bold ends | Only with a shortcut | comes back |
| Link, `[a](address)` | No. The address isn't on screen | No | comes back |
| Quotation, `> a` | Yes, with a bar | Yes, with Backspace at the start of its words | stays away |
| To-do, `- [ ] a` | Yes, with a box | Yes. Click it | stays away |
| Table, `\| a \| b \|` | Yes, with a grid | Yes. Write in a cell | stays away |
| Mermaid diagram | Yes | No. A program places the boxes, and the file has nowhere to write that you moved one | comes back |
| Board | Yes | Yes. Each shape is a line of the file | stays away |

So everything in Markdown is in one of five classes:

| Class | In the file | When the cursor comes |
|---|---|---|
| [**Words**](SPEC.md#43-words) | `text` `https://example.com` `#tag` `<!-- comment -->` `[name]: address` `[^1]: text` | nothing changes, since nothing was hidden |
| [**Inline marks**](SPEC.md#44-inline-marks) | `**bold**` `*italic*` `~~struck~~` `==highlight==` `` `code` `` `[link](address)` `[[note]]` `[^1]` `$a^2$` `<u>underline</u>` `&copy;` `\*` | the marks of the one element it touches come back |
| [**Line marks**](SPEC.md#45-line-marks) | `# heading` `- bullet` `1. number` `- [ ] to-do` `> quotation` `> [!NOTE]` `---` | nothing changes. They stay a sign, and are changed with keys or on the sign |
| [**Source blocks**](SPEC.md#46-source-blocks) | ```` ```js ```` ```` ```mermaid ```` `$$` and other blocks of formulas, `<details>` and other blocks of HTML | the whole source comes back |
| [**Objects**](SPEC.md#47-objects) | `\| table \|` `![picture](address)` ```` ```board ```` and the properties at the start of a note | nothing changes. They are edited on the drawing |

[Section 4 of the specification](SPEC.md#4-which-marks-show-and-why) goes through every kind one by one: what is in the file, what is on screen, and why. It also says [what the language of a code block decides](SPEC.md#48-what-a-code-blocks-language-does), and how to find the class of [a kind that isn't listed](SPEC.md#49-a-kind-that-isnt-listed). An [index](SPEC.md#appendix-a-index-by-the-specifications) has each section of CommonMark and of GitHub's Markdown.

## Five rules

1. **You edit the formatted text itself.** There is no preview pane, and no switching between editing and reading.
2. **A mark shows when you need it, and only then.** The two questions above say when.
3. **Only what the cursor touches opens up.**
4. **The file is never reformatted.** Looking changes nothing. An edit changes that spot and what follows from it.
5. **Hidden marks don't get in the way.** The cursor never stops in one, and deleting never leaves half of one.

## Playground

**[Open the playground](https://handymd.github.io/seamless-md/playground/)**: a small editor that follows the specification, with the file beside it. What you write there stays in the page and is gone when you close it.

![The playground: the formatted note on the left, with a board being edited, and its Markdown file on the right, where one line is highlighted](playground/playground.png)

- **The note** is on the left. Write in it, check a to-do, go through a table with the arrow keys, or click the board and drag a shape.
- **The file** is on the right, with the lines your last edit changed. Write there too: it stands for another app that changes the same file.
- **Every kind of Markdown**, in the first menu, is a note with the five classes in turn. The line below the note names what the cursor is in, and says why its marks show or don't.
- **Examples of the rules** opens each example of the specification. Press its keys yourself, or let the page press them.

To run it on your computer, with [Node.js](https://nodejs.org) 22 or later and nothing to install, start `node playground/serve.mjs` and open http://127.0.0.1:4174/.

It is meant to be read as well: [`rules.mjs`](playground/rules.mjs) is what the keys do, [`board-text.mjs`](playground/board-text.mjs) is what each action on a board writes, and neither knows about the screen. It leaves some things out:

- Headings and lists don't fold, and there is one cursor.
- Blocks of HTML show as written, and so does a block on the same line as an item's mark, such as `` - ```js ``.
- In a note's properties, only plain values can be edited. For names and lists, use the file on the right. The same goes for a picture's address and description.

## Evaluate an editor

[The evaluation](evaluate/README.md) finds out whether an editor is a Seamless Markdown editor, and where it falls short. It has 47 cases to try by hand, in any editor and without its code, and two prompts for an AI agent: one tries the cases in the editor, and one reads the editor's code. The result is a verdict, the cases that failed, and what they say about the editor.

## Why write it down

[CommonMark](https://commonmark.org) says how Markdown is read. We know of no standard for how it is edited when its marks hide, and editors that look alike differ in what opens, where the cursor stops, and what a save changes. The specification settles the parts that can lose someone's work or surprise their hands, and [leaves the rest to each editor](SPEC.md#15-what-is-up-to-each-editor).

## Implementing it

There are [three levels](SPEC.md#16-conformance): **text**, **objects** and **boards**. The [examples in the specification are tests](tests/README.md) that a script gives you as JSON. Besides what shows, the specification covers [the file](SPEC.md#10-the-file), [undo](SPEC.md#11-undo), [keeping the page still](SPEC.md#12-keeping-the-page-still) and [touch](SPEC.md#13-touch-and-pen).

| Name | Level | License |
|---|---|---|
| [handy.md](https://handy.md), a notes app | boards, in its development version, except [writing right under a table](SPEC.md#84-objects-made-of-text) | closed source |
| [The playground](playground/), an example | boards, except what it [leaves out](#playground) | Apache 2.0 |

## How it changes

handy.md started this specification and looks after it. Each change to a rule changes its examples too. Changes are discussed in [issues](../../issues).

## License

[Apache License 2.0](LICENSE). It covers everything in this repository except the [code from elsewhere](playground/vendor/README.md) in the playground, and doesn't grant rights to the handy.md name or icon.
