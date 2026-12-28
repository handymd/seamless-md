// Shows a note by the rules: turns what rules.mjs works out into decorations of
// the editor, and the hand's clicks into the same changes the keys make.

import {
  EditorState, EditorView, Decoration, WidgetType, StateField, Transaction, Prec, keymap, standardKeymap, drawSelection, isolateHistory,
  highlightCode, classHighlighter, javascript, python, runScopeHandlers,
} from "./vendor/codemirror.mjs";
import { render as mermaid } from "./vendor/pele.mjs";
import { rules, keys, look, setLook, NOTHING, FIRST, noteIn, blocksOf, hidden, isOpen, opener, selectedBlock, typed, check, beside, openCell, openBoard, back, again, cutSelection } from "./rules.mjs";
import { Board } from "./board.mjs";
import { Table } from "./table.mjs";

const LANGUAGES = {
  js: javascript, mjs: javascript, javascript,
  ts: javascript.configure({ dialect: "ts" }), typescript: javascript.configure({ dialect: "ts" }),
  jsx: javascript.configure({ dialect: "jsx" }), tsx: javascript.configure({ dialect: "jsx ts" }),
  py: python, python,
};
const dark = () => document.documentElement.classList.contains("dark");
const el = (name, className, text) => Object.assign(document.createElement(name), { className, ...(text !== undefined && { textContent: text }) });

// ---- What stands in for the source ----

class Sign extends WidgetType {
  // What a line's marks are drawn as: a dot, a number or a box.
  constructor(marks) {
    super();
    const item = marks.findLast((m) => m.kind === "item"),
      task = marks.findLast((m) => m.kind === "task");
    this.what = task ? (task.checked ? "checked" : "box") : item ? (item.number ? item.sign : "•") : "";
    this.box = task?.box;
  }
  eq(other) {
    return other.what === this.what && other.box === this.box;
  }
  toDOM(view) {
    if (!this.what) return el("span", "");
    if (this.box === undefined) return el("span", "sign", this.what);
    const sign = el("span", "sign"),
      box = Object.assign(el("input", ""), { type: "checkbox", checked: this.what === "checked", tabIndex: -1 });
    box.setAttribute("aria-label", "Done");
    box.onmousedown = (e) => e.preventDefault();
    box.onclick = (e) => {
      e.preventDefault();
      view.dispatch(check(view.state, this.box));
    };
    sign.append(box);
    return sign;
  }
  ignoreEvent() {
    return true;
  }
}
class Language extends WidgetType {
  constructor(name) {
    super();
    this.name = name;
  }
  eq(other) {
    return other.name === this.name;
  }
  toDOM() {
    return el("span", "language", this.name || "\u200b");
  }
}
class Rule extends WidgetType {
  constructor(chosen) {
    super();
    this.chosen = chosen;
  }
  eq(other) {
    return other.chosen === this.chosen;
  }
  toDOM() {
    return el("span", "rule" + (this.chosen ? " chosen" : ""));
  }
}
class Picture extends WidgetType {
  constructor({ src, alt }, chosen) {
    super();
    Object.assign(this, { src, alt, chosen });
  }
  eq(other) {
    return other.src === this.src && other.alt === this.alt && other.chosen === this.chosen;
  }
  toDOM(view) {
    const img = Object.assign(el("img", this.chosen ? "chosen" : ""), { src: this.src, alt: this.alt || "Picture", title: this.alt });
    img.onload = () => view.requestMeasure();
    img.onerror = () => img.replaceWith(el("span", "missing", `Picture not found: ${this.alt || this.src}`));
    return img;
  }
}
// A diagram is drawn from its source. One that can't be drawn says why, and
// shows the source (7.4).
class Diagram extends WidgetType {
  constructor(source, chosen, dark) {
    super();
    Object.assign(this, { source, chosen, dark });
  }
  eq(other) {
    return other.source === this.source && other.chosen === this.chosen && other.dark === this.dark;
  }
  toDOM(view) {
    const box = el("div", "diagram" + (this.chosen ? " chosen" : ""));
    try {
      box.innerHTML = mermaid(this.source, { padding: 8, fontSize: 15 }).svg;
    } catch (error) {
      box.append(el("p", "trouble", `This diagram can't be drawn: ${error.message}`), el("pre", "", this.source));
    }
    // A click goes into the source, where it shows (7.2).
    box.onmousedown = (e) => {
      if (e.button) return;
      e.preventDefault();
      const at = view.posAtDOM(box),
        b = blocksOf(view.state).find((b) => b.from <= at && at <= b.to);
      view.focus();
      if (b) view.dispatch({ selection: { anchor: b.body[0] }, userEvent: "select.pointer" });
    };
    return box;
  }
  get estimatedHeight() {
    return 200;
  }
  ignoreEvent() {
    return true;
  }
}
class Trouble extends WidgetType {
  constructor(text) {
    super();
    this.text = text;
  }
  eq(other) {
    return other.text === this.text;
  }
  toDOM() {
    return el("p", "trouble", this.text);
  }
}

