// A board in the note: drawn, selected or open (SPEC.md, sections 8 and 9). It
// keeps only what concerns looking at it: the view, what is selected, the tool.
// What a hand does goes to the note as a new text, once, when the action ends.

import { render } from "./vendor/board/render.mjs";
import { boardOf } from "./vendor/board/layout.mjs";
import { read } from "./vendor/board/read.mjs";
import { palette } from "./vendor/board/palette.mjs";
import * as write from "./board-text.mjs";

const TOOLS = [
  ["round-rect", "Box", "B", [140, 56], '<rect x="3" y="5" width="14" height="10" rx="2.5"/>'],
  ["capsule", "Capsule", "C", [140, 56], '<rect x="2.5" y="6" width="15" height="8" rx="4"/>'],
  ["diamond", "Diamond", "D", [160, 90], '<path d="M10 3.5 17 10l-7 6.5L3 10Z"/>'],
  ["note", "Sticky note", "N", [150, 110], '<path d="M4 4h12v8l-4 4H4ZM16 12h-4v4"/>'],
  ["text", "Text", "T", [120, 24], '<path d="M5 6V4.5h10V6M10 4.5v11M8 15.5h4"/>'],
];
const COLORS = ["yellow", "green", "blue", "purple", "red"];
const CORNERS = ["nw", "ne", "se", "sw"];
const svg = (inner, size = 20) => `<svg viewBox="0 0 20 20" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${inner}</svg>`;
const SVG = "http://www.w3.org/2000/svg";
const el = (name, attributes = {}, ...children) => {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(attributes)) k.startsWith("on") ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...children);
  return e;
};
const mod = (e) => (/Mac|iPhone|iPad/.test(navigator.platform) ? e.metaKey : e.ctrlKey);

export class Board {
  // host is the note: change(source) writes the board's text, leave() goes back
  // to the text, open(), undo(), redo(), and look() gives { dark, page }.
  constructor(host) {
    this.host = host;
    this.source = null;
    this.open = this.chosen = false;
    this.nodes = new Set(); // names of what is selected
    this.edge = null; // or the number of a line between two
    this.action = this.tool = this.writing = this.preview = this.view = null;
    this.picture = el("div", { class: "picture" });
    this.marks = document.createElementNS(SVG, "svg");
    this.marks.setAttribute("class", "marks");
    this.frame = el("div", { class: "frame", role: "group", "aria-label": "Board" }, this.picture, this.marks);
    this.tools = el("div", { class: "tools", role: "toolbar", "aria-label": "Board tools" });
    this.trouble = el("p", { class: "trouble", hidden: "" });
    this.dom = el("div", { class: "board" }, this.frame, this.tools, this.trouble);
    this.listen();
  }

  // set shows a text. When it changed under an open board, what was selected
  // stays selected by name, if it is still there (9.5).
  set(source, { open, chosen }) {
    const opened = open && !this.open,
      closed = !open && this.open;
    if (closed) this.close();
    const was = opened && this.place();
    this.chosen = chosen;
    if (source !== this.source) {
      this.source = source;
      this.preview = null;
      if (this.action && this.action.kind !== "pan") this.action = null;
    }
    this.open = open;
    this.dom.className = "board" + (open ? " open" : chosen ? " chosen" : "");
    this.frame.tabIndex = open ? 0 : -1;
    this.draw();
    if (opened) {
      this.enter(was);
      this.showTools();
    }
  }

  draw() {
    const { dark, page } = this.host.look(),
      source = this.preview ?? this.source;
    const drawn = render(source, { dark, page });
    this.board = boardOf(source).board;
    this.palette = palette(dark, page);
    const errors = read(this.source).items.filter((i) => i.error);
    this.trouble.hidden = !errors.length;
    this.trouble.textContent = errors.length === 1 ? `Line ${errors[0].line} can't be read. It stays in the file.` : `${errors.length} lines can't be read. They stay in the file. The first is line ${errors[0]?.line}.`;
    const empty = !drawn.drawn.length;
    this.picture.innerHTML = empty ? `<p class="empty">${errors.length ? "Nothing here can be drawn" : "Empty board"}</p>` : drawn.svg;
    const names = new Set(this.board.nodes.map((n) => n.id));
    for (const n of this.nodes) if (!names.has(n)) this.nodes.delete(n);
    if (this.edge !== null && !this.board.edges[this.edge]?.shape) this.edge = null;
    const picture = this.picture.querySelector("svg");
    if (picture) {
      this.bounds = picture.getAttribute("viewBox").split(" ").map(Number);
      picture.style.maxWidth = this.bounds[2] + "px";
    } else this.bounds = null;
    if (this.open && this.view) this.look();
  }

