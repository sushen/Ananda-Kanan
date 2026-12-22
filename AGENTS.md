# Ananda Kanan

Use the compact Ponytail approach (https://github.com/DietrichGebert/ponytail). Trace callers, reuse existing helpers, make the smallest complete change and test it. Keep manuscript quality independent of coding brevity.

- Use `node find.mjs next`, `node find.mjs 88` or `node find.mjs 49 2` for the live outline or one section. These read current files on demand. Never load the whole book for a focused change.
- Locate code with `node find.mjs reader`, `payment`, `writer`, `workspace`, `build` or `optional` in place of reader. Inspect only those lines. Skip embedded data and duplicate author HTML.
- Optional local Graphify syntax search from PowerShell uses `.author\graphify-env\Scripts\python code-map.py next` (graphifyy 0.9.132). Only selected source files are indexed. Do not send the graph, manuscript or credentials to external indexing services.
- Keep .env and .author private. Use `npm test` for isolated mocks. Never start paid writing or interrupt an active writer as part of a test. See AUTHOR-SERVER.md for operations and CONTRIBUTING.md for manual rebuilds.
