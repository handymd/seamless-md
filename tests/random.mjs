// Presses keys at random over the sample notes, and checks what must hold after
// every one of them, whatever the note says by then:
//
//   node tests/random.mjs [seed] [runs]

import { readFileSync } from "node:fs";
import { EditorState } from "../playground/vendor/codemirror.mjs";
import { rules, keys, typed, noteIn, blocksOf } from "../playground/rules.mjs";
import { isObject } from "../playground/markdown.mjs";

const notes = ["try-it", "kinds", "cat"].map((n) => readFileSync(new URL(`../playground/notes/${n}.md`, import.meta.url), "utf8"));
notes.push(`1. a
2. b
   - c
   - d
     1. e
     2. f
3. g

> q
> - [ ] r

\`\`\`js
x
\`\`\`
\`\`\`board
rect a
\`\`\`
\`\`\`mermaid
graph TD
A-->B
\`\`\`
![p](q)
***a** b* \`c\` ~~d ==e==~~

10. ten

    \`\`\`board
    rect b
    \`\`\`

    \$\$x\$\$
11. eleven

> 1. a
>
>    | a | b |
>    |-|-|

| a | b |
|-|-|
| 1 | 2 |
below`);
const TYPES = ["a", " ", "*", "#", "-", "`", "|", "1", ".", "[", "]", ">", "$", "中"];

let seed = Number(process.argv[2] ?? 1) * 7919;
const runs = Number(process.argv[3] ?? 1000);
const random = (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};

let failed = 0;
for (let run = 0; run < runs && failed < 10; run++) {
  const doc = notes[random(notes.length)];
  let state = EditorState.create({ doc, extensions: rules });
  const editor = {
    get state() {
      return state;
    },
    dispatch: (tr) => (state = tr.state),
  };
  editor.dispatch(state.update({ selection: { anchor: random(doc.length + 1) } }));
  let halfTyped = false, // the marks of a table or a fence, in places of their own
    wrong = null;
  const pressed = [];
  for (let i = 0; i < 40 && !wrong; i++) {
    const before = state,
      { head, empty } = before.selection.main;
    if (random(3) === 0) {
      const c = TYPES[random(TYPES.length)];
      halfTyped ||= "`|$-".includes(c);
      pressed.push(c);
      editor.dispatch(state.update(typed(state, c) ?? { ...state.replaceSelection(c), userEvent: "input.type" }));
    } else if (random(6) === 0) {
      const anchor = random(state.doc.length + 1);
      pressed.push("a click");
      editor.dispatch(state.update({ selection: { anchor, head: random(3) ? anchor : random(state.doc.length + 1) }, userEvent: "select" }));
    } else {
      const k = keys[random(keys.length)],
        shift = k.shift && random(3) === 0;
      pressed.push((shift ? "Shift-" : "") + (k.key ?? k.mac));
      halfTyped ||= /Mod-(e|Shift-x)/.test(k.key);
      (shift ? k.shift : k.run)(editor);
    }
    wrong = check(before, state, pressed.at(-1), head, empty, halfTyped);
  }
  if (!wrong) {
    // Undone to the end, the note is what it was.
    const undo = keys.find((k) => k.key === "Mod-z").run;
    while (undo(editor));
    if (state.doc.toString() !== doc) wrong = "undo doesn't give the note back";
  }
  if (!wrong) continue;
  failed++;
  console.error(`${wrong}, after ${pressed.slice(-5).join(", ")} (run ${run})`);
}
console.log(`${runs} runs of 40 keys, ${failed} failed`);
process.exitCode = failed ? 1 : 0;

function check(before, state, key, head, empty, halfTyped) {
  const { main } = state.selection,
    change = state.doc.length - before.doc.length;
  if (main.empty) {
    // The cursor is where it can be seen (6.1, 8.1).
    const prefix = noteIn(state).prefixes.get(state.doc.lineAt(main.head).from);
    if (prefix && main.head < prefix.to) return "the cursor is in the marks that start a line";
    if (blocksOf(state).some((b) => isObject(b) && b.from <= main.head && main.head <= b.to)) return "the cursor is in an object's source";
  }
  // Going somewhere changes nothing, but for a new line at the note's edge.
  if (/Arrow/.test(key) && !state.doc.eq(before.doc) && change !== 1) return "an arrow key changed the text";
  // One key outside a block leaves the block whole (7.5, 7.6, 8.2).
  if (/^(Shift-)?(Backspace|Delete)$/.test(key) && empty && change && !halfTyped) {
    const line = before.doc.lineAt(head),
      forward = /Delete/.test(key),
      all = blocksOf(before),
      here = all.find((b) => b.from <= head && head <= b.to);
    if (here && (forward ? head < here.to : head > here.from)) return null; // in the block: its text
    if (/[`~$]{2}/.test(line.text) && head !== (forward ? line.to : line.from)) return null;
    // What a block says, but for the spaces before its lines.
    const says = (b) => `${b.kind} ${b.source?.replace(/^\s+/gm, "") ?? b.rows?.length}`,
      now = blocksOf(state).map(says);
    for (const b of all) {
      const at = now.indexOf(says(b));
      if (at >= 0) now.splice(at, 1);
      else if (b !== here) return `a ${b.kind} went`;
    }
  }
  return null;
}
