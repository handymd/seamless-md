// Checks what the documents say about themselves:
//
//   node tests/documents.mjs
//
// that the specification has a class for every section of CommonMark and of
// GitHub's Markdown, and that the cases of the evaluation are numbered in order
// and are as many as it says.

import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
let failed = 0;
const expect = (ok, what) => {
  if (ok) return;
  failed++;
  console.error(what);
};

// The sections of the two specifications that are about something one can write.
const COMMONMARK = [
  "Tabs", "Backslash escapes", "Entity and numeric character references", "Thematic breaks", "ATX headings", "Setext headings", "Indented code blocks",
  "Fenced code blocks", "HTML blocks", "Link reference definitions", "Paragraphs", "Blank lines", "Block quotes", "List items", "Lists", "Code spans",
  "Emphasis and strong emphasis", "Links", "Images", "Autolinks", "Raw HTML", "Hard line breaks", "Soft line breaks", "Textual content",
];
const GITHUB = ["Tables", "Task list items", "Strikethrough", "Autolinks", "Disallowed Raw HTML"];
const CLASSES = /^(words|inline marks|line marks|source blocks|objects)\b/;

const spec = read("SPEC.md"),
  rows = spec.slice(spec.indexOf("\n## Appendix A")).split("\n").filter((l) => l.startsWith("| ")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const [commonmark, github] = ["**CommonMark**", "**GitHub's extensions**", "**What many notes add**"].map((t) => rows.findIndex((r) => r[0] === t)).map((at, i, all) => rows.slice(at + 1, all[i + 1]));
for (const name of COMMONMARK) expect(commonmark.some((r) => r[0] === name), `Appendix A of SPEC.md has no ${name}, a section of CommonMark`);
for (const name of GITHUB) expect(github.some((r) => r[0] === name), `Appendix A of SPEC.md has no ${name}, a section of GitHub's Markdown`);
for (const [name, kind] of rows.slice(2)) expect(name.startsWith("**") || CLASSES.test(kind), `Appendix A of SPEC.md gives ${name} no class: ${kind}`);

const evaluation = read("evaluate/README.md"),
  cases = [...evaluation.matchAll(/^\*\*([A-Z])(\d+)\. /gm)].map((m) => [m[1], +m[2]]);
cases.forEach(([group, n], i) => {
  const [before, last] = cases[i - 1] ?? ["", 0];
  expect(group === before ? n === last + 1 : n === 1 && group > before, `evaluate/README.md: ${group}${n} comes after ${before}${last}`);
});
expect(evaluation.includes(`There are ${cases.length}, in`), `evaluate/README.md has ${cases.length} cases, and says another number`);
console.log(`${rows.length} rows of the index and ${cases.length} cases, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
