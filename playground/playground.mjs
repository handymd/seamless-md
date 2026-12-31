// The page: a note on the left, its file on the right, and the examples of the
// specification to try.

import { EditorState, EditorView, Decoration, WidgetType, StateField, StateEffect, Annotation, Transaction, keymap, standardKeymap, history, drawSelection } from "./vendor/codemirror.mjs";
import { createNote, theme } from "./view.mjs";
import { look, setLook, place, told, agrees } from "./rules.mjs";
import { around } from "./classes.mjs";
import { parse } from "../tests/parse.mjs";

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
// What a visitor chose is kept in this browser alone. Storage can be turned off,
// and the page works without it.
const kept = {
  get(key) {
    try {
      return localStorage.getItem("seamless." + key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem("seamless." + key, value);
    } catch {}
  },
};

// ---- The file, as any other app would show it ----

class Caret extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    return Object.assign(document.createElement("span"), { className: "caret" });
  }
}
const setSeen = StateEffect.define(); // the note's cursor, and the lines the last edit changed
const seen = StateField.define({
  create: () => ({ cursor: null, changed: [] }),
  update: (value, tr) => tr.effects.reduce((v, e) => (e.is(setSeen) ? { ...v, ...e.value } : v), value),
  provide: (field) => [
    EditorView.decorations.compute([field, "doc"], (state) => {
      const { cursor, changed } = state.field(field),
        { doc } = state,
        out = changed.filter((n) => n <= doc.lines).map((n) => Decoration.line({ class: "changed" }).range(doc.line(n).from));
      if (cursor && cursor.to <= doc.length) {
        if (cursor.empty) out.push(Decoration.widget({ widget: new Caret(), side: 1 }).range(cursor.head));
        else out.push(Decoration.mark({ class: "selected" }).range(cursor.from, cursor.to));
      }
      return Decoration.set(out, true);
    }),
  ],
});
const other = Annotation.define(); // a change that came from the other side
const fileState = (doc) =>
  EditorState.create({
    doc,
    extensions: [
      seen,
      history(),
      keymap.of(standardKeymap),
      drawSelection(),
      theme,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ "aria-label": "The file", spellcheck: "false" }),
      EditorView.updateListener.of((u) => {
        if (!u.docChanged || u.transactions.some((t) => t.annotation(other))) return;
        note.follow(u.changes);
        changedLines(u.startState.doc, u.state.doc);
      }),
    ],
  });
const file = new EditorView({ parent: $("#file"), state: fileState("") });

