// Reads a note: which marks its lines start with, the elements in its lines,
// and its blocks. Everything here is worked out from the text alone. Section 4
// of SPEC.md lists the kinds.

import { markdown, GFM } from "./vendor/codemirror.mjs";

// ---- What GitHub's Markdown doesn't have, and many notes do ----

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
// words makes a parser of something in a line that a pattern describes.
const words = (name, sign, pattern, before) => ({
  defineNodes: [name],
  parseInline: [
    {
      name,
      before,
      parse(cx, next, pos) {
        const m = next === sign.charCodeAt(0) && pattern.exec(cx.slice(pos, cx.end));
        return m ? cx.addElement(cx.elt(name, pos, pos + m[0].length)) : -1;
      },
    },
  ],
});
const NoteLink = words("NoteLink", "[", /^\[\[[^[\]\n]+\]\]/, "Link");
const Footnote = words("Footnote", "[", /^\[\^[^\]\s]+\]/, "NoteLink");
// $5 and $6 are prices: a formula has no space inside its signs, and no digit
// after them.
const Formula = words("Formula", "$", /^\$(?![\s$])(?:\\.|[^\\$\n])*?(?<!\s)\$(?!\d)/, "Escape");

const signs = (line) => line.next === 36 && line.text.startsWith("$$", line.pos);
const FormulaBlock = {
  defineNodes: [{ name: "FormulaBlock", block: true }],
  parseBlock: [
    {
      name: "FormulaBlock",
      before: "FencedCode",
      parse(cx, line) {
        if (!signs(line)) return false;
        const first = line.text.slice(line.pos + 2),
          from = cx.lineStart + line.pos,
          { depth } = cx;
        let to = cx.lineStart + line.text.length;
        if (first.includes("$$") && !/^[^$]+\$\$\s*$/.test(first)) return false; // words go on after it
        if (first.includes("$$")) cx.nextLine();
        else
          while (cx.nextLine() && line.depth >= depth) {
            to = cx.lineStart + line.text.length;
            if (!/\$\$\s*$/.test(line.text)) continue;
            cx.nextLine();
            break;
          }
        cx.addElement(cx.elt("FormulaBlock", from, to));
        return true;
      },
      endLeaf: (cx, line) => signs(line),
    },
  ],
};
const parser = markdown.configure([GFM, Highlight, NoteLink, Footnote, Formula, FormulaBlock]);

const INLINE = {
  StrongEmphasis: "strong",
  Emphasis: "em",
  Strikethrough: "strike",
  Highlight: "highlight",
  InlineCode: "code",
  Link: "link",
  Autolink: "link",
  NoteLink: "note",
  Footnote: "footnote",
  Formula: "formula",
  Entity: "entity",
  Escape: "escape",
};
const TAGS = { b: "strong", strong: "strong", i: "em", em: "em", s: "strike", del: "strike", mark: "highlight", code: "code", u: "u", ins: "u", sub: "sub", sup: "sup", kbd: "kbd", small: "small" };
const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–", middot: "·", bull: "•",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", larr: "←", uarr: "↑", rarr: "→", darr: "↓", harr: "↔", times: "×", divide: "÷", plusmn: "±",
  ne: "≠", le: "≤", ge: "≥", deg: "°", micro: "µ", para: "¶", sect: "§", euro: "€", pound: "£", yen: "¥", cent: "¢", frac12: "½", frac14: "¼", frac34: "¾", infin: "∞", check: "✓",
};
// One this page doesn't know has no character, and shows as written.
const character = (written) => {
  const number = /^&#(?:x([\da-f]{1,6})|(\d{1,7}));$/i.exec(written);
  if (!number) return ENTITIES[written.slice(1, -1)];
  const code = number[1] ? parseInt(number[1], 16) : +number[2];
  return code && code < 0x110000 ? String.fromCodePoint(code) : undefined;
};

// Objects are always drawn. Of the others, code is its own text, and the rest
// are drawn while the cursor is elsewhere (SPEC.md, section 4).
export const isObject = (b) => b.kind === "board" || b.kind === "table" || b.kind === "properties";
export const isDrawn = (b) => b.kind !== "code";

