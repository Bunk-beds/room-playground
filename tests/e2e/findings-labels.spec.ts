import { expect, test } from "@playwright/test";
import { addCatalogItem } from "./helpers";

async function settle(page: import("@playwright/test").Page) {
  await page.waitForTimeout(400);
}

test("findings show human labels, never raw instance ids", async ({ page }) => {
  await page.goto("/");
  await addCatalogItem(page, /MALM bed/i);
  await settle(page);
  await addCatalogItem(page, /MALM bed/i);
  const titles = await page.locator(".finding .title").allInnerTexts();
  expect(titles.length).toBeGreaterThan(0);
  const idButtons = await page.locator(".finding button").allInnerTexts();
  for (const label of idButtons) {
    expect(label).not.toMatch(/^[a-z0-9]{6,}$/i);
    expect(label).not.toMatch(/^(door|window|radiator|pillar)-\d+$/i);
  }
});

test("two identical items collapse same-rule findings into one entry", async ({ page }) => {
  await page.goto("/");
  await addCatalogItem(page, /MALM bed/i);
  await settle(page);
  await addCatalogItem(page, /MALM bed/i);
  await page.waitForTimeout(300);
  const overlay = await page.getByText("overlaps", { exact: false }).count();
  expect(overlay).toBeLessThanOrEqual(1);
  // duplicate titles within the deterministic findings panel should collapse
  const titles = await page.locator(".finding .title").allInnerTexts();
  const dupTitles = titles.filter((t) => t.toLowerCase().includes("blocks a door swing"));
  expect(dupTitles.length).toBeLessThanOrEqual(1);
});
