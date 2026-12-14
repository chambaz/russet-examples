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

if ($("#planner")) planner($("#planner"));
if ($("#directory")) directory();
if ($("#query")) search($("#query"));
if ($("#save") || $("#saved")) {
  favorites();
  window.addEventListener("pageshow", event => { if (event.persisted) favorites(); });
}
