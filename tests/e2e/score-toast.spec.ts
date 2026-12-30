import { expect, test } from "@playwright/test";
import { addCatalogItem, furniture, mmToScreen } from "./helpers";

test("committing a furniture move toasts the ergonomics delta", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(150); // let the initial fit() settle
  await addCatalogItem(page, /MALM bed/i);
  await addCatalogItem(page, /MALM bed/i);
  const [a, b] = await furniture(page);
  expect(b).toBeDefined();

  // snap off so the drop lands exactly on the other bed's centre: a guaranteed
  // overlap, which must drop the ergonomics score and toast the delta
  await page.getByRole("button", { name: "Snap" }).click();
  await page.screenshot({ path: "audit/task49-score-toast-before.png" });
  const from = await mmToScreen(page, b!.xMm, b!.yMm);
  const to = await mmToScreen(page, a!.xMm, a!.yMm);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();

  const toast = page.locator(".toast").last();
  await expect(toast).toContainText(/^Ergonomics -\d+$/);
  await page.screenshot({ path: "audit/task49-score-toast.png" });
});