// An object keeps one element on the page while its text changes, so that an open
// board keeps its view and what is selected on it.
class ObjectWidget extends WidgetType {
  constructor(props) {
    super();
    Object.assign(this, props);
  }
  eq(other) {
    return other.source === this.source && other.chosen === this.chosen && other.open === this.open && other.dark === this.dark;
  }
  toDOM(view) {
    const dom = el("div", "object");
    dom.contentEditable = "false";
    dom.object = this.make(view, dom);
    dom.append(dom.object.dom);
    this.update(dom, view);
    new ResizeObserver(() => view.requestMeasure()).observe(dom);
    return dom;
  }
  updateDOM(dom, view, from) {
    if (from.kind !== this.kind) return false;
    this.update(dom, view);
    return true;
  }
  ignoreEvent() {
    return true;
  }
}
// found is the block a widget stands for, as the note is now.
const found = (view, dom) => {
  const at = view.posAtDOM(dom);
  return blocksOf(view.state).find((b) => b.from <= at && at <= b.to);
};
// Words being written on a board are the note's before anything else happens.
const finishWriting = () => document.activeElement?.closest?.(".board textarea")?.blur();
const close = (view, dom, forward) => {
  const b = found(view, dom),
    { doc } = view.state;
  // The cursor goes to the line next to the object. Closing writes nothing, so
  // an object with no line beside it stays selected.
  const way = forward && b.to < doc.length ? true : b.from > 0 ? false : b.to < doc.length;
  const alone = b.from === 0 && b.to === doc.length;
  const next = alone ? { selection: { anchor: b.from, head: b.to } } : beside(view.state, b, way);
  const effects = [setLook.of({ open: null }), ...[next.effects ?? []].flat()];
  view.dispatch({ ...next, effects });
  if (!view.state.field(look).open) view.focus();
};

