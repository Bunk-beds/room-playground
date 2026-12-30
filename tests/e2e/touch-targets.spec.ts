import { expect, test } from "@playwright/test";
import { addCatalogItem } from "./helpers";

async function selectMalMBed(page: import("@playwright/test").Page) {
  await page.goto("/");
  await addCatalogItem(page);
}

test.describe("selection bar layout", () => {
  // A7 ruling: the full item label takes precedence over the old one-line
  // layout, so at 1440 the bar may wrap to two lines (Delete on row 2).
  // All controls stay visible and tappable; the 44px touch-target test below
  // guards usability. Below 1440 it wraps gracefully, unchanged.
  test.use({ viewport: { width: 1440, height: 900 } });
  test("selection bar wraps to at most two lines on desktop", async ({ page }) => {
    await selectMalMBed(page);

    const bar = page.locator(".selection-bar");
    await expect(bar).toBeVisible();
    const box = (await bar.boundingBox())!;
    expect(box.height).toBeLessThan(130);
  });
});

test.describe("touch targets", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test("touch targets are at least 44px", async ({ page }) => {
    await selectMalMBed(page);

    const targets = [
      ...(await page.locator(".selection-bar button").all()),
      ...(await page.locator(".quick-add").all()),
      ...(await page.locator('button[aria-label^="Remove "]').all()),
    ];
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      const box = (await target.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
});
