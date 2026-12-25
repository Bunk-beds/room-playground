import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

mkdirSync("audit", { recursive: true });
const browser = await chromium.launch();

async function shot(page, name, opts = {}) {
  await page.screenshot({ path: `audit/${name}.png`, ...opts });
  console.log("shot", name);
}

async function selectItem(page) {
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await page.getByRole("button", { name: /MALM bed/i }).first().click();
  await page.getByRole("button", { name: "Close catalog" }).click();
}

// desktop light
let page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`http://localhost:${process.env.PORT ?? 4173}/`);
await page.evaluate(() => localStorage.setItem("room-playground:theme", "light"));
await page.reload();
await selectItem(page);
await shot(page, "desktop-light");
await shot(page.locator(".side"), "panels-light");

// desktop dark
await page.getByRole("button", { name: "Toggle colour theme" }).click();
await page.waitForTimeout(400);
await shot(page, "desktop-dark");
await shot(page.locator(".side"), "panels-dark");

// tablet light + dark
await page.setViewportSize({ width: 820, height: 1180 });
await page.getByRole("button", { name: "Toggle colour theme" }).click(); // back to light
await page.waitForTimeout(400);
await shot(page, "tablet-light");
await page.getByRole("button", { name: "Toggle colour theme" }).click();
await page.waitForTimeout(400);
await shot(page, "tablet-dark");

await browser.close();
console.log("done");