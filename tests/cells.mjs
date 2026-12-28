// Writes words into cells, values of properties and boards, also in quotations and
// items, and reads them back. Nothing else in the note may change:
//
//   node tests/cells.mjs

import { read, put } from "../playground/markdown.mjs";
import { cellsOf } from "../playground/rules.mjs";
import { writeCell, WRITING } from "../playground/table.mjs";

let failed = 0,
  tried = 0;
const expect = (ok, what) => {
  tried++;
  if (ok) return;
  failed++;
  console.error(what);
};
const VALUES = ["", "x", "a b", "a | b", "\\", "a\\|b", '"', 'say "hi"', "'", "a: b", "a #b", "#b", "- a", "-a", "[[Note]]", "[a, b]", "{a}", "*a*", "&a", "!a", "%", "@me", "`a`", "true", "2026", "?", "? a", ":", "a:", "中文：好", "$x$"];
const NOTES = {
  "a table": "a\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nz",
  "a table without its outer bars": "a | b\n--- | ---\n1 | 2\n\nz",
  "a table with a short row": "| a | b |\n| - | - |\n| 1 |\n",
  "a table in a quotation": "> | a | b |\n> | - | - |\n> | 1 | 2 |\n> \n> z",
  "a table in an item": "- a\n\n  | a | b |\n  | - | - |\n  | 1 | 2 |\n\n- z",
  "properties": '---\n# mine\na: 1\nb:\nc: "x: y"\nd: \'it\'\'s\'\ne: [1, 2]\nf:\n  - 1\ng: z\n---\nz',
};
for (const [name, text] of Object.entries(NOTES)) {
  const [block] = read(text).blocks,
    count = cellsOf(block).length;
  for (let i = 0; i < count; i++)
    for (const value of VALUES) {
      if (block.kind === "table" && value.includes("\\|")) continue; // that is how a bar is written there
      const [row, column] = cellsOf(block)[i],
        { from, to = from, insert } = writeCell(text, block, row, column, value),
        after = text.slice(0, from) + insert + text.slice(to),
        now = read(after).blocks[0],
        says = (t, b, [r, c]) => b.rows[r].cells[c] && WRITING[b.kind].plain(t.slice(b.rows[r].cells[c].from, b.rows[r].cells[c].to));
      const what = `${name}, ${JSON.stringify(value)} in ${row},${column}`;
      if (now?.kind !== block.kind || cellsOf(now).length !== count) {
        expect(false, `${what} breaks it: ${JSON.stringify(after)}`);
        continue;
      }
      expect(says(after, now, [row, column]) === value, `${what} reads as ${JSON.stringify(says(after, now, [row, column]))}`);
      for (const other of cellsOf(block)) if (other + "" !== [row, column] + "" && block.rows[other[0]].cells[other[1]]) expect(says(after, now, other) === says(text, block, other), `${what} changed ${other}`);
      const lines = after.split("\n").filter((l, n) => l !== text.split("\n")[n]).length;
      expect(lines <= 1, `${what} changed ${lines} lines`);
    }
}

// A board's new text goes between its fences, and its lines keep their marks.
const BOARDS = ["```board\nrect a\nrect b\n```", "```board\n```", "> ```board\n> rect a\n> rect b\n> ```\n> z", "> ```board\n> ```", "- a\n\n  ```board\n  rect a\n\n  rect b\n  ```\n- z", "> - ```\n\n> 1. a\n>\n>    ```board\n>    rect a\n>    ```"];
for (const text of BOARDS)
  for (const source of ["rect a 0,0 1x1\nrect b", "rect z\nrect a\nrect b\n# c", "rect b", "a -> b\n\n# x"]) {
    const block = read(text).blocks.find((b) => b.kind === "board"),
      { from, to = from, insert } = put(block, source),
      after = text.slice(0, from) + insert + text.slice(to),
      now = read(after).blocks.find((b) => b.kind === "board");
    expect(now?.source === source, `${JSON.stringify(text)} with ${JSON.stringify(source)}: ${JSON.stringify(after)}`);
    expect(after.startsWith(text.slice(0, block.lines[0].to)) && after.endsWith(text.slice(block.lines.at(-1).from)), `${JSON.stringify(after)} changed more than the board`);
  }
console.log(`${tried} cells and boards, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
