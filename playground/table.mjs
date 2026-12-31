// A table in the note, or its properties. Its cells are text, so there is nothing to open first: a
// click, or an arrow key from the text beside it, goes straight into one
// (SPEC.md, section 8.4). A cell being written in is an editor of its own, with
// the same rules for the marks in a line.

import { EditorState, EditorView, keymap, Prec, standardKeymap, drawSelection } from "./vendor/codemirror.mjs";
import { readCell } from "./markdown.mjs";
import { drawFormula, placeInLine } from "./formula.mjs";
import { FIRST, look, rules, keys, typed, cellsOf } from "./rules.mjs";

// In the file a bar in a cell is \\|, and on screen it is only a bar (8.4.3).
// A property's value has quotes where YAML would read it as something else, and
// no space at its end. Nor has a cell: the spaces there are the table's.
export const WRITING = {
  table: {
    plain: (raw) => raw.replace(/\\[\\|]/g, (m) => (m === "\\|" ? "|" : m)),
    written: (words) => words.replace(/\\[\s\S]|\|/g, (m) => (m === "|" ? "\\|" : m)).replace(/\n/g, " ").trim(),
  },
  properties: {
    plain: (raw) => (raw[0] === '"' ? raw.slice(1, -1).replace(/\\(["\\])/g, "$1") : raw[0] === "'" ? raw.slice(1, -1).replaceAll("''", "'") : raw),
    written(words, was) {
      const value = words.replace(/\n/g, " ").trimEnd();
      const quoted = /^"/.test(was) ? value !== "" : /^\s|^[[\]{}#&*!|>'"%@`,]|^[-?:](?:\s|$)|:(?:\s|$)|\s#/.test(value);
      return quoted ? `"${value.replace(/["\\]/g, "\\$&")}"` : value;
    },
  },
};

// writeCell gives the change that makes a cell say something else, and touches
// nothing but what differs.
export function writeCell(text, table, row, column, value) {
  const r = table.rows[row],
    cell = r.cells[column];
  let now = WRITING[table.kind].written(value, cell ? text.slice(cell.from, cell.to) : "");
  if (!cell) {
    // The row is shorter than the table: the cells before this one come too.
    const closed = /\|\s*$/.test(text.slice(r.from, r.to)),
      missing = r.cells.slice(0, column).filter((c) => !c).length;
    return { from: r.to, insert: (closed ? "" : " |") + "  |".repeat(missing) + " " + now + " |" };
  }
  // A backslash at the end would take the bar that closes the cell.
  if (/(?:^|[^\\])(?:\\\\)*\\$/.test(now) && text[cell.to] === "|") now += " ";
  if (cell.tight && now) now = " " + now;
  // Without a bar at the edge of its row, an empty cell there would be no cell,
  // and one that starts as a list or a heading does would be that.
  const line = text.slice(r.from, r.to);
  if (table.kind === "table") {
    if (!column && !/^\s*\|/.test(line) && /^$|^[-+*>#`~=]|^\d+[.)]/.test(now)) now = "| " + now;
    if (now === "" && column === r.cells.length - 1 && !/\|\s*$/.test(line)) now = "|";
  }
  const was = text.slice(cell.from, cell.to);
  let a = 0,
    z = 0;
  while (a < was.length && a < now.length && was[a] === now[a]) a++;
  while (z < was.length - a && z < now.length - a && was.at(-1 - z) === now.at(-1 - z)) z++;
  return { from: cell.from + a, to: cell.to - z, insert: now.slice(a, now.length - z) };
}
const addRow = (table) => ({ from: table.to, insert: "\n" + table.indent + "|" + "  |".repeat(table.rows[0].cells.length) });

export class Table {
  // host is the note: text(), table() the table as it is read now, change(),
  // open(cell), leave(forward), undo(), redo(), and extensions for a cell.
  constructor(host) {
    this.host = host;
    this.dom = document.createElement("div");
    this.cell = null; // [row, column] being written in
    this.dom.addEventListener("mousedown", (e) => {
      const td = e.target.closest("td, th");
      if (!td || td.contains(this.view?.dom)) return;
      e.preventDefault();
      const [row, column] = [+td.dataset.row, +td.dataset.column],
        cells = cellsOf(this.table).filter(([r]) => r === row);
      if (cells.some(([, c]) => c === column)) this.host.open([row, column], { x: e.clientX, y: e.clientY, place: this.placeIn(td, row, column, e) });
      else if (cells.length) this.host.open(cells[0], "end"); // a property's name
      else this.host.choose();
    });
  }

  set(table, text, { open, chosen, cell, at }) {
    this.table = table;
    this.dom.className = table.kind === "table" ? "table" : "table properties";
    this.dom.classList.toggle("chosen", chosen && !open);
    const source = text.slice(table.from, table.to);
    if (!open) this.closeCell();
    const moved = open && (!this.cell || this.cell[0] !== cell[0] || this.cell[1] !== cell[1]);
    if (moved) this.closeCell();
    if (source !== this.source) {
      this.source = source;
      this.draw(text);
    } else if (this.stale) this.draw(text);
    if (!open) return;
    if (moved) this.openCell(cell, at, text);
    else this.follow(text);
  }

  draw(text) {
    this.stale = false;
    const { rows, align } = this.table;
    const body = document.createElement("table");
    rows.forEach((r, i) => {
      const tr = body.insertRow();
      r.cells.forEach((c, j) => {
        const td = document.createElement((this.table.kind === "table" ? i : j) ? "td" : "th");
        td.dataset.row = i;
        td.dataset.column = j;
        if (align[j]) td.style.textAlign = align[j];
        if (!(this.view && this.cell[0] === i && this.cell[1] === j)) {
          const raw = c ? text.slice(c.from, c.to) : "";
          if (c?.fixed) td.append(raw.replace(/^\n/, ""));
          else td.append(...inlineNodes(this.plain(raw)));
          td.classList.toggle("fixed", !!c?.fixed && j > 0);
        }
        tr.append(td);
      });
    });
    // The field stays where it is on the page, so that it keeps the keyboard and
    // what an input method is composing.
    const kept = this.view && this.dom.querySelector("table");
    if (kept && kept.rows.length === body.rows.length && kept.rows[0].cells.length === body.rows[0].cells.length) {
      [...kept.rows].forEach((tr, i) =>
        [...tr.cells].forEach((td, j) => {
          if (this.cell[0] === i && this.cell[1] === j) return;
          td.replaceChildren(...body.rows[i].cells[j].childNodes);
        }),
      );
    } else {
      this.dom.replaceChildren(body);
      if (this.view) body.rows[this.cell[0]]?.cells[this.cell[1]]?.replaceChildren(this.view.dom);
    }
  }

  // placeIn is where in a cell's text a click on a formula goes. The cell's field
  // is made after it, and shows the source.
  placeIn(td, row, column, e) {
    const drawn = e.target.closest(".md-formula"),
      { from, to } = this.table.rows[row].cells[column];
    if (!drawn) return null;
    const formulas = readCell(this.plain(this.host.text().slice(from, to))).inlines.filter((i) => i.kind === "formula");
    return placeInLine(formulas[[...td.querySelectorAll(".md-formula, .wrong")].indexOf(drawn)], drawn, e);
  }
  plain(raw) {
    return WRITING[this.table.kind].plain(raw);
  }
  value(text) {
    const c = this.table.rows[this.cell[0]]?.cells[this.cell[1]];
    return c ? this.plain(text.slice(c.from, c.to)) : "";
  }
  openCell(cell, at, text) {
    this.cell = cell;
    const td = this.dom.querySelector(`[data-row="${cell[0]}"][data-column="${cell[1]}"]`);
    if (!td) return void (this.cell = null);
    const doc = this.value(text);
    this.view = new EditorView({
      state: EditorState.create({
        doc,
        selection: { anchor: at === "end" ? doc.length : 0 },
        extensions: [
          look.init(() => ({ ...FIRST, cell: true })),
          rules,
          Prec.highest(keymap.of(this.keys())),
          keymap.of(keys),
          keymap.of(standardKeymap),
          drawSelection({ drawRangeCursor: false }),
          EditorView.lineWrapping,
          EditorView.inputHandler.of((view, from, to, insert) => {
            const spec = view.composing ? null : typed(view.state, insert);
            if (spec) view.dispatch(spec);
            return !!spec;
          }),
          this.host.extensions,
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !this.following) this.host.change(writeCell(this.host.text(), this.host.table(), ...this.cell, u.state.doc.toString()), u.transactions.some((t) => t.isUserEvent("input.type") || t.isUserEvent("delete.backward")));
          }),
        ],
      }),
    });
    td.replaceChildren(this.view.dom);
    // Into the page first: a widget may still be on its way there.
    const view = this.view;
    queueMicrotask(() => {
      if (view !== this.view) return;
      view.focus();
      if (at?.x !== undefined) {
        const pos = at.place ?? view.posAtCoords(at, false);
        view.dispatch({ selection: { anchor: pos }, userEvent: "select" });
      }
    });
  }
  closeCell() {
    if (!this.view) return;
    this.view.destroy();
    this.view = this.cell = null;
    this.stale = true;
  }
  // follow brings in what changed the cell from outside, such as undo.
  follow(text) {
    if (!this.view) return;
    const now = this.value(text),
      was = this.view.state.doc.toString();
    if (now === was || now === was.trim() || now === was.trimEnd()) return;
    let a = 0,
      z = 0;
    while (a < was.length && a < now.length && was[a] === now[a]) a++;
    while (z < was.length - a && z < now.length - a && was.at(-1 - z) === now.at(-1 - z)) z++;
    this.following = true;
    this.view.dispatch({ changes: { from: a, to: was.length - z, insert: now.slice(a, now.length - z) }, selection: { anchor: now.length - z } });
    this.following = false;
  }

  keys() {
    // Past the first cell and past the last one is the text beside the table.
    const go = (list, i, at) => {
      if (list[i]) this.host.open(list[i], at);
      else this.host.leave(i > 0);
      return true;
    };
    const here = ([row, column]) => row === this.cell[0] && column === this.cell[1];
    const along = (by, at) => {
      const list = cellsOf(this.table);
      return go(list, list.findIndex(here) + by, at);
    };
    const down = (by) => {
      const list = cellsOf(this.table).filter(([, column]) => column === this.cell[1]);
      return go(list, list.findIndex(here) + by, "end");
    };
    // A cell can be several lines high, and an arrow key goes through them first.
    const edge = (view, forward) => {
      const { main } = view.state.selection;
      if (!main.empty) return false;
      const here = view.coordsAtPos(main.head),
        last = view.coordsAtPos(forward ? view.state.doc.length : 0);
      return !here || !last || Math.abs(here.top - last.top) < 4;
    };
    const at = (view, pos) => view.state.selection.main.empty && view.state.selection.main.head === pos;
    return [
      { key: "ArrowLeft", run: (v) => at(v, 0) && along(-1, "end") },
      { key: "ArrowRight", run: (v) => at(v, v.state.doc.length) && along(1, "start") },
      { key: "ArrowUp", run: (v) => edge(v, false) && down(-1) },
      { key: "ArrowDown", run: (v) => edge(v, true) && down(1) },
      {
        key: "Tab",
        run: () => {
          if (this.table.kind === "table" && here(cellsOf(this.table).at(-1))) this.host.change(addRow(this.host.table()), false);
          return along(1, "end");
        },
        shift: () => here(cellsOf(this.table)[0]) || along(-1, "end"),
      },
      { key: "Enter", run: () => down(1) },
      { key: "Escape", run: () => this.host.leave(true) || true },
      { key: "Mod-z", run: () => this.host.undo() || true, shift: () => this.host.redo() || true },
    ];
  }
}

