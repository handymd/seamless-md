// Finds the examples in the specification's text, or in the evaluation's. It needs nothing but the text,
// so that the playground reads them in a browser too.

const KEYS = /^(?:(?:Mod|Shift)\+)*(?:Enter|Backspace|Delete|Tab|Escape|Left|Right|Up|Down|[A-Z])$/;

export function parse(text, file = "SPEC.md") {
  const examples = [];
  let kind = null,
    section = "";
  text.split("\n").forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (kind && line === "```") {
      kind = null;
    } else if (kind === "show" || kind === "keys") {
      examples.push({ section, line: i + 1, at, ...example(kind, line, at) });
    } else if (!kind && line.startsWith("```")) {
      kind = line.slice(3) || "text";
    } else if (!kind) {
      section = /^#{2,3} (?:Appendix )?([A-Z]?[\d.]*\d|[A-Z](?=\. ))/.exec(line)?.[1] ?? section;
    }
  });
  return examples;
}

function example(kind, line, at) {
  const m = (kind === "show" ? /^(.+?) => (.+)$/ : /^(.+?) \[((?:"[^"]*"|[A-Z][\w+]*)(?: (?:"[^"]*"|[A-Z][\w+]*))*)\] => (.+)$/).exec(line);
  if (!m) throw new Error(`${at}: not an example: ${line}`);
  oneCursor(m[1], at);
  if (kind === "show") return { kind, before: m[1], shows: m[2] };
  oneCursor(m[3], at);
  const keys = m[2].match(/"[^"]*"|\S+/g).map((k) => (k.startsWith('"') ? { type: k.slice(1, -1) } : { press: k }));
  for (const k of keys) if (k.press && !KEYS.test(k.press)) throw new Error(`${at}: no such key: ${k.press}`);
  return { kind, before: m[1], keys, after: m[3] };
}

// oneCursor checks that a text has one cursor, and at most one start of a
// selection.
function oneCursor(text, at) {
  if (text.split("|").length !== 2 || text.split("«").length > 2) throw new Error(`${at}: needs one cursor: ${text}`);
}
