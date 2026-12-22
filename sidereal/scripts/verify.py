"""Run the published application in a disposable project with real output trees."""
import argparse
import csv
import hashlib
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = Path(os.environ.get("CARGO_TARGET_DIR", root / "target")).resolve()
binary = target / "release/sidereal"
origin = "https://sidereal.example"


def run(command, *args, prefix="", workers=8, error=None):
    env = dict(os.environ, APP_URL=origin + prefix, APP_NAME="Sidereal",
               APP_ENV="production", RENDER_CONCURRENCY=str(workers))
    result = subprocess.run([binary, "russet:" + command, *args], env=env,
                            capture_output=True, text=True, timeout=180)
    output = result.stdout + result.stderr
    if error:
        assert result.returncode and error in output, output[-1500:]
    else:
        assert not result.returncode, output[-1500:]
        if command != "list":
            print(output.strip(), flush=True)
    return result.stdout


def digest(folder):
    return {path: hashlib.sha256(path.read_bytes()).digest()
            for path in folder.rglob("*") if path.is_file()}


def inspect(folder, prefix="", drafts=False):
    def read(file):
        return (folder / file).read_text()

    pages = json.loads(read(".russet-manifest.json"))["pages"]
    assert all((folder / p["output_path"]).is_file() for p in pages)
    crawled = {p["canonical_path"] for p in pages if p["source"] == "crawled"}
    catalog = json.loads(read("catalog.json"))
    assert catalog == json.loads((root / "catalog.json").read_text())
    assert len(catalog["groups"]) == 88 and len(catalog["stars"]) == 2848
    assert len(list((folder / "_russet/inertia").rglob("*.json"))) == 2936
    assert crawled == ({f"/sky/{m}/south/" for m in range(1, 13)} |
                       {f"/download/{c}.csv" for c in catalog["groups"]})
    for code in catalog["groups"]:
        rows = csv.DictReader(read(f"download/{code}.csv").splitlines())
        assert [int(r["hip"]) for r in rows] == [
            s["hip"] for s in catalog["stars"] if s["con"] == code]
    for s in catalog["stars"]:
        html = read(f"stars/{s['hip']}/index.html")
        assert f"<h1>{s['name']}</h1>" in html
        assert f'href="{prefix}/atlas/{s["con"]}/"' in html
    inventory = json.loads(read("inventory.json"))
    assert inventory["targets"] == len(pages) and inventory["stars"] == 2848
    assert inventory["articles"] == 13 + drafts
    assert ('noindex' in read('404.html'))
    assert (folder / "journal/draft/index.html").exists() == drafts
    if drafts:
        assert "noindex" in read("journal/draft/index.html")
    for file in ("atom.xml", "rss.xml", "sitemap.xml", "search.json"):
        assert "/journal/draft/" not in read(file), file
    assert len(ET.parse(folder / "atom.xml").findall("{*}entry")) == 6
    assert len(ET.parse(folder / "rss.xml").findall("channel/item")) == 9
    locations = {n.text for n in ET.parse(folder / "sitemap.xml").iterfind(".//{*}loc")}
    assert locations == {origin + prefix + p["canonical_path"] for p in pages
                         if p["canonical_path"].endswith("/") and not p.get("redirect")
                         and not p.get("noindex")}
    search = json.loads(read("search.json"))
    assert len(search) == 2949 and all(s["url"].startswith(prefix + "/") for s in search)
    assert len({s["url"] for s in search}) == len(search)
    assert {s["url"] for s in search} == {prefix + p["canonical_path"] for p in pages
        if (p["source"] == "programmatic" or p["source"].startswith("markdown:")) and not p.get("noindex")}
    assert not (folder / "tags/unpublished").exists()
    assert "Page 2" in read("journal/page/2/index.html")
    assert "Page 2" in read("tags/observing/page/2/index.html")
    assert origin + prefix + "/sitemap.xml" in read("robots.txt")
    assert prefix + "/site.css?v=" in read("index.html")
    assert f'data-base-path="{prefix}/"' in read("index.html")
    assert (folder / "first-night/index.html").exists()
    assert prefix + "/guides/basics/first-night/" in read("first-night/index.html")
    winter = read("journal/winter/index.html")
    assert f'rel="next" href="{prefix}/journal/lunar-shadow/"' in winter
    if not drafts:
        assert 'rel="prev"' not in winter
    guide = read("guides/charts/coordinates/index.html")
    assert '<pre tabindex="0"><code class="language-python">def transit_altitude(' in guide
    assert prefix + "/journal/lunar-shadow/media/terminator.jpg" in read("journal/lunar-shadow/index.html")


