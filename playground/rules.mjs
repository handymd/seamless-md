// The rules of SPEC.md, as functions of an editor's state: what opens, where
// the cursor may stand, and what each key does to the text. Nothing here
// touches a page, so the tests run it without a browser. The numbers in the
// comments are the specification's sections.

import {
  EditorState, EditorSelection, StateField, StateEffect, findClusterBreak, history, undo, redo, isolateHistory,
} from "./vendor/codemirror.mjs";
import { read, readCell, isObject, isDrawn } from "./markdown.mjs";

const { cursor, range } = EditorSelection;

// ---- What a state is worked out from ----

const notes = new WeakMap();
const noteOf = (doc, cell = false) => {
  if (!notes.has(doc)) notes.set(doc, cell ? readCell(doc.toString()) : read(doc.toString()));
  return notes.get(doc);
};
export const noteIn = (state) => noteOf(state.doc, state.field(look).cell);

// The view state (3.1): what concerns only how the note is looked at.
//   focused   somebody is writing in the note
//   touched   whether the cursor was moved since the note was opened (7.3)
//   pressing  the selection from before the mouse button went down, while it is
//             down: what is open stays as it was until it is released (12.2).
//             NOTHING when nothing was open
//   source    the source view (14)
//   open      the object being edited: { from, cell, at }
//   raw       where a table or properties being typed are, which show as text
//             until the cursor leaves them
//   finding   the panel for finding is open
//   cell      the text is a table's cell, where nothing starts a line
export const setLook = StateEffect.define();
export const NOTHING = EditorSelection.create([cursor(0)]);
export const FIRST = { focused: true, touched: true, pressing: null, source: false, open: null, raw: null, finding: false, cell: false };
export const look = StateField.define({
  create: () => FIRST,
  update(value, tr) {
    let next = value;
    if (!next.touched && (tr.docChanged || tr.isUserEvent("select"))) next = { ...next, touched: true };
    for (const e of tr.effects) if (e.is(setLook)) next = { ...next, ...e.value };
    if (tr.docChanged) {
      const map = (pos) => tr.changes.mapPos(pos, 1);
      if (next.pressing && next.pressing !== NOTHING) next = { ...next, pressing: next.pressing.map(tr.changes) };
      if (next.open && next.open === value.open) next = { ...next, open: { ...next.open, from: map(next.open.from) } };
      if (next.raw !== null && next.raw === value.raw) next = { ...next, raw: map(next.raw) };
    }
    // The object that was open is gone, or can't be told from another (9.5.3).
    if (next.open && !noteOf(tr.newDoc).blocks.some((b) => b.from === next.open.from && isObject(b))) next = { ...next, open: null };
    if (next.raw !== null) {
      const b = noteOf(tr.newDoc).blocks.find((b) => isTyped(b) && b.from === next.raw),
        { head } = tr.newSelection.main;
      if (!b || head < b.from || head > b.to) next = { ...next, raw: null };
    }
    return next;
  },
});


// isTyped says whether a block is an object one can type out, sign by sign.
const isTyped = (b) => b.kind === "table" || b.kind === "properties";

// blocksOf are the blocks of a note. In the source view there are none.
export function blocksOf(state) {
  const { source, raw } = state.field(look);
  return source ? [] : noteIn(state).blocks.filter((b) => b.from !== raw);
}
const prefixAt = (state, pos) => (state.field(look).source ? undefined : noteIn(state).prefixes.get(state.doc.lineAt(pos).from));
const blockAt = (state, pos) => blocksOf(state).find((b) => b.from <= pos && pos <= b.to);
const exactly = (r, b) => !r.empty && r.from === b.from && r.to === b.to;

// selectedBlock is a drawn block selected as a whole.
export const selectedBlock = (state) => blocksOf(state).find((b) => isDrawn(b) && exactly(state.selection.main, b));

// ---- What opens (5.1, 7) ----

// opener gives a function that says whether something from one place to another
// is touched: by the cursor, or by either end of a selection.
export function opener(state) {
  const { focused, finding, touched, pressing, open } = state.field(look);
  if (!(focused || finding) || !touched || open || pressing === NOTHING || state.readOnly) return () => false;
  const ends = (pressing ?? state.selection).ranges.flatMap((r) => (r.empty ? [r.head] : [r.anchor, r.head]));
  return (from, to) => ends.some((p) => from <= p && p <= to);
}
export function isOpen(state, block) {
  return !isObject(block) && opener(state)(block.from, block.to) && !(isDrawn(block) && exactly(state.field(look).pressing?.main ?? state.selection.main, block));
}
// closed are the elements in lines that the cursor doesn't touch. Some show as
// something else, and of the others only the marks hide.
export function closed(state) {
  if (state.field(look).source) return [];
  const touches = opener(state);
  return noteIn(state).inlines.filter((e) => !touches(e.from, e.to));
}
// shown is the text of the note as it reads on screen, for the `show` examples.
export function shown(state) {
  let text = state.doc.toString();
  const marks = closed(state).filter((e) => e.draws === undefined).flatMap((e) => e.marks.map((m) => [...m, e.shows ?? ""]));
  for (const [from, to, shows] of marks.sort((a, b) => b[0] - a[0])) text = text.slice(0, from) + shows + text.slice(to);
  return text.replaceAll("\n", "⏎");
}