// inlineNodes draws words with their formatting, and none of their marks.
export function inlineNodes(text) {
  const { inlines, pictures } = readCell(text),
    out = [];
  const cuts = new Set([0, text.length, ...[...inlines, ...pictures].flatMap((e) => [e.from, e.to, ...(e.marks ?? []).flat()])]);
  const swaps = inlines.filter((e) => !e.words);
  const at = [...cuts].sort((a, b) => a - b);
  for (let i = 0; i + 1 < at.length; i++) {
    const [from, to] = [at[i], at[i + 1]];
    const picture = pictures.find((p) => p.from <= from && to <= p.to);
    if (picture) {
      if (picture.from === from) out.push(Object.assign(document.createElement("img"), { src: picture.src, alt: picture.alt }));
      continue;
    }
    const swap = swaps.find((e) => e.from <= from && to <= e.to);
    if (swap) {
      if (swap.from === from) out.push(swapped(swap));
      continue;
    }
    if (inlines.some((e) => e.marks.some(([a, b]) => a <= from && to <= b))) continue;
    const kinds = inlines.filter((e) => e.from <= from && to <= e.to && e.kind !== "escape").map((e) => "md-" + e.kind);
    const span = document.createElement("span");
    span.className = kinds.join(" ");
    span.textContent = text.slice(from, to);
    out.push(span);
  }
  return out;
}

// swapped is what an element shows instead of its source: a character, a new
// line, a name, or a formula drawn.
export function swapped({ kind, shows, draws }) {
  const span = Object.assign(document.createElement("span"), { className: "md-" + kind });
  if (kind === "break") span.append(document.createElement("br"));
  else if (kind !== "formula") span.textContent = shows;
  else
    try {
      span.append(drawFormula(draws, false));
    } catch (error) {
      Object.assign(span, { className: "wrong", textContent: `$${draws}$`, title: `This formula can't be drawn: ${error.message}` });
    }
  return span;
}
