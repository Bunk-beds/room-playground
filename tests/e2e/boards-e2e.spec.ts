import { expect, test } from "@playwright/test";

const BOARDS_KEY = "room-playground:boards";
const ACTIVE_KEY = "room-playground:active-board";

test.describe("board persistence across reload", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("renaming the board title persists across page reload", async ({ page }) => {
    await page.getByLabel("Board title").fill("Renamed Kitchen 42");
    // autosave is debounced; wait for the rename to land on the active board
    await page.waitForFunction(
      ([boardsKey, activeKey, name]) => {
        const boards = JSON.parse(localStorage.getItem(boardsKey) ?? "[]") as { id: string; name: string }[];
        return boards.find((b) => b.id === localStorage.getItem(activeKey))?.name === name;
      },
      [BOARDS_KEY, ACTIVE_KEY, "Renamed Kitchen 42"] as [string, string, string],
    );

    await page.reload();
    await expect(page.getByLabel("Board title")).toHaveValue("Renamed Kitchen 42");
    const active = await page.evaluate(
      ([boardsKey, activeKey]) => {
        const boards = JSON.parse(localStorage.getItem(boardsKey) ?? "[]") as { id: string; name: string }[];
        return boards.find((b) => b.id === localStorage.getItem(activeKey))?.name;
      },
      [BOARDS_KEY, ACTIVE_KEY] as [string, string],
    );
    expect(active).toBe("Renamed Kitchen 42");
  });

  test("second board keeps its furniture and reload restores the last active board", async ({ page }) => {
    // board 1: a bed, renamed so it is identifiable in My Boards
    await addCatalogItem(page, /MALM bed/i);
    await page.getByLabel("Board title").fill("Board One");
    await waitForBoardCount(page, 1);
    await waitForStoredName(page, "Board One");

    // board 2: create, wait for autosave to persist it, then add furniture
    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "New board" }).click();
    await expect(page.getByLabel("Board title")).toHaveValue("Untitled board");
    await waitForBoardCount(page, 2);
    expect(await furniture(page)).toEqual([]);

    await addCatalogItem(page, /desk/i);
    await expect.poll(() => furnitureCount(page)).toBe(1);
    await waitForStoredFurniture(page, 1);
    const board2Labels = await furnitureLabels(page); // label is catalog-specific (e.g. "LINNMON/ADILS table")
    expect(board2Labels).toHaveLength(1);

    // switch back to board 1 and reload: board 1 and its bed are restored
    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "Open board Board One" }).click();
    await expect(page.getByLabel("Board title")).toHaveValue("Board One");
    await expect.poll(() => furnitureLabels(page)).toEqual([expect.stringMatching(/MALM bed/i)]);
    await page.reload();
    await expect(page.getByLabel("Board title")).toHaveValue("Board One");
    await expect.poll(() => furnitureLabels(page)).toEqual([expect.stringMatching(/MALM bed/i)]);

    // board 2 survived too: open it and reload, it (the last active) comes back
    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "Open board Untitled board" }).click();
    await expect.poll(() => furnitureLabels(page)).toEqual(board2Labels);
    await page.reload();
    await expect(page.getByLabel("Board title")).toHaveValue("Untitled board");
    await expect.poll(() => furnitureLabels(page)).toEqual(board2Labels);
  });

  test("deleting a board from My Boards removes it from the list", async ({ page }) => {
    await page.getByLabel("Board title").fill("Keep Me");
    await waitForStoredName(page, "Keep Me");

    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "New board" }).click();
    await waitForBoardCount(page, 2);

    // back on the first board, so the second is the non-active one being deleted
    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "Open board Keep Me" }).click();
    await page.getByRole("button", { name: "My Boards" }).click();
    await page.getByRole("button", { name: "Delete board Untitled board" }).click();
    await expect(page.getByRole("button", { name: "Open board Untitled board" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open board Keep Me" })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();

    await page.reload();
    await page.getByRole("button", { name: "My Boards" }).click();
    await expect(page.getByRole("button", { name: "Open board Untitled board" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open board Keep Me" })).toBeVisible();
  });
});

async function addCatalogItem(page: import("@playwright/test").Page, name: RegExp) {
  await page.getByRole("button", { name: "+ Add furniture" }).click();
  await page.getByRole("button", { name }).first().click();
  await page.getByRole("button", { name: "Close catalog" }).click();
}

const furniture = (page: import("@playwright/test").Page) =>
  page.evaluate(() => window.__rpPlan!.furniture);

const furnitureCount = (page: import("@playwright/test").Page) =>
  page.evaluate(() => window.__rpPlan!.furniture.length);

const furnitureLabels = (page: import("@playwright/test").Page) =>
  page.evaluate(() => window.__rpPlan!.furniture.map((f) => f.label));

async function waitForBoardCount(page: import("@playwright/test").Page, count: number) {
  await page.waitForFunction(
    ([key, count]) => (JSON.parse(localStorage.getItem(key) ?? "[]") as unknown[]).length === count,
    [BOARDS_KEY, count] as [string, number],
  );
}

async function waitForStoredName(page: import("@playwright/test").Page, name: string) {
  await page.waitForFunction(
    ([boardsKey, activeKey, name]) => {
      const boards = JSON.parse(localStorage.getItem(boardsKey) ?? "[]") as { id: string; name: string }[];
      return boards.find((b) => b.id === localStorage.getItem(activeKey))?.name === name;
    },
    [BOARDS_KEY, ACTIVE_KEY, name] as [string, string, string],
  );
}

async function waitForStoredFurniture(page: import("@playwright/test").Page, count: number) {
  // active board only: another board may coincidentally have the same count,
  // and switching before the debounce fires would drop the unsaved furniture
  await page.waitForFunction(
    ([boardsKey, activeKey, count]) => {
      const boards = JSON.parse(localStorage.getItem(boardsKey) ?? "[]") as {
        id: string;
        plan: { furniture: unknown[] };
      }[];
      return boards.find((b) => b.id === localStorage.getItem(activeKey))?.plan.furniture.length === count;
    },
    [BOARDS_KEY, ACTIVE_KEY, count] as [string, string, number],
  );
}