// ---- Where the cursor may stand (5.2, 6.1, 8.1) ----

function settle(note, raw, selection) {
  const blocks = note.blocks.filter((b) => isObject(b) && b.from !== raw);
  const lineStart = (pos) => note.text.lastIndexOf("\n", pos - 1) + 1;
  const words = (pos) => Math.max(pos, note.prefixes.get(lineStart(pos))?.to ?? 0);
  return EditorSelection.create(
    selection.ranges.map((r) => {
      if (r.empty) {
        const b = blocks.find((b) => b.from <= r.head && r.head <= b.to);
        if (b) return range(b.from, b.to);
        const p = note.pictures.find((p) => p.from < r.head && r.head < p.to);
        const at = words(p ? p.to : r.head);
        return at === r.head ? r : cursor(at, r.assoc, r.bidiLevel ?? undefined, r.goalColumn);
      }
      // All of an object is selected, or none of it (8.1.3).
      let { from, to } = r;
      const f = [...blocks, ...note.pictures].find((b) => b.from < from && from < b.to),
        t = [...blocks, ...note.pictures].find((b) => b.from < to && to < b.to);
      from = f ? f.from : blocks.some((b) => b.from === from) ? from : words(from);
      to = t ? t.to : words(to);
      if (from === r.from && to === r.to) return r;
      return r.anchor <= r.head ? range(from, Math.max(from, to), r.goalColumn) : range(Math.max(from, to), from, r.goalColumn);
    }),
    selection.mainIndex,
  );
}
const settled = EditorState.transactionFilter.of((tr) => {
  if (!tr.selection && !tr.docChanged) return tr;
  const before = tr.startState.field(look);
  const now = tr.effects.reduce((v, e) => (e.is(setLook) ? { ...v, ...e.value } : v), before);
  if (now.source) return tr;
  const note = noteOf(tr.newDoc, now.cell),
    { head } = tr.newSelection.main;
  // GitHub's Markdown reads a line right under a table as a row of it. Words
  // written there get an empty line above them, and stay words (8.4.5).
  const row = tr.docChanged && (tr.isUserEvent("input") || tr.isUserEvent("delete")) ? swallowed(tr, note) : null;
  if (row) {
    const past = (pos) => (pos > row.from ? pos + row.insert.length : pos),
      doc = tr.newDoc.replace(row.from, row.from, tr.startState.toText(row.insert)),
      { anchor } = tr.newSelection.main;
    return [tr, { changes: row, selection: settle(noteOf(doc), null, EditorSelection.single(past(anchor), past(head))), sequential: true }];
  }
  let raw = now.raw;
  const more = {};
  // A table is text until the person who types it has left it, and so are
  // properties.
  if (tr.isUserEvent("input.type") && raw === null) {
    const b = note.blocks.find((b) => isTyped(b) && b.from <= head && head <= b.to);
    if (b && !blockAt(tr.startState, tr.startState.selection.main.head)) {
      raw = b.from;
      more.effects = setLook.of({ raw });
    }
  } else if (raw !== null && tr.docChanged) raw = tr.changes.mapPos(raw, 1);
  const selection = settle(note, raw, tr.newSelection);
  if (!selection.eq(tr.newSelection)) more.selection = selection;
  return more.selection || more.effects ? [tr, { ...more, sequential: true }] : tr;
});

// swallowed gives the line break that keeps a table from taking in a line that
// was below it, or is written there now.
function swallowed(tr, note) {
  if (tr.startState.field(look).cell) return null;
  for (const b of blocksOf(tr.startState)) {
    if (b.kind !== "table") continue;
    const from = tr.changes.mapPos(b.from, -1),
      to = tr.changes.mapPos(b.to, -1),
      now = note.blocks.find((n) => n.kind === "table" && n.from === from);
    // Rows are added at its end from in the table, and start with a bar.
    if (now && now.to > to && note.text[to] === "\n" && !note.text.slice(to + 1, now.to).startsWith(b.indent + "|")) return { from: to, insert: "\n" + b.indent.trimEnd() };
  }
  return null;
}

// ---- Taking text away (5.3, 7.5) ----

const isSource = (b) => !isObject(b) && b.kind !== "rule";

