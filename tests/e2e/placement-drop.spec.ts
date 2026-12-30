import { expect, test } from "@playwright/test";
import { addCatalogItem, furniture } from "./helpers";

test("adding two catalog items does not drop them on the same spot", async ({ page }) => {
  await page.goto("/");
  await addCatalogItem(page, /MALM bed/i);
  await addCatalogItem(page, /MALM bed/i);
  const items = await furniture(page);
  expect(items).toHaveLength(2);
  const [a, b] = items;
  const dx = Math.abs(a!.xMm - b!.xMm);
  const dy = Math.abs(a!.yMm - b!.yMm);
  expect(dx + dy).toBeGreaterThan(0);
  // not overlapping: at least the item's half-extent apart on one axis
  expect(dx > 960 || dy > 2070).toBe(true);
});

test("a single added item is not flagged as overlapping the door swing", async ({ page }) => {
  await page.goto("/");
  await addCatalogItem(page, /MALM bed/i);
  const findings = await page.locator(".finding .title").allInnerTexts();
  expect(findings.filter((t) => /overlaps|blocks a door swing/i.test(t))).toHaveLength(0);
});
