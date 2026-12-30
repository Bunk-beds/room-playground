import { expect, test } from "@playwright/test";
import { addCatalogItem, furniture, mmToScreen } from "./helpers";

// W3-C: the selected item's rotate badge shows a grab cursor on hover and
// drag-rotates with the 15-degree magnetic snap. The degree ring and hint
// text are canvas-drawn; screenshot evidence lives in audit/w3c-*.png.
test("rotate badge: grab cursor on hover, drag snaps to 15 degrees", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await addCatalogItem(page, /MALM bed/i);

  const item = (await furniture(page))[0]!;
  // the badge sits above the item's back edge, which the floating SelectionBar
  // can cover right after placement; move the item into open canvas first
  const center = await mmToScreen(page, item.xMm, item.yMm);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x, center.y + 180, { steps: 5 });
  await page.mouse.up();
  // wait for the drag commit to land in the plan before reading positions
  await expect
    .poll(async () => (await furniture(page))[0]!.yMm, { timeout: 5000 })
    .not.toBe(item.yMm);

  const moved = (await furniture(page))[0]!;
  // badge sits depthMm/2 + 330 above the item center at rotation 0
  const r = moved.depthMm / 2 + 330;
  const badge = await mmToScreen(page, moved.xMm, moved.yMm - r);
  // a point r out to the right of the item center is exactly 90 degrees
  const target = await mmToScreen(page, moved.xMm + r, moved.yMm);

  await page.mouse.move(badge.x, badge.y);
  await page.waitForTimeout(200);
  // cursor is set inline on the Konva container and inherits to the canvas
  const cursor = await page.locator("canvas").first().evaluate((c) => getComputedStyle(c).cursor);
  expect(cursor).toBe("grab");

  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 8 });
  await page.mouse.up();

  await expect
    .poll(async () => (await furniture(page))[0]!.rotationDeg, { timeout: 5000 })
    .not.toBe(0);
  const after = (await furniture(page))[0]!;
  expect(after.rotationDeg % 15).toBe(0);
  expect(after.rotationDeg).toBe(90);
});