// cut takes the text between two places out, and puts `insert` there. An element
// that is cut into keeps its marks, and one with no words left goes with them.
function cut(state, lo, hi, insert = "") {
  const { text, inlines } = noteIn(state),
    gone = new Uint8Array(text.length + 1).fill(1, lo, hi);
  for (const e of inlines.toSorted((a, b) => a.to - a.from - (b.to - b.from))) {
    if (e.to <= lo || e.from >= hi || (lo <= e.from && e.to <= hi)) continue;
    if (!e.words) continue; // it shows as written when it is cut into
    if (e.marks.some(([from, to]) => from <= lo && hi <= to)) continue; // only part of a mark that shows
    const words = gone.subarray(...e.words);
    if (insert || words.includes(0)) for (const m of e.marks) gone.fill(0, ...m);
    else gone.fill(1, e.from, e.to);
  }
  for (const b of blocksOf(state)) {
    const source = isSource(b);
    // The fences of a block that is cut into stay, on lines of their own.
    if (source && lo < b.from && b.from < hi && hi < b.to) gone.fill(0, b.from - 1, b.body[0]);
    if (source && b.closed && b.from < lo && lo <= b.to && b.to < hi) gone.fill(0, b.lines.length > 1 ? text.lastIndexOf("\n", b.to - 1) : b.body[1], b.to + 1);
    if (lo === b.to && hi > lo) gone[lo] = 0;
    if (hi === b.from && lo < hi && lo > 0 && text[lo - 1] !== "\n") gone[hi - 1] = 0;
  }
  const changes = [];
  let at = lo;
  for (let i = 0; i < text.length; i++) {
    if (!gone[i]) continue;
    let to = i;
    while (gone[to] && to < text.length) to++;
    changes.push({ from: i, to });
    if (i < lo) at -= Math.min(to, lo) - i;
    i = to;
  }
  if (insert) changes.push({ from: lo, insert });
  return { changes, selection: cursor(at + insert.length), scrollIntoView: true, userEvent: insert ? "input" : "delete" };
}

// ---- Numbers that follow (6.5) ----

const countsUp = (items) => items.every((n, i) => !i || n.number.value === items[i - 1].number.value + 1);
const allSame = (items) => items.length > 1 && items.every((n) => n.number.value === items[0].number.value);

// follow makes the numbers after an item added or removed go on counting, if
// they counted up before.
function follow(state, spec) {
  const tr = state.changes(spec.changes),
    before = noteIn(state).lists,
    doc = tr.apply(state.doc),
    fixes = [];
  for (const list of read(doc.toString()).lists) {
    if (!tr.touchesRange(...[list.from, list.to].map((p) => tr.invertedDesc.mapPos(p)))) continue;
    const old = before.filter((l) => tr.mapPos(l.from, -1) <= list.to && tr.mapPos(l.to, 1) >= list.from);
    if (!old.length || !old.every((l) => countsUp(l.items))) continue;
    const same = old.filter((l) => tr.mapPos(l.from, -1) <= list.from);
    const first = (same.at(-1) ?? old[0]).items[0].number.value;
    // A list one level down starts over.
    const base = same.length || list.items[0].number.value === first ? first : list.items[0].number.value;
    list.items.forEach(({ number }, i) => {
      if (number.value !== base + i) fixes.push({ from: number.from, to: number.to, insert: String(base + i) });
    });
  }
  if (!fixes.length) return spec;
  const more = doc.length ? EditorState.create({ doc }).changes(fixes) : null;
  const move = (p) => more.mapPos(p, 1);
  const { main } = EditorSelection.create([spec.selection]);
  return { ...spec, changes: tr.compose(more), selection: range(move(main.anchor), move(main.head)) };
}

// ---- Keys ----

const clusterAt = (state, pos, forward) => {
  const line = state.doc.lineAt(pos);
  return line.from + findClusterBreak(line.text, pos - line.from, forward);
};
const selectBlock = (b) => ({ selection: range(b.from, b.to), scrollIntoView: true, userEvent: "select" });
const goTo = (pos) => ({ selection: cursor(pos), scrollIntoView: true, userEvent: "select" });

// beside puts the cursor on the line before or after a block, and makes one if
// the note starts or ends with it (8.2.4). Nothing goes before properties, which
// only count at the start.
export function beside(state, block, forward) {
  const { doc } = state;
  if (!forward && block.kind === "properties") return {};
  if (forward ? block.to < doc.length : block.from > 0) return stepTo(state, forward ? block.to + 1 : block.from - 1, forward);
  return forward
    ? { changes: { from: block.to, insert: "\n" }, selection: cursor(block.to + 1), scrollIntoView: true, userEvent: "input" }
    : { changes: { from: 0, insert: "\n" }, selection: cursor(0), scrollIntoView: true, userEvent: "input" };
}
// stepTo goes to a place on another line. A table there is gone into, another
// object is selected, and a source block opens.
function stepTo(state, pos, forward) {
  const b = blockAt(state, pos);
  const cell = b?.rows && cellsOf(b).at(forward ? 0 : -1);
  if (cell) return openCell(b, ...cell, forward ? "start" : "end");
  if (b && isObject(b)) return selectBlock(b);
  return goTo(Math.max(pos, prefixAt(state, pos)?.to ?? 0));
}
// cellsOf are the places in a table or in properties that can be written in, in
// the order one goes through them: [row, column].
export const cellsOf = (b) => b.rows.flatMap((r, i) => r.cells.flatMap((c, j) => (c?.fixed ? [] : [[i, j]])));
export const openCell = (b, row, column, at) => ({
  selection: range(b.from, b.to),
  effects: setLook.of({ open: { from: b.from, cell: [row, column], at } }),
  scrollIntoView: true,
  userEvent: "select",
});