// read gives, for a note's text:
//
//   prefixes  by line start: the marks a line starts with, { from, to, marks,
//             depth, quotes }. The cursor's first place on the line is `to`.
//   inlines   elements in a line, outer ones first: { kind, from, to, marks },
//             marks being the ranges that hide. words is what they are about.
//             One that shows as something else has shows, or draws.
//   blocks    { kind, from, to, lines, indent, source, body }: "code", and
//             "diagram", "formula", "rule", "table", "properties" and "board",
//             which are drawn. In a quotation or an item, each line has a lead,
//             which isn't the block's, and source is without it.
//   pictures  { from, to, alt, src }
//   lists     ordered lists: { from, to, items: [{ from, to, number }] }, a
//             number being { from, to, value }
//   styles    { from, to, kind } of what shows as written, in a look of its own
export function read(text) {
  const note = { text, prefixes: new Map(), inlines: [], blocks: [], pictures: [], lists: [], items: [], styles: [], lazy: new Map() };
  const start = (pos) => text.lastIndexOf("\n", pos - 1) + 1;
  const end = (pos) => (text.indexOf("\n", pos) + 1 || text.length + 1) - 1;
  const marks = new Map(); // line start → the marks found on it
  const add = (mark) => {
    const line = start(mark.from);
    if (!marks.has(line)) marks.set(line, []);
    marks.get(line).push(mark);
  };
  const literal = []; // what this page can't draw shows as written
  const written = (kind, from, to) => {
    literal.push([start(from), end(to)]);
    note.styles.push({ kind, from: start(from), to: end(to), block: true });
  };
  const depth = [];
  const inside = []; // the quotations and items around, outer ones first
  const quotations = []; // where each one starts and ends

  // lead says where a line's own words start, after what its quotations and
  // items put before them.
  const lead = (line) => {
    const last = end(line);
    let at = line;
    for (const c of inside) {
      const m = c.quote ? /^ {0,3}> ?/.exec(text.slice(at, last)) : /^ */.exec(text.slice(at, Math.min(last, at + c.width)));
      if (!m) break;
      at += m[0].length;
    }
    return at;
  };
  // block notes a block that has lines of its own. One that starts right after
  // an item's mark has not, and shows as written.
  const block = (kind, node, more) => {
    const from = start(node.from),
      to = end(node.to);
    if (text.slice(lead(from), node.from).trim()) return written("code", node.from, node.to);
    const lines = [];
    for (let at = from; at <= to; at = end(at) + 1) lines.push({ from: at, lead: inside.length ? lead(at) : at, to: end(at) });
    const b = { kind, from, to, lines, indent: text.slice(from, lines[0].lead), quotes: inside.filter((c) => c.quote).length, depth: depth.length };
    note.blocks.push(Object.assign(b, more(b)));
    if (!inside.length) return;
    for (const l of lines) if (l.lead > l.from) note.prefixes.set(l.from, { line: l.from, from: l.from, to: l.lead, marks: [], item: depth.at(-1), depth: b.depth, quotes: b.quotes, block: true });
  };

  // Properties stand before the Markdown, which is read without them.
  const properties = readProperties(text);
  if (properties) note.blocks.push(properties);
  const rest = properties ? text.slice(0, properties.to).replace(/[^\n]/g, " ") + text.slice(properties.to) : text;
  const tree = parser.parse(rest);
  const known = new Map(); // names that have an address, and footnotes
  tree.iterate({
    enter({ name, from, to, node }) {
      const url = name === "LinkReference" && node.getChild("URL");
      if (url) known.set(named(/^\[((?:\\.|[^\]\\])*)\]/.exec(text.slice(from, to))?.[1] ?? ""), text.slice(url.from, url.to));
    },
  });
  for (const m of text.matchAll(/^[ >]*\[(\^[^\]\s]+)\]:/gm)) known.set(named(m[1]), "");
  const open = []; // HTML's opening tags that nothing has closed yet

  tree.iterate({
    enter({ name, from, to, node }) {
      if (name in INLINE) {
        const element = inline(INLINE[name], node, text, known);
        if (element) note.inlines.push(element);
        else if (name === "Footnote") return false;
      } else if (name === "Image") {
        const url = node.getChild("URL");
        if (url) {
          const [, close] = node.getChildren("LinkMark");
          note.pictures.push({ from, to, alt: text.slice(from + 2, close.from), src: text.slice(url.from, url.to) });
        }
        return false;
      } else if (name === "HTMLTag") {
        const m = /^<(\/?)([a-z]\w*)\b[^>]*>$/i.exec(text.slice(from, to)),
          tag = m?.[2].toLowerCase(),
          parent = node.parent.from + node.parent.name;
        if (tag === "br") note.inlines.push({ kind: "break", from, to, marks: [[from, to]], shows: "\n" });
        else if (!(tag in TAGS)) return;
        else if (!m[1]) open.push({ tag, parent, from, to });
        else {
          const i = open.findLastIndex((o) => o.tag === tag && o.parent === parent);
          if (i < 0) return;
          const [o] = open.splice(i);
          if (o.to < from) note.inlines.push({ kind: TAGS[tag], from: o.from, to, marks: [[o.from, o.to], [from, to]], words: [o.to, from] });
        }
      } else if (name === "Comment") note.styles.push({ kind: "comment", from, to });
      else if (name === "URL" && !/Link|Image|LinkReference/.test(node.parent.name)) note.styles.push({ kind: "address", from, to, href: address(text.slice(from, to)) });
      else if (name === "FencedCode") {
        block("code", node, (b) => fenced(node, text, b));
        return false;
      } else if (name === "FormulaBlock") {
        block("formula", node, (b) => formula(text, b));
        return false;
      } else if (name === "CodeBlock") {
        written("code", from, to);
        return false;
      } else if (name === "HTMLBlock" || name === "CommentBlock" || name === "ProcessingInstructionBlock") {
        written(name === "CommentBlock" ? "comment" : "html", from, to);
        return false;
      } else if (name === "Table") {
        block("table", node, (b) => table(text, b));
        return false;
      } else if (name === "HorizontalRule") {
        if (!text.slice(lead(start(from)), from).trim()) block("rule", node, () => ({}));
        return false;
      } else if (name === "LinkReference") {
        note.styles.push({ kind: "definition", from, to });
        return false;
      } else if (name === "Blockquote") {
        quotations.push([from, to]);
        inside.push({ quote: true });
        const m = /^> ?(\[!([a-z]+)\])[+-]?[ \t]*(?=\n|$)/i.exec(text.slice(from, end(from)));
        if (m) {
          const at = from + m[0].indexOf("[");
          note.inlines.push({ kind: "callout", from: at, to: at + m[1].length, marks: [[at, at + m[1].length]], shows: m[2][0].toUpperCase() + m[2].slice(1).toLowerCase() });
        }
      } else if (name === "OrderedList") {
        note.lists.push({ from, to, items: [] });
      } else if (name === "ListItem") {
        const mark = node.getChild("ListMark"),
          above = depth.at(-1);
        const item = { from: start(from), to, mark: mark.from, depth: depth.length, parent: above, ordered: node.parent.name === "OrderedList" };
        item.previous = note.items.findLast((i) => i.parent === item.parent && i.list === node.parent.from);
        item.list = node.parent.from;
        note.items.push(item);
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
        const column = above?.from === item.from ? above.content : lead(item.from) - item.from;
        inside.push({ width: item.content - column });
        depth.push(item);
      } else if (name === "QuoteMark") {
        add({ kind: "quote", from, to: to + (text[to] === " " ? 1 : 0) });
      } else if (/^ATXHeading/.test(name)) {
        const mark = node.getChild("HeaderMark");
        if (/[ \t]/.test(text[mark.to] ?? "")) add({ kind: "heading", level: +name.at(-1), from: mark.from, to: mark.to + /^[ \t]*/.exec(text.slice(mark.to, end(mark.to)))[0].length });
        // The # that some write after the words as well.
        const shut = node.getChildren("HeaderMark")[1],
          last = shut && from + text.slice(from, shut.from).trimEnd().length;
        if (shut && last > mark.to) note.inlines.push({ kind: "closing", from, to: shut.to, marks: [[last, shut.to]], words: [mark.to + 1, last] });
      } else if (/^SetextHeading/.test(name)) {
        // "text", then "- ": CommonMark reads a heading here until the item has
        // words. A person who types it is starting a list.
        const mark = node.getChildren("HeaderMark").at(-1);
        const typed = /^- +$/.test(text.slice(mark.from, end(mark.to)));
        if (typed) add({ kind: "item", from: mark.from, to: mark.from + 2, number: false, sign: "-", item: { from: start(mark.from), to: end(mark.to), mark: mark.from, depth: 0, content: 2 } });
        else {
          for (let at = start(from); at < start(mark.from); at = end(at) + 1) add({ kind: "heading", level: +name.at(-1), from: at, to: at });
          note.inlines.push({ kind: "underline", from, to: end(mark.to), marks: [[mark.from, end(mark.to)]], words: [from, end(start(mark.from) - 1)] });
        }
      }
    },
    leave({ name }) {
      if (name === "ListItem") depth.pop();
      if (name === "ListItem" || name === "Blockquote") inside.pop();
    },
  });
  note.blocks.sort((a, b) => a.from - b.from);
  note.inlines.sort((a, b) => a.from - b.from || b.to - a.to);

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
  // A line can go on a quotation without a > of its own.
  for (const [from, to] of quotations)
    for (let line = end(from) + 1; line <= to; line = end(line) + 1) {
      const within = quotations.filter(([a, b]) => a < line && line <= b).length;
      if (within > (note.prefixes.get(line)?.quotes ?? 0) && !note.blocks.some((b) => b.from <= line && line <= b.to)) note.lazy.set(line, within);
    }
  return note;
}
const named = (name) => name.trim().replace(/\s+/g, " ").toLowerCase();
const address = (written) => (/^[\w.+-]+@/.test(written) ? "mailto:" : /^www\./.test(written) ? "https://" : "") + written;

