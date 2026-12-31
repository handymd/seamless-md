// Draws a formula, also beside its source while that is being written, and finds
// the place in the source that a sign of the drawing was made from.

import temml from "./vendor/temml.mjs";

const render = (source, display) => temml.renderToString(source, { displayMode: display, throwOnError: true });

// drawFormula throws when a formula can't be drawn, and says why. Where it went
// wrong is left out, since the source shows it.
export function drawFormula(source, display) {
  const box = document.createElement(display ? "div" : "span");
  try {
    box.innerHTML = render(source, display);
  } catch (error) {
    throw new Error(error.message.replace(/^\s*(?:ParseError:\s*)?/, "").split("\n")[0].replace(/ at (?:position \d+|end of input):.*$/, ""));
  }
  return box;
}

// tokens gives the parts of a formula's source that have a color: [from, to, class].
export const tokens = (source) =>
  Array.from(source.matchAll(/\\(?:[a-zA-Z]+|[^\n])|(?<!\\)%.*|[{}^_&]|\d+(?:\.\d+)?/g), ({ 0: s, index }) => [
    index,
    index + s.length,
    s[0] === "\\" ? "tok-keyword" : s[0] === "%" ? "tok-comment" : /\d/.test(s) ? "tok-number" : "tok-sign",
  ]);

// ---- From the drawing to the source ----

const signsIn = (html) => Array.from(html.matchAll(/<(?:mi|mn|mo|mtext)\b[^>]*>([^<]+)</g), (m) => m[1]);

// pieces are the parts of a source that a sign is drawn from, each with others
// that could stand there: { from, to, others }.
function pieces(source, display) {
  const out = new Map();
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const { type, family, loc } = node;
    if (/^(?:mathord|textord|atom)$/.test(type) && loc?.lexer.input === source) {
      const written = source.slice(loc.start, loc.end).trimEnd();
      const others = type !== "atom" ? (/^[\d.]$/.test(written) ? ["7", "3"] : ["k", "h"]) : { rel: ["\\sim "], bin: ["\\ast "], open: ["["], close: ["]"], punct: [";"] }[family];
      if (others) out.set(loc.start, { from: loc.start, to: loc.start + written.length, others: others.filter((o) => o !== written) });
    }
    for (const [key, value] of Object.entries(node)) if (key !== "loc") walk(value);
  };
  walk(temml.__parse(source, { displayMode: display }));
  // Of a name such as \sum or \sin, the parser doesn't keep the place.
  for (const { 0: name, index } of source.matchAll(/\\[a-zA-Z]+/g)) if (!out.has(index)) out.set(index, { from: index, to: index + name.length, others: ["\\prod ", "\\cos "] });
  return [...out.values()].sort((a, b) => a.from - b.from);
}
// trace finds which sign of a drawing a piece of its source makes. The drawing
// itself doesn't say, so the piece is changed, to see which sign changes with it.
function trace(source, display) {
  const signs = signsIn(render(source, display)),
    all = pieces(source, display),
    known = new Map();
  const signOf = (k) => {
    if (known.has(k)) return known.get(k);
    const { from, to, others } = all[k];
    let sign = -1;
    for (const other of others) {
      let now;
      try {
        now = signsIn(render(source.slice(0, from) + other + source.slice(to), display));
      } catch {
        continue;
      }
      const changed = now.length === signs.length ? signs.flatMap((s, i) => (s === now[i] ? [] : [i])) : [];
      if (changed.length !== 1) continue;
      [sign] = changed;
      break;
    }
    known.set(k, sign);
    return sign;
  };
  // madeOf gives the pieces that make a sign, looking first where they should be.
  const madeOf = (sign) => {
    const guess = (sign / signs.length) * all.length,
      at = all.map((_, k) => k).sort((a, b) => Math.abs(a - guess) - Math.abs(b - guess)).find((k) => signOf(k) === sign);
    if (at === undefined) return [];
    let [a, z] = [at, at + 1];
    while (a > 0 && signOf(a - 1) === sign) a--;
    while (z < all.length && signOf(z) === sign) z++;
    return all.slice(a, z).map(({ from, to }) => [from, to]);
  };
  return { signs, madeOf };
}
// origins gives, for each sign of a drawing, the pieces of the source it was
// drawn from.
export function origins(source, display) {
  const { signs, madeOf } = trace(source, display);
  return signs.map((_, i) => madeOf(i));
}
// placeAt gives the place in the source that is nearest to a point on its
// drawing, or null when there is none.
export function placeAt(dom, source, display, { clientX: x, clientY: y }) {
  let found;
  try {
    found = trace(source, display);
  } catch {
    return null;
  }
  const signs = [...dom.querySelectorAll("mi, mn, mo, mtext")].filter((s) => s.textContent);
  if (signs.length !== found.signs.length) return null;
  const near = signs
    .map((sign, i) => {
      const r = sign.getBoundingClientRect();
      return { i, r, far: Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) };
    })
    .filter(({ r }) => r.width)
    .sort((a, b) => a.far - b.far);
  for (const { i, r } of near) {
    const made = found.madeOf(i);
    if (!made.length) continue;
    // A number is one sign, made from several: 12.5 from four.
    const along = Math.min(0.999, Math.max(0, (x - r.left) / r.width)) * made.length,
      [a, b] = made[Math.floor(along)];
    return along % 1 < 0.5 ? a : b;
  }
  return null;
}
// placeInLine is placeAt for a formula in a line, as a place in the text it is in.
export function placeInLine(formula, drawn, e) {
  const place = formula ? placeAt(drawn, formula.draws, false, e) : null;
  return place === null ? null : formula.from + 1 + place;
}