// An open board is what is selected in the note, so that undo comes back to it.
export const openBoard = (b) => ({ selection: range(b.from, b.to), effects: setLook.of({ open: { from: b.from } }), userEvent: "select" });

const horizontal = (forward, extend) => (state) => {
  const { main } = state.selection,
    { doc } = state;
  if (!extend && !main.empty) {
    const b = selectedBlock(state);
    return b ? beside(state, b, forward) : goTo(forward ? main.to : main.from);
  }
  const at = main.head,
    line = doc.lineAt(at),
    inside = blockAt(state, at);
  let to;
  if (extend && inside && isObject(inside) && at === (forward ? inside.from : inside.to)) to = forward ? inside.to : inside.from;
  else if (forward ? at < line.to : at > Math.max(line.from, prefixAt(state, at)?.to ?? 0)) {
    const p = noteIn(state).pictures.find((p) => (forward ? p.from : p.to) === at);
    to = p ? (forward ? p.to : p.from) : clusterAt(state, at, forward);
  } else {
    to = forward ? line.to + 1 : line.from - 1;
    if (to < 0 || to > doc.length) return {};
    if (!extend) return stepTo(state, to, forward);
    const b = blockAt(state, to);
    if (b && isObject(b)) to = forward ? b.to : b.from;
    else to = Math.max(to, prefixAt(state, to)?.to ?? 0);
  }
  return extend ? { selection: range(main.anchor, to), scrollIntoView: true, userEvent: "select" } : goTo(to);
};

// toBoundary goes to the start or the end of the line on screen. Where only marks
// that don't show are left up to the edge of the text's line, it goes past them,
// so that what is typed there isn't bold.
const toBoundary = (forward, extend) => (state, view) => {
  const { main } = state.selection;
  if (selectedBlock(state)) return null;
  const line = state.doc.lineAt(main.head),
    edge = forward ? line.to : Math.max(line.from, prefixAt(state, line.from)?.to ?? 0);
  let to = view?.moveToLineBoundary?.(main, forward).head ?? edge;
  for (let went = true; went && to !== edge; ) {
    const mark = closed(state).flatMap((e) => e.marks).find(([a, b]) => (forward ? a <= to && to < b : a < to && to <= b));
    if ((went = !!mark)) to = mark[forward ? 1 : 0];
  }
  return extend ? { selection: range(main.anchor, to), scrollIntoView: true, userEvent: "select" } : goTo(to);
};

// vertical handles going up and down where it meets a block, and leaves the rest
// to the editor, which knows how lines wrap. moved is where that would go.
const vertical = (forward, extend) => (state, view) => {
  const { main } = state.selection,
    { doc } = state;
  if (!extend) {
    const b = selectedBlock(state);
    if (b) return beside(state, b, forward);
  }
  const inside = blockAt(state, main.head);
  const edge = inside && isObject(inside) ? (forward ? inside.to : inside.from) : main.head;
  const line = doc.lineAt(edge);
  if (!(inside && isObject(inside))) {
    const moved = view?.moveVertically?.(main, forward);
    if (moved && moved.head !== main.head && doc.lineAt(moved.head).number === line.number) return null;
  }
  const next = forward ? line.to + 1 : line.from - 1;
  if (next < 0 || next > doc.length) return null;
  const b = blockAt(state, next);
  if (extend) {
    if (b && isObject(b)) return { selection: range(main.anchor, forward ? b.to : b.from), scrollIntoView: true, userEvent: "select" };
    if (!(inside && isObject(inside))) return null;
    const l = doc.lineAt(next);
    return { selection: range(main.anchor, forward ? l.to : Math.max(l.from, prefixAt(state, next)?.to ?? 0)), scrollIntoView: true, userEvent: "select" };
  }
  // Within the source of a block that is open, a line is only a line.
  if (b && b !== inside && isDrawn(b)) return stepTo(state, forward ? b.from : doc.lineAt(b.to).from, forward);
  return null;
};

