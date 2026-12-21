"""Validate Bengali chapters against the contents and embed them for offline reading."""
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent
toc = (root / "table-of-contents.md").read_text(encoding="utf-8-sig")
index = root / "index.html"
html = index.read_text(encoding="utf-8-sig")
catalog = json.loads(re.search(r"^const catalogData=(.+)$", html, re.M)[1])
titles = {n: title for _, chapters in catalog for n, title in chapters}
chapters = {}
for path in sorted(root.glob("chapter-*.md")):
    body = path.read_text(encoding="utf-8-sig").strip()
    if not body:
        continue
    number = int(path.stem.split("-")[1])
    section = toc.split(f'<a id="chapter-{number}"></a>', 1)[1].split("[↑", 1)[0]
    expected = [titles[number]] + re.findall(r"^(\d+\.\d+ [^\n]+?) *$", section, re.M)
    actual = re.findall(r"^#{1,2} (.+)$", body, re.M)
    if expected != actual or number in chapters:
        raise ValueError(f"Check chapter and headings in {path.name}: {actual} vs {expected}")
    chapters[number] = body
    print(path.name, len(actual) - 1, "sections,", len(re.sub(r"^#+ .+$", "", body, flags=re.M).split()), "body words")

data = json.dumps(chapters, ensure_ascii=False, indent=2).replace("<", r"\u003c")
start = html.index("const manuscripts=") + len("const manuscripts=")
end = html.index("\nconst books=", start)
index.write_text(html[:start] + data + html[end:], encoding="utf-8")