function inline(kind, node, text, known) {
  const { from, to } = node,
    between = (a, b) => ({ kind, from, to, marks: [[from, a], [b, to]], words: [a, b] });
  if (kind === "escape") return { kind, from, to, marks: [[from, from + 1]], words: [from + 1, to] };
  if (kind === "entity") {
    const shows = character(text.slice(from, to));
    return shows ? { kind, from, to, marks: [[from, to]], shows } : null;
  }
  if (kind === "formula") return { kind, from, to, marks: [[from, to]], draws: text.slice(from + 1, to - 1) };
  if (kind === "footnote") return known.has(named(text.slice(from + 1, to - 1))) && text[to] !== ":" ? between(from + 2, to - 1) : null;
  if (kind === "note") {
    const bar = text.slice(from, to).indexOf("|");
    return between(bar < 0 || from + bar + 1 === to - 2 ? from + 2 : from + bar + 1, to - 2);
  }
  if (kind === "link") {
    const signs = node.getChildren("LinkMark"),
      url = node.getChild("URL"),
      label = node.getChild("LinkLabel");
    if (node.name === "Autolink") return { ...between(from + 1, to - 1), href: address(text.slice(from + 1, to - 1)) };
    if (signs.length < 2 || signs[1].from === from + 1) return null;
    if (url) return { ...between(from + 1, signs[1].from), href: text.slice(url.from, url.to) };
    // [words] with no address anywhere are only words.
    const name = named(label && label.to - label.from > 2 ? text.slice(label.from + 1, label.to - 1) : text.slice(from + 1, signs[1].from));
    return known.has(name) ? { ...between(from + 1, signs[1].from), href: known.get(name) } : null;
  }
  const [a, b] = [node.firstChild, node.lastChild];
  return a.to < b.from ? between(a.to, b.from) : null;
}

