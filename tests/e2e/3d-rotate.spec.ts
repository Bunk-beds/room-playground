import { expect, test } from "@playwright/test";

test("3D: shift-drag rotates the item; plain drag moves it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await page.getByRole("button", { name: /MALM bed/i }).first().click();
  await page.getByRole("button", { name: "Close catalog" }).click();
  await page.getByRole("button", { name: "3D View" }).click();
  const canvas = page.locator('div[aria-label="3D Three.js room view"] canvas');
  await expect(canvas).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1_000);
  const box = await canvas.boundingBox();
  if (!box) throw new Error("3D canvas has no bounding box");
  const fx = box.x + box.width * 0.5;
  const fy = box.y + box.height * 0.5;

  // First press-release selects the item without moving it.
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(300);
  const angle = page.getByLabel("Rotation angle in degrees");
  await expect(angle).toBeVisible();
  const before = await angle.inputValue();

  // Shift-drag on the item yaws it; release commits.
  await page.keyboard.down("Shift");
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(fx + i * 15, fy);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await page.waitForTimeout(500);

  await expect(angle).not.toHaveValue(before);
  const after = Number(await angle.inputValue());
  expect(Number.isInteger(after)).toBe(true);
  expect(after).toBeGreaterThanOrEqual(0);
  expect(after).toBeLessThanOrEqual(359);

  // Plain drag moves the item and leaves the rotation unchanged.
  const posBefore = await page.evaluate(() => {
    const f = window.__rpPlan!.furniture[0]!;
    return { x: f.xMm, y: f.yMm, angle: f.rotationDeg };
  });
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(fx + i * 10, fy + i * 4);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const posAfter = await page.evaluate(() => {
    const f = window.__rpPlan!.furniture[0]!;
    return { x: f.xMm, y: f.yMm, angle: f.rotationDeg };
  });
  expect(posAfter.angle).toBe(posBefore.angle);
  expect(posAfter.x !== posBefore.x || posAfter.y !== posBefore.y).toBe(true);
});
