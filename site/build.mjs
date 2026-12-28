// Makes the web pages: the documents of this repository, and the playground.
//
//   node site/build.mjs [folder]        into _site/ when no folder is given
//
// It stops when a link to a place in these documents goes nowhere.

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { markdown, GFM } from "../playground/vendor/codemirror.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)),
  out = process.argv[2] ?? join(root, "_site"),
  REPOSITORY = "https://github.com/handymd/seamless-md";
// Each document, and the page it becomes.
const PAGES = { "README.md": "index.html", "SPEC.md": "SPEC.html", "evaluate/README.md": "evaluate/index.html", "tests/README.md": "tests/index.html", "playground/vendor/README.md": "playground/vendor/index.html" };

const parser = markdown.configure(GFM);
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&nbsp;": "\u00a0", "&copy;": "©" };

const wrong = [],
  links = [], // [document, target document, #place]
  places = {}; // the headings of each document

for (const file of Object.keys(PAGES)) {
  const { title, body } = page(file);
  write(PAGES[file], shell(PAGES[file], title, body));
}
for (const [from, to, place] of links) if (!places[to].has(place)) wrong.push(`${from}: ${to}#${place}`);
if (wrong.length) {
  console.error("These links go nowhere:\n" + wrong.join("\n"));
  process.exit(1);
}
const copy = (name) => cpSync(join(root, name), join(out, name), { recursive: true });
for (const f of readdirSync(join(root, "playground"))) if (f !== "serve.mjs" && !f.startsWith(".")) copy(`playground/${f}`);
rmSync(join(out, "playground/vendor/src"), { recursive: true });
rmSync(join(out, "playground/vendor/README.md"));
// The playground reads the examples from the specification.
for (const f of ["tests/parse.mjs", "SPEC.md", "site/site.css"]) copy(f);
const playground = join(out, "playground/index.html");
writeFileSync(playground, readFileSync(playground, "utf8").replace('href="../SPEC.md" target="_blank"', 'href="../SPEC.html"').replace("<strong>Seamless Markdown</strong>", '<strong><a href="../">Seamless Markdown</a></strong>'));
writeFileSync(join(out, ".nojekyll"), "");
console.log(`${Object.keys(PAGES).length} pages and the playground, in ${out}`);

function write(name, text) {
  mkdirSync(dirname(join(out, name)), { recursive: true });
  writeFileSync(join(out, name), text);
}
function shell(at, title, body) {
  const up = "../".repeat(at.split("/").length - 1) || "./";
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escape(title)}</title>
<link rel="stylesheet" href="${up}site/site.css" />
<header>
  <a class="name" href="${up}">Seamless Markdown</a>
  <a href="${up}SPEC.html">Specification</a>
  <a href="${up}playground/">Playground</a>
  <a href="${up}evaluate/">Evaluate</a>
  <a href="${REPOSITORY}">GitHub</a>
