import { chromium } from "@playwright/test";
const b = await chromium.launch();
const p = await b.newPage();
await p.goto("http://localhost:4173/");
await p.waitForTimeout(500);
await p.getByRole("button", { name: "Toggle colour theme" }).click();
await p.waitForTimeout(900);
await p.screenshot({ path: ".shots/room-dark.png" });
const info = await p.evaluate(() => {
  const cat = document.querySelector(".catalog");
  const item = document.querySelector(".catalog-item");
  const input = document.querySelector('.catalog input[type="search"], .catalog input');
  return {
    theme: document.documentElement.dataset.theme,
    catBg: cat && getComputedStyle(cat).backgroundColor,
    itemBg: item && getComputedStyle(item).backgroundColor,
    itemColor: item && getComputedStyle(item).color,
    inputBg: input && getComputedStyle(input).backgroundColor,
    surfaceVar: getComputedStyle(document.documentElement).getPropertyValue("--surface"),
  };
});
console.log(JSON.stringify(info, null, 1));
await b.close();