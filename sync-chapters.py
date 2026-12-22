"""Validate Bengali chapters against the contents and generate a separate local author reader."""
import json
import sys
import re
from secrets import token_bytes
from base64 import b64encode
from hashlib import pbkdf2_hmac
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from pathlib import Path

root = Path(__file__).resolve().parent
toc = (root / "table-of-contents.md").read_text(encoding="utf-8-sig")
index = root / "index.html"
html = index.read_text(encoding="utf-8-sig")
catalog = json.loads(re.search(r"^const catalogData=(.+)$", html, re.M)[1])
titles = {n: title for _, chapters in catalog for n, title in chapters}
chapters = {}
def section_titles(number, section):
    rows = [s.strip() for s in section.splitlines() if s.strip() and not s.startswith(("#","---","|---"))]
    numbered = [x for x in rows if re.match(r"^\d+\.\d+ ", x)]
    if numbered:
        return numbered
    if rows[0].startswith("|"):
        topics = [x.split("|")[1].strip() for x in rows[1:]]
    elif rows[0].startswith("- "):
        topics = [x.removeprefix("- ") for x in rows]
    else:
        text = re.sub(r" ও ([^,]+)$", r", \1", " ".join(rows).removesuffix("।"))
        topics = [x.strip() for x in text.split(",") if x.strip()]
    digits = str.maketrans("0123456789","০১২৩৪৫৬৭৮৯")
    return [f"{number}.{i}".translate(digits)+" "+topic for i,topic in enumerate(topics,1)]
for path in sorted(root.glob("chapter-*.md")):
    body = path.read_text(encoding="utf-8-sig").strip()
    if not body:
        continue
    number = int(path.stem.split("-")[1])
    section = toc.split(f'<a id="chapter-{number}"></a>', 1)[1].split('[↑', 1)[0]
    expected = [titles[number]] + section_titles(number, section)
    actual = re.findall(r"^#{1,2} (.+)$", body, re.M)
    if expected != actual or number in chapters:
        raise ValueError(f"Check chapter and headings in {path.name}: {actual} vs {expected}")
    chapters[number] = body
    print(path.name, len(actual) - 1, "sections,", len(re.sub(r"^#+ .+$", "", body, flags=re.M).split()), "body words")

outline = {}
for number, title in titles.items():
    section = toc.split(f'<a id="chapter-{number}"></a>', 1)[1].split('[↑', 1)[0]
    lines = [s.strip() for s in section.splitlines() if s.strip() and not s.startswith(("#", "---", "|---"))]
    outline[number] = {"written": number in chapters, "lines": lines}

def encode(data):
    return json.dumps(data, ensure_ascii=False, indent=2).replace("<", r"\u003c")

start = html.index("const manuscripts=")
end = html.index("const books=", start)
settings = root / ".author" / "volumes.json"
passwords = json.loads(settings.read_text(encoding="utf-8-sig"))
if (set(passwords) != {str(i) for i in range(1, len(catalog)+1)}
        or not all(isinstance(p, str) and p.strip() for p in passwords.values())
        or len(set(passwords.values())) != len(catalog)):
    raise SystemExit("Provide one distinct password per volume. Nothing written.")

def seal(number, text):
    salt, nonce = token_bytes(16), token_bytes(12)
    key = pbkdf2_hmac("sha256", passwords[str(number)].encode(), salt, 600000, 32)
    aad = f"ananda-kanan:{number}".encode()
    ciphertext = AESGCM(key).encrypt(nonce, text.encode(), aad)
    return b64encode(salt + nonce + ciphertext).decode("ascii")

sealed = {}
for volume, (_, parts) in enumerate(catalog, 1):
    available = {n: chapters[n] for n, _ in parts if n in chapters}
    if available:
        sealed[volume] = seal(volume, json.dumps(available, ensure_ascii=False))
public = (html[:start] + "const manuscripts={}\nconst outline=" + encode(outline)
          + "\nconst sealed=" + encode(sealed) + "\n" + html[end:])
if any(p in public for p in passwords.values()) or any(json.dumps(text, ensure_ascii=False) in public for text in chapters.values()):
    raise SystemExit("Check password or manuscript exposure. Nothing written.")
target = index.with_suffix(".html.tmp")
target.write_text(public, encoding="utf-8")
target.replace(index)
if "--author" in sys.argv:
    author = public[:start] + "const manuscripts=" + encode(chapters) + "\nconst outline=" + encode(outline) + "\nconst sealed={}\n" + public[public.index("const books=", start):]
    tmp = root / ".author" / "reader.tmp"
    tmp.write_text(author.replace("<title>", "<title>Author · ", 1), encoding="utf-8")
    tmp.replace(root / "author-reader.html")
print("Author chapters:", len(chapters), "Outlines:", len(outline), "Without subtopics:", [k for k,v in outline.items() if not v['lines']])
