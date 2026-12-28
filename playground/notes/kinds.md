---
title: Every kind of Markdown
status: draft
tags: [markdown, editing]
updated: 2026-12-28
---
# Every kind of Markdown

Move the cursor through this note and see which marks come back. In the playground, the line below the note says why.

## 1. Words

Always as written: https://example.com, #tag, $5 or $6, 2 * 3 * 4.
A comment too <!-- or nobody would know it is there -->, and the address of a link:

[gfm]: https://github.github.com/gfm/

## 2. Inline marks

They come back at the cursor, since the look of the words doesn't say where it ends.

**Bold**, *italic*, ***both***, ~~struck~~, ==highlighted== and `code`.
[A link](https://commonmark.org "CommonMark"), [one with its address above][gfm], <https://example.com> and [[A note|another note]].
A footnote[^1] and a formula $e^{i\pi} + 1 = 0$.
H<sub>2</sub>O, x<sup>2</sup>, <u>under</u>, <kbd>Esc</kbd>, &copy; and &rarr;, \*no emphasis\*, one line<br>and the next.

[^1]: Its text is down here. Mod and a click on the number goes to it.

## 3. Line marks

They stay a sign, since the sign says all that the mark does.

- A bullet
  1. A number
  2. And the next
- [ ] A to-do: click its box
- [x] Done

> A quotation
>
> > And one in it

> [!TIP]
> A callout is a quotation with a name, and its name is an inline mark.

A heading with a line under it
------------------------------

***

## 4. Source blocks

Drawn by a program from their source, which comes back when the cursor goes in.

```mermaid
flowchart LR
  a[Text] --> b[Drawing]
```

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

```js
const code = "its own source: only the fences hide";
```

```text
flowchart LR
  a[In a block called text] --> b[it stays text]
```

    Code by indentation has no fences.

<details>
<summary>HTML</summary>
This page shows it as written.
</details>

## 5. Objects

Always drawn, and edited on the drawing. The properties at the top are one too.

| Left | Middle | Right |
| :-- | :-: | --: |
| a \| b | $x^2$ | 1 |
| `code` | **bold** | 2 |

![A red circle](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABABAMAAABYR2ztAAAAGFBMVEXiVkriVkriVkriVkriVkriVkriVkriVkrvR66tAAAACHRSTlMAJEltkrbb/1y0/6IAAADmSURBVHja1ZU5D4JAEEbBA1s6WzpbK21tDK2FCa2Jha0HOH8flcWwsDMvURu/dh7Dzh1FP9VoW4hU+0wxxytxOqbBzwt5q8pse4iIPfuD6P9lLT3dfPtEBtp4wGkI3Lv2RAI62A48F0EHXRd5GChb+1gULR0w14CLAwoNqFwVRFVTkakO7F7AQgeu9hPcI2IxlFpZaDORWMAz2zMLONtBNGHkFlDaUTZxIiCm/gX4Pg+YaiwWlhsbBlsOmxbbngcHRw+HF8efFwiuIFxivAZxkfIqxmXO5wAPCp8kPGp8Fvmw8mn+UDWnGJHxc1UoGgAAAABJRU5ErkJggg==)

```board
rect text 0,0 140x56 "A line of text"
rect shape 260,0 140x56 "A shape"
text -> shape "is"
```

## Blocks in a quotation and an item

A block has the same class in there.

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

- A diagram in an item

  ```mermaid
  flowchart TD
    c[Text] --> d[Drawing]
  ```

The last line, with nothing to open.
