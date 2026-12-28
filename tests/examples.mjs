// Reads the examples out of the specification, as tests for an editor:
//
//   node tests/examples.mjs > examples.json

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "./parse.mjs";

export const examples = parse(readFileSync(new URL("../SPEC.md", import.meta.url), "utf8"));

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(examples, null, 2));
