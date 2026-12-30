import { expect, test, type Page } from "@playwright/test";

const cam3d = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rpCam3d: number[] }).__rpCam3d);

const camDist = (a: number[], b: number[]) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

async function open3D(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "3D View" }).click();
  await expect(page.locator('div[aria-label="3D Three.js room view"] canvas')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1_000);
}

test.describe("3D walk mode", () => {
  // WebGL scene under parallel e2e load runs slow on constrained machines.
  test.setTimeout(60_000);
  test("Walk lifts the camera to eye height, moves with W, and restores orbit exactly", async ({ page }) => {
    await open3D(page);
    const canvas = page.locator('div[aria-label="3D Three.js room view"] canvas');
    const orbitCam = await cam3d(page);
    const orbitShot = await canvas.screenshot();

    const walkBtn = page.getByRole("button", { name: "Walk mode" });
    await walkBtn.click();
    await expect(walkBtn).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(300);

    const walkCam = await cam3d(page);
    expect(walkCam[1]).toBeCloseTo(1.6, 1);
    expect((await canvas.screenshot()).equals(orbitShot), "walk view should differ from orbit view").toBe(false);

    // W walks forward on the floor plane
    await page.keyboard.down("w");
    await page.waitForTimeout(300);
    await page.keyboard.up("w");
    await page.waitForTimeout(200);
    const movedCam = await cam3d(page);
    expect(movedCam[1]).toBeCloseTo(1.6, 1);
    expect(camDist(movedCam, walkCam), "W should move the camera").toBeGreaterThan(0.1);

    // Drag looks around without leaving eye height
    const box = await canvas.boundingBox();
    if (!box) throw new Error("3D canvas has no bounding box");
    const lookShot = await canvas.screenshot();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + box.width * 0.5 + i * 30, box.y + box.height * 0.5);
    await page.mouse.up();
    await page.waitForTimeout(200);
    expect((await canvas.screenshot()).equals(lookShot), "drag should look around").toBe(false);
    expect((await cam3d(page))[1]).toBeCloseTo(1.6, 1);

    // Toggling Walk off restores the orbit camera exactly
    await walkBtn.click();
    await expect(walkBtn).toHaveAttribute("aria-pressed", "false");
    await page.waitForTimeout(300);
    const restored = await cam3d(page);
    expect(camDist(restored, orbitCam), "orbit camera must be restored within 0.001").toBeLessThan(0.001);
  });

  test("Reset camera ends walk mode", async ({ page }) => {
    await open3D(page);
    await page.getByRole("button", { name: "Walk mode" }).click();
    await expect(page.getByRole("button", { name: "Walk mode" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Reset camera" }).click();
    await expect(page.getByRole("button", { name: "Walk mode" })).toHaveAttribute("aria-pressed", "false");
    await page.waitForTimeout(300);
    // Back at the orbit default (well above eye height)
    expect((await cam3d(page))[1]).toBeGreaterThan(2);
  });
});
