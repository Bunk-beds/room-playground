import { expect, test, type Page } from "@playwright/test";

async function dragOnCanvas(page: Page, fx: number, fy: number) {
  const canvas = page.locator('div[aria-label="3D Three.js room view"] canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error("3D canvas has no bounding box");
  await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(box.x + box.width * fx + i * 25, box.y + box.height * fy + i * 5);
  }
  await page.mouse.up();
  await page.waitForTimeout(600); // let OrbitControls damping settle
}

async function expectOrbit(page: Page, fx: number, fy: number, label: string) {
  const canvas = page.locator('div[aria-label="3D Three.js room view"] canvas');
  const before = await canvas.screenshot();
  await dragOnCanvas(page, fx, fy);
  const after = await canvas.screenshot();
  expect(after.equals(before), `${label}: drag should change the rendered view`).toBe(false);
}

test.describe("3D camera orbit", () => {
  test("dragging empty 3D space orbits the camera", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Toggle 3D perspective view" }).click();
    await expect(page.locator('div[aria-label="3D Three.js room view"] canvas')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    await expectOrbit(page, 0.25, 0.25, "empty-space orbit");
  });

  test("orbit still works after grabbing furniture", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await page.getByRole("button", { name: "Close catalog" }).click();
    await page.getByRole("button", { name: "Toggle 3D perspective view" }).click();
    await expect(page.locator('div[aria-label="3D Three.js room view"] canvas')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    await dragOnCanvas(page, 0.5, 0.5); // grab furniture (select / move) first
    await expectOrbit(page, 0.25, 0.25, "orbit after furniture grab");
  });
});
