export function seconds(clock) {
  const [h, m, s = 0] = clock.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

// Midnight in New York on this service day is 05:00 UTC. GTFS hours can exceed 23.
export function calendar({train,line,depart,arrive}) {
  const stamp = offset => new Date(Date.UTC(2026, 11, 16, 5, 0, offset))
    .toISOString().replace(/[-:]/g, "").replace(".000", "");
  const start = stamp(depart);
  // Calendar lines fold after at most 75 octets, including the continuation space.
  function fold(line) {
    let text = "", size = 0;
    const encoder = new TextEncoder();
    for (const char of line) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > 75) {
        text += "\r\n ";
        size = 1;
      }
      text += char;
      size += bytes;
    }
    return text;
  }
  const event = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dayline//NYC//EN", "BEGIN:VEVENT",
    `UID:${train}-${location.pathname.split("/").slice(-3,-1).join("-")}-${start}@dayline.example`,
    `DTSTAMP:${stamp(0)}`, `DTSTART:${start}`, `DTEND:${stamp(arrive)}`,
    `SUMMARY:Dayline - ${line} train`,
    `DESCRIPTION:${document.title.split(" / Dayline")[0].replace(/([\\;,])/g, "\\$1")}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([event], {type: "text/calendar;charset=utf-8"}));
  link.download = `dayline-${train}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function trace(figure) {
  const svg = figure.querySelector("svg");
  const points = [...document.querySelectorAll("[data-lat]")].map(row => ({
    x: Number(row.dataset.lon) * Math.cos(40.75 * Math.PI / 180),
    y: -Number(row.dataset.lat), row,
  }));
  const exit = "s" + new URL(location.href).searchParams.get("to");
  const start = points.findIndex(p => "#" + p.row.id === location.hash);
  const end = points.findIndex(p => p.row.id === exit);
  if (start >= 0 && end > start) {
    for (const [index, label] of [[start, "Board"], [end, "Exit"]]) {
      const row = points[index].row;
      row.classList.add("selected");
      row.cells[0].prepend(`${label}: `);
    }
  }
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  const scale = Math.min(290 / width, 365 / height);
  const path = document.createElementNS(svg.namespaceURI, "polyline");
  path.setAttribute("points", points.map(p => {
    p.x = 170 + (p.x - left - width / 2) * scale;
    p.y = 210 + (p.y - top - height / 2) * scale;
    return `${p.x},${p.y}`;
  }).join(" "));
  svg.append(path);
  for (const {x,y,row} of points) {
    const dot = document.createElementNS(svg.namespaceURI, "circle");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
    dot.setAttribute("r", 4);
    dot.classList.toggle("boarding", row.classList.contains("selected") || `#${row.id}` === location.hash);
    const title = document.createElementNS(svg.namespaceURI, "title");
    title.textContent = row.cells[0].textContent;
    dot.append(title);
    svg.append(dot);
  }
  figure.hidden = false;
}