  place() {
    return { frame: this.frame.getBoundingClientRect(), picture: this.picture.querySelector("svg")?.getBoundingClientRect() };
  }
  // enter opens the board. It keeps the drawing where it is and as large as it was (12.4).
  enter({ frame: f, picture: p }) {
    this.frame.style.height = Math.max(f.height, 120) + "px";
    if (p?.width && this.bounds) {
      const k = Math.min(p.width / this.bounds[2], p.height / this.bounds[3]);
      this.view = { k, x: this.bounds[0] - (p.left - f.left) / k, y: this.bounds[1] - (p.top - f.top) / k };
    } else this.view = { k: 1, x: -f.width / 2, y: -f.height / 2 };
    this.look();
    this.frame.focus({ preventScroll: true });
  }
  close() {
    this.writing?.field.remove();
    this.writing = null;
    this.nodes.clear();
    this.edge = this.action = this.tool = this.preview = this.view = null;
    this.open = false;
    this.frame.style.height = "";
    this.marks.replaceChildren();
    this.tools.replaceChildren();
  }
  // look shows the part of the board the view is on.
  look() {
    const { width, height } = this.frame.getBoundingClientRect(),
      { x, y, k } = this.view,
      picture = this.picture.querySelector("svg");
    if (picture) {
      picture.setAttribute("viewBox", [x, y, width / k, height / k].join(" "));
      picture.setAttribute("width", width);
      picture.setAttribute("height", height);
      picture.style.maxWidth = "none";
    }
    this.mark();
    if (this.writing) this.placeWriting();
  }
  toBoard(e) {
    const f = this.frame.getBoundingClientRect(),
      { x, y, k } = this.view;
    return { x: x + (e.clientX - f.left) / k, y: y + (e.clientY - f.top) / k };
  }
  toFrame(x, y) {
    return [(x - this.view.x) * this.view.k, (y - this.view.y) * this.view.k];
  }

  // mark draws what is selected, over the picture and in the page's own size.
  mark() {
    const out = [],
      add = (name, attributes) => {
        const e = document.createElementNS(SVG, name);
        for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
        out.push(e);
      };
    const box = (n) => {
      const [x, y] = this.toFrame(n.x, n.y);
      return { x, y, w: n.w * this.view.k, h: n.h * this.view.k };
    };
    this.handles = [];
    if (!this.writing) {
      const nodes = this.board.nodes.filter((n) => this.nodes.has(n.id));
      for (const n of nodes) {
        const b = box(n);
        add("rect", { class: "outline", x: b.x - 2, y: b.y - 2, width: b.w + 4, height: b.h + 4, rx: 3 });
      }
      if (nodes.length === 1 && !this.action) {
        const [n] = nodes,
          b = box(n);
        if (n.kind !== "mindmap" && n.kind !== "ink")
          CORNERS.forEach((corner) => {
            const at = { x: corner.includes("w") ? b.x - 2 : b.x + b.w + 2, y: corner.includes("n") ? b.y - 2 : b.y + b.h + 2 };
            this.handles.push({ ...at, corner });
            add("rect", { class: "handle", x: at.x - 4, y: at.y - 4, width: 8, height: 8, rx: 2 });
          });
        if (n.kind !== "ink")
          for (const [x, y] of [[b.x + b.w / 2, b.y - 16], [b.x + b.w + 16, b.y + b.h / 2], [b.x + b.w / 2, b.y + b.h + 16], [b.x - 16, b.y + b.h / 2]]) {
            this.handles.push({ x, y, connect: n.id });
            add("circle", { class: "connect", cx: x, cy: y, r: 5 });
          }
      }
      const edge = this.edge !== null && this.board.edges[this.edge];
      if (edge) add("polyline", { class: "outline edge", points: edge.shape.points.map((p) => this.toFrame(p.x, p.y).join(",")).join(" ") });
      if (this.action?.kind === "connect") add("line", { class: "outline edge", x1: this.action.from.x, y1: this.action.from.y, x2: this.action.at.x, y2: this.action.at.y });
      if (this.action?.kind === "draw" && this.action.box) {
        const b = box(this.action.box);
        add("rect", { class: "outline", x: b.x, y: b.y, width: b.w, height: b.h, rx: 4 });
      }
    }
    this.marks.replaceChildren(...out);
  }

