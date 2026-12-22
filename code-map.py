"""Local syntax graph for the writing tools. No document or model processing."""
from pathlib import Path
import sys
from graphify.extract import extract

root = Path(__file__).resolve().parent
files = [root / f for f in ("server.mjs", "find.mjs", "writer.test.mjs", "sync-chapters.py")]
graph = extract(files, cache_root=root / ".author" / "syntax-cache", root=root, parallel=False)
nodes = {n["id"]: n for n in graph["nodes"]}
term = " ".join(sys.argv[1:]).casefold()
print(len(nodes), "nodes,", len(graph["edges"]), "links")
for edge in graph["edges"]:
    a, b = (nodes.get(edge[k], {}).get("label", "") for k in ("source", "target"))
    if term and term in (a+" "+b).casefold():
        print(a, edge.get("relation","->"), b)