// removal is what Backspace and Delete share: a selection, a block, or `one`.
const removal = (forward, one) => (state) => {
  const { main } = state.selection,
    { doc } = state;
  const chosen = selectedBlock(state);
  if (chosen) {
    // The second press takes the block away, with the line it stood on (8.2.1).
    const { from, to } = chosen;
    return { changes: { from, to: Math.min(to + 1, doc.length) }, selection: cursor(from), scrollIntoView: true, userEvent: "delete" };
  }
  if (!main.empty) return follow(state, cut(state, main.from, main.to));
  const at = main.head,
    line = doc.lineAt(at),
    prefix = prefixAt(state, at),
    first = Math.max(line.from, prefix?.to ?? 0);
  if (!forward && prefix && !prefix.block && prefix.to > line.from && at === first) {
    const spec = unmark(prefix),
      last = prefix.marks.at(-1),
      item = last ? last.item : prefix.item;
    // A block further on that only stood there as part of the item comes along.
    if (item && lost(state, spec)) spec.changes = [spec.changes, ...outdent(state, item, line.number + 1)];
    return follow(state, spec);
  }
  if (forward ? at < line.to : at > first) {
    const p = noteIn(state).pictures.find((p) => (forward ? p.from : p.to) === at);
    if (p) return { selection: range(p.from, p.to), userEvent: "select" };
    const to = one(state, at, forward, first);
    return { changes: { from: Math.min(at, to), to: Math.max(at, to) }, selection: cursor(Math.min(at, to)), scrollIntoView: true, userEvent: forward ? "delete.forward" : "delete.backward" };
  }
  const next = forward ? line.to + 1 : line.from - 1;
  if (next < 0 || next > doc.length) return {};
  // At a block's edge: one press doesn't break its fences or take it away.
  const b = blockAt(state, next),
    here = blockAt(state, at);
  if (b && b.from !== here?.from) return isDrawn(b) ? selectBlock(b) : goTo(next);
  if (here && !b && isEdge(state, at, forward)) return goTo(Math.max(next, prefixAt(state, next)?.to ?? 0));
  const [from, to] = forward ? [at, Math.max(next, prefixAt(state, next)?.to ?? 0)] : [next, at];
  const spec = { changes: { from, to }, selection: cursor(from), scrollIntoView: true, userEvent: "delete" };
  const joined = noteIn(state).prefixes.get(forward ? next : line.from)?.marks.at(-1)?.item;
  if (joined && lost(state, spec, here)) spec.changes = [spec.changes, ...outdent(state, joined, doc.lineAt(joined.from).number + 1)];
  // The line above may take a block in, as HTML does up to the next empty line.
  const gone = lost(state, spec, here);
  if (gone) return isDrawn(gone) ? selectBlock(gone) : goTo(gone.lines[0].lead);
  return follow(state, spec);
};
// lost gives a block that a change elsewhere would make into something else.
function lost(state, { changes }, except) {
  const set = state.changes(changes),
    after = new Set(read(set.apply(state.doc).toString()).blocks.map((b) => `${b.kind} ${b.to}`));
  return blocksOf(state).find((b) => b !== except && !after.has(`${b.kind} ${set.mapPos(b.to)}`));
}
// outdent takes what an item puts before its lines away, from a line on.
function outdent(state, item, n) {
  const { doc } = state,
    column = item.mark - item.from,
    out = [];
  for (; n <= doc.lines && doc.line(n).from < item.to; n++) {
    const line = doc.line(n),
      spaces = /^ */.exec(line.text.slice(column, item.content))[0].length;
    if (spaces) out.push({ from: line.from + column, to: line.from + column + spaces });
  }
  return out;
}
const isEdge = (state, at, forward) => {
  const b = blockAt(state, at);
  return forward ? at === b.to : at <= b.lines[0].lead;
};
const oneCharacter = (state, at, forward) => clusterAt(state, at, forward);
const oneWord = (state, at, forward, first) => {
  const line = state.doc.lineAt(at),
    kind = state.charCategorizer(at);
  let to = at,
    seen = null;
  while (forward ? to < line.to : to > first) {
    const next = clusterAt(state, to, forward),
      is = kind(state.sliceDoc(Math.min(to, next), Math.max(to, next)));
    if (seen !== null && is !== seen) break;
    if (is !== 1 /* a space */) seen = is;
    to = next;
  }
  return to;
};
const toEdge = (state, at, forward, first) => (forward ? state.doc.lineAt(at).to : first);

// unmark takes the innermost mark of a line away and leaves its words (6.2). A
// to-do's box goes with its bullet.
function unmark(prefix) {
  const kept = prefix.marks.slice();
  if (kept.at(-1)?.kind === "task") kept.pop();
  kept.pop();
  const from = kept.at(-1)?.to ?? prefix.from;
  return { changes: { from, to: prefix.to }, selection: cursor(from), scrollIntoView: true, userEvent: "delete" };
}

