import { expect, test } from "@playwright/test";

async function openCatalog(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await expect(page.getByLabel("Furniture catalog")).toBeVisible();
  await expect(page.locator(".catalog-item").first()).toBeVisible();
}

const itemTexts = async (page: import("@playwright/test").Page) =>
  page.locator(".catalog-item").allTextContents();

test.describe("catalog filtering", () => {
  test.beforeEach(async ({ page }) => openCatalog(page));

  test("search narrows the list to matching items only", async ({ page }) => {
    const unfiltered = await page.locator(".catalog-item").count();
    expect(unfiltered).toBeGreaterThan(10);

    await page.getByLabel("Search catalog").fill("PAX");
    const texts = await itemTexts(page);
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.length).toBeLessThan(unfiltered);
    for (const text of texts) expect(text).toMatch(/PAX/i);
    await expect(page.getByRole("button", { name: /MALM bed/i })).toHaveCount(0);

    await page.getByLabel("Search catalog").fill("zzz-no-such-item");
    await expect(page.getByText("No items match these filters.")).toBeVisible();
    await expect(page.locator(".catalog-item")).toHaveCount(0);
  });

  test("category select filters to that category only", async ({ page }) => {
    await page.getByLabel("Filter by category").selectOption("wardrobe");
    const texts = await itemTexts(page);
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(text).toMatch(/wardrobe/);
    await expect(page.getByRole("button", { name: /MALM bed/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /PAX wardrobe/i }).first()).toBeVisible();
  });

  test("retailer select filters to that retailer only", async ({ page }) => {
    await page.getByLabel("Filter by retailer").selectOption("jysk");
    const texts = await itemTexts(page);
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(text).toMatch(/jysk ·/i);
    await expect(page.getByRole("button", { name: /IKEA/i })).toHaveCount(0);
  });

  test("max-width input filters out wider items", async ({ page }) => {
    const unfiltered = await page.locator(".catalog-item").count();
    // 50 cm: only items ≤500 mm wide survive (default units are cm)
    await page.getByLabel("Maximum width filter").fill("50");
    const texts = await itemTexts(page);
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.length).toBeLessThan(unfiltered);
    await expect(page.getByRole("button", { name: /MALM bed/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /PAX wardrobe combination, 100x58/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /PAX wardrobe combination, 50x58/i })).toBeVisible();

    await page.getByLabel("Maximum width filter").fill("1");
    await expect(page.getByText("No items match these filters.")).toBeVisible();
    await expect(page.locator(".catalog-item")).toHaveCount(0);
  });

  test("custom furniture modal rejects missing label and invalid dimensions", async ({ page }) => {
    await page.getByRole("button", { name: "+ Custom furniture" }).click();
    await expect(page.getByLabel("Add custom furniture")).toBeVisible();

    // default dimensions are valid, but no label yet
    await page.getByRole("button", { name: "Add to room" }).click();
    await expect(page.getByText("Give the item a label.")).toBeVisible();
    await expect(page.getByLabel("Add custom furniture")).toBeVisible();

    await page.getByLabel("Label").fill("Test desk");
    await page.getByLabel("Width (cm)").fill("5");
    await page.getByRole("button", { name: "Add to room" }).click();
    await expect(page.getByText("Width must be 10 to 500 cm.")).toBeVisible();
    await expect(page.getByLabel("Add custom furniture")).toBeVisible();
    await expect(page.getByText(/Selected: Test desk/i)).toHaveCount(0);
  });
});
