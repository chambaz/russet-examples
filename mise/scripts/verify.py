"""Use a disposable PostgreSQL database. No database is used to publish recipes."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess as sp
import tempfile
import time
import urllib.request as http
import sys

root = Path.cwd()
target = Path(os.getenv("CARGO_TARGET_DIR","target")).resolve()
database = os.environ.pop("TEST_DATABASE_URL")
os.environ.pop("DATABASE_URL",None)
sp.run(["cargo","build","--release","--locked"],check=True)
binary = target/"release/mise"
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
os.environ["APP_URL"]=origin

def start():
    proc=sp.Popen([binary,"serve-kitchen"],env=dict(os.environ,DATABASE_URL=database,PORT=str(port)))
    for _ in range(100):
        if proc.poll() is not None:
            raise RuntimeError("Mise stopped")
        try:
            with http.urlopen(origin+"/") as r:
                return proc
        except OSError:
            time.sleep(.1)
    proc.terminate()
    raise RuntimeError("Mise failed to start")

def api(action,cookie="",**fields):
    data=json.dumps(dict(action=action,**fields)).encode()
    req=http.Request(origin+"/kitchen/api",data,{"Content-Type":"application/json","Cookie":cookie,"Origin":origin})
    with http.urlopen(req) as r:
        return json.load(r),r.headers.get("Set-Cookie","").split(";")[0]

def build(*args):
    sp.run([binary,"russet:build",*args],check=True)

with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    for folder in ["resources","content","public","bootstrap/ssr"]:
        shutil.copytree(root/folder,folder)
    shutil.copy(root/".env.example",".env")
    build()
    site=Path("_site")
    def snapshot():
        return {p:p.read_bytes() for p in site.rglob("*") if p.is_file()}
    first=snapshot()
    assert not (site/"kitchen").exists()
    assert not (site/"_russet/inertia/kitchen").exists()
    assert len(list((site/"_russet/inertia").rglob("*.json"))) == 5
    assert 'rel="next"' not in (site/"recipes/grains/index.html").read_text()
    report=json.loads(sp.check_output([binary,"russet:check","--seo","--json"]))
    assert not report["broken_links"] and not report["seo_warnings"]
    proc=start()
    try:
        sp.run(["node",root/"scripts/browser.mjs",origin],check=True)
        account,cookie=api("create")
        session=api("read",cookie)[0]["session"]
        api("save",cookie,book={"recipes":[],"checked":["secret-saffron"]},version=0,session=session)
    finally:
        proc.terminate()
        proc.wait()
    build()
    assert first==snapshot()
    assert all(b"secret-saffron" not in b and account["code"].encode() not in b for b in snapshot().values())
    proc=start()
    try:
        assert api("read",cookie)[0]["book"]["checked"]==["secret-saffron"]
        api("delete",cookie,session=session)
    finally:
        proc.terminate()
        proc.wait()
    path=Path("content/recipes/temporary.md")
    text=Path("content/recipes/pesto.md").read_text()
    sp.run([binary, "russet:make", "recipes", "Temporary"], check=True)
    build("--drafts")
    assert Path("_site-drafts/recipes/temporary/index.html").exists()
    path.write_text(text+"\n[bad](/missing/)")
    assert sp.call([binary,"russet:build"])!=0 and snapshot()==first
    path.unlink()
    if "--stress" in sys.argv:
        for i in range(2000):
            path.with_name(f"stress-{i}.md").write_text(text.replace("Tomato",f"{i} Tomato"))
        build()
        assert len(json.loads((site/"search.json").read_text()))==2004
        for file in path.parent.glob("stress-*.md"):
            file.unlink()
    build()
    assert first==snapshot()
    os.environ["APP_URL"]=origin+"/cook"
    build()
    assert '/cook/kitchen/' in (site/"index.html").read_text()
    assert '/cook/recipes/salad/' in (site/"recipes/pesto/index.html").read_text()
