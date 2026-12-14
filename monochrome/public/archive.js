const dialog = document.querySelector("dialog");
if (dialog) {
  const plates = [...document.querySelectorAll("figure button")];
  let current;
  function show(i) {
    current = (i + plates.length) % plates.length;
    const image = plates[current].querySelector("img").cloneNode();
    dialog.querySelector("img").replaceWith(image);
    dialog.showModal();
  }
  plates.forEach((button, i) => (button.onclick = () => show(i)));
  dialog.onclick = () => dialog.close();
  dialog.onkeydown = (event) => {
    if (event.key === "ArrowLeft") show(current - 1);
    if (event.key === "ArrowRight") show(current + 1);
  };
}

const input = document.querySelector("#query");
if (input) {
  const results = document.querySelector("#results");
  const status = document.querySelector("[role=status]");
  const base = document.documentElement.dataset.base;
  let index;
  async function search() {
    const query = input.value.trim().toLowerCase();
    document.querySelector("#browse").hidden = Boolean(query);
    results.replaceChildren();
    status.textContent = "";
    if (!query) return;
    status.textContent = "Searching…";
    try {
      index ??= fetch(base + "search.json").then((response) => response.json());
      const entries = await index;
      if (query !== input.value.trim().toLowerCase()) return;
      const matches = entries.filter((row) =>
        `${row.title} ${row.description} ${row.content}`
          .toLowerCase()
          .includes(query),
      );
      status.textContent = `${matches.length} results`;
      let offset = 0;
      const more = document.createElement("button");
      more.textContent = "Show more";
      more.onclick = () => {
        more.remove();
        for (const entry of matches.slice(offset, offset + 48)) {
          const link = document.createElement("a");
          link.className = "row";
          link.href = entry.url;
          link.append(
            document.createElement("span"),
            document.createElement("strong"),
            entry.description,
          );
          link.children[1].textContent = entry.title;
          results.append(link);
        }
        offset += 48;
        if (offset < matches.length) results.append(more);
      };
      more.click();
    } catch {
      index = undefined;
      status.textContent = "Search unavailable. Edit your search to retry.";
    }
  }
  input.oninput = search;
  input.value = new URLSearchParams(location.search).get("q") || "";
  search();
}
