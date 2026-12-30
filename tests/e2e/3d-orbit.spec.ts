import { expect, test, type Page } from "@playwright/test";
import { addCatalogItem } from "./helpers";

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

async function settleCam(page: Page) {
  let last: number[] | null = null;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const cur = await page.evaluate(() => (window as unknown as { __rpCam3d: number[] }).__rpCam3d);
    if (last && Math.hypot(cur[0]! - last[0]!, cur[1]! - last[1]!, cur[2]! - last[2]!) < 0.001) return cur;
    last = cur;
    await page.waitForTimeout(120);
  }
  return last!;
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
    await page.getByRole("button", { name: "3D View" }).click();
    await expect(page.locator('div[aria-label="3D Three.js room view"] canvas')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    await expectOrbit(page, 0.25, 0.25, "empty-space orbit");
  });

  test("orbit still works after grabbing furniture", async ({ page }) => {
    await page.goto("/");
    await addCatalogItem(page);
    await page.getByRole("button", { name: "3D View" }).click();
    await expect(page.locator('div[aria-label="3D Three.js room view"] canvas')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    await dragOnCanvas(page, 0.5, 0.5); // grab furniture (select / move) first
    await expectOrbit(page, 0.25, 0.25, "orbit after furniture grab");
  });

  test("selecting furniture does not snap the camera back", async ({ page }) => {
    await page.goto("/");
    await addCatalogItem(page);
    await page.getByRole("button", { name: "3D View" }).click();
    const canvas = page.locator('div[aria-label="3D Three.js room view"] canvas');
    await expect(canvas).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_000);

    await dragOnCanvas(page, 0.25, 0.25); // orbit away from the default camera
    // OrbitControls damping settles per-frame; poll until the camera is still
    // (a fixed wait is flaky on low-fps headless runs).
    const camBefore = await settleCam(page);

    const box = await canvas.boundingBox();
    if (!box) throw new Error("3D canvas has no bounding box");
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(500);
    await expect(page.getByLabel("Rotation angle in degrees")).toBeVisible();

    const camAfter = await page.evaluate(() => (window as unknown as { __rpCam3d: number[] }).__rpCam3d);
    const [bx = 0, by = 0, bz = 0] = camBefore;
    const [ax = 0, ay = 0, az = 0] = camAfter;
    const drift = Math.hypot(ax - bx, ay - by, az - bz);
    expect(drift).toBeLessThan(0.05);
  });
});