class BoardWidget extends ObjectWidget {
  kind = "board";
  make(view, dom) {
    return new Board({
      look: () => ({ dark: dark(), page: getComputedStyle(document.documentElement).getPropertyValue("--page").trim() }),
      open: () => {
        finishWriting();
        view.dispatch(openBoard(found(view, dom)));
      },
      leave: () => close(view, dom, true),
      // One action is one change, and one step of undo (9.2, 11.2).
      change: (source) => {
        const b = found(view, dom),
          [from, to] = b.body;
        const insert = from === b.body[1] && view.state.sliceDoc(from, from + 3) === "```" ? source + "\n" : source;
        view.dispatch({ changes: smaller(view.state, from, to, insert), annotations: isolateHistory.of("full"), userEvent: "input.board" });
      },
      undo: () => back(view),
      redo: () => again(view),
    });
  }
  update(dom) {
    dom.object.set(this.source, { open: !!this.open, chosen: this.chosen });
  }
  get estimatedHeight() {
    return 280;
  }
}
class TableWidget extends ObjectWidget {
  kind = "table";
  make(view, dom) {
    return new Table({
      text: () => view.state.doc.toString(),
      table: () => found(view, dom),
      open: (cell, at) => {
        finishWriting();
        view.dispatch(openCell(found(view, dom), ...cell, at));
      },
      leave: (forward) => {
        const b = found(view, dom),
          { doc } = view.state;
        // Going on past the end of a note makes a line there (8.2.4).
        if (forward ? b.to === doc.length : b.from === 0) {
          view.dispatch({ ...beside(view.state, b, forward), effects: setLook.of({ open: null }) });
          view.focus();
        } else close(view, dom, forward);
      },
      change: (changes, writing) => view.dispatch({ changes, userEvent: writing ? "input.type" : "input", ...(!writing && { annotations: isolateHistory.of("full") }) }),
      undo: () => back(view),
      redo: () => again(view),
      extensions: [decorations, theme],
    });
  }
  update(dom, view) {
    const { open } = this;
    dom.object.set(this.table, this.text, { open: !!open, chosen: this.chosen, cell: open?.cell, at: open?.at });
  }
}
// smaller leaves out what a change has in common with what was there.
function smaller(state, from, to, insert) {
  const was = state.sliceDoc(from, to);
  let a = 0,
    z = 0;
  while (a < was.length && a < insert.length && was[a] === insert[a]) a++;
  while (z < was.length - a && z < insert.length - a && was.at(-1 - z) === insert.at(-1 - z)) z++;
  return { from: from + a, to: to - z, insert: insert.slice(a, insert.length - z) };
}

// ---- Decorations ----

const hide = Decoration.replace({});
const mark = (name) => Decoration.mark({ class: name });

function decorate(state) {
  const { source, open, cell } = state.field(look),
    note = noteIn(state),
    { doc, selection } = state,
    out = [],
    chosen = selectedBlock(state);
  if (source) return Decoration.none;
  const touches = opener(state),
    lineOf = (from, spec) => out.push(Decoration.line(spec).range(from));

  for (const p of note.prefixes.values()) {
    const heading = p.marks.find((m) => m.kind === "heading"),
      done = p.marks.some((m) => m.checked);
    lineOf(p.line, {
      class: [heading && "h" + heading.level, p.quotes && "quote", p.depth && "item", done && "done"].filter(Boolean).join(" "),
      attributes: { style: `--quotes:${p.quotes};--depth:${p.depth}` },
    });
    if (p.to > p.from) out.push(Decoration.replace({ widget: new Sign(p.marks) }).range(p.from, p.to));
  }
  for (const [from, to] of hidden(state)) out.push(hide.range(from, to));
  for (const e of note.inlines) {
    if (e.kind === "escape") {
      if (touches(e.from, e.to)) out.push(mark("mark").range(...e.marks[0]));
      continue;
    }
    const words = [e.marks[0][1], e.marks[1][0]];
    if (words[0] < words[1]) out.push(Decoration.mark({ class: "md-" + e.kind, ...(e.href && { attributes: { title: e.href } }) }).range(...words));
    if (touches(e.from, e.to)) for (const m of e.marks) out.push(mark("mark").range(...m));
  }
  for (const p of note.pictures) out.push(Decoration.replace({ widget: new Picture(p, selection.main.from === p.from && selection.main.to === p.to) }).range(p.from, p.to));
  if (cell) return Decoration.set(out, true);

  for (const b of blocksOf(state)) {
    const picked = b === chosen;
    if (b.kind === "board") out.push(Decoration.replace({ block: true, widget: new BoardWidget({ source: b.source, chosen: picked, open: open?.from === b.from, dark: dark() }) }).range(b.from, b.to));
    else if (b.kind === "table") {
      const text = doc.toString();
      out.push(Decoration.replace({ block: true, widget: new TableWidget({ source: text.slice(b.from, b.to), table: b, text, chosen: picked, open: open?.from === b.from ? open : null, dark: dark() }) }).range(b.from, b.to));
    } else if (b.kind === "rule") {
      if (isOpen(state, b)) out.push(mark("mark").range(b.from, b.to));
      else out.push(Decoration.replace({ widget: new Rule(picked) }).range(b.from, b.to));
    } else if (b.kind === "diagram" && !isOpen(state, b)) out.push(Decoration.replace({ block: true, widget: new Diagram(b.source, picked, dark()) }).range(b.from, b.to));
    else code(state, b, out);
  }
  return Decoration.set(out, true);
}
// code shows a block's lines, and its fences only while it is open. They keep
// their lines, so that nothing moves (12).
function code(state, b, out) {
  const { doc } = state,
    open = isOpen(state, b),
    first = doc.lineAt(b.from),
    last = doc.lineAt(b.to);
  for (let n = first.number; n <= last.number; n++) {
    const line = doc.line(n),
      fence = n === first.number || (b.closed && n === last.number);
    out.push(Decoration.line({ class: "code" + (n === first.number ? " first" : "") + (n === last.number ? " last" : "") + (fence ? " fence" : "") }).range(line.from));
    if (fence && line.length) out.push((open ? mark("mark") : Decoration.replace({ widget: new Language(n === first.number ? b.language : "") })).range(line.from, line.to));
  }
  const language = LANGUAGES[b.language];
  if (language) {
    let at = b.body[0];
    highlightCode(b.source, language.parse(b.source), classHighlighter, (text, classes) => {
      if (classes) out.push(mark(classes).range(at, at + text.length));
      at += text.length;
    }, () => at++);
  }
  if (open && b.kind === "diagram") {
    try {
      mermaid(b.source, {});
    } catch (error) {
      out.push(Decoration.widget({ widget: new Trouble(`This diagram can't be drawn: ${error.message}`), block: true, side: 1 }).range(b.to));
    }
  }
}

