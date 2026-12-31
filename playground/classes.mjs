// What the cursor is in, and why its marks show or don't (SPEC.md, section 4).

import { look, noteIn, selectedBlock } from "./rules.mjs";
import { isObject } from "./markdown.mjs";

// Each class, and the place in the specification that is about it.
const CLASSES = {
  words: "43-words",
  "inline marks": "44-inline-marks",
  "line mark": "45-line-marks",
  "source block": "46-source-blocks",
  object: "47-objects",
};
const ends = (what) => `${what}, so the marks come back while the cursor touches it.`;
const KINDS = {
  text: ["Text", "words", "It has no marks, and shows as it is written."],
  address: ["Address", "words", "It is its own words, so nothing is hidden. Mod and a click follows it."],
  comment: ["Comment", "words", "Nothing could be drawn in its place. Hidden, nobody would know that it is there."],
  definition: ["A link's address", "words", "The line says nothing else, so there is nothing to draw instead."],
  html: ["Block of HTML", "words", "This page can't draw it, and it can't leave it out either."],
  indented: ["Code by indentation", "source block", "It is its own source, and has no fences to hide."],

  strong: ["Bold", "inline marks", ends("Bold letters don't show where the bold ends")],
  em: ["Italic", "inline marks", ends("Slanted letters don't show where the italics end")],
  strike: ["Strikethrough", "inline marks", ends("The line through it doesn't say whether the next letter gets one")],
  highlight: ["Highlight", "inline marks", ends("The color doesn't say whether the next letter gets it")],
  code: ["Code in a line", "inline marks", ends("Its font doesn't say whether the next letter is code")],
  u: ["Underline", "inline marks", ends("The line under it doesn't say where it ends, or that it is HTML")],
  sub: ["Lowered", "inline marks", ends("Its place doesn't say where it ends, or that it is HTML")],
  sup: ["Raised", "inline marks", ends("Its place doesn't say where it ends, or that it is HTML")],
  small: ["Small", "inline marks", ends("Its size doesn't say where it ends, or that it is HTML")],
  kbd: ["Key", "inline marks", ends("The frame doesn't say that it is HTML")],
  link: ["Link", "inline marks", ends("The words don't say where the link goes")],
  note: ["Link to a note", "inline marks", ends("The words don't say which note it is")],
  footnote: ["Footnote", "inline marks", ends("A raised number doesn't say that it is a footnote")],
  formula: ["Formula", "inline marks", "A program drew it from its source. There is nothing to change on the drawing, so the source comes back while the cursor touches it, with the drawing beside it."],
  entity: ["Entity", "inline marks", ends("The character doesn't say how it is written")],
  escape: ["Escape", "inline marks", ends("The character doesn't say why it does nothing")],
  break: ["Line break", "inline marks", ends("On screen it is like any other end of a line")],
  callout: ["Callout's name", "inline marks", ends("The name doesn't say how it is written")],
  closing: ["Closing #", "line mark", "It says nothing that the size doesn't. But only its source can take it away, so it shows while the cursor touches the heading."],
  underline: ["Line under a heading", "line mark", "It is a line of the file with nothing else on it, so it shows while the cursor touches the heading."],

  heading: ["Heading", "line mark", "Its size says that it is a heading, so the # stays away. Backspace at the start of the words takes it away."],
  item: ["Bullet", "line mark", "The dot says all that the mark does, so it stays a dot. Backspace at the start of the words takes it away, and Tab moves it in."],
  number: ["Number", "line mark", "The number is there already. Backspace at the start of the words takes it away, and Tab moves it in."],
  task: ["To-do", "line mark", "The box says that it is a to-do, and whether it is done. So it stays a box, and a click changes it."],
  quote: ["Quotation", "line mark", "The bar says all that the > does, so it stays a bar. Backspace at the start of the words takes it away."],
  rule: ["Line across", "line mark", "It has no words for the cursor to stand in, so its mark shows while the cursor is on it."],

  "code block": ["Code", "source block", "Code is its own source. Only its fences come and go, since they say which language it is."],
  diagram: ["Diagram", "source block", "A program placed its boxes, and the file has nowhere to write that you moved one. So you change its words, and the source comes back when the cursor goes in."],
  "formula block": ["Formula", "source block", "A program drew it from its source. There is nothing to change on the drawing, so the source comes back when the cursor goes in, with the drawing beside it."],

  table: ["Table", "object", "The grid says all that the | do, and each cell is one piece of the text. So the source never shows, and you write in the cell."],
  properties: ["Properties", "object", "Each value is the rest of its line. So the source never shows, and you change the value where it is."],
  board: ["Board", "object", "Each shape is a line of the file. So the source never shows: you move the shape, and its line changes."],
  picture: ["Picture", "object", "It is one thing, which is selected, moved and deleted whole."],
};

// around gives what the cursor is in, outer things first. The last is what the
// next letter would go into.
export function around(state) {
  const { source, open } = state.field(look),
    { main } = state.selection;
  if (source) return [];
  const { prefixes, blocks, inlines, pictures, styles } = noteIn(state),
    at = (e) => e.from <= main.head && main.head <= e.to,
    found = [];
  for (const m of prefixes.get(state.doc.lineAt(main.head).from)?.marks ?? []) {
    if (m.kind === "task") found.pop(); // a to-do is one mark, not a bullet and a box
    found.push(m.number ? "number" : m.kind);
  }
  const block = open ? blocks.find((b) => b.from === open.from) : (selectedBlock(state) ?? blocks.find((b) => !isObject(b) && at(b))),
    picture = pictures.find((p) => at(p) && !main.empty);
  if (block) found.push(block.kind === "code" || block.kind === "formula" ? `${block.kind} block` : block.kind);
  else if (picture) found.push("picture");
  else {
    found.push(...inlines.filter(at).map((e) => e.kind));
    const style = styles.find(at);
    if (style) found.push(style.kind === "code" ? "indented" : style.kind);
  }
  if (!found.length) found.push("text");
  return found.map((kind) => ({ kind, name: KINDS[kind][0], class: KINDS[kind][1], why: KINDS[kind][2], place: CLASSES[KINDS[kind][1]] }));
}
