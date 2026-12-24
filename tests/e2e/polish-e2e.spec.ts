import { expect, test, type Page } from "@playwright/test";

/** Add the first catalog item (a MALM bed) and close the sheet; it stays selected. */
async function addFirstCatalogItem(page: Page) {
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await page.getByRole("button", { name: /MALM bed/i }).first().click();
  await page.getByRole("button", { name: "Close catalog" }).click();
  await expect(page.getByText(/Selected: MALM bed/i)).toBeVisible();
}

const furniture = (page: Page) => page.evaluate(() => window.__rpPlan!.furniture);

test.describe("polish interactions", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
  });

  test("arrow keys nudge the selected item by 50mm with snap on", async ({ page }) => {
    await addFirstCatalogItem(page);
    const [item] = await furniture(page);
    expect(item!.label).toMatch(/MALM bed/i);

    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(
      (before) => window.__rpPlan!.furniture[0]!.xMm === before + 50,
      item!.xMm,
    );
    await page.keyboard.press("ArrowUp");
    await page.waitForFunction(
      (before) => {
        const f = window.__rpPlan!.furniture[0]!;
        return f.yMm === before - 50;
      },
      item!.yMm,
    );
    // xMm stayed where the right-nudge left it
    const after = await furniture(page);
    expect(after[0]!.xMm).toBe(item!.xMm + 50);
  });

  test("Ctrl+D duplicates the selected item", async ({ page }) => {
    await addFirstCatalogItem(page);
    expect((await furniture(page)).length).toBe(1);

    await page.keyboard.press("Control+d");
    await page.waitForFunction(() => window.__rpPlan!.furniture.length === 2);
    // selection is not exposed on the hook; two items sharing the label prove the copy
    const items = await furniture(page);
    expect(items.filter((f) => /MALM bed/i.test(f.label))).toHaveLength(2);
    await expect(page.getByRole("status").filter({ hasText: /Duplicated/ })).toBeVisible();
  });

  test("toasts announce Added and Removed", async ({ page }) => {
    await addFirstCatalogItem(page);
    await expect(page.getByRole("status").filter({ hasText: /Added/ })).toBeVisible();

    await page.keyboard.press("Delete");
    await expect(page.getByRole("status").filter({ hasText: /Removed/ })).toBeVisible();
    expect((await furniture(page)).length).toBe(0);
  });

  test("Grid rail button toggles aria-pressed", async ({ page }) => {
    const grid = page.getByRole("button", { name: "Grid", exact: true });
    await expect(grid).toHaveAttribute("aria-pressed", "false");
    await grid.click();
    await expect(grid).toHaveAttribute("aria-pressed", "true");
    await grid.click();
    await expect(grid).toHaveAttribute("aria-pressed", "false");
  });

  test("empty hint shows on a fresh board and disappears after adding an item", async ({ page }) => {
    const hint = page.locator(".empty-hint");
    await expect(hint).toBeVisible();
    expect((await furniture(page)).length).toBe(0);

    await addFirstCatalogItem(page);
    await expect(hint).toBeHidden();
  });
});