const SPLITS = new Set(["strong", "em", "strike", "highlight", "code", "u", "sub", "sup", "kbd", "small"]);
const enter = (state) => {
  const { main } = state.selection,
    { doc } = state,
    chosen = selectedBlock(state);
  if (chosen) return typed(state, "");
  // Between the signs of a formula that has no words yet, they get lines of
  // their own.
  const signs = emptySigns(state);
  if (signs) {
    const insert = "\n" + state.sliceDoc(doc.lineAt(main.head).from, signs.from);
    return { changes: { from: main.head, insert: insert + insert }, selection: cursor(main.head + insert.length), scrollIntoView: true, userEvent: "input" };
  }
  if (!main.empty) return follow(state, cut(state, main.from, main.to, "\n"));
  const at = main.head,
    line = doc.lineAt(at),
    prefix = prefixAt(state, at),
    { text } = noteIn(state),
    put = (insert, from = at, to = at) => ({ changes: { from, to, insert }, selection: cursor(from + insert.length), scrollIntoView: true, userEvent: "input" });
  const b = blockAt(state, at);
  if (b) return put("\n" + b.indent + (isSource(b) ? /^[ \t]*/.exec(line.text.slice((prefix?.to ?? line.from) - line.from, at - line.from))[0] : ""));
  // An element that is split goes on in the next line, with marks of its own (5.4).
  const split = noteIn(state).inlines.filter((e) => SPLITS.has(e.kind) && e.words[0] < at && at < e.words[1]),
    shut = split.toReversed().map((e) => text.slice(...e.marks[1])).join(""),
    again = split.map((e) => text.slice(...e.marks[0])).join("");
  if (!prefix) return put(shut + "\n" + again);
  const last = prefix.marks.at(-1);
  if (prefix.to === line.to && last && last.kind !== "heading") {
    // An empty item ends the list, or goes up a level.
    return last.kind !== "quote" && prefix.item?.parent ? shift(false)(state) : follow(state, unmark(prefix));
  }
  if (last?.kind === "heading") {
    if (at === prefix.to && at < line.to) return { changes: { from: line.from, insert: "\n" }, selection: cursor(at + 1), userEvent: "input" };
    return put(shut + "\n" + again);
  }
  // The next line starts as this one does.
  let next = "",
    from = line.from;
  for (const m of prefix.marks) {
    next += text.slice(from, m.from);
    if (m.kind === "item" && m.number) {
      const items = noteIn(state).lists.find((l) => l.items.some((i) => i.number.from === m.number.from)).items;
      next += (allSame(items) ? m.number.value : m.number.value + 1) + text.slice(m.number.to, m.to);
    } else next += m.kind === "task" ? "[ ] " : text.slice(m.from, m.to);
    from = m.to;
  }
  next += text.slice(from, prefix.to);
  const spaces = /^ */.exec(text.slice(at, line.to))[0].length;
  return follow(state, put(shut + "\n" + next + again, at, at + spaces));
};

// shift moves an item one level down or up, with the items under it (6.4).
const shift = (deeper) => (state) => {
  const { doc } = state,
    note = noteIn(state),
    { main } = state.selection,
    b = blockAt(state, main.head);
  if (selectedBlock(state)) return {};
  if (b && isSource(b)) return deeper ? { ...state.replaceSelection("  "), userEvent: "input" } : {};
  const mark = prefixAt(state, main.head)?.marks.find((m) => m.kind === "item"),
    item = mark?.item;
  if (!item || state.field(look).source) return null;
  if (deeper ? !item.previous : !item.parent) return {};
  const column = item.mark - item.from,
    by = deeper ? item.previous.content - column : column - (item.parent.mark - item.parent.from),
    changes = [];
  for (let n = doc.lineAt(item.from).number; n <= doc.lines && doc.line(n).from <= item.to; n++) {
    const line = doc.line(n),
      lead = /^[ >]*/.exec(line.text)[0].length;
    if (line.from > item.from && line.from >= item.to) break;
    if (!line.length) continue;
    const at = line.from + (n === doc.lineAt(item.from).number ? column : Math.min(column, lead));
    changes.push(deeper ? { from: at, insert: " ".repeat(by) } : { from: Math.max(line.from, at - by), to: at });
  }
  if (mark.number) {
    let value = 1;
    if (deeper) {
      const under = note.lists.filter((l) => l.from > item.previous.from && l.to <= item.previous.to).findLast((l) => note.items.some((i) => i.parent === item.previous && i.list === l.from));
      if (under) value = under.items.at(-1).number.value + 1;
    } else value = item.parent.ordered ? note.lists.find((l) => l.from === item.parent.list).items.find((i) => i.number.from === item.parent.mark).number.value + 1 : mark.number.value;
    changes.push({ from: mark.number.from, to: mark.number.to, insert: String(value) });
  }
  const moved = state.changes(changes);
  return follow(state, { changes, selection: range(moved.mapPos(main.anchor, 1), moved.mapPos(main.head, 1)), userEvent: "input.indent" });
};

// wrap is bold and the like: used again, it takes the formatting away, and the
// same words stay selected (5.3.3).
const wrap = (kind, sign) => (state) => {
  const { main } = state.selection,
    { inlines } = noteIn(state);
  if (selectedBlock(state) || blockAt(state, main.head)) return {};
  const around = inlines.findLast((e) => e.kind === kind && e.from <= main.from && main.to <= e.to);
  if (around) {
    const changes = around.marks.map(([from, to]) => ({ from, to })),
      set = state.changes(changes);
    return { changes, selection: range(set.mapPos(main.anchor), set.mapPos(main.head)), userEvent: "input" };
  }
  // Each line on its own, as an element doesn't reach into another item.
  const changes = [];
  for (let at = main.from; at <= main.to; ) {
    const line = state.doc.lineAt(at),
      from = Math.max(at, prefixAt(state, at)?.to ?? 0),
      to = Math.min(line.to, main.to),
      words = state.sliceDoc(from, to),
      lead = words.length - words.trimStart().length;
    if (!blockAt(state, at) && (words.trim() || main.empty)) changes.push({ from: from + lead, insert: sign }, { from: from + (main.empty ? 0 : lead + words.trim().length), insert: sign });
    at = line.to + 1;
  }
  if (!changes.length) return {};
  const set = state.changes(changes);
  if (main.empty) return { changes, selection: cursor(main.head + sign.length), userEvent: "input" };
  const [lo, hi] = [set.mapPos(changes[0].from, 1), set.mapPos(changes.at(-1).from, -1)];
  return { changes, selection: main.anchor <= main.head ? range(lo, hi) : range(hi, lo), userEvent: "input" };
};

