import { expect, test as base, type Page } from "@playwright/test";

const test = base.extend({
  page: async ({ page }, provide) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => message.type() === "error" && !message.text().includes("ERR_FAILED") && problems.push(message.text()));
    await provide(page);
    expect(problems).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page is wider than the screen").toBe(true);
  },
});

const open = async (page: Page, address = "") => {
  await page.goto(`/${address}`);
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await page.waitForTimeout(400);
};
const answer = (page: Page) => page.locator("#answer");
const ask = async (page: Page, text: string) => {
  await page.getByRole("combobox", { name: "Ask the map" }).fill(text);
  await page.getByRole("combobox", { name: "Ask the map" }).press("Enter");
};
/** How many points of the canvas have the red of the first shape that was picked up, and where their middle is. */
const red = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector("canvas")!;
    const { data, width } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let [count, x, y] = [0, 0, 0];
    for (let at = 0; at < data.length; at += 4) {
      if (data[at] > 185 && data[at + 1] < 95 && data[at + 2] < 95) {
        count += 1;
        x += (at / 4) % width;
        y += Math.floor(at / 4 / width);
      }
    }
    const scale = canvas.width / canvas.clientWidth;
    return { count, x: x / count / scale, y: y / count / scale };
  });

test("it opens as Mercator and turns into true sizes", async ({ page }) => {
  await open(page);
  await expect(page.locator(".readout")).toContainText(/Greenland is drawn 16/);
  await expect(page.locator(".readout")).toContainText("at its true size");
  await expect(answer(page)).toContainText("Africa is 13.9 times as large as Greenland");
});