export const decorations = StateField.define({
  create: decorate,
  update: (value, tr) => (tr.docChanged || tr.selection || tr.state.field(look) !== tr.startState.field(look) || tr.reconfigured || tr.effects.length ? decorate(tr.state) : value),
  provide: (field) => EditorView.decorations.from(field),
});

// The marks a line starts with, objects and pictures are passed in one step.
const atoms = EditorView.atomicRanges.of((view) => {
  const { state } = view;
  if (state.field(look).source) return Decoration.none;
  const note = noteIn(state);
  return Decoration.set(
    [...[...note.prefixes.values()].filter((p) => p.to > p.from), ...blocksOf(state).filter((b) => b.kind === "board" || b.kind === "table"), ...note.pictures].map((r) => hide.range(r.from, r.to)),
    true,
  );
});

export const theme = EditorView.theme({
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit" },
});

// ---- The hand ----

const pointer = EditorView.domEventHandlers({
  mousedown(e, view) {
    if (e.button) return false;
    finishWriting();
    const link = (e.metaKey || e.ctrlKey) && view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (link) {
      const href = noteIn(view.state).inlines.find((i) => i.href && i.from <= link && link <= i.to)?.href;
      if (/^(?:https?:|mailto:)/.test(href ?? "")) {
        window.open(href, "_blank", "noopener");
        return true;
      }
    }
    // What is open stays as it was until the button is released: the marks that
    // then show would move the words from under the pointer (12.1, 12.2).
    const { state } = view,
      { focused, touched, open } = state.field(look);
    view.dispatch({ effects: setLook.of({ open: null, touched: true, pressing: focused && touched && !open ? state.selection : NOTHING }) });
    addEventListener("mouseup", () => release(view), { once: true });
    return false;
  },
  cut(e, view) {
    const { main } = view.state.selection;
    if (main.empty || view.state.field(look).source) return false;
    e.clipboardData.setData("text/plain", view.state.sliceDoc(main.from, main.to));
    e.preventDefault();
    return cutSelection(view);
  },
  paste(e, view) {
    const text = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"),
      spec = text && typed(view.state, text);
    if (!spec) return false;
    e.preventDefault();
    view.dispatch(spec);
    return true;
  },
  // Words an input method composes go below a selected board as well (8.2.2):
  // they need a line there before it starts.
  keydown(e, view) {
    if (e.keyCode === 229 && selectedBlock(view.state)) view.dispatch(typed(view.state, ""));
    return false;
  },
});
// release lets what the cursor touches open, and keeps the line that was clicked
// under the pointer (12.3).
function release(view) {
  setTimeout(() => {
    if (!view.dom.isConnected || !view.state.field(look).pressing) return;
    const at = () => view.coordsAtPos(view.state.selection.main.head)?.top,
      before = at();
    view.dispatch({ effects: setLook.of({ pressing: null }) });
    view.requestMeasure({
      read: () => at() - before,
      write: (moved) => {
        if (Math.abs(moved) > 1 && !selectedBlock(view.state)) view.scrollDOM.scrollTop += moved;
      },
    });
  });
}
const writing = EditorView.inputHandler.of((view, from, to, text) => {
  const { main } = view.state.selection;
  if (view.composing || from !== main.from || to !== main.to) return false;
  const spec = typed(view.state, text);
  if (spec) view.dispatch(spec);
  return !!spec;
});

