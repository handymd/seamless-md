// Reads a note: which marks its lines start with, the elements in its lines,
// and its blocks. Everything here is worked out from the text alone.

import { markdown, GFM } from "./vendor/codemirror.mjs";

// ==highlighted== words aren't in GitHub's Markdown, but many notes have them.
const space = (code) => code < 0 || /\s/.test(String.fromCharCode(code));
const highlight = { resolve: "Highlight", mark: "HighlightMark" };
const Highlight = {
  defineNodes: ["Highlight", "HighlightMark"],
  parseInline: [
    {
      name: "Highlight",
      after: "Emphasis",
      parse(cx, next, pos) {
        if (next !== 61 || cx.char(pos + 1) !== 61 || cx.char(pos + 2) === 61 || cx.char(pos - 1) === 61) return -1;
        return cx.addDelimiter(highlight, pos, pos + 2, !space(cx.char(pos + 2)), !space(cx.char(pos - 1)));
      },
    },
  ],
};
// GitHub's Markdown takes any line right under a table as a row of it. Words
// typed there would go into the table, so here a row has a | in it.
const RowsHavePipes = {
  parseBlock: [
    {
      name: "BelowTable",
      endLeaf: (cx, line, leaf) => !line.text.includes("|") && /^.*\|.*\n[ >]*\|?( *:?-+:? *\|)+( *:?-+:?)? *(\n|$)/.test(leaf.content),
    },
  ],
};
const parser = markdown.configure([GFM, Highlight, RowsHavePipes]);

const INLINE = {
  StrongEmphasis: "strong",
  Emphasis: "em",
  Strikethrough: "strike",
  Highlight: "highlight",
  InlineCode: "code",
  Link: "link",
  Autolink: "link",
  Escape: "escape",
};

// read gives, for a note's text:
//
//   prefixes  by line start: the marks a line starts with, { from, to, marks,
//             depth, quotes }. The cursor's first place on the line is `to`.
//   inlines   elements in a line, outer ones first: { kind, from, to, marks },
//             marks being the ranges that hide.
//   blocks    { kind, from, to }: "code", and "diagram", "rule", "table" and
//             "board", which are drawn. Boards and tables are objects.
//   pictures  { from, to, alt, src }
//   lists     ordered lists: { from, to, items: [{ from, to, number }] }, a
//             number being { from, to, value }
export function read(text) {
  const note = { text, prefixes: new Map(), inlines: [], blocks: [], pictures: [], lists: [], items: [] };
  const start = (pos) => text.lastIndexOf("\n", pos - 1) + 1;
  const end = (pos) => (text.indexOf("\n", pos) + 1 || text.length + 1) - 1;
  const marks = new Map(); // line start → the marks found on it
  const add = (mark) => {
    const line = start(mark.from);
    if (!marks.has(line)) marks.set(line, []);
    marks.get(line).push(mark);
  };
  const literal = []; // lines of code in a list or a quotation show as written
  const depth = [];

  parser.parse(text).iterate({
    enter({ name, from, to, node }) {
      const top = node.parent?.name === "Document";
      if (name in INLINE) {
        const element = inline(INLINE[name], node, text);
        if (element) note.inlines.push(element);
      } else if (name === "Image") {
        const url = node.getChild("URL");
        if (url) {
          const [, close] = node.getChildren("LinkMark");
          note.pictures.push({ from, to, alt: text.slice(from + 2, close.from), src: text.slice(url.from, url.to) });
        }
        return false;
      } else if (name === "FencedCode") {
        const block = fenced(node, text);
        if (top && from === start(from)) note.blocks.push({ ...block, from, to: end(to) });
        else literal.push([from, to]);
        return false;
      } else if (name === "CodeBlock" || name === "HTMLBlock" || name === "CommentBlock") {
        literal.push([start(from), to]);
        return false;
      } else if (name === "Table") {
        if (top) note.blocks.push({ kind: "table", from: start(from), to: end(to), ...table(text, start(from), end(to)) });
        else literal.push([from, to]);
        return false;
      } else if (name === "HorizontalRule") {
        if (top) note.blocks.push({ kind: "rule", from: start(from), to: end(to) });
        return false;
      } else if (name === "OrderedList") {
        note.lists.push({ from, to, items: [] });
      } else if (name === "ListItem") {
        const mark = node.getChild("ListMark");
        const item = { from: start(from), to, mark: mark.from, depth: depth.length, parent: depth.at(-1), ordered: node.parent.name === "OrderedList" };
        item.previous = note.items.findLast((i) => i.parent === item.parent && i.list === node.parent.from);
        item.list = node.parent.from;
        note.items.push(item);
        depth.push(item);
        const task = /^ +\[([ xX])\](?= |$)/.exec(text.slice(mark.to, end(mark.to)));
        const number = item.ordered && { from: mark.from, to: mark.to - 1, value: +text.slice(mark.from, mark.to - 1) };
        const gap = (at) => /^ */.exec(text.slice(at, end(at)))[0].length;
        add({ kind: "item", from: mark.from, to: mark.to + (task ? 1 : Math.min(gap(mark.to), 4)), number, sign: text.slice(mark.from, mark.to), item });
        if (task) {
          const box = mark.to + task[0].length - 3;
          add({ kind: "task", from: box, to: box + 3 + Math.min(gap(box + 3), 1), box: box + 1, checked: task[1] !== " " });
        }
        if (number) note.lists.findLast((l) => l.from === node.parent.from).items.push({ from, to, number });
        item.content = mark.to + Math.min(Math.max(gap(mark.to), 1), 4) - item.from;
      } else if (name === "QuoteMark") {
        add({ kind: "quote", from, to: to + (text[to] === " " ? 1 : 0) });
      } else if (/^ATXHeading/.test(name)) {
        const mark = node.getChild("HeaderMark");
        if (/[ \t]/.test(text[mark.to] ?? "")) add({ kind: "heading", level: +name.at(-1), from: mark.from, to: mark.to + /^[ \t]*/.exec(text.slice(mark.to, end(mark.to)))[0].length });
      } else if (/^SetextHeading/.test(name)) {
        // "text", then "- ": CommonMark reads a heading here until the item has
        // words. A person who types it is starting a list.
        const mark = node.getChildren("HeaderMark").at(-1);
        const typed = /^- +$/.test(text.slice(mark.from, end(mark.to)));
        if (typed) add({ kind: "item", from: mark.from, to: mark.from + 2, number: false, sign: "-", item: { from: start(mark.from), to: end(mark.to), mark: mark.from, depth: 0, content: 2 } });
        else for (let at = start(from); at < start(mark.from); at = end(at) + 1) add({ kind: "heading", level: +name.at(-1), from: at, to: at });
      }
    },
    leave({ name }) {
      if (name === "ListItem") depth.pop();
    },
  });

  // Each line's marks stand together at its start, with only spaces between.
  const covered = [...note.blocks.map((b) => [b.from, b.to]), ...literal];
  for (let line = 0; line <= text.length; line = end(line) + 1) {
    if (covered.some(([from, to]) => line >= from && line <= to)) continue;
    const found = (marks.get(line) ?? []).sort((a, b) => a.from - b.from);
    let to = line;
    const mine = [];
    for (const m of found) {
      if (text.slice(to, m.from).trim()) break;
      mine.push(m);
      to = m.to;
    }
    const indent = /^[ \t]*(?=\S)/.exec(text.slice(to, end(line)))?.[0].length ?? 0;
    to += indent;
    if (to === line && !mine.length) continue;
    const item = mine.findLast((m) => m.kind === "item")?.item ?? note.items.findLast((i) => i.from < line && line <= i.to && indent > 0);
    note.prefixes.set(line, { line, from: line, to, marks: mine, item, depth: item ? item.depth + 1 : 0, quotes: mine.filter((m) => m.kind === "quote").length });
  }
  return note;
}

