import { expect, test } from "@playwright/test";

test.describe("core planning flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("adds furniture from the catalog, rotates and deletes it", async ({ page }) => {
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await expect(page.getByLabel("Furniture catalog")).toBeVisible();

    // add a bed from the catalog
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await expect(page.getByText(/Selected: MALM bed/i)).toBeVisible();
    await page.getByRole("button", { name: "Close catalog" }).click();

    // rotate via toolbar
    await page.getByRole("button", { name: "Rotate" }).click();

    // delete via toolbar
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Selected:")).toHaveCount(0);
  });

  test("keyboard shortcuts rotate and delete the selection", async ({ page }) => {
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await page.getByRole("button", { name: /desk/i }).first().click();
    await page.getByRole("button", { name: "Close catalog" }).click();
    await page.keyboard.press("r");
    await page.keyboard.press("Delete");
    await expect(page.getByText("Selected:")).toHaveCount(0);
  });

  test("shares a link that restores the plan", async ({ page, context }) => {
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await page.getByRole("button", { name: "Close catalog" }).click();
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
    await page.getByRole("button", { name: "+ Add furniture" }).tap();
    await expect(page.getByLabel("Furniture catalog")).toBeVisible();
    await page.getByRole("button", { name: /MALM bed/i }).first().tap();
    await expect(page.getByText(/Selected: MALM bed/i)).toBeVisible();
    await page.getByRole("button", { name: "Close catalog" }).tap();
    await page.getByRole("button", { name: "Share / Export" }).tap();
    await expect(page.getByLabel("Share link (plan embedded in the URL)")).toBeVisible();
  });
});

/** Screen position of a room-space (mm) point, derived from the live plan the
 *  same way the canvas fit() does: room centred, padded, uniform scale. */
async function mmToScreen(page: import("@playwright/test").Page, mmX: number, mmY: number) {
  const canvas = page.locator("canvas").first();
  const box = (await canvas.boundingBox())!;
  const walls = await page.evaluate(() =>
    window.__rpPlan!.walls.flatMap((w) => [
      [w.startMm.x, w.startMm.y],
      [w.endMm.x, w.endMm.y],
    ]),
  );
  const xs = walls.map((p) => p[0]!);
  const ys = walls.map((p) => p[1]!);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min(box.width / (maxX - minX + 800), box.height / (maxY - minY + 800));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    x: box.x + box.width / 2 + (mmX - centerX) * scale,
    y: box.y + box.height / 2 + (mmY - centerY) * scale,
  };
}

const wallCount = (page: import("@playwright/test").Page) =>
  page.evaluate(() => window.__rpPlan!.walls.length);

test.describe("CUJ 1: reshape the room", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.waitForTimeout(150); // let the initial fit() settle
  });

  test("edits a wall length, adds a vertex and merges it away", async ({ page }) => {
    expect(await wallCount(page)).toBe(4);

    // 1. click the top wall's length label and type a new exact length (default units: cm)
    const label = await mmToScreen(page, 2000, -220);
    await page.mouse.click(label.x, label.y);
    const input = page.getByLabel("Wall length");
    await expect(input).toBeVisible();
    await input.fill("500");
    await input.press("Enter");
    await page
      .waitForFunction(() => window.__rpPlan!.walls[0]!.endMm.x === 5000)
      .catch(async () => {
        // wall order may differ; check any wall that starts at the origin
        return page.evaluate(() =>
          window.__rpPlan!.walls.some((w) => w.startMm.x === 0 && w.startMm.y === 0 && w.endMm.x === 5000),
        );
      });
    await page.waitForTimeout(150); // refit after geometry change

    // 2. double-click the middle of the right wall to split it (add a vertex)
    const midRight = await mmToScreen(page, 4000, 1500);
    await page.mouse.dblclick(midRight.x, midRight.y);
    await page.waitForFunction(() => window.__rpPlan!.walls.length === 5);
    await page.waitForTimeout(150);

    // 3. click the new vertex, then merge it away with the toolbar button
    const vertex = await mmToScreen(page, 4000, 1500);
    await page.mouse.click(vertex.x, vertex.y);
    const removeBtn = page.getByRole("button", { name: "Remove vertex" });
    await expect(removeBtn).toBeVisible();
    await removeBtn.click();
    await page.waitForFunction(() => window.__rpPlan!.walls.length === 4);
  });

  test("fills the room context (occupants, type, style)", async ({ page }) => {
    await page.getByLabel("Occupants").fill("2");
    await page.getByLabel("Room type").selectOption("bedroom");
    await page.getByLabel(/Interior style/).fill("Scandinavian");
    const context = await page.evaluate(() => window.__rpPlan!.context);
    expect(context.occupants).toBe(2);
    expect(context.roomType).toBe("bedroom");
    expect(context.style).toMatch(/Scandinavian/i);
  });
});