// typed is text written or pasted. With a drawn block selected, it goes on a new
// line below it (8.2.2).
export function typed(state, text) {
  if (state.field(look).source) return null;
  const chosen = selectedBlock(state),
    { main } = state.selection;
  if (chosen) {
    // In a quotation or an item it stays in there (8.2.6).
    const insert = ("\n" + text).replaceAll("\n", "\n" + chosen.indent);
    return { changes: { from: chosen.to, insert }, selection: cursor(chosen.to + insert.length), scrollIntoView: true, userEvent: "input" };
  }
  return main.empty ? null : follow(state, cut(state, main.from, main.to, text));
}

// signed types a $ where it starts or ends a formula of its own lines. A second
// one on an empty line brings the two that end it, so that the rest of the note
// isn't read as a formula meanwhile. That is a step of undo of its own (10.2).
export function signed(target, text) {
  const { state } = target,
    { main } = state.selection,
    at = main.head;
  if (text !== "$" || !main.empty || state.field(look).source || state.field(look).cell) return false;
  const line = state.doc.lineAt(at),
    lead = quoted(state, line),
    b = blockAt(state, at);
  // The signs that end it are there already, and are gone through.
  const ends = line.to - 2;
  if (at >= ends && at < line.to && ends >= lead + 2 && /^\$\$.*\$\$$/.test(state.sliceDoc(lead, line.to))) {
    target.dispatch(state.update({ selection: cursor(at + 1), userEvent: "select" }));
    return true;
  }
  // So are those on the line below, by one who writes them here.
  const below = b?.kind === "formula" && line.number < state.doc.lines && state.doc.line(line.number + 1);
  if (below && below.to === b.to && state.sliceDoc(lead, line.to) === "$" && at === line.to && below.text.trimEnd().endsWith("$$") && below.length - 2 <= lead - line.from) {
    target.dispatch(state.update({ changes: { from: line.from, to: below.from }, selection: cursor(line.from + below.length), userEvent: "input.type" }));
    return true;
  }
  if (b || state.sliceDoc(lead, line.to) !== "$" || at !== line.to) return false;
  target.dispatch(state.update({ changes: { from: at, insert: "$" }, selection: cursor(at + 1), userEvent: "input.type" }));
  target.dispatch(target.state.update({ changes: { from: at + 1, insert: "$$" }, selection: cursor(at + 1), annotations: isolateHistory.of("full"), userEvent: "input.complete" }));
  return true;
}
// quoted is where a line's words start, after the marks of its quotations. A
// block on the line of an item's mark isn't drawn, so its line has none.
const quoted = (state, line) => {
  const prefix = noteIn(state).prefixes.get(line.from);
  return !prefix ? line.from : prefix.marks.some((m) => m.kind !== "quote") ? line.to : prefix.to;
};
// emptySigns are the four signs of a formula without words, with the cursor in
// the middle of them.
function emptySigns(state) {
  const { main } = state.selection,
    line = state.doc.lineAt(main.head);
  if (!main.empty || state.field(look).source || state.field(look).cell || blockAt(state, main.head)) return null;
  const from = quoted(state, line);
  return state.sliceDoc(from, line.to) === "$$$$" && main.head === from + 2 ? { from, to: line.to } : null;
}

// back is undo, and again is redo. They put the selection back as well, which may
// be from when what stands there now was still text.
const settledAfter = (f) => (target) => {
  if (!f(target)) return false;
  const { state } = target,
    { source, raw, open } = state.field(look),
    selection = settle(noteIn(state), raw, state.selection);
  // What was undone may be outside the object that is open. The cursor is there
  // then, and one place is edited at a time (8.3.2, 11.3).
  if (open && selection.main.from !== open.from) target.dispatch(state.update({ selection, effects: setLook.of({ open: null }) }));
  if (!source && !selection.eq(state.selection)) target.dispatch(state.update({ selection }));
  return true;
};
export const back = settledAfter(undo),
  again = settledAfter(redo);

// check turns a to-do's box over, and nothing else changes (6.6).
export function check(state, box) {
  return { changes: { from: box, to: box + 1, insert: state.sliceDoc(box, box + 1) === " " ? "x" : " " }, annotations: isolateHistory.of("full"), userEvent: "input" };
}
// use does what the thing at the cursor is for: it opens a board, or checks a
// to-do.
const use = (state) => {
  const b = selectedBlock(state);
  if (b?.rows) return cellsOf(b).length ? openCell(b, ...cellsOf(b)[0], "start") : {};
  if (b?.kind === "board") return openBoard(b);
  if (b) return goTo(b.body?.[0] ?? b.from);
  const task = prefixAt(state, state.selection.main.head)?.marks.find((m) => m.kind === "task");
  return task ? check(state, task.box) : null;
};