// ---- Beside its source ----

// mended gives sources that may be drawn in place of one that is half written,
// with the cursor at a place in it: what is open there is closed, and what is
// missing is empty. Only the drawing is made of them, and never the file (7.10).
export function mended(source, at) {
  const open = [],
    shut = [];
  for (const [sign, , name] of source.matchAll(/\\(begin|end)\{([^{}]*)\}|\\left(?![a-zA-Z])|\\right(?![a-zA-Z])|\\[^a-zA-Z]|[{}]/g)) {
    if (sign === "{" || sign === "\\left" || sign.startsWith("\\begin")) open.push(sign === "{" ? "}" : name === undefined ? "\\right" : `\\end{${name}}`);
    else if (open.includes(sign)) while (open.at(-1) !== sign) shut.push(open.pop());
    if (sign === open.at(-1)) open.pop();
  }
  const [first = "", ...rest] = [...shut, ...open.reverse()].map((s) => (s === "\\right" ? "\\right." : s)),
    before = source.slice(0, at),
    after = source.slice(at),
    out = [];
  // An empty group after one that was open keeps \frac{a from taking what follows
  // as its second part. A power is of what is before it, and needs none.
  const next = !first ? [""] : /^\s*[\^_]/.test(after) ? ["", "{}"] : ["{}", ""];
  // A name such as \alp is on its way to be one, and is left out until it is.
  // What is missing is after what is written, after its group, or after all.
  for (const start of new Set([before, before.replace(/\\[a-zA-Z]*$/, "")]))
    for (const a of ["", "{}", "{}{}"]) for (const b of next) for (const c of rest.length ? ["", "{}"] : [""]) out.push(start + a + first + b + rest.join("") + c + " " + after);
  return out;
}
const drawMended = (source, at, display) => {
  for (const s of mended(source, at))
    try {
      return drawFormula(s, display);
    } catch {}
  return null;
};

// Live is the drawing of a formula that is being written. Half of a formula is no
// mistake yet: it is drawn as far as it goes, or the last drawing stays, faint.
// What is wrong is said once the typing pauses.
const PAUSE = 700;
export class Live {
  constructor(display) {
    this.display = display;
    this.dom = Object.assign(document.createElement("div"), { className: "live" });
    this.drawn = Object.assign(document.createElement("div"), { className: "drawn" });
    this.trouble = Object.assign(document.createElement("p"), { className: "trouble" });
    this.trouble.setAttribute("role", "status");
    this.dom.append(this.drawn, this.trouble);
  }
  // at is where in the source the cursor is. One without its last sign is known to
  // be unfinished, so there is nothing to say about it.
  set(source, at, unfinished = false) {
    if (source === this.source) return;
    clearTimeout(this.wait);
    const first = this.source === undefined;
    this.source = source;
    try {
      this.drawn.replaceChildren(drawFormula(source, this.display));
      this.shows = source;
      this.trouble.textContent = "";
      this.dom.classList.remove("old");
    } catch (error) {
      const drawn = drawMended(source, at, this.display);
      if (drawn) this.drawn.replaceChildren(drawn);
      this.dom.classList.toggle("old", !drawn);
      if (unfinished) this.trouble.textContent = "";
      const say = () => Object.assign(this.trouble, { textContent: error.message, title: error.message });
      if (first && !unfinished) say();
      else if (!unfinished) this.wait = setTimeout(say, PAUSE);
    }
    this.dom.classList.toggle("blank", !this.drawn.textContent.trim());
  }
  // place is where in the source a click on the drawing goes. While the source
  // has a mistake, the drawing is of another one.
  place(e) {
    return this.shows === this.source ? placeAt(this.drawn, this.source, this.display, e) : null;
  }
  destroy() {
    clearTimeout(this.wait);
  }
}
