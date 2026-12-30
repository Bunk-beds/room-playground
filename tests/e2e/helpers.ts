import { expect, type Page } from "@playwright/test";

/** Screen position of a room-space (mm) point, derived from the live plan the
 *  same way the canvas fit() does: room centred, padded, uniform scale. */
export async function mmToScreen(page: Page, mmX: number, mmY: number) {
  const canvas = page.locator("canvas").first();
  const box = (await canvas.boundingBox())!;
  const view = await page.evaluate(() => window.__rpView!);
  return {
    x: box.x + view.x + mmX * view.scale,
    y: box.y + view.y + mmY * view.scale,
  };
}

/** Open the catalog, click the first item button matching `name`, close the sheet. */
export async function addCatalogItem(page: Page, name: RegExp = /MALM bed/i) {
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await expect(page.getByLabel("Furniture catalog")).toBeVisible();
  // the catalog loads async on first open; wait for the list before clicking
  await expect(page.locator(".catalog-item").first()).toBeVisible();
  await page.getByRole("button", { name }).first().click();
  // adding closes the sheet automatically; close it only if it is still open
  const close = page.getByRole("button", { name: "Close catalog" });
  if (await close.isVisible().catch(() => false)) await close.click();
}

export const wallCount = (page: Page) =>
  page.evaluate(() => window.__rpPlan!.walls.length);

export const furniture = (page: Page) =>
  page.evaluate(() => window.__rpPlan!.furniture);

export const furnitureCount = (page: Page) =>
  page.evaluate(() => window.__rpPlan!.furniture.length);

export const furnitureLabels = (page: Page) =>
  page.evaluate(() => window.__rpPlan!.furniture.map((f) => f.label));