test.describe("without movement", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("people who do not want movement see the result at once", async ({ page }) => {
    await open(page);
    await expect(page.locator(".readout")).toContainText("at its true size", { timeout: 1000 });
  });

  test("a country that is dragged south shrinks on Mercator, and keeps its real size", async ({ page }) => {
    await open(page, "#blend=0&place=GRL@-41,74");
    const before = await red(page);
    await page.mouse.move(before.x, before.y);
    await page.mouse.down();
    await page.mouse.move(before.x + 20, before.y + 60, { steps: 4 });
    await page.mouse.move(before.x + 60, before.y + 170, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const after = await red(page);
    expect(after.y).toBeGreaterThan(before.y + 80);
    expect(after.count).toBeLessThan(before.count / 2);
    await expect(answer(page)).toContainText("Greenland measures 2.15 million km²");
    await expect.poll(() => page.url()).not.toContain("GRL@-41.0,74.0");
  });

  test("the same with the keyboard", async ({ page }) => {
    await open(page, "#blend=0&place=GRL@20,70");
    await page.locator("canvas").focus();
    for (let i = 0; i < 6; i += 1) await page.keyboard.press("Shift+ArrowDown");
    await expect.poll(() => page.url()).toContain("GRL%4020.0%2C40.0");
  });

  test("the slider goes to other projections and back", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Mercator", exact: true }).click();
    await expect(page.locator(".readout")).toContainText("16.4× its size");
    await page.getByLabel("Projection", { exact: true }).selectOption("robinson");
    await expect(page.locator(".readout")).toContainText(/Greenland is drawn \d(\.\d)?× its size/);
    await page.getByLabel("Projection", { exact: true }).selectOption("globe");
    await expect(page.locator(".readout")).toContainText("true size");
    await page.getByLabel("Projection", { exact: true }).selectOption("equal-earth");
    await expect(page.locator(".readout")).toContainText("Greenland is drawn at its true size");
  });

  test("a click selects a country, and a second one compares", async ({ page }) => {
    await open(page);
    const brazil = await page.evaluate(() => document.querySelector("canvas")!.getBoundingClientRect());
    // Brazil and Algeria, found by their place on an Equal Earth map that fills the free part of the screen.
    const click = async (name: string) => {
      for (let y = 0.15; y < 0.85; y += 0.035) {
        for (let x = 0.03; x < 0.97; x += 0.03) {
          await page.mouse.move(brazil.width * x, brazil.height * y);
          const shown = await page.locator(".hover strong").textContent({ timeout: 40 }).catch(() => "");
          if (shown === name) return page.mouse.click(brazil.width * x, brazil.height * y);
        }
      }
      throw new Error(`${name} was not found`);
    };
    test.skip(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), "a phone has no pointer that hovers");
    await click("Brazil");
    await expect(answer(page)).toContainText("Brazil measures 8.47 million km²");
    await click("Algeria");
    await expect(answer(page)).toContainText("Brazil is 3.7 times as large as Algeria");
    await expect.poll(() => page.url()).toContain("select=BRA%2CDZA");
  });

  test("questions", async ({ page }) => {
    await open(page);
    await ask(page, "How far is Bengaluru from Tokyo?");
    await expect(answer(page)).toContainText("6,676 km");
    await ask(page, "which countries border Germany");
    await expect(answer(page)).toContainText("9 neighbours");
    await answer(page).getByRole("button", { name: "Poland" }).click();
    await expect(answer(page)).toContainText("Poland measures 31");
    await ask(page, "what is the meaning of life");
    await expect(answer(page)).toContainText("The map can calculate");
    await ask(page, "<img src=x onerror=alert(1)>");
    await expect(answer(page).locator("img")).toHaveCount(0);
  });

  test("names are suggested while typing", async ({ page }) => {
    await open(page);
    const box = page.getByRole("combobox", { name: "Ask the map" });
    await box.pressSequentially("mada");
    await expect(page.getByRole("option").first()).toContainText("Madagascar");
    await box.press("ArrowDown");
    await box.press("Enter");
    await expect(answer(page)).toContainText("Madagascar measures 59");
  });

  test("a shared address shows the same map", async ({ page }) => {
    await open(page, "#map=mollweide&select=IND,GRL&colors=stretch&circles=1");
    await expect(page.getByLabel("Projection", { exact: true })).toHaveValue("mollweide");
    await expect(answer(page)).toContainText("India is 1.5 times as large as Greenland");
    await open(page, "#select=XYZ&place=nothing@1,2&map=evil");
    await expect(page.getByLabel("Projection", { exact: true })).toHaveValue("equal-earth");
  });

  test("borders can be chosen", async ({ page }) => {
    await open(page, "#select=IND");
    await expect(answer(page)).toContainText("India measures 3.15 million km²");
    await page.getByRole("button", { name: "Options" }).click();
    await page.getByLabel("Borders").selectOption("india");
    await page.getByRole("button", { name: "Options" }).click();
    await ask(page, "How large is India?");
    await expect(answer(page)).toContainText("India measures 3.27 million km²");
  });

  test("the picture can be saved", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Options" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save picture" }).click();
    expect((await download).suggestedFilename()).toBe("worldmap.png");
  });

  test("the quiz can be played to its end", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Quiz" }).click();
    const quiz = page.getByRole("dialog");
    let right = 0;
    for (let round = 0; round < 8; round += 1) {
      await quiz.locator(".pair button").first().click();
      await expect(quiz.locator(".verdict")).toContainText(/times as large as/);
      if ((await quiz.locator(".verdict strong").textContent()) === "Right.") right += 1;
      await quiz.getByRole("button", { name: /Next|See the result/ }).click();
    }
    await expect(quiz).toContainText(`${right} of 8 right`);
    await page.keyboard.press("Escape");
    await expect(quiz).toBeHidden();
  });

  test("an AI answers, and a number that it made up is marked", async ({ page }) => {
    const bodies: string[] = [];
    await page.route("https://api.anthropic.com/v1/messages", async (route) => {
      bodies.push(route.request().postData()!);
      const content = bodies.length === 1 ? [{ type: "tool_use", id: "1", name: "compare", input: { a: "India", b: "Greenland" } }] : [{ type: "text", text: "India is 1.5 times as large. It has 28 states. <b>Bold</b>" }];
      await route.fulfill({ json: { content }, headers: { "access-control-allow-origin": "*" } });
    });
    await open(page);
    await page.getByRole("button", { name: "Use your own AI" }).click();
    await page.getByRole("textbox", { name: "Key" }).fill("secret-key");
    await page.getByRole("button", { name: "Use it" }).click();
    await ask(page, "Which of the two is larger?");
    await expect(answer(page)).toContainText("1 of 2 numbers does not come from a calculation");
    await expect(answer(page).locator("mark")).toHaveText("28");
    await expect(answer(page)).toContainText("<b>Bold</b>");
    await expect(answer(page)).toContainText("3.15 million km²");
    expect(bodies.join()).not.toContain("secret-key");
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }) + location.href)).not.toContain("secret-key");
  });
});

test.describe("in India", () => {
  test.use({ timezoneId: "Asia/Kolkata" });
  test("the map starts with India's own borders", async ({ page }) => {
    await open(page, "#select=IND");
    await expect(answer(page)).toContainText("India measures 3.27 million km²");
  });
});

test("when the data does not load, the page says so", async ({ page }) => {
  await page.route("**/data/countries-*.json", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Load again" })).toBeVisible();
});

test("the explanation", async ({ page }) => {
  await page.goto("/about/");
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Mercator/ })).toContainText("4.00×");
  await page.getByRole("link", { name: "Back to the map" }).click();
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
});
