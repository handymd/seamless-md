# Code from elsewhere

Nothing here is changed by hand. The playground runs from these files, so it needs no installation.

| File | What it is | License |
|---|---|---|
| `codemirror.mjs` | [CodeMirror](https://codemirror.net), the text editor underneath and its search panel, and [Lezer](https://lezer.codemirror.net), which reads the Markdown | [MIT](LICENSES.txt) |
| `pele.mjs` | [Pele](https://github.com/obsidianmd/pele), which draws Mermaid diagrams | [MIT](LICENSES.txt) |
| `temml.mjs`, `temml.css`, `Temml.woff2` | [Temml](https://temml.org), which draws formulas | [MIT](LICENSES.txt) |
| `board/` | the reader and the drawing of [Board](https://github.com/handymd/board), copied from its `src/` at commit `d89c8bc` | [Apache 2.0](../../LICENSE) |

`src/` says which versions all but the last are made of, and makes them again:

```sh
cd playground/vendor/src
npm install
npm run build
```

`temml.css` and `Temml.woff2` are `Temml-Local.css` and `Temml.woff2` from that package's `dist/`.
