import { expect, test } from "@playwright/test";
import { addCatalogItem } from "./helpers";

// Task-44 defects 2 and 3. Defect 1 (wall-label clip) lives on the Konva
// canvas, which has no DOM nodes to assert against; it is covered by
// screenshot evidence in audit/ instead.
test.describe("task-44 UI fixes", () => {
  test("selection bar shows the full item label at desktop width", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await addCatalogItem(page);
    const title = page.locator(".selection-bar > span").first();
    await expect(title).toBeVisible();
    const expected = await page.evaluate(() => window.__rpPlan!.furniture.at(-1)!.label);
    await expect(title).toHaveText(expected);
    const fits = await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(fits, "label must not be truncated when the bar has room").toBe(true);
  });

  test("adding the same catalog item twice does not stack duplicate toasts", async ({ page }) => {
    await page.goto("/");
    // inline adds (not the helper): the second add must land inside the
    // first toast's 2400ms lifetime, and the helper's extra waits push it out
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await expect(page.locator(".catalog-item").first()).toBeVisible();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await expect(page.locator(".toast")).toHaveCount(1);
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await expect(page.locator(".catalog-item").first()).toBeVisible();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    // read immediately: toHaveCount would keep retrying until the first
    // toast expires and mask the duplicate stack
    expect(await page.locator(".toast").count(), "duplicate toast must coalesce").toBe(1);
  });

  test("toasts with different messages each dismiss on their own timer", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await expect(page.locator(".catalog-item").first()).toBeVisible();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await expect(page.locator(".catalog-item").first()).toBeVisible();
    await page.getByRole("button", { name: /LEIRVIK/i }).first().click();
    expect(await page.locator(".toast").count(), "both distinct toasts show").toBe(2);
    await page.waitForTimeout(2600);
    expect(await page.locator(".toast").count(), "every toast dismisses on its own timer").toBe(0);
  });
});
