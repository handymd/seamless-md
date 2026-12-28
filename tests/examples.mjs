// Reads the examples out of the specification, as tests for an editor:
//
//   node tests/examples.mjs > examples.json

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "./parse.mjs";

export const examples = parse(readFileSync(new URL("../SPEC.md", import.meta.url), "utf8"));

// The cases of the evaluation that are written in the same way.
export const cases = parse(readFileSync(new URL("../evaluate/README.md", import.meta.url), "utf8"), "evaluate/README.md");

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(examples.map(({ at, ...e }) => e), null, 2));
