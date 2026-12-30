import { expect, test } from "@playwright/test";
import { addCatalogItem } from "./helpers";

// Drag-time collision feedback: dragging a furniture item over another obstacle
// item in 3D shows an "Overlaps <label>" hint (DOM, assertable mid-drag).
test("dragging furniture onto another item shows the overlap hint", async ({ page }) => {
  await page.goto("/");
  await addCatalogItem(page); // MALM bed
  await addCatalogItem(page, /NORDLI bedside/i);
  await page.getByRole("button", { name: "3D View" }).click();
  const canvas = page.locator('div[aria-label="3D Three.js room view"] canvas');
  await expect(canvas).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1_000); // let the default camera settle

  const box = (await canvas.boundingBox())!;
  // The App also has a role="status" toast region, so match the hint by text.
  const hint = page.getByText(/^Overlaps /);

  // Find a screen point that grabs furniture: the cursor switches to "grabbing"
  // only when the pointerdown raycast hits a furniture group.
  const probes: Array<[number, number]> = [
    [0.57, 0.6],
    [0.5, 0.5],
    [0.45, 0.45],
    [0.55, 0.5],
    [0.5, 0.4],
    [0.4, 0.5],
    [0.6, 0.45],
    [0.45, 0.6],
  ];
  let grab = { x: 0, y: 0 };
  let grabbed = false;
  for (const [fx, fy] of probes) {
    grab = { x: box.x + box.width * fx, y: box.y + box.height * fy };
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await page.mouse.move(grab.x + 3, grab.y + 3);
    grabbed = await page.evaluate(() => {
      const el = document.querySelector('div[aria-label="3D Three.js room view"] canvas');
      return (el as HTMLCanvasElement | null)?.style.cursor === "grabbing";
    });
    if (grabbed) break;
    await page.mouse.up();
    await page.waitForTimeout(200);
  }
  expect(grabbed, "a furniture item should be grabbable near the room centre").toBe(true);
  grab = { x: grab.x + 3, y: grab.y + 3 };

  // Sweep the grabbed item across the middle of the room; the other item was
  // placed within a ring step of this one, so the sweep must cross it. Both
  // directions: the free-spot search puts the second item east of the first,
  // but the probe may grab either one.
  let hinted = false;
  const sweep: Array<[number, number]> = [];
  for (let i = 1; i <= 10; i++) sweep.push([i * 8, 0]); // east
  for (let i = 1; i <= 40; i++) sweep.push([80 - i * 12, 0]); // west
  for (let i = 1; i <= 8; i++) sweep.push([-400, i * 15]); // south
  for (let i = 1; i <= 40; i++) sweep.push([-400 + i * 12, 120]); // east again
  for (let i = 7; i >= 0; i--) sweep.push([80, i * 15]); // north
  for (const [dx, dy] of sweep) {
    await page.mouse.move(grab.x + dx, grab.y + dy);
    if (await hint.isVisible().catch(() => false)) {
      hinted = true;
      break;
    }
  }
  expect(hinted, "dragging over another item should show the overlap hint").toBe(true);
  await expect(hint).toContainText("Overlaps");
  await page.screenshot({ path: "audit/3d-collision-hint.png" });
  await page.mouse.up();
  // The hint is drag-time feedback only; the drop commit path is unchanged.
  await expect(hint).toBeHidden();
});
