import { expect, test } from "@playwright/test";

/** Screen position of a room-space (mm) point, derived from the live plan the
 *  same way the canvas fit() does: room centred, padded, uniform scale. */
async function mmToScreen(page: import("@playwright/test").Page, mmX: number, mmY: number) {
  const canvas = page.locator("canvas").first();
  const box = (await canvas.boundingBox())!;
  const view = await page.evaluate(() => window.__rpView!);
  return {
    x: box.x + view.x + mmX * view.scale,
    y: box.y + view.y + mmY * view.scale,
  };
}

test.describe("element selection parity", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.waitForTimeout(150); // let the initial fit() settle
  });

  test("clicking a door on the canvas opens its editor in ElementsPanel", async ({ page }) => {
    // quick-add drops a door centred on the top wall, clear of the canvas FAB
    await page.getByRole("button", { name: "+ Door" }).click();
    await page.waitForFunction(() => window.__rpPlan!.architecturalElements.length === 3);
    const doorId = await page.evaluate(
      () => window.__rpPlan!.architecturalElements.find((e) => e.widthMm === 900)!.id,
    );

    // midpoint of the door along its wall, in room mm
    const mid = await page.evaluate((id) => {
      const plan = window.__rpPlan!;
      const el = plan.architecturalElements.find((e) => e.id === id)!;
      const wall = plan.walls.find((w) => w.wallId === el.wallId)!;
      const len = Math.hypot(wall.endMm.x - wall.startMm.x, wall.endMm.y - wall.startMm.y);
      const t = ((el.offsetMm ?? 0) + el.widthMm / 2) / len;
      return {
        x: wall.startMm.x + (wall.endMm.x - wall.startMm.x) * t,
        y: wall.startMm.y + (wall.endMm.y - wall.startMm.y) * t,
      };
    }, doorId);
    const pt = await mmToScreen(page, mid.x, mid.y);
    await page.mouse.click(pt.x, pt.y);

    // the ElementsPanel editor opens for the clicked door
    await expect(page.getByLabel("Door type")).toBeVisible();

    // the offset control reflects the door's live offset (mm)
    const offset = page.getByLabel(/Offset along wall/);
    const planOffset = await page.evaluate(
      (id) => window.__rpPlan!.architecturalElements.find((e) => e.id === id)!.offsetMm,
      doorId,
    );
    expect(Number(await offset.inputValue())).toBe(planOffset);

    // editing the offset updates the plan
    await offset.fill("800");
    await page.waitForFunction(
      (id) => window.__rpPlan!.architecturalElements.find((e) => e.id === id)!.offsetMm === 800,
      doorId,
    );
  });
});