function inline(kind, node, text) {
  const { from, to } = node;
  if (kind === "escape") return { kind, from, to, marks: [[from, from + 1]] };
  if (kind === "link") {
    const signs = node.getChildren("LinkMark"),
      url = node.getChild("URL");
    if (!url || signs.length < 2) return null; // [words] with no address are only words
    const href = text.slice(url.from, url.to);
    if (node.name === "Autolink") return { kind, from, to, href, marks: [[from, from + 1], [to - 1, to]] };
    return { kind, from, to, href, marks: [[from, from + 1], [signs[1].from, to]] };
  }
  const marks = [node.firstChild, node.lastChild].map((m) => [m.from, m.to]);
  return marks[0][1] < marks[1][0] ? { kind, from, to, marks } : null;
}

const KINDS = { board: "board", mermaid: "diagram" };
function fenced(node, text) {
  const signs = node.getChildren("CodeMark"),
    language = node.getChild("CodeInfo") ? text.slice(node.getChild("CodeInfo").from, node.getChild("CodeInfo").to).split(/\s/)[0] : "";
  const open = text.indexOf("\n", signs[0].to),
    closed = signs.length > 1,
    body = closed ? [Math.min(open + 1, signs[1].from), Math.max(open + 1, signs[1].from - 1)] : [open < 0 ? node.to : open + 1, node.to];
  // A block still being typed has no end yet, and is code until it does.
  return { kind: (closed && KINDS[language]) || "code", language, closed, body, source: text.slice(...body) };
}

// table gives the cells of a table's rows, the second line, of dashes, apart.
function table(text, from, to) {
  const rows = [];
  let align = [];
  for (let at = from, n = 0; at <= to; n++) {
    const line = text.slice(at, (text.indexOf("\n", at) + 1 || text.length + 1) - 1),
      bars = [];
    for (let i = 0; i < line.length; i++) if (line[i] === "\\") i++; else if (line[i] === "|") bars.push(i);
    const first = /^\s*\|/.test(line),
      last = /\|\s*$/.test(line) && bars.length > (first ? 1 : 0);
    const edges = [...(first ? [] : [-1]), ...bars, ...(last ? [] : [line.length])];
    const cells = edges.slice(1).map((b, i) => {
      const raw = line.slice(edges[i] + 1, b),
        lead = raw.trim() ? raw.length - raw.trimStart().length : Math.min(1, raw.length);
      return { from: at + edges[i] + 1 + lead, to: at + edges[i] + 1 + lead + raw.trim().length };
    });
    if (n === 1) align = cells.map((c) => [/^:/, /:$/].map((r) => r.test(text.slice(c.from, c.to)))).map(([l, r]) => (r ? (l ? "center" : "right") : ""));
    else rows.push({ from: at, to: at + line.length, cells });
    at += line.length + 1;
  }
  // Every row has as many cells as the first. A shorter one has none to write
  // in there, and what a longer one has more isn't part of the table.
  const width = rows[0].cells.length;
  for (const r of rows) r.cells = Array.from({ length: width }, (_, i) => r.cells[i] ?? null);
  return { rows, align };
}

// readCell reads the text of a table's cell, where nothing starts a line or a
// block. A space that Markdown doesn't take away stands before it.
export function readCell(text) {
  const { inlines, pictures } = read("\u00a0" + text);
  const back = (e) => ({ ...e, from: e.from - 1, to: e.to - 1, ...(e.marks && { marks: e.marks.map((m) => m.map((p) => p - 1)) }) });
  return { text, prefixes: new Map(), inlines: inlines.map(back), pictures: pictures.map(back), blocks: [], lists: [], items: [] };
}