def browser(prefix=""):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    command = [binary, "russet:serve", "--port", str(port)]
    server = subprocess.Popen(command, env=dict(os.environ, APP_URL=origin + prefix))
    try:
        deadline = time.monotonic() + 10
        while True:
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=1):
                    break
            except OSError:
                if server.poll() is not None or time.monotonic() > deadline:
                    raise
                time.sleep(0.05)
        subprocess.run(["node", root / "scripts/browser.mjs",
                        f"http://127.0.0.1:{port}{prefix}/"], check=True, timeout=90)
    finally:
        server.terminate()
        server.wait()


def bulk(site, baseline):
    """Publish ten thousand extra Markdown entries, then remove the entire set."""
    directory = Path("content/guides/archive")
    directory.mkdir()
    for i in range(10000):
        month = 1 + i % 12
        (directory / f"record-{i}.md").write_text(
            f"---\ntitle: Observation {i}\ndescription: Archive record {i}.\n---\n"
            f"## Chart {month}\n\n[View the sky](/sky/{month}/)\n")
    run("build")
    assert len(json.loads((site / "search.json").read_text())) == 12949
    assert len(list((site / "guides/archive").glob("*/index.html"))) == 10000
    shutil.rmtree(directory)
    run("build")
    assert digest(site) == baseline, "output changed after archive removal"


def verify(stress):
    for directory in ("resources", "content", "data", "public", "bootstrap/ssr"):
        shutil.copytree(root / directory, directory)
    shutil.copy(root / ".env.example", ".env")
    site = Path("_site")
    run("build", workers=1)
    inspect(site)
    baseline = digest(site)
    run("build")
    assert digest(site) == baseline, "concurrent output changed"
    if stress:
        bulk(site, baseline)
    browser()
    report = json.loads(run("check", "--seo", "--json"))
    assert not report["seo_warnings"], report["seo_warnings"]
    assert report["targets"] == json.loads((site / "inventory.json").read_text())["targets"]
    listing = json.loads(run("list", "--json"))
    paths = {target["canonical_path"] for target in listing}
    assert {"/download/Ori.csv", "/stars/32349/", "/first-night/"} <= paths
    assert digest(site) == baseline
    run("build", "--drafts")
    preview = Path("_site-drafts")
    inspect(preview, drafts=True)
    # Cross the next pagination boundary without changing public metadata.
    draft = Path("content/journal/draft.md").read_text()
    scheduled = draft.replace("draft: true", "").replace("2026-12-12", "2099-12-12")
    run("make", "journal", "Morning sky")
    for i in range(2):
        Path(f"content/journal/future-{i}.md").write_text(scheduled)
    run("build", "--drafts")
    assert "noindex" in (preview / "journal/morning-sky/index.html").read_text()
    assert "noindex" in (preview / "journal/page/4/index.html").read_text()
    assert not (preview / "tags/unpublished").exists()
    for file in ("search.json", "sitemap.xml", "atom.xml", "rss.xml"):
        assert (site / file).read_bytes() == (preview / file).read_bytes(), file
    assert digest(site) == baseline
    note = Path("content/journal/winter.md")
    text = note.read_text()
    for change, message in [
        (text.replace("author: mira", "author: unknown"), "known author"),
        (text.replace("level: Beginner", "level: 4"), "level"),
        (text + "\n[Broken link](/about/#absent)\n", "absent"),
    ]:
        note.write_text(change)
        run("build", error=message)
        assert digest(site) == baseline, message
    note.write_text(text)
    run("build", prefix="/field")
    inspect(site, "/field")
    browser("/field")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stress", action="store_true")
    options = parser.parse_args()
    subprocess.run(["cargo", "build", "--release", "--locked"], cwd=root, check=True)
    with tempfile.TemporaryDirectory(prefix="sidereal-") as temp:
        os.chdir(temp)
        verify(options.stress)
        os.chdir(root)
    print("All publishing checks passed.")
