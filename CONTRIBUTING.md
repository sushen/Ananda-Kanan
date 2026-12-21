# Contributing to আনন্দকানন

Fork the repository, create a branch and edit the UTF-8 chapter Markdown directly. Use chapter-01.md as the pattern. Keep the chapter title after one # and the numbered section headings after two ## exactly as in table-of-contents.md. Separate paragraphs with blank lines. Preview the Markdown on GitHub. Submit a pull request to main describing the changes and any factual sources. No credentials or generated HTML changes are needed for editorial contributions.

## Maintainer rebuild after merge

Merging Markdown alone leaves both HTML readers unchanged. When writing is idle, update your local working copy without discarding local drafts. With Python and cryptography installed and the existing private .author/volumes.json in place, run `python -X utf8 sync-chapters.py --author`. Check both HTML readers, then commit and push the rebuilt index.html and author-reader.html together. Do not run this alongside the continuous writer.

For disposable local builds only, the private JSON has one string per volume number, for example `{"1":"<unique local value>", "2":"<different local value>"}` extended through 20. Never replace production settings with test values. Fresh encryption uses new random salts and nonces on each rebuild.

The optional writing server uses .env with `VNAI_KEY=<private value>`. Keep .env and .author out of Git. Never put secrets into a PR or run unreviewed code with private settings. The Markdown and author reader are intentionally readable by anyone with repository access.
