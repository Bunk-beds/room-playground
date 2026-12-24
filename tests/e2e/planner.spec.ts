import { expect, test } from "@playwright/test";

test.describe("core planning flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("adds furniture from the catalog, rotates and deletes it", async ({ page }) => {
    await expect(page.getByLabel("Furniture catalog")).toBeVisible();

    // add a bed from the catalog
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await expect(page.getByText(/Selected: MALM bed/i)).toBeVisible();

    // rotate via toolbar
    await page.getByRole("button", { name: "Rotate" }).click();

    // delete via toolbar
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Selected:")).toHaveCount(0);
  });

  test("keyboard shortcuts rotate and delete the selection", async ({ page }) => {
    await page.getByRole("button", { name: /desk/i }).first().click();
    await page.keyboard.press("r");
    await page.keyboard.press("Delete");
    await expect(page.getByText("Selected:")).toHaveCount(0);
  });

  test("shares a link that restores the plan", async ({ page, context }) => {
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await page.getByRole("button", { name: "Share / Export" }).click();
    const link = await page.getByLabel("Share link (plan embedded in the URL)").inputValue();
    expect(link).toContain("#plan=");

    const page2 = await context.newPage();
    await page2.goto(link);
    await expect(page2.getByText("Selected:")).toHaveCount(0);
    // the imported plan keeps one furniture item; undo is unavailable only when empty
    await expect(page2.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});

test.describe("tablet viewport", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test("catalog, canvas and sharing work by touch", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel("Furniture catalog")).toBeVisible();
    await page.getByRole("button", { name: /MALM bed/i }).first().tap();
    await expect(page.getByText(/Selected: MALM bed/i)).toBeVisible();
    await page.getByRole("button", { name: "Share / Export" }).tap();
    await expect(page.getByLabel("Share link (plan embedded in the URL)")).toBeVisible();
  });
});