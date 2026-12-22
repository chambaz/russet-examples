import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const width of [1380, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 880 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(8000);
    await page.goto(process.argv[2]);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (process.env.PREVIEW && width === 1380)
      await page.screenshot({ path: process.env.PREVIEW });
    await page.getByText("Read the photo essay").click();
    await page.waitForFunction(() => history.state?.page);
    await page.getByText("Large type").click();
    await page.evaluate(() => { window.reader = true });
    const reading = page.getByRole("navigation", { name: "Continue reading" });
    assert.equal(await reading.locator('[rel="prev"]').count(), 0);
    await reading.locator('[rel="next"]').click();
    await page.waitForURL(process.argv[2] + "issue/focus/");
    await reading.locator('[rel="prev"]').click();
    await page.waitForURL(process.argv[2] + "issue/reflection/");
    assert.equal(await page.evaluate(() => window.reader), true);
    await page.locator("figure button").first().click();
    await page.keyboard.press("ArrowRight");
    assert.match(
      await page.locator("dialog img").getAttribute("src"),
      /264918/,
    );
    await page.keyboard.press("Escape");
    await page.getByText("Plate 264940").click();
    await page.getByText("More by").click();
    await page.locator("#results a").first().waitFor();
    await page.fill("#query", "Sir John Herschel");
    await page.locator("#results a[href$='/archive/282065/']").click();
    await page.waitForFunction(() => /Herschel/.test(document.title));
    assert.equal(await page.evaluate(() => window.reader), true);
    assert.equal(await page.getByText("Large type").getAttribute("aria-pressed"), "true");
    await page.locator("main img").evaluate((img) => img.decode());
    await page.goBack();
    await page.locator("#query").waitFor();
    assert.equal(await page.inputValue("#query"), "Sir John Herschel");
    // This ordinary record links back into Inertia through a full document visit.
    await page.goto(process.argv[2] + "archive/259681/");
    await page.getByText("More by Carleton E. Watkins").click();
    await page.locator("#results a").first().waitFor();
    assert.equal(await page.inputValue("#query"), "Carleton E. Watkins");
    await page.reload();
    await page.locator("#results a").first().waitFor();
    assert.equal(await page.inputValue("#query"), "Carleton E. Watkins");
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
}
