"""Rebuild the checked-in HYG v4.1 subset from a local CSV. No network at build time."""
import csv
import json
import sys
from pathlib import Path

names = """Andromeda|Antlia|Apus|Aquila|Aquarius|Ara|Aries|Auriga|Boötes|Canis Major|Canis Minor|Canes Venatici|Caelum|Camelopardalis|Capricornus|Carina|Cassiopeia|Centaurus|Cepheus|Cetus|Chamaeleon|Circinus|Cancer|Columba|Coma Berenices|Corona Australis|Corona Borealis|Crater|Crux|Corvus|Cygnus|Delphinus|Dorado|Draco|Equuleus|Eridanus|Fornax|Gemini|Grus|Hercules|Horologium|Hydra|Hydrus|Indus|Leo Minor|Lacerta|Leo|Lepus|Libra|Lupus|Lynx|Lyra|Mensa|Microscopium|Monoceros|Musca|Norma|Octans|Ophiuchus|Orion|Pavo|Pegasus|Perseus|Phoenix|Pictor|Piscis Austrinus|Pisces|Puppis|Pyxis|Reticulum|Sculptor|Scorpius|Scutum|Serpens|Sextans|Sagitta|Sagittarius|Taurus|Telescopium|Triangulum Australe|Triangulum|Tucana|Ursa Major|Ursa Minor|Vela|Virgo|Volans|Vulpecula""".split("|")

stars = []
with open(sys.argv[1], encoding="utf8") as source:
    for row in csv.DictReader(source):
        if not row["hip"] or not row["con"] or float(row["mag"]) > 5.5:
            continue
        pc = float(row["dist"])
        stars.append(dict(hip=int(row["hip"]), name=row["proper"] or "HIP " + row["hip"],
                          con=row["con"], ra=round(float(row["ra"]), 4),
                          dec=round(float(row["dec"]), 3), mag=float(row["mag"]),
                          ly=round(pc * 3.26156, 1) if pc < 100000 else None,
                          spectrum=row["spect"]))
stars.sort(key=lambda s: (s["mag"], s["hip"]))
codes = sorted({s["con"] for s in stars})
assert len(stars) == len({s["hip"] for s in stars}) == 2848
catalog = dict(groups=dict(zip(codes, names, strict=True)), stars=stars)
Path("catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n")
