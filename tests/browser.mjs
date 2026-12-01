import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = path.resolve("dist"),
  mimes = {
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".html": "text/html; charset=utf-8",
    ".css": "text/css",
  };
const server = http.createServer(async (req, res) => {
  try {
    const p = path.resolve(
      base,
      "." +
        new URL(req.url, "http://local").pathname.replace(/\/$/, "/index.html"),
    );
    if (!p.startsWith(base + path.sep)) throw Error("outside");
    res.setHeader(
      "Content-Type",
      mimes[path.extname(p)] || "application/octet-stream",
    );
    res.end(await fs.readFile(p));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
let b;
try {
  b = await chromium.launch({ channel: "msedge", headless: true });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1024, 768],
  ]) {
    const page = await b.newPage({
      viewport: { width, height },
      timezoneId: "America/New_York",
    });
    const urls = [],
      errors = [];
    page.on("request", (r) => urls.push(r.url()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.mockGeo = { n: 0, ok: false };
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition(g, e) {
            window.mockGeo.n++;
            window.mockGeo.ok
              ? g({ coords: { latitude: 0, longitude: 0 } })
              : e({ code: 1 });
          },
        },
      });
      window.mockOrient = 0;
      class D {}
      D.requestPermission = async () => {
        window.mockOrient++;
        return "granted";
      };
      Object.defineProperty(window, "DeviceOrientationEvent", {
        value: D,
        configurable: true,
      });
    });
    await page.goto(origin);
    await page.waitForFunction(
      () => document.querySelector("#phase").textContent.length > 0,
    );
    assert.deepEqual(
      await page.evaluate(() => [mockGeo.n, mockOrient]),
      [0, 0],
    );
    await page.locator("#time").fill("2026-12-02T06:09");
    await page.waitForFunction(
      () => document.querySelector("#alt").textContent === "56.9°",
    );
    assert.equal(await page.locator("#heading").textContent(), "南の空");
    await page.locator("#next").click();
    assert.equal(await page.locator("#time").inputValue(), "2026-12-02T07:09");
    await page.locator("#prev").click();
    assert.equal(await page.locator("#time").inputValue(), "2026-12-02T06:09");
    await page.locator("#gps").click();
    assert.match(
      await page.locator("#locStatus").textContent(),
      /取得できません/,
    );
    await page.evaluate(() => (mockGeo.ok = true));
    await page.locator("#gps").click();
    assert.equal(await page.locator("#city").inputValue(), "manual");
    assert.equal(await page.locator("#lat").inputValue(), "0.0000");
    await page.locator("#lat").fill("");
    assert.equal(await page.locator("#results").isVisible(), false);
    await page.locator("#city").selectOption("osaka");
    assert.equal(await page.locator("#results").isVisible(), true);
    await page.locator("#compass").click();
    assert.equal(await page.evaluate(() => mockOrient), 1);
    await page.evaluate(() => {
      const e = new Event("deviceorientation");
      Object.assign(e, { absolute: false, alpha: 123, beta: 0, gamma: 0 });
      window.dispatchEvent(e);
    });
    assert.match(
      await page.locator("#bearing").textContent(),
      /表示できません/,
    );
    await page.evaluate(() => {
      const e = new Event("deviceorientationabsolute");
      Object.assign(e, { absolute: true, alpha: 270, beta: 0, gamma: 0 });
      window.dispatchEvent(e);
    });
    assert.match(await page.locator("#bearing").textContent(), /90°/);
    await page.locator("#compass").click();
    assert.match(await page.locator("#bearing").textContent(), /停止/);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.ok(urls.every((u) => u.startsWith(origin + "/")));
    assert.deepEqual(errors, []);
    console.log(
      width +
        "x" +
        height +
        ": JST, GPS opt-in/denied/accepted, manual recovery, absolute/relative sensor, no external requests/overflow all pass",
    );
    await page.close();
  }
} finally {
  await b?.close();
  await new Promise((r) => server.close(r));
}
