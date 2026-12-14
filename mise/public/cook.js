const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];
if ($("#search"))
  $("#search").oninput = (e) => {
    const q = e.target.value.toLowerCase().trim();
    for (const card of all(".card"))
      card.hidden = !(card.textContent + card.dataset.food)
        .toLowerCase()
        .includes(q);
    $("#empty").hidden = !!$(".card:not([hidden])");
  };

function measure(line, factor) {
  const match = line.trim().match(/^(\d+(?:\.\d+)?)\s+(\S+)\s+(.+)$/);
  if (!match) return [line.trim(), null];
  const [, amount, raw, name] = match;
  const unit = raw.toLowerCase();
  const units = { kg: ["g", 1000], l: ["ml", 1000], tbsp: ["tsp", 3] };
  const [base, ratio] = Object.hasOwn(units, unit) ? units[unit] : [unit, 1];
  return [
    `${base} ${name.trim().toLowerCase()}`,
    Number(amount) * factor * ratio,
  ];
}
const quantity = (value) => Number(value.toFixed(2));
if ($("#size")) {
  const size = $("#size"),
    copy = $("#copy"),
    url = new URL(copy.href);
  size.oninput = () => {
    if (!size.checkValidity() || !size.value) {
      copy.removeAttribute("href");
      return;
    }
    for (const li of all("[data-line]")) {
      const [key, n] = measure(li.dataset.line, size.value / 2);
      li.textContent = `${quantity(n)} ${key}`;
    }
    url.searchParams.set("servings", size.value);
    copy.href = url.href;
  };
  $("#print").onclick = () => window.print();
}

async function api(action, data = {}) {
  const res = await fetch("/kitchen/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  if (!res.ok)
    throw new Error(
      {
        401: "Sign in again with your access key.",
        409: "Another device saved changes. Reload before editing.",
        422: "Check the recipe name, servings and cookbook size.",
      }[res.status] || "Could not save. Please try again.",
    );
  return res.json();
}

if ($("#login")) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const form = $("#editor"),
    dialog = $("dialog");
  let book,
    session,
    version,
    editing,
    busy = false;
  function run(fn) {
    return async (event) => {
      event?.preventDefault();
      if (busy) {
        if (event?.target.type === "checkbox")
          event.target.checked = !event.target.checked;
        return;
      }
      busy = true;
      $("#message").textContent = "";
      try {
        await fn();
      } catch (e) {
        const message = dialog.open ? $("#editor-error") : $("#message");
        message.textContent = e.message;
        message.scrollIntoView();
      } finally {
        busy = false;
      }
    };
  }
  for (const day of days) {
    const label = document.createElement("label"),
      box = document.createElement("input");
    box.type = "checkbox";
    box.value = day;
    label.append(box, day);
    $("fieldset").append(label);
  }
  function edit(i, recipe = {}) {
    editing = i;
    $("#editor-error").textContent = "";
    form.reset();
    for (const [name, value] of Object.entries({
      title: "",
      base: 2,
      servings: 2,
      ...recipe,
    })) {
      if (name !== "days") form.elements.namedItem(name).value = value;
    }
    for (const box of all("fieldset input"))
      box.checked = recipe.days?.includes(box.value) ?? false;
    $("#remove").hidden = i < 0;
    dialog.showModal();
  }
  async function save(next) {
    try {
      ({ version } = await api("save", { book: next, version, session }));
      book = next;
    } finally {
      render();
    }
    dialog.close();
  }
  function render() {
    const list = $("#list"),
      week = $("#week"),
      shelf = $("#book");
    shelf.replaceChildren();
    week.replaceChildren();
    list.replaceChildren();
    const totals = new Map();
    book.recipes.forEach((r, i) => {
      const btn = document.createElement("button");
      btn.textContent = [r.collection, r.title].filter(Boolean).join(" · ");
      btn.onclick = () => edit(i, r);
      shelf.append(btn);
      if (!r.days.length) return;
      for (const line of r.ingredients.split("\n").filter((s) => s.trim())) {
        const [key, n] = measure(line, (r.days.length * r.servings) / r.base);
        totals.set(key, n === null ? null : (totals.get(key) || 0) + n);
      }
    });
    for (const day of days) {
      const row = document.createElement("p");
      row.textContent =
        day +
        " · " +
        (book.recipes
          .filter((r) => r.days.includes(day))
          .map((r) => r.title)
          .join(", ") || "—");
      week.append(row);
    }
    if (!totals.size) list.textContent = "Plan a dinner to add ingredients.";
    for (const [key, n] of totals) {
      const label = document.createElement("label"),
        box = document.createElement("input");
      const item = n === null ? key : `${quantity(n)} ${key}`;
      box.type = "checkbox";
      box.checked = book.checked.includes(item);
      box.onchange = run(() =>
        save({
          ...book,
          checked: box.checked
            ? [...book.checked, item]
            : book.checked.filter((v) => v !== item),
        }),
      );
      label.append(box, " " + item);
      list.append(label);
    }
  }
  async function load() {
    ({ book, version, session } = await api("read"));
    $("#login").hidden = true;
    $("#private").hidden = false;
    render();
    const params = new URLSearchParams(location.search);
    const slug = params.get("recipe");
    if (!slug || !/^[a-z-]+$/.test(slug)) return;
    const response = await fetch(`/recipes/${slug}/`);
    if (!response.ok) throw new Error("Recipe unavailable.");
    const doc = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    history.replaceState(null, "", "/kitchen");
    edit(-1, {
      title: doc.querySelector("h1").textContent,
      ingredients: [...doc.querySelectorAll("[data-line]")]
        .map((li) => li.dataset.line)
        .join("\n"),
      method: doc.querySelector("#method").textContent.trim(),
      servings: Number(params.get("servings")) || 2,
    });
  }
  $("#create").onclick = run(async () => {
    const { code } = await api("create");
    $("#key").hidden = false;
    $("pre").textContent = code;
    await load();
  });
  $("#login").onsubmit = run(async () => {
    await api("login", { code: $("#login input").value.trim() });
    await load();
  });
  $("#logout").onclick = run(async () => {
    await api("logout");
    location.replace("/kitchen");
  });
  $("#erase").onclick = run(async () => {
    if (confirm("Delete this kitchen and all its recipes?")) {
      await api("delete", { session });
      location.replace("/kitchen");
    }
  });
  $("#new").onclick = () => edit(-1);
  $("#cancel").onclick = () => dialog.close();
  $("#remove").onclick = run(async () => {
    if (confirm("Delete this recipe?"))
      await save({
        recipes: book.recipes.filter((_, i) => i !== editing),
        checked: [],
      });
  });
  form.onsubmit = run(async () => {
    const recipe = Object.fromEntries(new FormData(form));
    recipe.base = Number(recipe.base);
    recipe.servings = Number(recipe.servings);
    recipe.days = all("fieldset input:checked").map((b) => b.value);
    const recipes = book.recipes.slice();
    recipes[editing < 0 ? recipes.length : editing] = recipe;
    await save({ recipes, checked: [] });
  });
  load().catch((e) => {
    $("#login").hidden = false;
    if (!e.message.startsWith("Sign in")) $("#message").textContent = e.message;
  });
}
