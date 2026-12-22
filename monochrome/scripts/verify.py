import hashlib
import http.server
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tempfile
import threading
import xml.etree.ElementTree as ET

root = Path.cwd()
target = Path(os.getenv("CARGO_TARGET_DIR", "target")).resolve()
sp.run(["cargo", "build", "--release", "--locked"], check=True)
binary = target / "release/monochrome"

def build(*args):
    sp.run([binary, "russet:build", *args], check=True)

def digest():
    h = hashlib.sha256()
    for path in sorted(Path("_site").rglob("*")):
        if path.is_file():
            h.update(str(path).encode())
            h.update(path.read_bytes())
    return h.digest()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    for folder in ["public","resources","content/issue","source","bootstrap/ssr"]:
        shutil.copytree(root/folder, folder)
    shutil.copy(root/".env.example", ".env")
    generate = [sys.executable, root/"scripts/archive.py"]
    sp.run(generate, check=True)
    build()
    before = digest()
    assert len(json.loads(Path("_site/search.json").read_text())) == 10003
    illustrated = {p.stem for p in Path("public/plates").glob("*.jpg")}
    sidecars = Path("_site/_russet/inertia/archive")
    assert {p.parent.name for p in sidecars.glob("*/index.json")} == illustrated
    assert "<item>" in Path("_site/archive.xml").read_text()
    report = json.loads(sp.check_output([binary,"russet:check","--seo","--json"]))
    assert not report["seo_warnings"] and not report["broken_links"]
    assert not any(b"Unpublished proof" in p.read_bytes() for p in Path("_site").rglob("*") if p.is_file())
    sp.run([binary, "russet:make", "issue", "First study"], check=True)
    build("--drafts")
    assert Path("_site-drafts/issue/first-study/index.html").exists()
    assert Path("_site-drafts/issue/next/index.html").exists()
    broken = Path("content/issue/broken.md")
    broken.write_text("---\ntitle: Broken\nkind: Test\nby: Desk\nplates: []\n---\n[bad](/unknown/)")
    failure = sp.run([binary,"russet:build"],capture_output=True)
    assert failure.returncode and b"/unknown/" in failure.stdout+failure.stderr and digest() == before
    broken.unlink()
    if "--stress" in sys.argv:
        sp.run(generate+["--stress"], check=True)
        build()
        assert Path("_site/archive/stress-49999/index.html").exists()
        parts = ET.parse("_site/sitemap.xml").findall(".//{*}loc")
        assert len(parts) == 2
        urls = set()
        for part in parts:
            items = ET.parse(Path("_site") / part.text.split("/")[-1]).findall(".//{*}loc")
            assert 0 < len(items) <= 50000
            for item in items:
                assert item.text not in urls
                urls.add(item.text)
        assert len(urls) == 51047
        sp.run(generate, check=True)
    # Explicitly naming the default view must produce the same HTML and no sidecar.
    record = next(p for p in Path("content/archive").glob("[0-9]*.md") if p.stem not in illustrated)
    record.write_text(record.read_text().replace("---\n", "---\ntemplate: record\n", 1))
    build()
    assert before == digest()
    with http.server.ThreadingHTTPServer(("127.0.0.1",0), Quiet) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        Path("photo").symlink_to("_site")
        for prefix in ["","/photo"]:
            if prefix:
                os.environ["APP_URL"]="https://example.org/photo"
                build()
            server.RequestHandlerClass = lambda *a: Quiet(*a,directory="." if prefix else "_site")
            sp.run(["node",root/"scripts/browser.mjs",f"http://127.0.0.1:{server.server_port}{prefix}/"],check=True)
        server.shutdown()
