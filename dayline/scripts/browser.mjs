import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const baseURL = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 880 } });
    page.setDefaultTimeout(6000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", r => {
      if (r.status() >= 400 && !r.url().endsWith("/absent/")) errors.push(r.url());
    });
    async function check(name) {
      await page.getByRole("heading", { level: 1, name }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
    }
    await page.goto("./");
    await check(/One train/);
    await page.click("#swap");
    assert.equal(await page.inputValue("#start"), "142");
    assert.equal(await page.inputValue("#end"), "127");
    await page.selectOption("#start", "701");
    await page.selectOption("#end", "711");
    assert(await page.isDisabled("#swap"));
    await page.selectOption("#start", "723");
    await page.selectOption("#end", "701");
    await page.click("#planner button[type=submit]");
    await check(/Grand Central.*Flushing/);
    await page.waitForFunction(() => history.state?.page);
    assert.equal(page.url(), baseURL + "ride/723/701/");
    await page.click("#save");
    await page.click("#more");
    assert.equal(await page.locator("tbody tr").count(), 24);
    await page.selectOption("[name=order]", "arrive");
    const times = await page.locator("tbody td:nth-child(3)").allTextContents();
    assert.deepEqual(times, [...times].sort());
    await page.fill("[name=time]", "00:00");
    await page.selectOption("[name=day]", "1");
    const late = await page.locator("tbody tr").first().locator("td").nth(1).textContent();
    assert(late.startsWith("24:"), late);
    const [download] = await Promise.all([
      page.waitForEvent("download"), page.locator("tbody button").first().click(),
    ]);
    const event = await readFile(await download.path(), "utf8");
    assert(event.includes(`DTSTART:20261217T05${late.slice(3).replace(":", "")}Z`));
    assert(event.endsWith("END:VCALENDAR\r\n"));
    await page.evaluate(() => { window.timetable = true });
    await page.locator("tbody tr a").first().click();
    await check(/Flushing/);
    await page.locator("#s723.selected").waitFor();
    assert.match(await page.textContent("#s701"), /Exit: Flushing/);
    assert.equal(await page.locator("circle.boarding").count(), 2);
    assert.equal(await page.evaluate(() => window.timetable), true);
    await page.goBack();
    await page.waitForSelector("#rides");
    assert.equal(await page.inputValue("[name=order]"), "arrive");
    assert.equal(await page.inputValue("[name=time]"), "00:00");
    await page.goForward();
    await page.locator("#s723.selected").waitFor();
    const train = page.url();
    await page.reload();
    await page.locator("#s723.selected").waitFor();
    assert.equal(page.url(), train);
    assert.match(await page.textContent("#s701"), /Exit: Flushing/);
    assert.equal(await page.locator("circle.boarding").count(), 2);
    if (width === 375) await page.click("#menu");
    await page.locator("#links").getByText("Saved").click();
    await page.reload();
    await page.locator("#saved a").waitFor();
    assert.equal(await page.locator("#saved a").getAttribute("href"), baseURL + "ride/723/701/");
    await page.getByText("Remove").click();
    await page.getByText("No saved rides yet.").waitFor();
    await page.click(".search");
    await page.fill("#query", "South Ferry");
    await page.locator('#results a[href$="/stations/142/"]').click();
    await check("South Ferry");
    await page.goto("stations/");
    await page.fill("#filter","Times Sq");
    assert.equal(await page.locator("#directory a:visible").count(), 2);
    await page.goto("walks/");
    await check("City guides");
    await page.getByText("Older →").click();
    assert.equal(page.url(), baseURL + "guides/page/2/");
    await page.goto("guides/waterfront/");
    await check("The harbor from the Battery");
    await page.locator("article img").evaluate(image => image.decode());
    await page.goto("handbook/data/downloads/");
    await check("Use a departure board");
    assert.equal((await page.goto("absent/")).status(), 404);
    await check("Page not found");
    await page.close();
  }
  const plain = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await plain.goto("ride/127/142/");
  assert.equal(await plain.locator("tbody tr").count(), 231);
  assert.deepEqual(errors, []);
  console.log(`Browser checks passed: ${baseURL}`);
} finally {
  await browser.close();
}