// note makes the editor of a note. changed is told of every update.
export function createNote(parent, changed) {
  const view = new EditorView({
    parent,
    state: stateOf("", {}),
  });
  function stateOf(doc, { selection, now = {} } = {}) {
    return EditorState.create({
      doc,
      selection,
      extensions: [
        look.init(() => ({ ...FIRST, focused: false, touched: false, ...now })),
        rules,
        decorations,
        atoms,
        pointer,
        writing,
        theme,
        Prec.high(keymap.of(keys)),
        keymap.of(standardKeymap),
        drawSelection({ drawRangeCursor: false }),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "The note", spellcheck: "false" }),
        // Coming back to the text closes what was open: one place is edited at a
        // time (8.3.2).
        EditorView.focusChangeEffect.of((state, focused) => setLook.of(focused ? { focused, open: null } : { focused })),
        EditorView.updateListener.of((u) => changed(u)),
      ],
    });
  }
  return {
    view,
    // open shows a note as a file just opened: nothing is touched yet (7.3).
    open: (doc, selection) => view.setState(stateOf(doc, { selection, now: { source: view.state.field(look).source, ...(selection && { touched: true }), focused: view.hasFocus } })),
    // follow takes in what another app wrote. It isn't this person's to undo
    // (11.5), and the cursor stays next to the words it was at (10.5).
    follow: (changes) => view.dispatch({ changes, annotations: [Transaction.addToHistory.of(false), Transaction.remote.of(true)] }),
    redraw: () => view.dispatch({ effects: setLook.of({}) }),
    press: (name) => {
      const parts = name.split("+"),
        last = parts.pop(),
        key = { Left: "ArrowLeft", Right: "ArrowRight", Up: "ArrowUp", Down: "ArrowDown" }[last] ?? (last.length === 1 ? last.toLowerCase() : last);
      const mac = /Mac|iPhone|iPad/.test(navigator.platform),
        modifier = parts.includes("Mod");
      runScopeHandlers(view, new KeyboardEvent("keydown", { key, code: key.length === 1 ? "Key" + key.toUpperCase() : key, keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0, metaKey: modifier && mac, ctrlKey: modifier && !mac, shiftKey: parts.includes("Shift") }), "editor");
    },
    type: (text) => {
      for (const c of text) view.dispatch(typed(view.state, c) ?? { ...view.state.replaceSelection(c), userEvent: "input.type" });
    },
  };
}