const command = (f) => (target) => {
  if (target.state.field(look).source) return false;
  const spec = f(target.state, target);
  if (!spec) return false;
  if (spec.changes || spec.selection || spec.effects) target.dispatch(target.state.update(spec));
  return true;
};
export const cutSelection = command((state) => (state.selection.main.empty ? null : removal(true, oneCharacter)(state)));

// Backspace between the signs of an empty formula takes all four away.
const backspace = (state) => {
  const signs = emptySigns(state);
  return signs ? { changes: signs, selection: cursor(signs.from), scrollIntoView: true, userEvent: "delete" } : removal(false, oneCharacter)(state);
};

const both = (key, make) => ({ key, run: command(make(false)), shift: command(make(true)) });
export const keys = [
  both("ArrowLeft", (extend) => horizontal(false, extend)),
  both("ArrowRight", (extend) => horizontal(true, extend)),
  both("ArrowUp", (extend) => vertical(false, extend)),
  both("ArrowDown", (extend) => vertical(true, extend)),
  both("Home", (extend) => toBoundary(false, extend)),
  both("End", (extend) => toBoundary(true, extend)),
  { ...both("Mod-ArrowLeft", (extend) => toBoundary(false, extend)), key: undefined, mac: "Mod-ArrowLeft" },
  { ...both("Mod-ArrowRight", (extend) => toBoundary(true, extend)), key: undefined, mac: "Mod-ArrowRight" },
  { key: "Backspace", run: command(backspace), shift: command(backspace) },
  { key: "Delete", run: command(removal(true, oneCharacter)) },
  { key: "Mod-Backspace", mac: "Alt-Backspace", run: command(removal(false, oneWord)) },
  { key: "Mod-Delete", mac: "Alt-Delete", run: command(removal(true, oneWord)) },
  { mac: "Mod-Backspace", run: command(removal(false, toEdge)) },
  { mac: "Mod-Delete", run: command(removal(true, toEdge)) },
  { key: "Enter", run: command(enter), shift: command(enter) },
  { key: "Tab", run: command(shift(true)), shift: command(shift(false)) },
  { key: "Mod-Enter", run: command(use) },
  { key: "Mod-b", run: command(wrap("strong", "**")) },
  { key: "Mod-i", run: command(wrap("em", "*")) },
  { key: "Mod-e", run: command(wrap("code", "`")) },
  { key: "Mod-Shift-x", run: command(wrap("strike", "~~")) },
  { key: "Mod-Shift-h", run: command(wrap("highlight", "==")) },
  { key: "Mod-z", run: back, shift: again, preventDefault: true },
  { key: "Mod-y", run: again, preventDefault: true },
];

// ---- The specification's examples ----

export const BLOCKS = {
  "{board}": '```board\nrect a 0,0 140x56 "A"\n```',
  "{diagram}": "```mermaid\nflowchart LR\n  A --> B\n```",
  "{code}": '```js\nconsole.log("hi");\n```',
  "{table}": "| A | B |\n| --- | --- |\n| 1 | 2 |",
};
// place reads an example's text: | is the cursor, « where a selection starts.
export function place(example) {
  let doc = "",
    anchor,
    head;
  for (const part of example.split(/(\{\w+\}|[|«⏎])/)) {
    if (part === "|") head = doc.length;
    else if (part === "«") anchor = doc.length;
    else doc += part === "⏎" ? "\n" : (BLOCKS[part] ?? part);
  }
  return { doc, selection: { anchor: anchor ?? head, head } };
}
// told writes a state the way the examples do.
export function told(state) {
  const { anchor, head, from, to } = state.selection.main;
  // The cursor's sign is another one at first: a table has bars of its own.
  const signs = anchor === head ? [[head, "\ue000"]] : [[from, from === anchor ? "«" : "\ue000"], [to, to === anchor ? "«" : "\ue000"]];
  let text = state.doc.toString();
  for (const [at, sign] of signs.reverse()) text = text.slice(0, at) + sign + text.slice(at);
  for (const [name, block] of Object.entries(BLOCKS)) text = text.replaceAll(block, name);
  return text.replaceAll("\ue000", "|").replaceAll("\n", "⏎");
}
// agrees compares a state with what an example ends in. With only a block
// selected, the cursor may be at either end.
export function agrees(state, after) {
  const { doc, selection } = place(after),
    { main } = state.selection;
  if (state.doc.toString() !== doc) return false;
  if (selectedBlock(state)) return main.from === Math.min(selection.anchor, selection.head) && main.to === Math.max(selection.anchor, selection.head);
  return main.anchor === selection.anchor && main.head === selection.head;
}

export const rules = [look, settled, history({ newGroupDelay: 600 })];
