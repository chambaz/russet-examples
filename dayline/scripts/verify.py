"""Compare the rendered timetable with the source calls in a disposable project."""
import argparse
import collections
import csv
import hashlib
import json
import os
import re
import shutil
import socket
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = Path(os.environ.get("CARGO_TARGET_DIR", root / "target")).resolve()
binary = target / "release/dayline"
origin = "https://dayline.example"
site = Path("_site")


def run(action="build", *args, prefix="", workers=8, error=None):
    result = subprocess.run([binary, "russet:" + action, *args], text=True, capture_output=True,
                            env=dict(os.environ, APP_URL=origin + prefix, APP_ENV="production",
                                     RENDER_CONCURRENCY=str(workers)), timeout=600)
    output = result.stdout + result.stderr
    if error:
        assert result.returncode and error in output, output[-1200:]
    else:
        assert not result.returncode, output[-1200:]
        print(output.strip(), flush=True)
    return result.stdout


def digest():
    return {p: hashlib.sha256(p.read_bytes()).digest() for p in site.rglob("*") if p.is_file()}


def clock(t):
    return f"{t // 3600:02}:{t // 60 % 60:02}:{t % 60:02}"


def check_timetable(prefix):
    net = json.loads((root / "timetable.json").read_text())
    pairs = collections.defaultdict(list)
    boards = collections.defaultdict(list)
    for n, train in enumerate(net["trains"], 1):
        calls = train["calls"]
        for i, (start, _, dep) in enumerate(calls[:-1]):
            boards[start].append((dep, n))
            for j, (end, arr, _) in enumerate(calls[i + 1:], 1):
                pairs[start, end].append((dep, arr, n, j))
    assert len(boards) == 115 and len(pairs) == 6241
    assert sum(map(len, pairs.values())) == 997716
    for station, rows in boards.items():
        with (site / f"departures/{station}.csv").open() as file:
            actual = [(r["departure"], int(r["train"])) for r in csv.DictReader(file)]
        assert actual == [(clock(t), n) for t, n in sorted(rows)], station
    row = re.compile(r'<tr><td>([^<]+)</td><td><a href="([^"]+)">([^<]+)</a></td><td>([^<]+)</td>'
                     r'<td class="wide">([^<]+)</td><td class="wide">(\d+)</td>')
    for (a, b), options in pairs.items():
        html = (site / f"ride/{a}/{b}/index.html").read_text()
        assert ("Reverse trip" in html) == ((b, a) in pairs)
        result = row.findall(html)
        assert len(result) == len(options), (a, b)
        for actual, (dep, arr, n, count) in zip(result, sorted(options)):
            train = net["trains"][n - 1]
            assert actual == (train["line"], f"{prefix}/trains/{n}/?to={b}#s{a}", clock(dep),
                              clock(arr), train["toward"], str(count)), (a, b, actual)


def inspect(prefix=""):
    assert f'data-base-path="{prefix}/"' in (site / "index.html").read_text()
    midtown = (site / "guides/midtown/index.html").read_text()
    assert "flatiron.md" not in midtown
    assert f'href="{prefix}/guides/flatiron/">the point of Broadway</a>' in midtown
    assert f'rel="prev" href="{prefix}/guides/dumbo/"' in midtown
    assert f'rel="next" href="{prefix}/guides/flatiron/"' in midtown
    guide = (site / "handbook/data/downloads/index.html").read_text()
    assert '<pre tabindex="0"><code class="language-python">def seconds(' in guide
    pages = json.loads((site / ".russet-manifest.json").read_text())["pages"]
    info = json.loads((site / "publication.json").read_text())
    assert info == dict(targets=len(pages), stations=115, articles=9, rides=6241)
    assert len(list((site / "_russet/inertia/ride").rglob("*.json"))) == 6241
    assert sum(p["source"] == "crawled" for p in pages) == 115
    assert all((site / p["output_path"]).is_file() for p in pages)
    docs = json.loads((site / "search.json").read_text())
    assert len(docs) == 124 and len({d["url"] for d in docs}) == 124
    assert all(d["url"].startswith(prefix + "/") for d in docs)
    assert len(ET.parse(site / "walks.xml").findall("{*}entry")) == 6
    assert len(ET.parse(site / "rss.xml").findall("channel/item")) == 4
    public = {p["canonical_path"]: p["output_path"] for p in pages
              if p["output_path"].endswith(".html") and not p.get("redirect") and not p.get("noindex")}
    locations = {n.text for n in ET.parse(site / "sitemap.xml").iterfind(".//{*}loc")}
    assert locations == {origin + prefix + path for path in public}
    titles = {}
    for path, output in public.items():
        html = (site / output).read_text()
        assert f'rel="canonical" href="{origin}{prefix}{path}"' in html, path
        title = re.search(r"<title(?: [^>]*)?>(.*?)</title>", html)[1]
        assert title not in titles, (path, titles.get(title), title)
        titles[title] = path
    check_timetable(prefix)


def browser(prefix=""):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = subprocess.Popen([binary, "russet:serve", "--port", str(port)],
                              env=dict(os.environ, APP_URL=origin + prefix))
    try:
        deadline = time.monotonic() + 15
        while True:
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=1):
                    break
            except OSError:
                if server.poll() is not None or time.monotonic() > deadline:
                    raise
                time.sleep(.05)
        subprocess.run(["node", root / "scripts/browser.mjs",
                        f"http://127.0.0.1:{port}{prefix}/"], check=True, timeout=120)
    finally:
        server.terminate()
        server.wait()


def verify(stress):
    for directory in ("content", "public", "data", "resources"):
        shutil.copytree(root / directory, directory)
    shutil.copy(root / ".env.example", ".env")
    shutil.copytree(root / "bootstrap/ssr", "bootstrap/ssr")
    run(workers=1)
    inspect()
    browser()
    baseline = digest()
    run("make", "guides", "Evening walk")
    run("build", "--drafts")
    preview = Path("_site-drafts")
    assert "noindex" in (preview / "guides/evening-walk/index.html").read_text()
    Path("content/guides/evening-walk.md").unlink()
    assert "noindex" in (preview / "guides/draft/index.html").read_text()
    assert "noindex" in (preview / "guides/page/3/index.html").read_text()
    assert not (preview / "tags/theater").exists()
    for file in ("search.json", "sitemap.xml", "walks.xml", "rss.xml"):
        assert (preview / file).read_bytes() == (site / file).read_bytes(), file
    walk = Path("content/guides/waterfront/index.md")
    original = walk.read_text()
    walk.write_text(original.replace("station: 142", "station: 999"))
    run(error="valid station")
    if stress:
        walk.write_text(original + "\n[Missing stop](/trains/1/#s999)\n")
        run(error="s999")
    walk.write_text(original)
    assert digest() == baseline
    if stress:
        report = json.loads(run("check", "--seo", "--json"))
        assert not report["seo_warnings"], report["seo_warnings"]
        assert report["targets"] == len(json.loads((site / ".russet-manifest.json").read_text())["pages"])
        run()
        assert digest() == baseline, "concurrent rendering changed output"
    run(prefix="/nyc")
    inspect("/nyc")
    browser("/nyc")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stress", action="store_true")
    args = parser.parse_args()
    subprocess.run(["cargo", "build", "--release", "--locked"], cwd=root, check=True)
    with tempfile.TemporaryDirectory(prefix="dayline-") as folder:
        os.chdir(folder)
        verify(args.stress)
        os.chdir(root)
    print("All Dayline checks passed.")
