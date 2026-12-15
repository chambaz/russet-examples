import { chromium } from "playwright";
import assert from "node:assert/strict";
const origin = process.argv[2];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const errors = [];
async function session(width) {
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width, height: 880 },
  });
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  return page;
}
function request(page, action, data = {}) {
  return page.evaluate(
    async (body) => {
      const res = await fetch("/kitchen/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return {
        status: res.status,
        cache: res.headers.get("cache-control"),
        data: res.ok ? await res.json() : null,
      };
    },
    { action, ...data },
  );
}
try {
  const a = await session(1380),
    b = await session(375);
  for (const page of [a, b]) {
    await page.goto("/?ref=launch");
    await page.waitForFunction(() => history.state?.page);
    assert.equal(new URL(page.url()).search, "?ref=launch");
    if (page === a && process.env.PREVIEW)
      await page.screenshot({ path: process.env.PREVIEW });
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    assert.equal((await request(page, "read")).status, 401);
    await page.fill("#search", "basil");
    await page.evaluate(() => { window.recipeList = true });
    await page.locator(".card:visible").click();
    await page.locator("#size").waitFor();
    await page.goBack();
    await page.locator("#search").waitFor();
    assert.equal(await page.inputValue("#search"), "basil");
    await page.goForward();
    await page.fill("#size", page === a ? "4" : "2");
    await page.locator('a[rel="next"]').click();
    await page.waitForURL(url => !url.pathname.includes("pesto"));
    assert.equal(await page.inputValue("#size"), page === a ? "4" : "2");
    assert.equal(await page.evaluate(() => window.recipeList), true);
    await page.goBack();
    await page.waitForURL("**/recipes/pesto/");
    await page.click("#copy");
    await page.click("#create");
    await page.fill("[name=notes]", page === a ? "private-saffron" : "other");
    if (page === a) await page.getByText("Mon", { exact: true }).check();
    await page.click("#editor button:first-of-type");
    await page.waitForSelector("#book button");
  }
  const key = await a.textContent("pre");
  assert.equal(key.length, 64);
  assert.match(await a.textContent("#list"), /360 g farfalle/);
  assert.doesNotMatch(await b.textContent("#list"), /farfalle/);
  await Promise.all([
    a.waitForResponse((r) => r.url().endsWith("/kitchen/api")),
    a.locator("#list input").first().check(),
  ]);
  const state = await request(a, "read");
  assert.match(state.cache, /no-store/);
  assert.equal(
    (await request(a, "save", { ...state.data, version: -1 })).status,
    409,
  );
  assert.equal((await request(b, "save", state.data)).status, 409);
  assert(!JSON.stringify(await request(b, "read")).includes("private-saffron"));
  const other = await session(375);
  await other.goto("/kitchen");
  await other.fill("[name=code]", key);
  await other.click("#login button:last-child");
  await other.waitForSelector("#book button");
  assert(await other.locator("#list input").first().isChecked());
  await other.click("#book button");
  assert.equal(await other.inputValue("[name=notes]"), "private-saffron");
  await other.click("#remove");
  await other.waitForSelector("#book button", { state: "detached" });
  assert.equal((await request(a, "read")).data.book.recipes.length, 0);
  assert.equal((await request(b, "read")).data.book.recipes.length, 1);
  await b.click("#book button");
  await b.fill("[name=title]", "Sunday dinner");
  await b.getByText("Sun", { exact: true }).check();
  await b.click("#editor button:first-of-type");
  await b.getByText("Sunday dinner", { exact: true }).waitFor();
  await b.click("#new");
  await b.fill("[name=title]", "Side salad");
  await b.fill(
    "[name=ingredients]",
    "0.1 kg cherry tomatoes\n2 whole cherry tomatoes",
  );
  await b.getByText("Tue", { exact: true }).check();
  await b.click("#editor button:first-of-type");
  await b.getByText("Side salad", { exact: true }).waitFor();
  assert.match(await b.textContent("#list"), /250 g cherry tomatoes/);
  assert.match(await b.textContent("#list"), /2 whole cherry tomatoes/);
  for (const page of [a, b])
    assert.equal(
      (
        await request(page, "delete", {
          session: (await request(page, "read")).data.session,
        })
      ).status,
      200,
    );
  assert.equal((await request(other, "read")).status, 401);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
