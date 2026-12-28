# Seamless Markdown

**A specification of how Markdown is edited when you write in the formatted text itself, and the file stays plain Markdown.**

[Specification](SPEC.md) · [Playground](https://handymd.github.io/seamless-md/playground/) · [Tests](tests/README.md) · [Board format](https://github.com/handymd/board) · [handy.md](https://handy.md)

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

## Five rules

1. **You edit the formatted text itself.** There is no preview pane, and no switching between editing and reading.
2. **You can change every mark.** Marks in a line appear at the cursor, marks that start a line change with keys, and tables and boards are edited in place.
3. **Only what the cursor touches opens up.**
4. **The file is never reformatted.** Looking changes nothing. An edit changes that spot and what follows from it.
5. **Hidden marks don't get in the way.** The cursor never stops in one, and deleting never leaves half of one.

## Playground

**[Open the playground](https://handymd.github.io/seamless-md/playground/)**: a small editor that follows the specification, with the file beside it. What you write there stays in the page and is gone when you close it.

![The playground: the formatted note on the left, with a board being edited, and its Markdown file on the right, where one line is highlighted](playground/playground.png)

- **The note** is on the left. Write in it, check a to-do, go through a table with the arrow keys, or click the board and drag a shape.
- **The file** is on the right, with the lines your last edit changed. Write there too: it stands for another app that changes the same file.
- **Every kind of Markdown**, in the first menu, is a note with all that the playground can show.
- **Examples of the rules** opens each example of the specification. Press its keys yourself, or let the page press them.

To run it on your computer, with [Node.js](https://nodejs.org) 22 or later and nothing to install, start `node playground/serve.mjs` and open http://127.0.0.1:4174/.

It is meant to be read as well: [`rules.mjs`](playground/rules.mjs) is what the keys do, [`board-text.mjs`](playground/board-text.mjs) is what each action on a board writes, and neither knows about the screen. It leaves some things out:

- Headings and lists don't fold, and there is one cursor.
- Blocks of HTML show as written, and so does a block on the same line as an item's mark, such as `` - ```js ``.
- In a note's properties, only plain values can be edited. For names and lists, use the file on the right.

## Why write it down

[CommonMark](https://commonmark.org) says how Markdown is read. We know of no standard for how it is edited when its marks hide, and editors that look alike differ in what opens, where the cursor stops, and what a save changes. The specification settles the parts that can lose someone's work or surprise their hands, and [leaves the rest to each editor](SPEC.md#15-what-is-up-to-each-editor).

## What it covers

Each kind of Markdown shows in one of five ways, and each way has its rules:

| Way | Examples | Rules |
|---|---|---|
| Words | the text itself | |
| Marks in a line | bold, links, formulas, footnotes | [section 5](SPEC.md#5-marks-in-a-line) |
| Marks that start a line | headings, lists, to-dos, quotations | [section 6](SPEC.md#6-marks-that-start-a-line) |
| Source blocks | code blocks, Mermaid diagrams, formulas | [section 7](SPEC.md#7-source-blocks) |
| Objects | tables, pictures, properties, boards | [section 8](SPEC.md#8-objects), and [section 9](SPEC.md#9-boards) for boards |

[Appendix A](SPEC.md#appendix-a-every-kind-of-markdown) goes through every kind of [CommonMark](https://commonmark.org) and [GitHub's Markdown](https://github.github.com/gfm/), and what many notes add to them, one by one. The rest is about [the file](SPEC.md#10-the-file), [undo](SPEC.md#11-undo), [keeping the page still](SPEC.md#12-keeping-the-page-still) and [touch](SPEC.md#13-touch-and-pen).

## Implementing it

There are [three levels](SPEC.md#16-conformance): **text**, **objects** and **boards**. The [examples in the specification are tests](tests/README.md) that a script gives you as JSON.

| Name | Level | License |
|---|---|---|
| [handy.md](https://handy.md), a notes app | boards, but for [two examples](SPEC.md#a3-blocks) about a code block in a quotation | closed source |
| [The playground](playground/), an example | boards, except what it [leaves out](#playground) | Apache 2.0 |

## How it changes

handy.md started this specification and looks after it. Each change to a rule changes its examples too. Changes are discussed in [issues](../../issues).

## License

[Apache License 2.0](LICENSE). It covers everything in this repository except the [code from elsewhere](playground/vendor/README.md) in the playground, and doesn't grant rights to the handy.md name or icon.
