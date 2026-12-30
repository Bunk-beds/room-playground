import { expect, test } from "@playwright/test";
import { addCatalogItem } from "./helpers";

test("selection bar shows the skirting-aware wall gap; exempt items show none", async ({ page }) => {
  await page.goto("/");
  await addCatalogItem(page); // findFreeSpot lands the bed flush at the skirting face
  await expect(page.getByText(/wall gap:/)).toHaveCount(0);

  // Rotating 90 degrees leaves a real gap to the nearest wall face.
  await page.getByRole("button", { name: "Rotate 90 degrees clockwise" }).click();
  await expect(page.getByText(/wall gap: \d+/)).toBeVisible();

  // Rugs lie flat on the floor: exempt from the skirting stop, so no gap line.
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await page.getByRole("button", { name: /STOCKSUND flatweave rug/ }).first().click();
  await expect(page.getByText(/wall gap:/)).toHaveCount(0);
});