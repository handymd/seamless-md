// Runs the examples of the specification and of the evaluation in the
// playground's rules, without a browser:
//
//   node tests/playground.mjs

import { EditorState } from "../playground/vendor/codemirror.mjs";
import { rules, keys, typed, place, told, agrees, shown } from "../playground/rules.mjs";
import { around } from "../playground/classes.mjs";
import { examples, cases } from "./examples.mjs";
import { readFileSync } from "node:fs";

const NAMES = { Left: "ArrowLeft", Right: "ArrowRight", Up: "ArrowUp", Down: "ArrowDown" };

class Editor {
  constructor(text) {
    this.state = EditorState.create({ ...place(text), extensions: rules });
  }
  dispatch = (tr) => {
    this.state = tr.state;
  };
  press(name) {
    const parts = name.split("+"),
      last = parts.pop();
    const key = [...(parts.includes("Mod") ? ["Mod"] : []), NAMES[last] ?? (last.length === 1 ? last.toLowerCase() : last)].join("-");
    const binding = keys.find((k) => k.key === key);
    if (!binding) throw new Error("no such key: " + name);
    (parts.includes("Shift") ? binding.shift : binding.run)(this);
  }
  type(text) {
    for (const c of text) this.dispatch(this.state.update(typed(this.state, c) ?? { ...this.state.replaceSelection(c), userEvent: "input.type" }));
  }
}

let failed = 0;
const expect = (ok, what) => {
  if (ok) return;
  failed++;
  console.error(what);
};

for (const e of [...examples, ...cases]) {
  const editor = new Editor(e.before),
    { at } = e;
  try {
    if (e.kind === "show") {
      expect(shown(editor.state) === e.shows, `${at}: ${e.before} shows ${shown(editor.state)}, not ${e.shows}`);
      continue;
    }
    for (const k of e.keys) k.press ? editor.press(k.press) : editor.type(k.type);
    const keys = e.keys.map((k) => k.press ?? JSON.stringify(k.type)).join(" ");
    expect(agrees(editor.state, e.after), `${at}: ${e.before} [${keys}] gives ${told(editor.state)}, not ${e.after}`);
  } catch (error) {
    expect(false, `${at}: ${e.before}: ${error.stack}`);
  }
}
// At every place of the note with every kind, the playground says what is there,
// and links to the part of the specification that is about it.
const note = readFileSync(new URL("../playground/notes/kinds.md", import.meta.url), "utf8"),
  titles = new Set([...readFileSync(new URL("../SPEC.md", import.meta.url), "utf8").matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\w\s-]/g, "").replaceAll(" ", "-"))),
  opened = EditorState.create({ doc: note, extensions: rules }),
  met = new Set();
for (let at = 0; at <= note.length; at++) {
  const all = around(opened.update({ selection: { anchor: at } }).state);
  for (const { kind, place } of all) {
    if (!met.has(kind)) expect(titles.has(place), `kinds.md: ${kind} links to #${place}, which SPEC.md doesn't have`);
    met.add(kind);
  }
}
console.log(`${met.size} kinds in the note, ${examples.length} examples and ${cases.length} of the evaluation, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
