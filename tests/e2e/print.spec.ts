import { expect, test } from "@playwright/test";

test.describe("print / save pdf", () => {
  test("print button calls window.print and shows a print-only document", async ({ page }) => {
    // headless chromium has no print dialog; count the calls instead
    await page.addInitScript(() => {
      const w = window as unknown as { printCalls: number };
      w.printCalls = 0;
      window.print = () => {
        w.printCalls += 1;
      };
    });
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.screenshot({ path: "audit/task49-app-before.png" });

    await page.getByRole("button", { name: "Share / Export" }).click();
    // the aria-label is the accessible name of the button
    await page.getByRole("button", { name: "Print or save the plan as PDF" }).click();

    await expect.poll(() => page.evaluate(() => (window as unknown as { printCalls: number }).printCalls)).toBe(1);
    // the modal closes so the print document is the only visible content
    await expect(page.getByRole("dialog", { name: "Share and export" })).toHaveCount(0);

    // A second print with an unchanged plan must still fire: the stage data URL
    // is identical, so the image state alone cannot signal "print again"
    await page.getByRole("button", { name: "Share / Export" }).click();
    await page.getByRole("button", { name: "Print or save the plan as PDF" }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { printCalls: number }).printCalls))
      .toBe(2);

    const doc = page.locator(".print-doc");
    await expect(doc.locator("h1")).toHaveText("Untitled board");
    await expect(doc).toContainText("m²");
    // the plan raster is a PNG data URL captured from the Konva stage
    await expect(doc.locator("img")).toHaveAttribute("src", /^data:image\/png/);

    // print media: doc visible, app UI hidden
    await page.emulateMedia({ media: "print" });
    await expect(doc).toBeVisible();
    await expect(doc.locator("img")).toBeVisible();
    await expect(page.locator(".app")).toBeHidden();
    await page.screenshot({ path: "audit/task49-print-doc.png", fullPage: true });

    // screen media: doc hidden again, app restored
    await page.emulateMedia({ media: "screen" });
    await expect(doc).toBeHidden();
    await expect(page.locator(".app")).toBeVisible();
    await page.screenshot({ path: "audit/task49-app-after.png" });
  });
});
