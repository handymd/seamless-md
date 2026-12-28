// What each action on a board writes (SPEC.md, section 9.1). Every function
// takes a board's text and gives the new one. Lines it has nothing to do with
// stay as they were, character for character.

import { read } from "./vendor/board/read.mjs";
import { boardOf } from "./vendor/board/layout.mjs";

const quote = (s) => '"' + s.replace(/["\\\n\r]/g, (c) => "\\" + (c === "\n" ? "n" : c === "\r" ? "r" : c)) + '"';
const number = (n) => String(Math.round(n * 100) / 100 || 0);
const point = ({ x, y }) => `${number(x)},${number(y)}`;
const words = (line) => line.match(/(?:[^\s"]+=)?"(?:\\.|[^"\\])*"|\S+/g) ?? [];
const pair = /^[+-]?[\d.]+,[+-]?[\d.]+$/,
  size = /^[\d.]+x[\d.]+$/;

// ORDER is the board's own order of a node's options (Board format, 14.1).
const ORDER = ["src", "fit", "layout", "split", "fill", "stroke", "color", "opacity", "size", "align", "valign", "dash", "width", "bold", "italic", "underline", "strike", "flip", "locked"];
const rank = (option) => {
  const key = option.split("=")[0];
  const i = ORDER.indexOf(/^(?:dashed|dotted)$/.test(key) ? "dash" : key);
  return i < 0 ? ORDER.length : i;
};
const setOption = (options, key, value) => [...options.filter((o) => o.split("=")[0] !== key), ...(value === null ? [] : [key + "=" + value])].sort((a, b) => rank(a) - rank(b));

// node writes a node's line again with some of it changed.
function node(item, { at, box, text, options }) {
  const [kind, name, ...rest] = words(item.written);
  let was = pair.test(rest[0]) ? rest.shift() : "",
    large = size.test(rest[0]) ? rest.shift() : "";
  const said = rest[0]?.startsWith('"') ? rest.shift() : "";
  if (at) was = at.map(number).join(",");
  if (box && item.node.kind !== "mindmap") large = box.map(number).join("x");
  const label = text === undefined ? said : quote(text);
  for (const [key, value] of Object.entries(options ?? {})) rest.splice(0, rest.length, ...setOption(rest, key, value));
  return [kind, name, was, large, label, ...rest].filter(Boolean).join(" ");
}

class Text {
  constructor(source) {
    this.source = source;
    this.lines = source === "" ? [] : source.split("\n");
    this.items = read(source).items;
    this.changed = new Map(); // line → the lines that take its place
    this.added = [];
  }
  node(name) {
    return this.items.find((i) => i.node?.name === name);
  }
  // A chain, a -> b -> c, is several lines between nodes on one line. Once one
  // of them changes, each has a line of its own.
  edges(change) {
    const byLine = Map.groupBy(this.items.filter((i) => i.edge), (i) => i.line);
    let n = 0;
    for (const [line, list] of byLine) {
      const now = list.map((i) => change(i, n++));
      if (now.some((w, i) => w !== undefined && w !== list[i].written)) this.changed.set(line, now.flatMap((w, i) => (w === null ? [] : [w ?? list[i].written])));
    }
  }
  toString() {
    if (!this.changed.size && !this.added.length) return this.source;
    return [...this.lines.flatMap((l, i) => this.changed.get(i + 1) ?? [l]), ...this.added].join("\n");
  }
}

// arranged says whether a person has decided where things are: every item has a
// position.
const loose = (board) => board.nodes.filter((n) => n.autoPlace && n.kind !== "ink");
const originOf = (n) => (n.map ? [n.x - n.map.box.x, n.y - n.map.box.y] : [n.x, n.y]);

// arrange puts items where a hand has moved or sized them: boxes is a map from
// names to { x, y, w, h }. The first time, the places the layout gave the others
// are written as well, since from then on a person decides them (9.1.3).
export function arrange(source, boxes, options) {
  const { board } = boardOf(source, options),
    text = new Text(source),
    free = loose(board);
  for (const n of board.nodes) {
    const to = boxes.get(n.id);
    if (!to && !free.includes(n)) continue;
    const [x, y] = originOf(n),
      at = to ? [x + to.x - n.x, y + to.y - n.y] : [x, y],
      box = to ? [to.w, to.h] : [n.w, n.h],
      item = text.node(n.id);
    if (item) text.changed.set(item.line, [node(item, { at, box, text: item.node.at || item.node.text !== undefined ? undefined : item.node.name })]);
    else text.added.push(`round-rect ${n.id} ${at.map(number).join(",")} ${box.map(number).join("x")} ${quote(n.id)}`);
  }
  if (free.length) {
    // Rows and columns have no more to place, and a line that went back round
    // the others keeps the sides it had.
    for (const i of text.items) if (i.arrange) text.changed.set(i.line, []);
    text.edges((item, n) => {
      const hint = board.edges[n].hint;
      if (!hint?.back && !hint?.at) return undefined;
      const [from, arrow, to, ...rest] = words(item.written);
      // A message of a sequence diagram is a line between two points from now on.
      if (hint.at) {
        const route = /^(?:elbow|sharp|straight|curve)$/.test(rest[0] ?? "") ? rest.shift() : "straight",
          label = rest[0]?.startsWith('"') ? [rest.shift()] : [],
          via = (hint.via ?? []).map((p) => "via=" + point(p));
        return [point(hint.at[0]), arrow, point(hint.at[1]), route, ...label, ...via, ...rest].join(" ");
      }
      const side = (end, name) => (/\.(?:top|left|bottom|right)/.test(end) || !name ? end : end + "." + name);
      return [side(from, hint.from), arrow, side(to, hint.to), ...rest].join(" ");
    });
    for (const l of board.lifelines ?? []) text.added.push(`${l.from.node}.bottom -- ${point(l.to.at)} straight color=gray-mid dashed`);
  }
  return text.toString();
}

// setWords changes the words of a shape, or of a line between two.
export function setWords(source, target, value) {
  const text = new Text(source);
  if (target.node !== undefined) {
    const item = text.node(target.node);
    if (item) text.changed.set(item.line, [node(item, { text: value })]);
    else text.added.push(`round-rect ${target.node} ${quote(value)}`);
  } else {
    text.edges((item, n) => {
      if (n !== target.edge) return undefined;
      const all = words(item.written),
        head = all.slice(0, /^(?:elbow|sharp|straight|curve)$/.test(all[3] ?? "") ? 4 : 3),
        rest = all.slice(head.length);
      if (rest[0]?.startsWith('"')) rest.shift();
      return [...head, ...(value ? [quote(value)] : []), ...rest].join(" ");
    });
  }
  return text.toString();
}

// setColor fills shapes, and colors lines and handwriting. null is the color
// they have by themselves.
export function setColor(source, { nodes = [], edge }, color) {
  const text = new Text(source);
  for (const name of nodes) {
    const item = text.node(name),
      soft = color && color + "-soft";
    if (!item) text.added.push(`round-rect ${name}` + (soft ? " fill=" + soft : ""));
    else if (item.node.kind === "ink") {
      const [head, d] = item.written.split(/ (?=d=)/),
        [kind, id, at, box, ...rest] = words(head);
      text.changed.set(item.line, [[kind, id, at, box, ...(rest.includes("highlight") ? ["highlight"] : []), ...(color ? ["color=" + color] : []), ...rest.filter((o) => o !== "highlight" && !o.startsWith("color=")), d].join(" ")]);
    } else if (item.node.kind === "text") text.changed.set(item.line, [node(item, { options: { color } })]);
    else text.changed.set(item.line, [node(item, { options: { fill: item.node.kind === "note" ? color : soft } })]);
  }
  if (edge !== undefined)
    text.edges((item, n) => {
      if (n !== edge) return undefined;
      // Before the dash, the width and what wasn't read, which come last.
      const { extra = "" } = item.edge,
        all = words(extra ? item.written.slice(0, -extra.length) : item.written).filter((w) => !w.startsWith("color=")),
        at = all.findIndex((w, i) => i > 2 && /^(?:dashed|dotted|width=)/.test(w));
      if (color) all.splice(at < 0 ? all.length : at, 0, "color=" + color);
      return [...all, extra].filter(Boolean).join(" ");
    });
  return text.toString();
}

const names = (source) => {
  const { items, implied = [] } = read(source);
  return new Set([...implied, ...items.map((i) => i.node?.name ?? i.group?.name ?? i.arrange?.name).filter(Boolean)]);
};
// add draws a new item, and gives its name with the new text.
export function add(source, kind, { x, y, w, h }, value = "", options) {
  const taken = names(source),
    base = { note: "note", text: "text" }[kind] ?? "box";
  let name = base;
  for (let i = 2; taken.has(name); i++) name = base + i;
  // The others stay where the layout had them.
  // A sequence diagram keeps its messages, which go under one another by
  // themselves.
  const before = boardOf(source, options).board.flow === "sequence" ? source : arrange(source, new Map(), options);
  const line = `${kind} ${name} ${number(x)},${number(y)} ${number(w)}x${number(h)} ${quote(value)}`;
  return { source: before === "" ? line : before.replace(/\n*$/, (end) => (end ? end + line : "\n" + line)), name };
}

// connect draws a line from one item to another.
export function connect(source, from, to) {
  const text = new Text(source);
  text.added.push(`${from} -> ${to}`);
  return text.toString();
}

// remove deletes items, with their connections and their places in groups.
export function remove(source, { nodes = [], edge }) {
  const text = new Text(source),
    gone = new Set(nodes);
  text.edges((item, n) => (n === edge || gone.has(item.edge.from.node) || gone.has(item.edge.to.node) ? null : undefined));
  for (const i of text.items) {
    if (gone.has(i.node?.name)) text.changed.set(i.line, []);
    const list = i.group ?? i.arrange;
    if (!list?.members.some((m) => gone.has(m))) continue;
    const kept = list.members.filter((m) => !gone.has(m));
    text.changed.set(i.line, kept.length ? [i.written.slice(0, i.written.indexOf(":") + 1) + " " + kept.join(" ")] : []);
  }
  return text.toString();
}
