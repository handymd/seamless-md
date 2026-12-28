// A table in the note. Its cells are text, so there is nothing to open first: a
// click, or an arrow key from the text beside it, goes straight into one
// (SPEC.md, section 8.4). A cell being written in is an editor of its own, with
// the same rules for the marks in a line.

import { EditorState, EditorView, keymap, Prec, standardKeymap, drawSelection } from "./vendor/codemirror.mjs";
import { readCell } from "./markdown.mjs";
import { FIRST, look, rules, keys, typed } from "./rules.mjs";

// In the file a bar in a cell is \\|, and on screen it is only a bar (8.4.3).
const plain = (raw) => raw.replace(/\\[\\|]/g, (m) => (m === "\\|" ? "|" : m));
const escaped = (text) => text.replace(/\\[\s\S]|\|/g, (m) => (m === "|" ? "\\|" : m)).replace(/\n/g, " ");

// writeCell gives the change that makes a cell say something else, and touches
// nothing but what differs.
function writeCell(text, table, row, column, value) {
  const r = table.rows[row],
    cell = r.cells[column];
  let now = escaped(value);
  if (!cell) {
    // The row is shorter than the table: the cells before this one come too.
    const closed = /\|\s*$/.test(text.slice(r.from, r.to)),
      missing = r.cells.slice(0, column).filter((c) => !c).length;
    return { from: r.to, insert: (closed ? "" : " |") + "  |".repeat(missing) + " " + now + " |" };
  }
  // A backslash at the end would take the bar that closes the cell.
  if (/(?:^|[^\\])(?:\\\\)*\\$/.test(now) && text[cell.to] === "|") now += " ";
  const was = text.slice(cell.from, cell.to);
  let a = 0,
    z = 0;
  while (a < was.length && a < now.length && was[a] === now[a]) a++;
  while (z < was.length - a && z < now.length - a && was.at(-1 - z) === now.at(-1 - z)) z++;
  return { from: cell.from + a, to: cell.to - z, insert: now.slice(a, now.length - z) };
}
const addRow = (table) => ({ from: table.to, insert: "\n|" + "  |".repeat(table.rows[0].cells.length) });

export class Table {
  // host is the note: text(), table() the table as it is read now, change(),
  // open(cell), leave(forward), undo(), redo(), and extensions for a cell.
  constructor(host) {
    this.host = host;
    this.dom = document.createElement("div");
    this.dom.className = "table";
    this.cell = null; // [row, column] being written in
    this.dom.addEventListener("mousedown", (e) => {
      const td = e.target.closest("td, th");
      if (!td || td.contains(this.view?.dom)) return;
      e.preventDefault();
      this.host.open([+td.dataset.row, +td.dataset.column], { x: e.clientX, y: e.clientY });
    });
  }

  set(table, text, { open, chosen, cell, at }) {
    this.table = table;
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
        const td = document.createElement(i ? "td" : "th");
        td.dataset.row = i;
        td.dataset.column = j;
        if (align[j]) td.style.textAlign = align[j];
        if (!(this.view && this.cell[0] === i && this.cell[1] === j)) td.append(...inlineNodes(c ? plain(text.slice(c.from, c.to)) : ""));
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

  value(text) {
    const c = this.table.rows[this.cell[0]]?.cells[this.cell[1]];
    return c ? plain(text.slice(c.from, c.to)) : "";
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
        const pos = view.posAtCoords(at, false);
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
    if (now === was || now === was.trim()) return;
    let a = 0,
      z = 0;
    while (a < was.length && a < now.length && was[a] === now[a]) a++;
    while (z < was.length - a && z < now.length - a && was.at(-1 - z) === now.at(-1 - z)) z++;
    this.following = true;
    this.view.dispatch({ changes: { from: a, to: was.length - z, insert: now.slice(a, now.length - z) }, selection: { anchor: now.length - z } });
    this.following = false;
  }

  keys() {
    const size = () => [this.table.rows.length, this.table.rows[0].cells.length];
    const go = (row, column, at) => {
      const [rows, columns] = size();
      if (row < 0) this.host.leave(false);
      else if (row >= rows) this.host.leave(true);
      else this.host.open([row, Math.min(column, columns - 1)], at);
      return true;
    };
    const along = (by, at) => {
      const [rows, columns] = size(),
        next = this.cell[0] * columns + this.cell[1] + by;
      if (next < 0) return go(-1);
      if (next >= rows * columns) return go(rows);
      return go(Math.floor(next / columns), next % columns, at);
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
      { key: "ArrowUp", run: (v) => edge(v, false) && go(this.cell[0] - 1, this.cell[1], "end") },
      { key: "ArrowDown", run: (v) => edge(v, true) && go(this.cell[0] + 1, this.cell[1], "end") },
      {
        key: "Tab",
        run: () => {
          const [rows, columns] = size();
          if (this.cell[0] === rows - 1 && this.cell[1] === columns - 1) this.host.change(addRow(this.host.table()), false);
          return along(1, "end");
        },
        shift: () => (this.cell[0] || this.cell[1] ? along(-1, "end") : true),
      },
      { key: "Enter", run: () => go(this.cell[0] + 1, this.cell[1], "end") },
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
  const at = [...cuts].sort((a, b) => a - b);
  for (let i = 0; i + 1 < at.length; i++) {
    const [from, to] = [at[i], at[i + 1]];
    const picture = pictures.find((p) => p.from <= from && to <= p.to);
    if (picture) {
      if (picture.from === from) out.push(Object.assign(document.createElement("img"), { src: picture.src, alt: picture.alt }));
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
