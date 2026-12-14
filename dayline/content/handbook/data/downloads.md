---
title: Use a departure board
description: Download station timetables and read the service date in a spreadsheet.
---
## Get the file

Open [a station](/stations/128/) and select **Download departures**. Each row is a train you can board. The final stop of a run has no outgoing departure. The last column identifies the run in this edition.

## Read service hours

Import departure times as text. Some spreadsheets reset the hour after midnight. This Python example converts the first field of a time to seconds without losing the service day.

```python
def seconds(timestamp):
    hours, minutes, seconds = map(int, timestamp.split(":"))
    return hours * 3600 + minutes * 60 + seconds

assert seconds("24:30:00") == 88200
```

See the [feed version and network totals](/network.json) for this snapshot.