// ---- Blocks ----

const KINDS = { board: "board", mermaid: "diagram", math: "formula" };
// bodyOf gives what is between a block's first line and its last.
function bodyOf(text, lines, closed) {
  const inner = lines.slice(1, closed ? -1 : undefined),
    empty = closed ? lines.at(-1).lead : lines.at(-1).to;
  return { inner, body: inner.length ? [inner[0].lead, inner.at(-1).to] : [empty, empty], source: inner.map((l) => text.slice(l.lead, l.to)).join("\n") };
}
function fenced(node, text, { lines }) {
  const info = node.getChild("CodeInfo"),
    language = info ? text.slice(info.from, info.to).split(/\s/)[0] : "",
    closed = node.getChildren("CodeMark").length > 1;
  // A block still being typed has no end yet, and is code until it does.
  return { kind: (closed && KINDS[language]) || "code", language, closed, ...bodyOf(text, lines, closed) };
}
function formula(text, { lines }) {
  const last = lines.at(-1),
    first = lines[0];
  if (lines.length === 1) {
    const written = text.slice(first.lead, first.to),
      m = /^\s*\$\$(.+)\$\$\s*$/.exec(written);
    if (!m) return { kind: "code", language: "", closed: false, ...bodyOf(text, lines, false) };
    const at = first.lead + written.indexOf(m[1]);
    return { language: "", closed: true, inner: [], body: [at, at + m[1].length], source: m[1], parts: [[at, at + m[1].length]] };
  }
  const closed = /\$\$\s*$/.test(text.slice(last.lead, last.to));
  const of = bodyOf(text, lines, closed);
  // Words may stand on the lines of the signs as well.
  const [a, b] = [text.slice(first.lead, first.to).trim().slice(2), closed ? text.slice(last.lead, last.to).trim().slice(0, -2) : ""];
  const starts = [text.indexOf("$$", first.lead) + 2, last.lead + /^\s*/.exec(text.slice(last.lead, last.to))[0].length],
    parts = [a && [starts[0], starts[0] + a.length], ...of.inner.map((l) => [l.lead, l.to]), b && [starts[1], starts[1] + b.length]].filter(Boolean);
  return { kind: closed ? "formula" : "code", language: "", closed, ...of, source: [a, of.source, b].filter(Boolean).join("\n"), parts };
}
// partsOf are the places in the note that a formula's source is made of, one for
// each of its lines, and placeOf gives where a place in the source is in them.
export const partsOf = (b) => b.parts ?? b.inner.map((l) => [l.lead, l.to]);
export function placeOf(b, offset) {
  for (const [from, to] of partsOf(b)) {
    if (offset <= to - from) return from + offset;
    offset -= to - from + 1;
  }
  return b.body[1];
}
// offsetOf is the other way: the place in the source that is nearest to one in
// the note.
export function offsetOf(b, pos) {
  let offset = 0;
  for (const [from, to] of partsOf(b)) {
    if (pos <= to) return offset + Math.max(0, pos - from);
    offset += to - from + 1;
  }
  return b.source.length;
}
// put gives the change that makes a block's source say something else. It
// touches nothing but what differs, and new lines start as the block's do.
export function put(b, source) {
  const was = b.source;
  let a = 0,
    z = 0;
  while (a < was.length && a < source.length && was[a] === source[a]) a++;
  while (z < was.length - a && z < source.length - a && was.at(-1 - z) === source.at(-1 - z)) z++;
  const insert = source.slice(a, source.length - z).replaceAll("\n", "\n" + b.indent);
  if (!b.inner.length) return { from: b.lines[0].to, insert: "\n" + b.indent + insert };
  return { from: rawAt(b, a), to: rawAt(b, was.length - z), insert };
}
// rawAt gives where a place in a block's source is in the note.
export function rawAt(b, offset) {
  for (const l of b.inner) {
    if (offset <= l.to - l.lead) return l.lead + offset;
    offset -= l.to - l.lead + 1;
  }
  return b.body[1];
}

