// Checks what each action on a board writes (SPEC.md, section 9.1): the lines it
// is about change, and every other line stays, character for character.
//
//   node tests/board.mjs

import * as board from "../playground/board-text.mjs";

const drawn = `# a plan  \r
diamond weather "Saturday's weather?"
weather -> hike "dry" // a remark
rect  hike   "Hike"   fill=blue-soft zork
weather -> museum -> dinner
  something this version can't read
group g: hike museum`;
const placed = `rect a 0,0 100x40 "A"
  // hi  \t
rect b 0,100 100x40 "B" zork
a->b
`;
const box = { x: 200, y: 100, w: 100, h: 40 };

let failed = 0;
// changes compares the lines: which of the old ones went, and which are new.
function check(name, before, after, went, came) {
  const [a, b] = [before.split("\n"), after.split("\n")];
  const gone = a.filter((l) => !b.includes(l)),
    fresh = b.filter((l) => !a.includes(l));
  const ok = gone.length === went.length && gone.every((l, i) => l === a[went[i] - 1]) && JSON.stringify(fresh) === JSON.stringify(came);
  if (ok) return;
  failed++;
  console.error(`${name}: went ${JSON.stringify(gone)}, came ${JSON.stringify(fresh)}`);
}
const same = (name, before, after) => {
  if (before === after) return;
  failed++;
  console.error(`${name} changed the text`);
};

same("moving nothing", placed, board.arrange(placed, new Map()));
same("the same place", placed, board.arrange(placed, new Map([["b", { x: 0, y: 100, w: 100, h: 40 }]])));
check("moving one", placed, board.arrange(placed, new Map([["b", box]])), [3], ['rect b 200,100 100x40 "B" zork']);
check("words", placed, board.setWords(placed, { node: "a" }, 'x "y"\nz'), [1], ['rect a 0,0 100x40 "x \\"y\\"\\nz"']);
check("words of a line", placed, board.setWords(placed, { edge: 0 }, "why"), [4], ['a -> b "why"']);
check("a color", placed, board.setColor(placed, { nodes: ["b"] }, "green"), [3], ['rect b 0,100 100x40 "B" fill=green-soft zork']);
check("a line between", placed, board.connect(placed, "b", "a"), [], ["b -> a"]);
check("a new shape", placed, board.add(placed, "rect", box, "New").source, [5], ['rect box 200,100 100x40 "New"']);
check("deleting", placed, board.remove(placed, { nodes: ["b"] }), [3, 4], []);

// The first time, the places the layout gave are written, on the shapes' lines
// and nowhere else.
const first = board.arrange(drawn, new Map([["hike", box]])).split("\n");
const kept = drawn.split("\n");
for (const n of [0, 2, 4, 5, 6])
  if (!first.includes(kept[n])) {
    failed++;
    console.error(`the first move changed ${JSON.stringify(kept[n])}`);
  }
if (!first.some((l) => /^rect hike 200,100 100x40 "Hike" fill=blue-soft zork$/.test(l))) {
  failed++;
  console.error("the first move didn't move: " + first.join("\n"));
}
console.log(failed ? `${failed} failed` : "boards: all as they should be");
process.exitCode = failed ? 1 : 0;
