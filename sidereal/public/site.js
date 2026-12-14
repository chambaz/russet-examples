const toggle = document.querySelector("#toggle");
toggle.hidden = false;
toggle.onclick = () => {
  const open = document.querySelector("#menu").classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(open));
};

const filter = document.querySelector("#filter");
if (filter) {
  filter.oninput = () => {
    const value = filter.value.trim().toLowerCase();
    const groups = document.querySelectorAll(".groups a");
    for (const group of groups) {
      group.hidden = !group.querySelector("span").textContent.toLowerCase().includes(value);
    }
    document.querySelector("#empty").hidden = !document.querySelector(".groups a:not([hidden])");
  };
}

const query = document.querySelector("#query");
if (query) search();

const latitude = document.querySelector("#latitude");
if (latitude) {
  const result = document.querySelector("output");
  latitude.oninput = () => {
    if (!latitude.validity.valid) {
      result.textContent = "Enter a latitude from −90° to 90°.";
      return;
    }
    const altitude = 90 - Math.abs(latitude.valueAsNumber - Number(result.dataset.dec));
    result.textContent = altitude < 0
      ? "Below the horizon at this latitude."
      : `Highest point: ${altitude.toFixed(1)}° above the horizon.`;
  };
  document.querySelector("#planner").hidden = false;
  latitude.oninput();
}

async function search() {
  const status = document.querySelector("[role=status]");
  const results = document.querySelector("#results");
  const base = new URL(document.documentElement.dataset.basePath, location.origin);
  async function load(file) {
    const response = await fetch(new URL(file, base));
    if (!response.ok) throw new Error(file);
    return response.json();
  }
  status.textContent = "Loading the index…";
  try {
    const index = (await load("search.json")).map(({title, url, content, tags}) => ({
      title, url, text: `${title} ${content} ${tags.join(" ")}`.toLowerCase()
    }));
    query.oninput = () => {
      const value = query.value.trim().toLowerCase();
      const matches = value ? index.filter(item => item.text.includes(value)) : [];
      results.replaceChildren();
      for (const item of matches.slice(0, 50)) {
        const link = document.createElement("a");
        link.href = new URL(item.url, base);
        link.textContent = item.title;
        results.append(link);
      }
      status.textContent = value ? `${matches.length} matches${matches.length > 50 ? " · First 50 shown" : ""}` : "";
    };
    query.oninput();
  } catch {
    status.textContent = "Could not load the index. Reload the page to try again.";
  }
}