// table gives the cells of a table's rows, the second line, of dashes, apart.
function table(text, { lines }) {
  const rows = [];
  let align = [];
  lines.forEach(({ lead, to }, n) => {
    const line = text.slice(lead, to),
      bars = [];
    for (let i = 0; i < line.length; i++) if (line[i] === "\\") i++; else if (line[i] === "|") bars.push(i);
    const first = /^\s*\|/.test(line),
      last = /\|\s*$/.test(line) && bars.length > (first ? 1 : 0);
    const edges = [...(first ? [] : [-1]), ...bars, ...(last ? [] : [line.length])];
    const cells = edges.slice(1).map((b, i) => {
      const raw = line.slice(edges[i] + 1, b),
        gap = raw.trim() ? raw.length - raw.trimStart().length : Math.min(1, raw.length);
      return { from: lead + edges[i] + 1 + gap, to: lead + edges[i] + 1 + gap + raw.trim().length };
    });
    if (n === 1) align = cells.map((c) => [/^:/, /:$/].map((r) => r.test(text.slice(c.from, c.to)))).map(([l, r]) => (r ? (l ? "center" : "right") : ""));
    else rows.push({ from: lead, to, cells });
  });
  // Every row has as many cells as the first. A shorter one has none to write
  // in there, and what a longer one has more isn't part of the table.
  const width = rows[0].cells.length;
  for (const r of rows) r.cells = Array.from({ length: width }, (_, i) => r.cells[i] ?? null);
  return { rows, align };
}

