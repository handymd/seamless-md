// Checks what the keys do around the signs of a formula, and that a click on its
// drawing finds the source:
//
//   node tests/formula.mjs

import { EditorState } from "../playground/vendor/codemirror.mjs";
import { rules, keys, typed, signed, place, told } from "../playground/rules.mjs";
import { read, placeOf, offsetOf } from "../playground/markdown.mjs";
import { origins, mended } from "../playground/formula.mjs";
import temml from "../playground/vendor/temml.mjs";

let failed = 0,
  count = 0;
const is = (now, right, what) => {
  count++;
  if (now === right) return;
  failed++;
  console.error(`${what} gives ${now}, not ${right}`);
};

const KEYS = ["Enter", "Backspace", "Mod-z"];
function press(before, ...todo) {
  const editor = {
    state: EditorState.create({ ...place(before), extensions: rules }),
    dispatch: (tr) => void (editor.state = (tr.state ? tr : editor.state.update(tr)).state),
  };
  for (const k of todo) {
    if (KEYS.includes(k)) keys.find((b) => b.key === k).run(editor);
    else for (const c of k) signed(editor, c) || editor.dispatch(typed(editor.state, c) ?? { ...editor.state.replaceSelection(c), userEvent: "input.type" });
  }
  return told(editor.state);
}
for (const [before, todo, after] of [
  // The signs that end a formula come with the ones that start it, and take no
  // words in.
  ["a⏎⏎|⏎⏎b", ["$$"], "a⏎⏎$$|$$⏎⏎b"],
  ["a⏎⏎|⏎⏎b", ["$$", "Enter"], "a⏎⏎$$⏎|⏎$$⏎⏎b"],
  ["a⏎⏎|⏎⏎b", ["$$", "Enter", "x"], "a⏎⏎$$⏎x|⏎$$⏎⏎b"],
  ["> |", ["$$", "Enter", "x"], "> $$⏎> x|⏎> $$"],
  ["- a⏎⏎  |", ["$$", "Enter", "x"], "- a⏎⏎  $$⏎  x|⏎  $$"],
  ["|⏎⏎$$⏎x⏎$$", ["$$", "Enter", "y"], "$$⏎y|⏎$$⏎⏎$$⏎x⏎$$"],
  // Who writes them by hand gets no more of them.
  ["|", ["$$x$$"], "$$x$$|"],
  ["|", ["$$$$"], "$$$$|"],
  ["|⏎⏎b", ["$$", "Enter", "x", "Enter", "$$"], "$$⏎x⏎$$|⏎⏎b"],
  ["$$⏎x⏎|", ["$$"], "$$⏎x⏎$$|"],
  // Backspace and undo take them back.
  ["a⏎⏎|⏎⏎b", ["$$", "Backspace"], "a⏎⏎|⏎⏎b"],
  ["a⏎⏎|⏎⏎b", ["$$", "Mod-z"], "a⏎⏎$$|⏎⏎b"],
  // Money and words are left alone.
  ["|", ["$5 and $6"], "$5 and $6|"],
  ["a |", ["$$"], "a $$|"],
  ["- |", ["$$"], "- $$|"],
  ["```⏎|⏎```", ["$$"], "```⏎$$|⏎```"],
])
  is(press(before, ...todo), after, `${before} [${todo.join(" ")}]`);

// Up and Down go a line at a time in the source of a block, which is what the
// editor does by itself. Only the text beside it is another matter.
for (const [text, key, after] of [
  ["$$⏎a|⏎b⏎$$", "ArrowDown", null],
  ["$$⏎a⏎b|⏎$$", "ArrowUp", null],
  ["$$⏎a⏎$$|⏎b", "ArrowDown", null],
  ["```mermaid⏎flowchart LR|⏎a --> b⏎```", "ArrowDown", null],
  ["```mermaid⏎flowchart LR⏎a --> b|⏎```", "ArrowUp", null],
  ["a|⏎$$⏎x⏎$$⏎b", "ArrowDown", "a⏎|$$⏎x⏎$$⏎b"],
  ["a⏎$$⏎x⏎$$⏎b|", "ArrowUp", "a⏎$$⏎x⏎|$$⏎b"],
  ["$$⏎x⏎$$|⏎$$⏎y⏎$$", "ArrowDown", "$$⏎x⏎$$⏎|$$⏎y⏎$$"],
]) {
  let state = EditorState.create({ ...place(text), extensions: rules });
  const took = keys.find((b) => b.key === key).run({ state, dispatch: (tr) => (state = tr.state) });
  is(took ? told(state) : null, after, `${text} [${key}]`);
}

// Each sign of a drawing, and what it was made from.
for (const [source, right] of [
  ["x = \\frac{-b}{2a}", "x = - b 2 a"],
  ["\\sum_{i=1}^{n} \\alpha_i", "\\sum i = 1 n \\alpha i"],
  ["\\sqrt[3]{x} \\le 12.5", "x 3 \\le 1.2...5"],
  ["\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}", "a = b c = d"],
  ["x^{a}_{a}", "x a a"],
])
  is(origins(source, true).map((made) => made.map(([a, b]) => source.slice(a, b)).join(".")).join(" "), right, source);

// A formula's words may stand on the lines of its signs, and in a quotation.
for (const text of ["$$\nab\ncd\n$$", "$$ab\ncd$$", "$$ab$$", "> $$\n> ab\n> cd\n> $$", "a\n\n$$ ab\n  cd $$", "```math\nab\ncd\n```"]) {
  const [b] = read(text).blocks;
  is([...b.source].map((_, i) => text[placeOf(b, i)]).join(""), b.source, JSON.stringify(text));
  is([...b.source].every((_, i) => offsetOf(b, placeOf(b, i)) === i), true, JSON.stringify(text) + " and back");
}
// Half of a formula is drawn at each step of writing it, also in the middle of
// one that is there already.
const drawn = (s) => {
  try {
    return !!temml.renderToString(s, { throwOnError: true });
  } catch {
    return false;
  }
};
for (const [before, written, after] of [
  ["", "x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}", ""],
  ["", "\\left( \\frac{a}{b} \\right)^{2}", ""],
  ["", "\\sum_{i=1}^n \\sqrt[3]{x_i} \\text{ if } \\alpha", ""],
  ["", "\\begin{aligned} a &= \\frac{b}{c} \\\\ d &= e \\end{aligned}", ""],
  ["\\begin{aligned} a &= ", "\\frac{b}{c^{2}}", " \\\\ d &= e \\end{aligned}"],
])
  for (let i = 1; i <= written.length; i++) {
    const at = before.length + i,
      source = before + written.slice(0, i) + after;
    // A name of an environment, or a bracket, is drawn when it is complete.
    if (/\\(?:begin|end)\{?[a-z]*$|\\(?:left|right) ?$|\[[^\]]*$/.test(source.slice(0, at))) continue;
    is(drawn(source) || mended(source, at).some(drawn), true, `${source.slice(0, at)}|${source.slice(at)}`);
  }
// What follows stays outside of what is open.
for (const [before, after, right] of [["\\frac{q", " + r", "\\frac{q}{} + r"], ["x_{i", "^2", "x_{i}^2"], ["\\sqrt{\\frac{a", " = b", "\\sqrt{\\frac{a}{}} = b"]]) {
  const draw = (s) => temml.renderToString(s, { throwOnError: true });
  is(draw(mended(before + after, before.length).find(drawn)).replaceAll("<mrow></mrow>", ""), draw(right).replaceAll("<mrow></mrow>", ""), `${before}|${after}`);
}
console.log(`${count} formulas, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
