// Serves the playground on this computer:
//
//   node playground/serve.mjs        http://127.0.0.1:4174/

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".md": "text/plain; charset=utf-8", ".woff2": "font/woff2" };
const port = Number(process.env.PORT ?? 4174);

createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/") return res.writeHead(302, { Location: "/playground/" }).end();
  const file = path === "/playground/" ? "/playground/index.html" : path;
  // Only what the page is made of.
  if (/^\/(?:playground\/(?:[\w-]+\/)*[\w-]+\.(?:html|mjs|css|md|woff2)|tests\/parse\.mjs|SPEC\.md)$/.test(file)) {
    try {
      const bytes = await readFile(new URL(".." + file, import.meta.url));
      return res.writeHead(200, { "Content-Type": TYPES[extname(file)], "Cache-Control": "no-cache" }).end(bytes);
    } catch {}
  }
  res.writeHead(404).end();
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}/`));
