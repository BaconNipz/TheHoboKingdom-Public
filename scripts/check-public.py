"""Reject private-content routes and artifacts in a public build."""
from pathlib import Path
import sys, re
root=Path(sys.argv[1])
assert root.is_dir()
for p in root.rglob("*"):
    if not p.is_file(): continue
    rel=p.relative_to(root).as_posix()
    if rel in ("dominions/index.html","dominions.html"): continue
    if re.search(r"(^|/)(dominions|dom6)",rel,re.I):
        raise SystemExit(f"Private route or artifact: {rel}")
    if p.suffix in {".html",".json",".xml",".js",".yml",".txt"}:
        data=p.read_text(errors="ignore")
        if re.search(r"/dominions/(?:library|tools|nations|guides)/|/downloads/dominions-|site\.data\.dominions_",data,re.I):
            raise SystemExit(f"Private route reference: {rel}")
print("Public privacy boundary passed.")
