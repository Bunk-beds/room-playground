import { expect, test } from "@playwright/test";

test("dragging selected furniture sideways rotates it and commits to the plan", async ({ page }) => {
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

  // Horizontal drag on the selected item yaws it; release commits.
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(fx + i * 15, fy);
  await page.mouse.up();
  await page.waitForTimeout(500);

  await expect(angle).not.toHaveValue(before);
  const after = Number(await angle.inputValue());
  expect(Number.isInteger(after)).toBe(true);
  expect(after).toBeGreaterThanOrEqual(0);
  expect(after).toBeLessThanOrEqual(359);
});