// readProperties reads the YAML at the start of a note: a name and a value on
// each row. A value that isn't one plain word or phrase on its line is fixed: it
// shows as written, and this page leaves it alone (8.4.4).
function readProperties(text) {
  if (!/^---[ \t]*\n/.test(text)) return null;
  const lines = [];
  for (let at = 0; ; ) {
    const to = (text.indexOf("\n", at) + 1 || text.length + 1) - 1;
    lines.push({ from: at, lead: at, to });
    if (at && /^---[ \t]*$/.test(text.slice(at, to))) break;
    if (to === text.length) return null;
    at = to + 1;
  }
  const inner = lines.slice(1, -1),
    says = (l) => text.slice(l.from, l.to),
    key = /^([^\s#\-:][^:]*):(?=\s|$)/;
  if (!key.test(inner.map(says).find((s) => s.trim() && !/^\s*#/.test(s)) ?? "")) return null;
  const rows = [];
  for (const l of inner) {
    const name = key.exec(says(l));
    if (!name) {
      // What goes on from the line before is part of its value.
      if (/^\s*#/.test(says(l)) || !says(l).trim() || !rows.length) continue;
      Object.assign(rows.at(-1), { to: l.to });
      Object.assign(rows.at(-1).cells[1], { to: l.to, fixed: true });
      continue;
    }
    const after = says(l).slice(name[0].length),
      gap = after.trim() ? after.length - after.trimStart().length : Math.min(1, after.length),
      value = after.trim(),
      from = l.from + name[0].length + gap;
    const plain = /^"(?:\\["\\]|[^"\\])*"$|^'(?:''|[^'])*'$/.test(value) || !/^[[{&*!|>%@`"'#]|\s#/.test(value);
    rows.push({ from: l.from, to: l.to, cells: [{ from: l.from, to: l.from + name[1].length, fixed: true }, { from, to: from + value.length, tight: !gap, ...(!plain && { fixed: true }) }] });
  }
  return { kind: "properties", from: 0, to: lines.at(-1).to, lines, indent: "", quotes: 0, depth: 0, rows, align: [] };
}

// readCell reads the text of a table's cell, where nothing starts a line or a
// block. A space that Markdown doesn't take away stands before it.
export function readCell(text) {
  const { inlines, pictures, styles } = read("\u00a0" + text);
  const back = (e) => ({ ...e, from: e.from - 1, to: e.to - 1, ...(e.marks && { marks: e.marks.map((m) => m.map((p) => p - 1)) }), ...(e.words && { words: e.words.map((p) => p - 1) }) });
  return { text, prefixes: new Map(), inlines: inlines.map(back), pictures: pictures.map(back), styles: styles.map(back), blocks: [], lists: [], items: [], lazy: new Map() };
}