// changedLines says which lines an edit changed, by comparing them.
function changedLines(before, after) {
  const a = before.toString().split("\n"),
    b = after.toString().split("\n");
  let start = 0,
    end = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  const old = a.slice(start, a.length - end),
    now = b.slice(start, b.length - end);
  // The longest run of lines both have, in order, is what stayed.
  const long = Array.from({ length: old.length + 1 }, () => new Uint16Array(now.length + 1));
  for (let i = old.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) long[i][j] = old[i] === now[j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const changed = [];
  let gone = 0;
  for (let i = 0, j = 0; i < old.length || j < now.length; ) {
    if (i < old.length && j < now.length && old[i] === now[j]) i++, j++;
    else if (j < now.length && (i === old.length || long[i][j + 1] >= long[i + 1][j])) changed.push(start + ++j);
    else i++, gone++;
  }
  const n = Math.max(changed.length, gone);
  $("#last").textContent = n ? `The last edit changed ${n === 1 ? "1 line" : n + " lines"} of ${b.length}` : "";
  file.dispatch({ effects: setSeen.of({ changed }) });
}

// ---- The note ----

const note = createNote($("#note"), (u) => {
  if (u.docChanged && !u.transactions.some((t) => t.annotation(Transaction.remote))) {
    file.dispatch({ changes: u.changes, annotations: other.of(true) });
    changedLines(u.startState.doc, u.state.doc);
  }
  if (u.docChanged || u.selectionSet || u.focusChanged || u.state.field(look) !== u.startState.field(look)) {
    const { open, source } = u.state.field(look),
      { main } = u.state.selection;
    file.dispatch({
      effects: [setSeen.of({ cursor: u.view.hasFocus && !open ? main : null }), ...(u.selectionSet && !file.hasFocus && !u.docChanged ? [EditorView.scrollIntoView(main.head, { y: "nearest", yMargin: 40 })] : [])],
    });
    $("#source").setAttribute("aria-pressed", source);
    where(u.state);
  }
  judge();
});
// where says what the cursor is in, and why its marks show or don't.
const specification = $("header a[href*=SPEC]").href;
function where(state) {
  const { source, touched } = state.field(look),
    all = around(state),
    last = all.at(-1);
  if (source) return $("#where").replaceChildren("The source view shows every mark.");
  if (!touched) return $("#where").replaceChildren("Move the cursor into the note, and this line says why the marks there show or don't.");
  const name = Object.assign(document.createElement("strong"), { textContent: last.name }),
    link = Object.assign(document.createElement("a"), { href: `${specification}#${last.place}`, target: "_blank", textContent: last.class });
  $("#where").replaceChildren(all.slice(0, -1).map((k) => k.name + " › ").join(""), name, " (", link, "). ", last.why);
}
function open(text, selection) {
  file.setState(fileState(text));
  $("#last").textContent = "";
  note.open(text, selection);
  where(note.view.state);
}
async function openNote(name) {
  example = null;
  $("#example").hidden = true;
  $("#examples").value = "";
  $("#notes").value = name;
  if (name === "empty") return open("");
  const res = await fetch(new URL(`notes/${name}.md`, import.meta.url));
  open(res.ok ? await res.text() : `# ${name} could not be loaded`);
}
$("#notes").onchange = (e) => {
  kept.set("note", e.target.value);
  openNote(e.target.value);
};

// The source view has the same text, cursor and undo history (14).
const toggleSource = () => {
  document.activeElement?.closest?.(".board textarea")?.blur();
  const { view } = note;
  view.dispatch({ effects: setLook.of({ source: !view.state.field(look).source, open: null, touched: true }) });
  root.classList.toggle("source", view.state.field(look).source);
  view.focus();
};
$("#source").onclick = toggleSource;
$("#source").title = mac ? "⌘/" : "Ctrl+/";
addEventListener("keydown", (e) => {
  if ((mac ? e.metaKey : e.ctrlKey) && e.key === "/") {
    e.preventDefault();
    toggleSource();
  }
});

for (const [event, on] of [["compositionstart", true], ["compositionend", false]]) addEventListener(event, () => root.classList.toggle("composing", on));

const paint = (dark) => {
  root.classList.toggle("dark", dark);
  $("#theme").textContent = dark ? "Light" : "Dark";
  note.redraw();
};
$("#theme").onclick = () => {
  const dark = !root.classList.contains("dark");
  kept.set("theme", dark ? "dark" : "light");
  paint(dark);
};

// ---- The examples of the specification ----

let examples = [],
  example = null,
  passed = false,
  summary = ""; // of all of them, once they have run
const signs = { Left: "←", Right: "→", Up: "↑", Down: "↓", Mod: mac ? "⌘" : "Ctrl", Shift: "Shift" };
const keyNames = (e) => e.keys.map((k) => (k.type !== undefined ? `type “${k.type}”` : k.press.split("+").map((p) => signs[p] ?? p).join(" ")));
const code = (text) => Object.assign(document.createElement("code"), { textContent: text });

function openExample(e, says = "") {
  example = e;
  summary = says;
  passed = false;
  $("#examples").value = examples.indexOf(e);
  $("#example").hidden = false;
  const { doc, selection } = place(e.before);
  open(doc, selection);
  note.view.focus();
  // The examples are about a note somebody writes in, also while the window
  // itself is behind another.
  note.view.dispatch({ effects: setLook.of({ focused: true }) });
  judge();
}
// onScreen is what the page itself says, marks and all.
const onScreen = () =>
  [...note.view.contentDOM.querySelectorAll(".cm-line")]
    .map((l) => {
      const line = l.cloneNode(true);
      for (const f of line.querySelectorAll(".floats")) f.remove();
      for (const b of line.querySelectorAll(".md-break")) b.replaceWith("⏎");
      for (const s of line.querySelectorAll(".sign")) if (s.textContent === "•") s.replaceWith("- ");
      return line.textContent;
    })
    .join("⏎");
function judge(finished = false) {
  if (!example) return;
  const { state } = note.view;
  const right = example.kind === "show" ? onScreen() === example.shows : agrees(state, example.after);
  passed = right;
  const says = [summary, `Section ${example.section}: `, code(example.before)];
  if (example.kind === "show") says.push(" shows ", code(example.shows));
  else says.push(`: ${keyNames(example).join(", then ")}, gives `, code(example.after));
  const verdict = Object.assign(document.createElement("b"), { className: right ? "right" : finished ? "wrong" : "", textContent: right ? "✓" : finished ? "✗ " + (example.kind === "show" ? onScreen() : told(state)) : "" });
  $("#ask").replaceChildren(...says, " ", verdict);
  $("#run").textContent = example.kind === "show" ? "Show it again" : "Press it for me";
}
function run() {
  const e = example;
  openExample(e);
  for (const k of e.keys ?? []) k.press ? note.press(k.press) : note.type(k.type);
  judge(true);
  return passed;
}
$("#run").onclick = run;
$("#next").onclick = () => openExample(examples[(examples.indexOf(example) + 1) % examples.length]);
$("#done").onclick = () => openNote(kept.get("note") ?? "try-it");
$("#all").onclick = () => {
  const wrong = examples.filter((e) => {
    example = e;
    return !run();
  });
  if (wrong.length) example = wrong[0];
  const says = `${examples.length - wrong.length} of ${examples.length} pass. ${wrong.length ? "The first that doesn't: " : "The last one: "}`;
  run();
  summary = says;
  judge(true);
};
$("#examples").onchange = (e) => e.target.value && openExample(examples[+e.target.value]);

async function loadExamples() {
  const text = await (await fetch(new URL("../SPEC.md", import.meta.url))).text(),
    titles = new Map([...text.matchAll(/^#{2,3} ([A-Z]?[\d.]*\d)\.? (.+)$/gm)].map((m) => [m[1], m[2]]));
  examples = parse(text);
  const groups = Map.groupBy(examples, (e) => e.section);
  $("#examples").replaceChildren(
    new Option("Examples of the rules", ""),
    ...[...groups].map(([section, list]) => {
      const group = document.createElement("optgroup");
      group.label = `${section} ${titles.get(section)}`;
      group.append(...list.map((e) => new Option(e.kind === "show" ? e.before : `${e.before}  [${keyNames(e).join(", ")}]`, examples.indexOf(e))));
      return group;
    }),
  );
}

paint((kept.get("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark");
await Promise.all([openNote(kept.get("note") ?? "try-it"), loadExamples()]);
