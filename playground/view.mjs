// Shows a note by the rules: turns what rules.mjs works out into decorations of
// the editor, and the hand's clicks into the same changes the keys make.

import {
  EditorState, EditorView, Decoration, WidgetType, StateField, Transaction, Prec, keymap, standardKeymap, drawSelection, isolateHistory,
  highlightCode, classHighlighter, javascript, python, runScopeHandlers, search, searchKeymap, searchPanelOpen,
} from "./vendor/codemirror.mjs";
import { render as mermaid } from "./vendor/pele.mjs";
import { rules, keys, look, setLook, NOTHING, FIRST, noteIn, blocksOf, closed, isOpen, opener, selectedBlock, typed, signed, check, beside, openCell, openBoard, back, again, cutSelection } from "./rules.mjs";
import { isObject, isDrawn, put, partsOf, placeOf, offsetOf } from "./markdown.mjs";
import { drawFormula, tokens, placeAt, placeInLine, Live } from "./formula.mjs";
import { Board } from "./board.mjs";
import { Table, swapped } from "./table.mjs";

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
// What an element shows instead of its source: a character, a new line, a name,
// or a formula drawn.
class Swap extends WidgetType {
  constructor(element) {
    super();
    this.element = element;
  }
  eq({ element }) {
    return ["kind", "shows", "draws"].every((k) => element[k] === this.element[k]);
  }
  toDOM() {
    return swapped(this.element);
  }
  ignoreEvent() {
    return false;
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
// A diagram or a formula is drawn from its source. One that can't be drawn says
// why, and shows the source (7.4).
const DRAW = {
  diagram: (source) => Object.assign(el("div", ""), { innerHTML: mermaid(source, { padding: 8, fontSize: 15 }).svg }),
  formula: (source) => (source.trim() ? drawFormula(source, true) : el("p", "nothing", "An empty formula")),
};
const trouble = (kind, error) => `This ${kind} can't be drawn: ${error.message}`;
// within puts what is drawn where its quotations and items are.
const within = (dom, { quotes, depth }) => {
  dom.classList.toggle("quote", quotes > 0);
  dom.classList.toggle("item", depth > 0);
  dom.style.cssText = `--quotes:${quotes};--depth:${depth}`;
  return dom;
};
class Drawing extends WidgetType {
  constructor({ kind, source, quotes, depth }, chosen, dark) {
    super();
    Object.assign(this, { kind, source, quotes, depth, chosen, dark });
  }
  eq(other) {
    return ["kind", "source", "quotes", "depth", "chosen", "dark"].every((k) => other[k] === this[k]);
  }
  toDOM(view) {
    const box = within(el("div", this.kind), this),
      drawn = el("div", "drawn" + (this.chosen ? " chosen" : ""));
    box.append(drawn);
    try {
      drawn.append(DRAW[this.kind](this.source));
    } catch (error) {
      drawn.append(el("p", "trouble", trouble(this.kind, error)), el("pre", "", this.source));
    }
    // A click goes into the source, where it shows (7.2).
    box.onmousedown = (e) => {
      if (e.button) return;
      e.preventDefault();
      goInto(view, box, this.kind === "formula" ? placeAt(drawn, this.source, true, e) : null);
    };
    return box;
  }
  get estimatedHeight() {
    return this.kind === "formula" ? 60 : 200;
  }
  ignoreEvent() {
    return true;
  }
}
// goInto puts the cursor in the source of a drawn block, at a place in it or at its
// start. The block's top stays where it is, also when another one above it closes
// (12.3).
function goInto(view, box, place) {
  const b = found(view, box);
  if (!b) return;
  const top = () => view.documentTop + view.lineBlockAt(b.from).top,
    before = top();
  view.focus();
  view.dispatch({ selection: { anchor: place === null ? b.body[0] : placeOf(b, place) }, userEvent: "select.pointer" });
  view.requestMeasure({
    read: () => top() - before,
    write: (moved) => {
      if (Math.abs(moved) > 1) view.scrollDOM.scrollTop += moved;
    },
  });
}
// While the source of a formula is open, its drawing floats below it, so that one
// sees what one writes and nothing moves (7.8, 7.9). The browser puts a popover
// above everything else on the page.
class Floating extends WidgetType {
  // block is the formula's, when it has lines of its own. at is where in the
  // source the cursor is, and pressing that the mouse button is down.
  constructor({ from, to, source, unfinished = false, block = null }, at, pressing) {
    super();
    Object.assign(this, { from, to, source, unfinished, block, at, pressing });
  }
  eq(other) {
    return ["from", "to", "source", "unfinished", "at", "pressing"].every((k) => other[k] === this[k]);
  }
  toDOM(view) {
    const at = el("span", "floats"),
      box = el("div", "floating");
    at.contentEditable = "false";
    at.live = new Live(!!this.block);
    box.popover = "manual";
    box.append(at.live.dom);
    at.append(box);
    box.style.visibility = "hidden"; // until it has a place
    at.place = () => at.isConnected && view.requestMeasure({ key: at, read: () => at.now.where(view, box), write: (style) => Object.assign(box.style, style) });
    box.onmousedown = (e) => {
      e.preventDefault();
      const place = e.button ? null : at.live.place(e),
        { from, block } = at.now;
      if (place !== null) view.dispatch({ selection: { anchor: block ? placeOf(block, place) : from + 1 + place }, userEvent: "select.pointer" });
    };
    this.show(at);
    // Into the page first.
    queueMicrotask(() => {
      if (!at.isConnected) return;
      box.showPopover();
      at.now.show(at);
      at.place();
    });
    addEventListener("scroll", at.place, true);
    addEventListener("resize", at.place);
    return at;
  }
  show(at) {
    const box = at.firstChild;
    at.now = this;
    at.live.set(this.source, this.at, this.unfinished);
    // Words are selected through it.
    box.style.pointerEvents = this.pressing ? "none" : "";
    // Of a long one, it shows about what the cursor is in.
    box.scrollTop = (this.at / this.source.length) * box.scrollHeight - box.clientHeight / 2;
  }
  updateDOM(at, view, was) {
    if (was.from !== this.from || !was.block !== !this.block) return false;
    this.show(at);
    at.place();
    return true;
  }
  destroy(at) {
    at.live.destroy();
    removeEventListener("scroll", at.place, true);
    removeEventListener("resize", at.place);
  }
  // where is below the source, or above it when there is no room. Beside a long
  // one it is at an edge of the page, away from the cursor.
  where(view, box) {
    const first = view.coordsAtPos(this.from, 1),
      last = view.coordsAtPos(this.to, -1),
      cursor = view.coordsAtPos(view.state.selection.main.head),
      page = document.querySelector("#note").getBoundingClientRect(),
      { width, height } = box.getBoundingClientRect();
    if (!cursor || cursor.bottom < page.top || cursor.top > page.bottom) return { visibility: "hidden" };
    const gap = this.block ? 14 : 6, // past the edge of a block's source
      above = (first?.top ?? -Infinity) - gap - height,
      below = (last?.bottom ?? Infinity) + gap,
      lowest = page.bottom - 8 - height,
      // A source that wraps starts at the edge of the words again.
      wraps = !first || !last || (!this.block && last.top > first.bottom - 4);
    let left = wraps ? view.contentDOM.getBoundingClientRect().left : first.left,
      top = below <= lowest ? below : above;
    if (below > lowest && above < page.top) {
      top = cursor.bottom + 6 <= lowest ? lowest : page.top + 8;
      left = page.right - width - 24; // where lines of source seldom reach
    }
    return { visibility: "", left: Math.max(page.left + 8, Math.min(left, page.right - width - 8)) + "px", top: top + "px" };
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
    return ["source", "chosen", "open", "dark", "quotes", "depth"].every((k) => other[k] === this[k]);
  }
  toDOM(view) {
    const dom = el("div", "object");
    dom.contentEditable = "false";
    dom.object = this.make(view, dom);
    dom.append(dom.object.dom);
    within(dom, this);
    this.update(dom, view);
    new ResizeObserver(() => view.requestMeasure()).observe(dom);
    return dom;
  }
  updateDOM(dom, view, from) {
    if (from.kind !== this.kind) return false;
    within(dom, this);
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

// step undoes or redoes from a cell. What it changed may be in the text, and
// then the cursor is there.
const step = (view, way) => {
  way(view);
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
        view.dispatch({ changes: put(found(view, dom), source), annotations: isolateHistory.of("full"), userEvent: "input.board" });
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
// Properties are a table as well, of names and their values.
class TableWidget extends ObjectWidget {
  make(view, dom) {
    return new Table({
      text: () => view.state.doc.toString(),
      table: () => found(view, dom),
      choose: () => {
        const b = found(view, dom);
        view.focus();
        view.dispatch({ selection: { anchor: b.from, head: b.to }, effects: setLook.of({ open: null }), userEvent: "select" });
      },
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
      undo: () => step(view, back),
      redo: () => step(view, again),
      extensions: [decorations, theme],
    });
  }
  update(dom, view) {
    const { open } = this;
    dom.object.set(this.table, this.text, { open: !!open, chosen: this.chosen, cell: open?.cell, at: open?.at });
  }
}

// ---- Decorations ----

const hide = Decoration.replace({});
const floating = (state, formula) => {
  const { from, block } = formula,
    { head } = state.selection.main,
    at = block ? offsetOf(block, head) : Math.max(0, head - from - 1);
  return Decoration.widget({ widget: new Floating(formula, at, !!state.field(look).pressing), side: -1 }).range(from);
};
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

  const blocks = blocksOf(state),
    drawn = blocks.filter((b) => isDrawn(b) && b.kind !== "rule" && !isOpen(state, b));
  for (const p of note.prefixes.values()) {
    if (p.block && drawn.some((b) => b.from <= p.line && p.line <= b.to)) continue;
    const heading = p.marks.find((m) => m.kind === "heading"),
      done = p.marks.some((m) => m.checked),
      quotes = note.lazy.get(p.line) ?? p.quotes;
    lineOf(p.line, {
      class: [heading && "h" + heading.level, quotes && "quote", p.depth && "item", done && "done"].filter(Boolean).join(" "),
      attributes: { style: `--quotes:${quotes};--depth:${p.depth}` },
    });
    if (p.to > p.from) out.push(Decoration.replace({ widget: new Sign(p.marks) }).range(p.from, p.to));
  }
  for (const [line, quotes] of note.lazy) if (!note.prefixes.has(line)) lineOf(line, { class: "quote", attributes: { style: `--quotes:${quotes};--depth:0` } });
  for (const e of closed(state)) {
    if (e.words) for (const m of e.marks) out.push(hide.range(...m));
    else out.push(Decoration.replace({ widget: new Swap(e) }).range(e.from, e.to));
  }
  for (const e of note.inlines) {
    if (e.kind === "underline") lineOf(e.marks[0][0] - state.sliceDoc(doc.lineAt(e.marks[0][0]).from, e.marks[0][0]).length, { class: "underline" });
    else if (e.kind !== "escape" && e.words && e.words[0] < e.words[1]) out.push(Decoration.mark({ class: "md-" + e.kind, ...(e.href && { attributes: { title: e.href } }) }).range(...e.words));
    if (!touches(e.from, e.to)) continue;
    if (e.kind !== "formula") for (const m of e.marks) out.push(mark("mark").range(...m));
    else {
      out.push(mark("mark").range(e.from, e.from + 1), mark("mark").range(e.to - 1, e.to), mark("latex").range(e.from + 1, e.to - 1), ...latex(state, e.from + 1, e.to - 1));
      // Words such as x or a + b look the same drawn.
      if (selection.main.empty && /[\\^_{]/.test(e.draws)) out.push(floating(state, { ...e, source: e.draws }));
    }
  }
  const being = unfinished(state);
  if (being && touches(being.from, being.to)) out.push(floating(state, being));
  // What shows as written has a look of its own.
  for (const s of note.styles) {
    if (!s.block) out.push(Decoration.mark({ class: "is-" + s.kind, ...(s.href && { attributes: { title: s.href } }) }).range(s.from, s.to));
    else for (let n = doc.lineAt(s.from).number; n <= doc.lineAt(s.to).number; n++) lineOf(doc.line(n).from, { class: "is-" + s.kind });
  }
  for (const p of note.pictures) out.push(Decoration.replace({ widget: new Picture(p, selection.main.from === p.from && selection.main.to === p.to) }).range(p.from, p.to));
  if (cell) return Decoration.set(out, true);

  for (const b of blocks) {
    const picked = b === chosen,
      about = { chosen: picked, dark: dark(), quotes: b.quotes, depth: b.depth };
    if (b.kind === "board") out.push(Decoration.replace({ block: true, widget: new BoardWidget({ ...about, source: b.source, open: open?.from === b.from }) }).range(b.from, b.to));
    else if (isObject(b)) {
      const text = doc.toString();
      out.push(Decoration.replace({ block: true, widget: new TableWidget({ ...about, kind: b.kind, source: text.slice(b.from, b.to), table: b, text, open: open?.from === b.from ? open : null }) }).range(b.from, b.to));
    } else if (b.kind === "rule") {
      if (isOpen(state, b)) out.push(mark("mark").range(b.lines[0].lead, b.to));
      else out.push(Decoration.replace({ widget: new Rule(picked) }).range(b.lines[0].lead, b.to));
    } else if (drawn.includes(b)) out.push(Decoration.replace({ block: true, widget: new Drawing(b, picked, dark()) }).range(b.from, b.to));
    else code(state, b, out);
  }
  return Decoration.set(out, true);
}
// code shows a block's lines, and its fences only while it is open. They keep
// their lines, so that nothing moves (12).
function code(state, b, out) {
  const open = isOpen(state, b),
    last = b.lines.length - 1;
  b.lines.forEach((l, i) => {
    const fence = last > 0 && (!i || (b.closed && i === last));
    out.push(Decoration.line({ class: "code" + (i ? "" : " first") + (i === last ? " last" : "") + (fence ? " fence" : "") }).range(l.from));
    if (fence && l.lead < l.to) out.push((open ? mark("mark") : Decoration.replace({ widget: new Language(i ? "" : b.language) })).range(l.lead, l.to));
  });
  const language = LANGUAGES[b.language];
  if (language) {
    let i = 0,
      at = b.body[0];
    highlightCode(b.source, language.parse(b.source), classHighlighter, (text, classes) => {
      if (classes) out.push(mark(classes).range(at, at + text.length));
      at += text.length;
    }, () => (at = b.inner[++i]?.lead ?? b.body[1]));
  }
  if (b.kind === "formula") {
    const parts = partsOf(b);
    for (const p of parts) out.push(...latex(state, ...p));
    if (!last) out.push(mark("mark").range(b.lines[0].lead, parts[0][0]), mark("mark").range(parts[0][1], b.to));
    out.push(floating(state, { from: b.lines[0].lead, to: b.to, source: b.source, block: b }));
  } else if (open && DRAW[b.kind]) {
    try {
      DRAW[b.kind](b.source);
    } catch (error) {
      out.push(Decoration.widget({ widget: new Trouble(trouble(b.kind, error)), block: true, side: 1 }).range(b.to));
    }
  }
}

export const decorations = StateField.define({
  create: decorate,
  update: (value, tr) => (tr.docChanged || tr.selection || tr.state.field(look) !== tr.startState.field(look) || tr.reconfigured || tr.effects.length ? decorate(tr.state) : value),
  provide: (field) => EditorView.decorations.from(field),
});

// latex gives a formula's source its colors, from a place in the note on.
const latex = (state, from, to) => tokens(state.sliceDoc(from, to)).map(([a, z, name]) => mark(name).range(from + a, from + z));

// unfinished is a formula in a line that has no last sign yet, while somebody is
// writing it. $5 and $HOME are none: it has a name such as \frac in it, or a ^.
function unfinished(state) {
  const { main } = state.selection,
    { doc } = state;
  if (!main.empty || blocksOf(state).some((b) => b.from <= main.head && main.head <= b.to)) return null;
  const line = doc.lineAt(main.head),
    m = /(?<!\\)\$(?![\s$])((?:\\.|[^\\$\n])+\\?)$/.exec(line.text.slice(0, main.head - line.from));
  if (!m || !/^\d\S*\^|^\D.*\^|\\[a-zA-Z]/.test(m[1])) return null;
  const from = line.from + m.index;
  if (noteIn(state).inlines.some((e) => (e.kind === "formula" || e.kind === "code") && e.from <= from && from < e.to)) return null;
  return { from, to: main.head, source: m[1], unfinished: true };
}

// The marks a line starts with, objects and pictures are passed in one step.
const atoms = EditorView.atomicRanges.of((view) => {
  const { state } = view;
  if (state.field(look).source) return Decoration.none;
  const note = noteIn(state);
  return Decoration.set(
    [...[...note.prefixes.values()].filter((p) => p.to > p.from), ...blocksOf(state).filter(isObject), ...note.pictures].map((r) => hide.range(r.from, r.to)),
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
    // Mod and a click follows a link, or goes to a footnote's text (5.5).
    const link = (e.metaKey || e.ctrlKey) && view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (link) {
      const { inlines, styles, text } = noteIn(view.state),
        at = [...inlines, ...styles].find((i) => (i.href || i.kind === "footnote") && i.from <= link && link <= i.to);
      if (/^(?:https?:|mailto:)/.test(at?.href ?? "")) {
        window.open(at.href, "_blank", "noopener");
        return true;
      }
      const note = at?.kind === "footnote" ? text.indexOf(`\n${text.slice(at.from, at.to)}:`) : -1;
      if (note >= 0) {
        view.dispatch({ selection: { anchor: note + 1 + at.to - at.from + 1 }, scrollIntoView: true, userEvent: "select" });
        return true;
      }
    }
    // What is open stays as it was until the button is released: the marks that
    // then show would move the words from under the pointer (12.1, 12.2).
    const { state } = view,
      { focused, touched, open } = state.field(look),
      drawn = e.detail === 1 && !e.shiftKey && e.target.closest?.(".md-formula"),
      from = drawn && view.posAtDOM(drawn),
      place = drawn ? placeInLine(noteIn(state).inlines.find((i) => i.kind === "formula" && i.from === from), drawn, e) : null;
    view.dispatch({ effects: setLook.of({ open: null, touched: true, pressing: focused && touched && !open ? state.selection : NOTHING }) });
    addEventListener("mouseup", () => release(view, place), { once: true });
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
    if (!selectedBlock(view.state)) return false;
    if (e.keyCode === 229) view.dispatch(typed(view.state, ""));
    // In a note that has no words, the browser has no place to put the first.
    else if ([...e.key].length === 1 && !e.metaKey && !e.ctrlKey) {
      view.dispatch(typed(view.state, e.key));
      return true;
    }
    return false;
  },
});
// release lets what the cursor touches open, and keeps the line that was clicked
// under the pointer (12.3). place is where in its source a formula was clicked.
function release(view, place) {
  setTimeout(() => {
    if (!view.dom.isConnected || !view.state.field(look).pressing) return;
    const at = () => view.coordsAtPos(view.state.selection.main.head)?.top,
      before = at();
    view.dispatch({ effects: setLook.of({ pressing: null }), ...(place !== null && view.state.selection.main.empty && { selection: { anchor: place }, userEvent: "select.pointer" }) });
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
  if (/^\$+$/.test(text)) {
    for (const sign of text) signed(view, sign) || view.dispatch(typed(view.state, sign) ?? { ...view.state.replaceSelection(sign), scrollIntoView: true, userEvent: "input.type" });
    return true;
  }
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
        search({ top: true }),
        keymap.of(searchKeymap.filter((k) => /^(?:Mod-f|Mod-g|F3|Escape)$/.test(k.key))),
        Prec.high(keymap.of(keys)),
        keymap.of(standardKeymap),
        drawSelection({ drawRangeCursor: false }),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "The note", spellcheck: "false" }),
        // Coming back to the text closes what was open: one place is edited at a
        // time (8.3.2). While one looks for something, the match is what is
        // touched, so that it shows (10.7).
        EditorView.focusChangeEffect.of((state, focused) => setLook.of(focused ? { focused, finding: false, open: null } : { focused, finding: searchPanelOpen(state) })),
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
      for (const c of text) signed(view, c) || view.dispatch(typed(view.state, c) ?? { ...view.state.replaceSelection(c), userEvent: "input.type" });
    },
  };
}
