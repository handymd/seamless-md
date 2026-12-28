---
title: Every kind of Markdown
status: draft
tags: [markdown, editing]
updated: 2026-12-28
---
# Every kind of Markdown

Move the cursor into anything here to see what is in the file.

## In a line

**Bold**, *italic*, ***both***, ~~struck~~, ==highlighted== and `code`.
[A link](https://commonmark.org "CommonMark"), [one with its address below][gfm], <https://example.com>, https://example.com and [[A note|another note]].
A footnote[^1], a formula $e^{i\pi} + 1 = 0$, and a price of $5 or $6.
H<sub>2</sub>O, x<sup>2</sup>, <u>under</u>, <kbd>Esc</kbd>, &copy; and &rarr;, one line<br>and the next.
An escape \*like this\*, and a comment <!-- that shows as written -->.

[gfm]: https://github.github.com/gfm/
[^1]: Its text is down here, and Mod and a click on the number goes to it.

A heading with a line under it
------------------------------

## At the start of a line

* A star
  1. Numbers in it
  2. Go on counting
     - [ ] And a to-do in that
     - [x] Done
+ A plus starts another list

> [!TIP]
> A callout is a quotation with a name.
>
> > And one quotation in another.

## Blocks in a quotation and an item

> ```js
> const inside = "a quotation";
> ```
>
> | A table | in a quotation |
> | :-- | --: |
> | with | 2 columns |

- A board in an item

  ```board
  layout sequence
  actor you "You"
  rect app "App"
  you -> app "Drag a shape"
  app -> app "Writes its line"
  app -> you "Shows it" dashed
  ```

- A formula in an item

  $$
  \int_0^1 x^2 \, dx = \frac{1}{3}
  $$

- A diagram in an item

  ```mermaid
  flowchart LR
    a[Text] --> b[Drawing]
  ```

## Blocks

~~~python
def shown(text, cursor):
    return text
~~~

    Code by indentation shows as written.

***

<details>
<summary>HTML</summary>
This page shows it as written.
</details>

| Left | Middle | Right |
| :-- | :-: | --: |
| a \| b | $x^2$ | 1 |
| `code` | **bold** | 2 |