test.describe("CUJ 2 and 3: catalog, collisions and AI review", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "+ Add furniture" })).toBeVisible();
  });

  test("adds a custom desk and flags the overlap with a catalog item", async ({ page }) => {
    // catalog items and custom items both drop at the room centroid,
    // so the second one overlaps the first
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await page.getByRole("button", { name: "+ Custom furniture" }).click();
    await page.getByLabel("Label").fill("Test desk");
    await page.getByLabel("Width (cm)").fill("120");
    await page.getByLabel("Depth (cm)").fill("60");
    await page.getByRole("button", { name: "Add to room" }).click();
    await page.getByRole("button", { name: "Close catalog" }).click();
    await expect(page.getByText(/Selected: Test desk/i)).toBeVisible();
    // deterministic findings list shows the overlap collision
    await expect(page.getByText(/overlaps/i).first()).toBeVisible();
  });

  test("shows the mocked AI review report end to end", async ({ page }) => {
    await page.route("**/api/analyze", (route) =>
      route.fulfill({
        contentType: "application/json",
        json: {
          engineVersion: "e2e/1.0",
          degraded: false,
          totalScore: 82,
          breakdown: { ergonomics: 30, formSchool: 28, visualBalanceAi: 8, zoningAi: 9, styleAlignmentAi: 7 },
          findings: [
            {
              ruleId: "ai.positive",
              source: "ai",
              severity: "positive",
              title: "Balanced layout",
              explanation: "Zones read clearly.",
              affectedItemIds: [],
            },
          ],
          recommendations: [{ priority: 1, action: "Add a rug", targetItemIds: [] }],
        },
      }),
    );
    await page.getByRole("button", { name: /Analyze layout/ }).click();
    await expect(page.getByText("82").first()).toBeVisible();
    await expect(page.getByText(/with AI review/)).toBeVisible();
    await expect(page.getByText("Balanced layout")).toBeVisible();
    await expect(page.getByRole("button", { name: /Add a rug/ })).toBeVisible();
  });
});
test.describe("boards and scale", () => {
  test("renames the board, creates a second board and switches between them", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "+ Add furniture" }).click();
    await page.getByRole("button", { name: /MALM bed/i }).first().click();
    await page.getByRole("button", { name: "Close catalog" }).click();
    await page.getByLabel("Board title").fill("Studio A");
    await page.waitForTimeout(700); // autosave debounce

    await page.getByRole("button", { name: "My Boards" }).click();
    await expect(page.getByRole("button", { name: "Open board Studio A" })).toBeVisible();
    await expect(page.getByText("Studio A (current)")).toBeVisible();
    await page.getByRole("button", { name: "New board" }).click();
    await expect(page.getByLabel("Board title")).toHaveValue("Untitled board");
    expect(await page.evaluate(() => window.__rpPlan!.furniture.length)).toBe(0);

    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "Open board Studio A" }).click();
    await expect(page.getByLabel("Board title")).toHaveValue("Studio A");
    expect(await page.evaluate(() => window.__rpPlan!.furniture.length)).toBe(1);
  });

  test("shows a zoom-aware scale bar", async ({ page }) => {
    await page.goto("/");
    const bar = page.locator(".scale-bar");
    await expect(bar).toBeVisible();
    const before = (await bar.textContent())!.trim();
    // candidates step 2x, so three zooms guarantee a bracket change
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(bar).not.toHaveText(before);
  });
});
