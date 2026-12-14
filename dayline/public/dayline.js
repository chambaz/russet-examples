const $ = selector => document.querySelector(selector);
const root = new URL(document.documentElement.dataset.basePath, location.origin).href;
const statusLine = $('[role="status"]');
const menu = $("#menu");
menu.hidden = false;
menu.onclick = () => {
  menu.setAttribute("aria-expanded", String($("#links").classList.toggle("open")));
};

function planner(form) {
  const start = $("#start");
  const end = $("#end");
  const swap = $("#swap");
  const stations = [...start.options];
  function destinations(preferred) {
    const valid = new Set(start.selectedOptions[0].dataset.to.split(" "));
    end.replaceChildren(...stations.filter(s => valid.has(s.value)).map(s => s.cloneNode(true)));
    if (valid.has(preferred)) end.value = preferred;
    direction();
  }
  function direction() {
    swap.disabled = !end.selectedOptions[0].dataset.to.split(" ").includes(start.value);
    $("#hint").textContent = `${end.length} direct destinations` +
      (swap.disabled ? " · No direct return in this snapshot" : " · No connections needed");
  }
  start.onchange = () => destinations(end.value);
  end.onchange = direction;
  swap.onclick = () => {
    const old = start.value;
    start.value = end.value;
    destinations(old);
  };
  form.onsubmit = event => {
    event.preventDefault();
    location.assign(new URL(`ride/${start.value}/${end.value}/`, root));
  };
  destinations("142");
  form.hidden = false;
}

function directory() {
  const stations = [...document.querySelectorAll("#directory a")];
  $("#filter-label").hidden = false;
  $("#filter").oninput = event => {
    const value = event.target.value.trim().toLowerCase();
    let visible = 0;
    for (const station of stations) {
      station.hidden = !station.textContent.toLowerCase().includes(value);
      if (!station.hidden) visible++;
    }
    statusLine.textContent = `${visible} stations`;
  };
}

async function search(query) {
  statusLine.textContent = "Loading the index…";
  try {
    const response = await fetch(new URL("search.json", root));
    if (!response.ok) throw new Error("Search unavailable");
    const docs = await response.json();
    query.oninput = () => {
      const value = query.value.trim().toLowerCase();
      const matches = docs.filter(d => value &&
        [d.title, d.description, d.content, ...d.tags].join(" ").toLowerCase().includes(value));
      $("#results").replaceChildren(...matches.map(d => {
        const a = document.createElement("a");
        a.href = d.url;
        a.textContent = d.title;
        const label = document.createElement("small");
        label.textContent = d.collection === "stations" ? d.tags.join(" · ") : d.collection;
        a.append(label);
        return a;
      }));
      statusLine.textContent = value ? `${matches.length} matches` : "";
    };
    query.oninput();
  } catch {
    statusLine.textContent = "Search is unavailable. Try reloading or browse Stations.";
  }
}

function favorites() {
  const key = `dayline:20261216:${root}`;
  const save = $("#save");
  const list = $("#saved");
  const path = location.pathname.slice(new URL(root).pathname.length);
  const unavailable = () => {
    if (save) save.hidden = true;
    const notice = document.createElement("p");
    notice.textContent = "Browser storage is unavailable. Bookmark this page instead.";
    statusLine.before(notice);
  };
  let rides;
  try {
    rides = new Map(JSON.parse(localStorage.getItem(key) || "[]"));
  } catch {
    unavailable();
    return;
  }
  function store() {
    try {
      localStorage.setItem(key, JSON.stringify([...rides]));
      render();
    } catch {
      unavailable();
    }
  }
  function render() {
    if (save) {
      save.hidden = false;
      save.textContent = rides.has(path) ? "Saved ✓" : "Save ride";
      save.setAttribute("aria-pressed", String(rides.has(path)));
      return;
    }
    list.replaceChildren();
    for (const [url, title] of rides) {
      if (!/^ride\/\d+\/\d+\/$/.test(url)) continue;
      const row = document.createElement("div");
      row.className = "row entry";
      const link = document.createElement("a");
      link.href = new URL(url, root);
      link.textContent = title;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.onclick = () => { rides.delete(url); store(); };
      row.append(link, remove);
      list.append(row);
    }
    statusLine.textContent = list.children.length ? "" : "No saved rides yet.";
  }
  if (save) save.onclick = () => {
    if (rides.has(path)) rides.delete(path);
    else rides.set(path, document.title.split(" / Dayline")[0]);
    store();
  };
  render();
}

function seconds(clock) {
  const [h, m, s = 0] = clock.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

// Midnight in New York on this service day is 05:00 UTC. GTFS hours can exceed 23.
function calendar(ride) {
  const stamp = offset => new Date(Date.UTC(2026, 11, 16, 5, 0, offset))
    .toISOString().replace(/[-:]/g, "").replace(".000", "");
  const train = ride.row.querySelector("a").href.match(/trains\/(\d+)/)[1];
  const line = ride.row.cells[0].textContent;
  const start = stamp(ride.depart);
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
    `DTSTAMP:${stamp(0)}`, `DTSTART:${start}`, `DTEND:${stamp(ride.arrive)}`,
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

function timetable(table) {
  const form = $("#options");
  const more = $("#more");
  const body = table.tBodies[0];
  const heading = document.createElement("th");
  heading.textContent = "Calendar";
  table.tHead.rows[0].append(heading);
  const rows = [...body.rows].map(row => {
    const depart = seconds(row.cells[1].textContent);
    const arrive = seconds(row.cells[2].textContent);
    const ride = { row, depart, arrive, duration: arrive - depart };
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "+ ICS";
    add.setAttribute("aria-label", `Download calendar for ${row.cells[1].textContent}`);
    add.onclick = () => calendar(ride);
    row.insertCell().append(add);
    return ride;
  });
  const {time, day, order} = form.elements;
  let limit = 12;
  function display() {
    if (!time.value) return;
    const after = seconds(time.value) + Number(day.value) * 86400;
    const matches = rows.filter(r => r.depart >= after)
      .sort((a,b) => a[order.value] - b[order.value] || a.depart - b.depart);
    body.replaceChildren(...matches.slice(0, limit).map(r => r.row));
    statusLine.textContent = matches.length
      ? `Showing ${body.rows.length} of ${matches.length} departures`
      : "No more departures. Reset to see the whole service day.";
    more.hidden = matches.length <= limit;
  }
  form.hidden = false;
  form.oninput = () => { limit = 12; display(); };
  form.onsubmit = event => event.preventDefault();
  form.onreset = () => queueMicrotask(() => { time.value = "00:00"; form.oninput(); });
  more.onclick = () => { limit += 12; display(); };
  display();
}

function trace(figure) {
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

if ($("#planner")) planner($("#planner"));
if ($("#directory")) directory();
if ($("#query")) search($("#query"));
if ($("#rides")) timetable($("#rides"));
if ($("#trace")) trace($("#trace"));
if ($("#save") || $("#saved")) {
  favorites();
  window.addEventListener("pageshow", event => { if (event.persisted) favorites(); });
}