  // ---- The hand ----

  hit({ x, y }) {
    const order = this.board.order.filter((n) => n.id !== undefined && !n.locked);
    return order.findLast((n) => x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h);
  }
  hitEdge(p) {
    const near = 7 / this.view.k;
    const i = this.board.edges.findIndex((e) => e.shape?.points.some((b, i, all) => i && distance(p, all[i - 1], b) < near) || (e.words && inside(p, e.words.box)));
    return i < 0 ? null : i;
  }
  select(names, edge = null) {
    // The members of a group are selected together.
    const groups = read(this.source).items.filter((i) => i.group).map((i) => i.group.members);
    this.nodes = new Set([...names].flatMap((n) => [n, ...groups.filter((g) => g.includes(n)).flat()]).filter((n) => this.board.nodes.some((b) => b.id === n)));
    this.edge = edge;
    this.mark();
    this.showTools();
  }

  listen() {
    const f = this.frame,
      fingers = new Map();
    let down = null;
    f.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest("textarea")) return;
      if (!this.open) {
        down = { x: e.clientX, y: e.clientY };
        return;
      }
      e.preventDefault();
      this.endWriting();
      f.focus({ preventScroll: true });
      f.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, e);
      if (fingers.size === 2) {
        this.cancel();
        this.action = { kind: "pinch", view: this.view, was: [...fingers.values()] };
        return;
      }
      this.begin(e);
    });
    f.addEventListener("pointermove", (e) => {
      if (!this.open || !this.action) return this.open && this.hover(e);
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
      if (this.action.kind === "pinch") return this.pinch([...fingers.values()]);
      this.move(e);
    });
    const up = (e) => {
      if (!this.open) {
        // A tap opens it. A finger that slides scrolls the note (13.3).
        if (e.type === "pointerup" && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
          this.host.open();
          const n = this.view && this.hit(this.toBoard(e));
          if (n) this.select([n.id]);
        }
        down = null;
        return;
      }
      fingers.delete(e.pointerId);
      if (this.action?.kind === "pinch") this.action = null;
      else if (e.type === "pointerup") this.end(e);
      else this.cancel();
    };
    f.addEventListener("pointerup", up);
    f.addEventListener("pointercancel", up);
    f.addEventListener("dblclick", (e) => {
      if (!this.open || e.target.closest("textarea")) return;
      const p = this.toBoard(e),
        n = this.hit(p),
        edge = this.hitEdge(p);
      if (n) this.write({ node: n.id });
      else if (edge !== null) this.write({ edge });
      else this.create("round-rect", { x: p.x - 70, y: p.y - 28, w: 140, h: 56 });
    });
    f.addEventListener("wheel", (e) => {
      if (!this.open) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) this.zoom(Math.exp(-e.deltaY / 200), e);
      else this.pan(e.deltaX, e.deltaY);
    }, { passive: false });
    this.dom.addEventListener("keydown", (e) => this.key(e));
    // The page's own menus and selections stay out of a drawing.
    this.dom.addEventListener("mousedown", (e) => {
      if (!e.target.closest("textarea")) e.preventDefault();
    });
  }
  hover(e) {
    const handle = this.handleAt(e);
    this.frame.style.cursor = this.tool ? "crosshair" : handle ? (handle.connect ? "crosshair" : handle.corner === "nw" || handle.corner === "se" ? "nwse-resize" : "nesw-resize") : this.hit(this.toBoard(e)) ? "move" : "";
  }
  handleAt(e) {
    const f = this.frame.getBoundingClientRect(),
      far = e.pointerType === "touch" ? 16 : 9;
    return this.handles?.find((h) => Math.hypot(e.clientX - f.left - h.x, e.clientY - f.top - h.y) < far);
  }
  begin(e) {
    const p = this.toBoard(e),
      handle = this.handleAt(e),
      start = { x: e.clientX, y: e.clientY, p };
    if (this.tool) this.action = { kind: "draw", start, tool: this.tool };
    else if (handle?.connect) this.action = { kind: "connect", start, node: handle.connect, from: handle, at: handle };
    else if (handle) this.action = { kind: "size", start, corner: handle.corner, boxes: this.boxes() };
    else {
      const n = this.hit(p);
      if (n) {
        if (e.shiftKey) this.select(this.nodes.has(n.id) ? [...this.nodes].filter((m) => m !== n.id) : [...this.nodes, n.id]);
        else if (!this.nodes.has(n.id)) this.select([n.id]);
        this.action = { kind: "move", start, boxes: this.boxes() };
      } else {
        const edge = this.hitEdge(p);
        this.select([], edge);
        this.action = { kind: "pan", start, view: this.view };
      }
    }
  }
  boxes() {
    return new Map(this.board.nodes.filter((n) => this.nodes.has(n.id)).map((n) => [n.id, { x: n.x, y: n.y, w: n.w, h: n.h }]));
  }
  move(e) {
    const a = this.action,
      p = this.toBoard(e);
    if (!a.moved && Math.hypot(e.clientX - a.start.x, e.clientY - a.start.y) < 4) return;
    a.moved = true;
    if (a.kind === "pan") {
      this.view = { ...a.view, x: a.view.x - (e.clientX - a.start.x) / a.view.k, y: a.view.y - (e.clientY - a.start.y) / a.view.k };
      return this.look();
    }
    const dx = Math.round(p.x - a.start.p.x),
      dy = Math.round(p.y - a.start.p.y);
    if (a.kind === "move") this.arrange(new Map([...a.boxes].map(([n, b]) => [n, { ...b, x: Math.round(b.x) + dx, y: Math.round(b.y) + dy }])));
    else if (a.kind === "size") {
      const [[name, b]] = a.boxes,
        w = Math.max(24, Math.round(b.w) + (a.corner.includes("e") ? dx : -dx)),
        h = Math.max(20, Math.round(b.h) + (a.corner.includes("s") ? dy : -dy));
      this.arrange(new Map([[name, { x: a.corner.includes("w") ? b.x + b.w - w : b.x, y: a.corner.includes("n") ? b.y + b.h - h : b.y, w, h }]]));
    } else if (a.kind === "connect") {
      const f = this.frame.getBoundingClientRect();
      a.at = { x: e.clientX - f.left, y: e.clientY - f.top };
      this.mark();
    } else if (a.kind === "draw") {
      a.box = { x: Math.round(Math.min(p.x, a.start.p.x)), y: Math.round(Math.min(p.y, a.start.p.y)), w: Math.abs(dx), h: Math.abs(dy) };
      this.mark();
    }
  }
  // arrange draws the board as it will be. The text waits until the hand lets go
  // (9.2.2).
  arrange(boxes) {
    this.action.boxesNow = boxes;
    this.preview = write.arrange(this.source, boxes);
    this.draw();
  }
  end(e) {
    const a = this.action;
    this.action = null;
    if (!a) return;
    if (a.kind === "draw") {
      const [w, h] = TOOLS.find(([kind]) => kind === a.tool)[3],
        { x, y } = a.start.p;
      return this.create(a.tool, a.box && a.box.w > 12 && a.box.h > 12 ? a.box : { x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h });
    }
    if (a.kind === "connect" && a.moved) {
      const p = this.toBoard(e),
        to = this.hit(p);
      if (to && to.id !== a.node && to.kind !== "ink") {
        const n = this.board.edges.length;
        this.commit(write.connect(this.source, a.node, to.id));
        return this.select([], n);
      }
    }
    if (this.preview !== null) this.commit(this.preview);
    this.mark();
  }
  // cancel puts the drawing back in the middle of an action, and the text has
  // not changed (9.2.3).
  cancel() {
    const was = this.action;
    this.action = null;
    if (was?.kind === "pan") this.view = was.view;
    if (this.preview !== null) {
      this.preview = null;
      this.draw();
    }
    if (this.view) this.look();
    return !!was?.moved;
  }
  commit(source) {
    this.preview = null;
    if (source === this.source) this.draw();
    else this.host.change(source);
  }
  create(kind, box) {
    this.tool = null;
    const { source, name } = write.add(this.source, kind, box);
    this.commit(source);
    this.select([name]);
    this.write({ node: name }, true);
  }
  pan(x, y) {
    this.view = { ...this.view, x: this.view.x + x / this.view.k, y: this.view.y + y / this.view.k };
    this.look();
  }
  zoom(by, e) {
    const k = Math.min(4, Math.max(0.15, this.view.k * by)),
      p = this.toBoard(e),
      f = this.frame.getBoundingClientRect();
    this.view = { k, x: p.x - (e.clientX - f.left) / k, y: p.y - (e.clientY - f.top) / k };
    this.look();
  }
  pinch(now) {
    const { was, view } = this.action,
      middle = ([a, b]) => ({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }),
      apart = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const from = middle(was),
      to = middle(now);
    this.view = { ...view, x: view.x - (to.clientX - from.clientX) / view.k, y: view.y - (to.clientY - from.clientY) / view.k };
    this.zoom(apart(now) / apart(was), to);
  }
  fit() {
    const { width, height } = this.frame.getBoundingClientRect();
    if (!this.bounds) return;
    const [x, y, w, h] = this.bounds,
      k = Math.min(1, width / w, height / h);
    this.view = { k, x: x - (width / k - w) / 2, y: y - (height / k - h) / 2 };
    this.look();
  }

  // ---- The keyboard (9.3) ----

  key(e) {
    if (!this.open || e.target.closest("textarea") || e.isComposing) return;
    const names = [...this.nodes],
      nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const done = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (mod(e)) {
      const key = e.key.toLowerCase();
      if (key === "z") {
        done();
        return e.shiftKey ? this.host.redo() : this.host.undo();
      }
      if (key === "a") {
        done();
        return this.select(this.board.nodes.map((n) => n.id));
      }
      // Commands of the text mean nothing here, and leave it alone (8.3.3).
      if (/^[biehx]$/.test(key)) done();
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") {
      // From the inside out: a drag, the tool, what is selected, the board.
      done();
      if (this.action) return void this.cancel();
      if (this.tool) {
        this.tool = null;
        return this.showTools();
      }
      if (names.length || this.edge !== null) return this.select([]);
      return this.host.leave();
    }
    if (e.target.closest(".tools") && /^(?:Enter| |Tab)$/.test(e.key)) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      done();
      if (names.length || this.edge !== null) this.commit(write.remove(this.source, { nodes: names, edge: this.edge ?? undefined }));
      return this.select([]);
    }
    if (e.key === "Enter" || e.key === "F2") {
      done();
      if (names.length === 1) this.write({ node: names[0] });
      else if (this.edge !== null) this.write({ edge: this.edge });
      return;
    }
    if (nudge) {
      done();
      const by = e.shiftKey ? 1 : 10;
      if (names.length) return this.commit(write.arrange(this.source, new Map([...this.boxes()].map(([n, b]) => [n, { ...b, x: b.x + nudge[0] * by, y: b.y + nudge[1] * by }]))));
      return this.pan(nudge[0] * 40, nudge[1] * 40);
    }
    const tool = TOOLS.find(([, , key]) => key === e.key.toUpperCase());
    if (tool) {
      done();
      this.tool = tool[0];
      this.showTools();
    }
  }

  // ---- Words ----

  // write puts a field over a shape. A person sees the words, not how the file
  // writes them (9.3.2).
  write(target, fresh = false) {
    const item = read(this.source).items.filter((i) => (target.node !== undefined ? i.node?.name === target.node : i.edge));
    const n = target.node !== undefined && this.board.nodes.find((n) => n.id === target.node);
    if (n && (n.kind === "ink" || n.kind === "image")) return;
    const was = n ? (n.text ?? "") : (item[target.edge].edge.label ?? "");
    const field = el("textarea", { rows: 1, spellcheck: "false", "aria-label": n ? "Words in the shape" : "Words on the line" });
    field.value = was;
    this.writing = { target, was, field, fresh, map: !!n?.map };
    field.oninput = () => this.placeWriting();
    field.onkeydown = (e) => {
      if (e.isComposing) return;
      e.stopPropagation();
      if (e.key !== "Escape" && !(e.key === "Enter" && (mod(e) || !n))) return;
      e.preventDefault();
      this.endWriting();
      this.frame.focus({ preventScroll: true });
    };
    field.onblur = () => this.endWriting();
    this.frame.append(field);
    // The shape stands empty under the field, where it is.
    if (n && !n.map) {
      const still = this.board.flow === "sequence" ? this.source : write.arrange(this.source, new Map([[n.id, n]]));
      this.preview = write.setWords(still, target, "");
      this.draw();
    }
    this.look();
    field.focus({ preventScroll: true });
    field.select();
  }
  placeWriting() {
    const { target, field, map } = this.writing,
      { k } = this.view;
    const n = target.node !== undefined ? this.board.nodes.find((n) => n.id === target.node) : null,
      label = this.board.edges[target.edge]?.shape?.label ?? this.board.edges[target.edge]?.shape?.points[0];
    const size = n?.fontSize ?? (n ? (n.kind === "note" ? 15 : 14) : 12);
    const box = n ? { x: n.x, y: n.y, w: Math.max(n.w, 60), h: n.h } : { x: (label?.x ?? 0) - 70, y: (label?.y ?? 0) - 10, w: 140, h: 20 };
    const [x, y] = this.toFrame(box.x, box.y);
    field.className = map ? "map" : n ? "" : "label";
    Object.assign(field.style, { left: x + "px", width: box.w * k + "px", fontSize: size * k + "px", height: "0" });
    if (n && !map) field.style.color = this.palette.node(n).text?.[0] ?? "";
    const height = field.scrollHeight;
    field.style.height = height + "px";
    field.style.top = (map ? y : y + (box.h * k - height) / 2) + "px";
  }
  endWriting() {
    const w = this.writing;
    if (!w) return;
    this.writing = null;
    const value = w.field.value;
    w.field.onblur = null;
    w.field.remove();
    this.preview = null;
    // An empty text has nothing to see or to click.
    const text = w.fresh && !value.trim() && read(this.source).items.some((i) => i.node?.name === w.target.node && i.node.kind === "text");
    if (text) this.commit(write.remove(this.source, { nodes: [w.target.node] }));
    else this.commit(value === w.was ? this.source : write.setWords(this.source, w.target, value));
  }

  // ---- Tools ----

  showTools() {
    if (!this.open) return;
    const button = (label, inner, click, pressed) => {
      const b = el("button", { type: "button", title: label, "aria-label": label });
      if (pressed !== undefined) b.setAttribute("aria-pressed", pressed);
      b.innerHTML = inner;
      b.onclick = () => {
        this.endWriting();
        click();
        if (this.open) this.frame.focus({ preventScroll: true });
      };
      return b;
    };
    const bar = [];
    const target = { nodes: [...this.nodes], edge: this.edge ?? undefined };
    if (this.nodes.size || this.edge !== null) {
      for (const c of [null, ...COLORS]) {
        const color = c ? this.palette.node({ kind: "rect", fill: c + (this.edge === null ? "-soft" : "") }).fill[0] : "transparent";
        bar.push(button(c ? c[0].toUpperCase() + c.slice(1) : "No color", `<i class="swatch${c ? "" : " none"}" style="background:${color}"></i>`, () => this.commit(write.setColor(this.source, target, c))));
      }
      bar.push(el("hr"), button("Delete", svg('<path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6"/>'), () => {
        this.commit(write.remove(this.source, target));
        this.select([]);
      }));
    } else {
      for (const [kind, label, key, , icon] of TOOLS)
        bar.push(button(`${label} (${key})`, svg(icon), () => {
          this.tool = this.tool === kind ? null : kind;
          this.showTools();
        }, this.tool === kind));
      bar.push(el("hr"), button("Show all of it", svg('<path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/>'), () => this.fit()));
    }
    bar.push(el("hr"), button("Done (Esc)", svg('<path d="m4.5 10.5 3.5 3.5 7.5-8"/>'), () => this.host.leave()));
    this.tools.replaceChildren(...bar);
  }
}

function distance(p, a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y],
    t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
const inside = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
