import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseURL = process.argv[2];
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
const errors = [];
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({baseURL, viewport: {width, height: 900}});
    page.setDefaultTimeout(5000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", r => {
      if (r.status() >= 400 && !r.url().endsWith("/missing/")) errors.push(r.url());
    });
    async function check(title) {
      await page.getByRole("heading", {level: 1, name: title}).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
    }
    await page.goto("./");
    await check(/night sky/);
    if (process.env.CAPTURE) await page.screenshot({path: `${process.env.CAPTURE}-${width}.png`});
    await page.locator(".button").click();
    await check("Star atlas");
    await page.fill("#filter", "ori");
    await page.locator('.groups a[href$="/Ori/"]').click();
    await check("Orion");
    await page.waitForFunction(() => history.state?.page);
    await page.evaluate(() => { window.atlas = true });
    await page.getByText("Rigel", {exact:true}).click();
    await check("Rigel");
    await page.getByText("Compare star").click();
    await page.locator("main > div > .list a").first().click();
    await page.waitForFunction(() => document.querySelector("h1").textContent !== "Rigel");
    assert.equal(await page.evaluate(() => window.atlas), true);
    await page.locator("aside").getByText("Rigel").waitFor();
    await page.goto("atlas/Ori/?ref=launch#main");
    await page.waitForFunction(() => history.state?.page);
    assert.equal(page.url(), baseURL + "atlas/Ori/?ref=launch#main");
    await page.locator(".search").click();
    await page.fill("#query", "32349");
    await page.getByText(/Sirius · Canis Major/).click();
    await check("Sirius");
    await page.fill("#latitude", "80");
    await page.getByText(/Below the horizon/).waitFor();
    await page.fill("#latitude", "-35");
    await page.getByText(/Highest point: 71.7°/).waitFor();
    await page.locator(".search").click();
    await page.fill("#query", "moonlight");
    await page.getByText("Where moonlight ends").click();
    await check("Where moonlight ends");
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
    if (width < 850) await page.click("#toggle");
    await page.locator("#menu").getByText("Sky charts").click();
    await check("January sky");
    await page.getByText("35° South").click();
    await page.getByText(/February →/).click();
    await check("February sky");
    assert(page.url().endsWith("/sky/2/south/"));
    assert(await page.locator(".chart circle").count() > 1000);
    await page.goto("journal/");
    await page.getByText("Older →").click();
    await check("Journal");
    assert(page.url().endsWith("/journal/page/2/"));
    assert.equal((await page.goto("missing/")).status(), 404);
    await check("Page not found");
    assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(`Browser checks passed: ${baseURL}`);
} finally {
  await browser.close();
}
