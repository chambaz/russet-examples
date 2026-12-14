"""Import a Met Open Access CSV once. Expand the pinned extract before builds."""
import argparse
import csv
import json
from pathlib import Path

source = Path("source/met.jsonl")
parser = argparse.ArgumentParser()
parser.add_argument("--import-csv")
parser.add_argument("--stress", action="store_true")
args = parser.parse_args()
if args.import_csv:
    with open(args.import_csv, encoding="utf-8-sig") as f:
        photos = [row for row in csv.DictReader(f) if row["Is Public Domain"] == "True"
                  and (row["Department"] == "Photographs" or "Photographs" in row["Classification"])]
    photos.sort(key=lambda r: (r["Department"] != "Photographs", int(r["Object ID"])))
    with source.open("w") as out:
        for row in photos[:10000]:
            fields = ["Object ID", "Title", "Artist Display Name", "Object Date", "Medium",
                      "Credit Line", "Tags", "City", "Country", "Object Begin Date"]
            print(json.dumps([row[k] for k in fields], ensure_ascii=False), file=out)

folder = Path("content/archive")
folder.mkdir(parents=True, exist_ok=True)
(folder / "_index.md").write_text("---\ntitle: Photographic archive\ndescription: Find photographs by maker, date, subject, place or medium.\n---\n")
rows = source.read_text().splitlines()
images = {p.stem for p in Path("public/plates").glob("*.jpg")}
expected = {folder / "_index.md"}
for n in range(50000 if args.stress else len(rows)):
    key, title, artist, date, medium, credit, tags, city, country, year = json.loads(rows[n % len(rows)])
    slug = key if n < len(rows) else f"stress-{n}"
    author = artist.replace("|", " / ") or "Uncredited"
    meta = dict(title=f"{title or 'Untitled'} · {slug}", description=f"{author}, {date.strip()}. {medium}",
                maker=author, place=city or country, year=year, subject=tags.replace("|", ", "),
                credit=credit, number=key, date="2026-09-01")
    if key in images and slug == key:
        meta["plate"] = key
        meta["template"] = "Plate"
    text = "---\n" + "".join(f"{k}: {json.dumps(v,ensure_ascii=False)}\n" for k,v in meta.items())
    path = folder / f"{slug}.md"
    expected.add(path)
    text += f"---\n{year} {meta['place']} {meta['subject']}\n"
    if not path.exists() or path.read_text() != text:
        path.write_text(text)
for path in folder.glob("*.md"):
    if path not in expected:
        path.unlink()
