import { expect, test } from "@playwright/test";

async function selectMalMBed(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await page.getByRole("button", { name: /MALM bed/i }).first().click();
  await page.getByRole("button", { name: "Close catalog" }).click();
}

test.describe("selection bar layout", () => {
  // One-line design width is 1440 (styles.css ".selection-bar"); below that the
  // 9-control bar wraps to two lines gracefully, all controls stay visible.
  test.use({ viewport: { width: 1440, height: 900 } });
  test("selection bar stays one line on desktop", async ({ page }) => {
    await selectMalMBed(page);

    const bar = page.locator(".selection-bar");
    await expect(bar).toBeVisible();
    const box = (await bar.boundingBox())!;
    expect(box.height).toBeLessThan(70);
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