</header>
<main>
${body}</main>
</html>
`;
}

function page(file) {
  const text = readFileSync(join(root, file), "utf8"),
    here = (places[file] = new Set());
  let title = "";
  const at = (n) => text.slice(n.from, n.to);
  const kids = (n) => {
    const all = [];
    for (let c = n.firstChild; c; c = c.nextSibling) all.push(c);
    return all;
  };
  // inline gives what is between two places of a node, without its marks.
  const inline = (n, from = n.from, to = n.to) => {
    let html = "",
      pos = from;
    for (const c of kids(n)) {
      if (c.to <= from || c.from >= to) continue;
      html += escape(text.slice(pos, c.from)) + one(c);
      pos = c.to;
    }
    return html + escape(text.slice(pos, to));
  };
  const plain = (html) => html.replace(/<[^>]*>/g, "").replace(/&\w+;/g, (e) => ENTITIES[e] ?? e);
  const trim = (n) => {
    const s = at(n);
    return inline(n, n.from + s.length - s.trimStart().length, n.to - (s.length - s.trimEnd().length));
  };
  const between = (n) => {
    const marks = kids(n).filter((c) => c.name.endsWith("Mark"));
    return inline(n, marks[0].to, marks[1].from);
  };
  const address = (url) => {
    if (/^(https?:|mailto:)/.test(url)) return url;
    const [path, place] = url.split("#"),
      to = path ? posix.normalize(posix.join(posix.dirname(file), path)) : file;
    if (/^\.\./.test(to)) return `${REPOSITORY}/${to.replace(/^(\.\.\/)+/, "")}`; // ../../issues
    if (PAGES[to]) {
      if (place) links.push([file, to, place]);
      const target = posix.relative(posix.dirname(PAGES[file]), PAGES[to]).replace(/(^|\/)index\.html$/, "$1");
      return (path ? target || "./" : "") + (place ? `#${place}` : "");
    }
    if (/\.png$/.test(to) || to === "playground/") return posix.relative(posix.dirname(PAGES[file]), to) + (to.endsWith("/") ? "/" : "");
    return `${REPOSITORY}/blob/main/${to}`;
  };
  function one(n) {
    switch (n.name) {
      case "StrongEmphasis":
        return `<strong>${between(n)}</strong>`;
      case "Emphasis":
        return `<em>${between(n)}</em>`;
      case "Strikethrough":
        return `<del>${between(n)}</del>`;
      case "InlineCode": {
        const [a, b] = kids(n),
          code = text.slice(a.to, b.from).replaceAll("\n", " ");
        return `<code>${escape((/^ .*\S.* $/.test(code) ? code.slice(1, -1) : code).replaceAll("\\|", inTable ? "|" : "\\|"))}</code>`;
      }
      case "Link":
      case "Image": {
        const url = n.getChild("URL");
        if (!url) return escape(at(n));
        const to = escape(address(at(url)));
        return n.name === "Image" ? `<img src="${to}" alt="${escape(plain(between(n)))}" />` : `<a href="${to}">${between(n)}</a>`;
      }
      case "URL":
      case "Autolink": {
        const url = at(n).replace(/^<|>$/g, "");
        return `<a href="${escape(url)}">${escape(url)}</a>`;
      }
      case "Escape":
        return escape(at(n).slice(1));
      case "Entity":
        return at(n);
      case "HardBreak":
        return "<br />";
      case "HTMLTag":
        return /^<\/?(br|kbd|sub|sup)\s*\/?>$/.test(at(n)) ? at(n) : escape(at(n));
      case "QuoteMark":
      case "TaskMarker":
        return "";
      default:
        throw new Error(`${file}: ${n.name} isn't something these pages can show: ${at(n).slice(0, 60)}`);
    }
  }
  let inTable = false;
  function block(n, tight) {
    const heading = /^ATXHeading(\d)$/.exec(n.name);
    if (heading) {
      const mark = n.getChild("HeaderMark"),
        html = inline(n, mark.to + 1),
        words = plain(html),
        slug = words.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
      title ||= words;
      let id = slug;
      for (let i = 1; here.has(id); i++) id = `${slug}-${i}`; // as GitHub names them
      here.add(id);
      return `<h${heading[1]} id="${id}"><a href="#${id}">${html}</a></h${heading[1]}>\n`;
    }
    switch (n.name) {
      case "Paragraph":
        return tight ? inline(n) : `<p>${inline(n)}</p>\n`;
      case "BulletList":
      case "OrderedList": {
        const items = n.getChildren("ListItem"),
          loose = items.some((i) => kids(i).filter((c) => c.name === "Paragraph").length > 1) || /\n\s*\n/.test(items.slice(0, -1).map((i) => text.slice(i.from, i.nextSibling.from)).join("")),
          start = n.name === "OrderedList" ? parseInt(at(items[0].getChild("ListMark"))) : 1,
          tag = n.name === "OrderedList" ? "ol" : "ul";
        return `<${tag}${start === 1 ? "" : ` start="${start}"`}>\n${items.map((i) => `<li>${kids(i).filter((c) => c.name !== "ListMark").map((c) => block(c, !loose)).join("")}</li>\n`).join("")}</${tag}>\n`;
      }
      case "Blockquote":
        return `<blockquote>\n${kids(n).filter((c) => c.name !== "QuoteMark").map((c) => block(c)).join("")}</blockquote>\n`;
      case "FencedCode": {
        const kind = n.getChild("CodeInfo"),
          code = n.getChildren("CodeText").map(at).join("");
        const lines = escape(code).split("\n").map((l) => (kind && at(kind) === "diff" && /^[-+]/.test(l) ? `<span class="${l[0] === "-" ? "out" : "in"}">${l}</span>` : l));
        return `<pre${kind && at(kind) === "text" ? ' class="prose"' : ""}><code>${lines.join("\n")}</code></pre>\n`;
      }
      case "Table": {
        inTable = true;
        const row = (r, tag) => {
          // An empty cell has no node of its own.
          const cells = [];
          let last = null;
          for (const c of kids(r)) {
            if (c.name === "TableDelimiter") {
              if (last) cells.push(last === "|" ? "" : last.html);
              last = "|";
            } else last = { html: trim(c) };
          }
          if (last && last !== "|") cells.push(last.html);
          return `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>\n`;
        };
        const html = `<div class="wide"><table>\n<thead>${row(n.getChild("TableHeader"), "th")}</thead>\n<tbody>${n.getChildren("TableRow").map((r) => row(r, "td")).join("")}</tbody>\n</table></div>\n`;
        inTable = false;
        return html;
      }
      case "HorizontalRule":
        return "<hr />\n";
      default:
        throw new Error(`${file}: ${n.name} isn't something these pages can show`);
    }
  }
  const body = kids(parser.parse(text).topNode).map((n) => block(n)).join("");
  return { title, body };
}
