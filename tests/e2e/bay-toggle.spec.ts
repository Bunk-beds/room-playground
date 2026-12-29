import { expect, test } from "@playwright/test";

/** Screen position of a room-space (mm) point, derived from the live canvas
 *  transform (same pattern as planner.spec.ts). */
async function mmToScreen(page: import("@playwright/test").Page, mmX: number, mmY: number) {
  const canvas = page.locator("canvas").first();
  const box = (await canvas.boundingBox())!;
  const view = await page.evaluate(() => window.__rpView!);
  return {
    x: box.x + view.x + mmX * view.scale,
    y: box.y + view.y + mmY * view.scale,
  };
}

const wallCount = (page: import("@playwright/test").Page) =>
  page.evaluate(() => window.__rpPlan!.walls.length);

/** Default room is 4000x3000mm; split the right wall at its midpoint. */
async function splitRightWall(page: import("@playwright/test").Page) {
  const mid = await mmToScreen(page, 4000, 1500);
  await page.mouse.dblclick(mid.x, mid.y);
  await page.waitForFunction(() => window.__rpPlan!.walls.length === 5);
  await page.waitForTimeout(150); // the split refits the view; let it settle
}

/** Drag the new mid vertex (4000, 1500) diagonally outward, ~700 screen px. */
async function dragMidVertexOutward(page: import("@playwright/test").Page) {
  const v = await mmToScreen(page, 4000, 1500);
  await page.mouse.move(v.x, v.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(v.x + i * 70, v.y + i * 70);
  await page.mouse.up();
}

test.describe("Extend wall toggle", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.waitForTimeout(150); // let the initial fit() settle
  });

  test("toggle off (default): an outward drag only moves the vertex", async ({ page }) => {
    expect(await wallCount(page)).toBe(4);
    await splitRightWall(page);
    await dragMidVertexOutward(page);
    await page.waitForTimeout(150);
    expect(await wallCount(page)).toBe(5);
  });

  test("toggle on: an outward drag cuts an orthogonal bay", async ({ page }) => {
    const toggle = page.getByRole("button", { name: "Extend wall" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");

    expect(await wallCount(page)).toBe(4);
    await splitRightWall(page);
    await dragMidVertexOutward(page);
    // the mid-wall bay is a three-leg bump, so the count must grow past 5
    await page.waitForFunction(() => window.__rpPlan!.walls.length > 5);
    expect(await wallCount(page)).toBeGreaterThan(5);
  });
});
