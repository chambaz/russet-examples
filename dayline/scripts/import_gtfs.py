"""Extract a reproducible weekday snapshot from MTA New York City Transit's static GTFS."""
import csv
import io
import json
import sys
import zipfile
from datetime import datetime
from pathlib import Path


def extract(archive, date):
    def rows(name):
        with archive.open(name + ".txt") as raw:
            yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))

    days = "monday tuesday wednesday thursday friday saturday sunday".split()
    weekday = days[datetime.strptime(date, "%Y%m%d").weekday()]
    services = {r["service_id"] for r in rows("calendar")
                if r["start_date"] <= date <= r["end_date"] and r[weekday] == "1"}
    for r in rows("calendar_dates"):
        if r["date"] == date:
            update = services.add if r["exception_type"] == "1" else services.discard
            update(r["service_id"])
    if services != {"Weekday"}:
        raise ValueError("Expected a regular weekday in the MTA base subway feed")

    stations = {}
    parents = {}
    for r in rows("stops"):
        if r["location_type"] == "1":
            stations[r["stop_id"]] = dict(name=r["stop_name"], lat=float(r["stop_lat"]),
                                          lon=float(r["stop_lon"]))
        else:
            parents[r["stop_id"]] = r["parent_station"]

    def seconds(value):
        h, m, s = map(int, value.split(":"))
        return h * 3600 + m * 60 + s  # GTFS can go past 24:00.

    trips = {
        r["trip_id"]: dict(line=r["route_id"], toward=r["trip_headsign"], calls=[])
        for r in rows("trips") if r["service_id"] in services
        and r["route_id"] in {"1", "2", "3", "7", "7X"}
    }
    used = set()
    for r in rows("stop_times"):
        if trip := trips.get(r["trip_id"]):
            station = parents[r["stop_id"]]
            used.add(station)
            trip["calls"].append((int(r["stop_sequence"]), int(station),
                                  seconds(r["arrival_time"]), seconds(r["departure_time"])))
    for trip in trips.values():
        trip["calls"] = [call[1:] for call in sorted(trip["calls"])]
    return dict(date=date, version=next(rows("feed_info"))["feed_version"],
                stations={s: stations[s] for s in sorted(used)},
                trains=[trips[k] for k in sorted(trips)])


if __name__ == "__main__":
    with zipfile.ZipFile(sys.argv[1]) as archive:
        result = extract(archive, "20261216")
    Path("timetable.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
