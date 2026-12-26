import { expect, test, type Locator, type Page } from "@playwright/test";

function parseRgb(value: string): { r: number; g: number; b: number; a: number } | null {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const parts = match[1]!.split(/[,\s/]+/).filter(Boolean).map(Number);
  return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
}

function luminance(color: string): number {
  const rgb = parseRgb(color);
  if (!rgb) return 0;
  const channel = (value: number) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function styles(locator: Locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      background: style.backgroundColor,
      color: style.color,
      borderColor: style.borderTopColor,
      borderWidth: style.borderTopWidth,
      boxShadow: style.boxShadow,
    };
  });
}

async function expectNoOverflow(page: Page, label: string) {
  const dims = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dims.content, `${label} overflows (${dims.content} > ${dims.viewport})`).toBeLessThanOrEqual(dims.viewport + 1);
}

async function expectSelectedHighlighted(
  page: Page,
  selected: Locator,
  unselected: Locator,
  label: string,
 ) {
  await page.waitForTimeout(260);
  const selectedStyle = await styles(selected);
  const unselectedStyle = await styles(unselected);
  const bodyBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  expect(selectedStyle.background, `${label}: selected background`).not.toBe("rgba(0, 0, 0, 0)");
  expect(selectedStyle.background, `${label}: selected differs from unselected`).not.toBe(unselectedStyle.background);
  expect(luminance(selectedStyle.background), `${label}: selected is lighter than page`).toBeGreaterThan(
    luminance(bodyBackground) + 0.015,
  );
  expect(parseFloat(selectedStyle.borderWidth), `${label}: selected border visible`).toBeGreaterThanOrEqual(1);
  expect(selectedStyle.borderColor, `${label}: selected border not transparent`).not.toBe("rgba(0, 0, 0, 0)");
  expect(selectedStyle.borderColor, `${label}: selected border differs`).not.toBe(unselectedStyle.borderColor);
  expect(contrast(selectedStyle.color, selectedStyle.background), `${label}: selected text contrast`).toBeGreaterThanOrEqual(4.5);
  expect(selectedStyle.boxShadow, `${label}: selected indicator shadow`).not.toBe("none");
}

async function activeNavSelected(page: Page) {
  const active = page.locator('nav a[aria-current="page"]:visible').first();
  const inactive = page.locator('nav a:not([aria-current="page"]):visible').first();
  await expect(active).toBeVisible();
  const activeStyle = await styles(active);
  const inactiveStyle = await styles(inactive);
  expect(activeStyle.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(activeStyle.background).not.toBe(inactiveStyle.background);
  expect(contrast(activeStyle.color, activeStyle.background)).toBeGreaterThanOrEqual(4.5);
}

test.describe("UI audit: selected, hover, focus, contrast and overflow", () => {
  test("mobile 390: method selection, sort, category select, nav and contrast", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/read/new");
    await expectNoOverflow(page, "/read/new @390");
    const virtual = page.getByRole("radio", { name: "Virtual deck" });
    const physical = page.getByRole("radio", { name: "My own cards" });
    await expectSelectedHighlighted(page, virtual, physical, "virtual method");
    await physical.click();
    await expect(physical).toHaveAttribute("aria-checked", "true");
    await expectSelectedHighlighted(page, physical, virtual, "physical method");
    await expect(page.getByRole("heading", { name: "Ask the cards" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enter My Cards", exact: true })).toBeVisible();

    // Unselected hover provides visible feedback.
    const beforeHover = await styles(virtual);
    await virtual.hover();
    await page.waitForTimeout(180);
    const afterHover = await styles(virtual);
    expect(afterHover.background).not.toBe(beforeHover.background);

    // Mobile menu active item is unmistakably selected on a primary route.
    await page.goto("/mcp");
    await page.getByRole("button", { name: "Open mobile menu" }).click();
    await activeNavSelected(page);

    await page.goto("/cards");
    await expectNoOverflow(page, "/cards @390");
    const numberSort = page.getByRole("button", { name: "Number", exact: true });
    const nameSort = page.getByRole("button", { name: "Name", exact: true });
    await expectSelectedHighlighted(page, numberSort, nameSort, "sort number");
    await nameSort.click();
    await expect(nameSort).toHaveAttribute("aria-pressed", "true");
    await expectSelectedHighlighted(page, nameSort, numberSort, "sort name");

    const categoryTrigger = page.getByRole("combobox", { name: "Card category" });
    await categoryTrigger.click();
    const checkedOption = page.locator('[role="option"][data-state="checked"]').first();
    const otherOption = page.locator('[role="option"]:not([data-state="checked"])').first();
    await expect(checkedOption).toBeVisible();
    const checkedStyle = await styles(checkedOption);
    const otherStyle = await styles(otherOption);
    expect(checkedStyle.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(checkedStyle.background).not.toBe(otherStyle.background);
    expect(contrast(checkedStyle.color, checkedStyle.background)).toBeGreaterThanOrEqual(4.5);
    await page.getByRole("option", { name: "Relationships" }).click();
    await expect(categoryTrigger).toContainText("Relationships");

    // Text contrast of body copy on the page surface.
    const bodyText = await styles(page.locator("p").first());
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(contrast(bodyText.color, bodyBg)).toBeGreaterThanOrEqual(4.5);
  });

  test("tablet 768: tabs, case studies and card-meaning view toggle", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 768, height: 1024 });

    await page.goto("/cards/1");
    await expectNoOverflow(page, "/cards/1 @768");
    const overview = page.getByRole("tab", { name: "Overview" });
    const meanings = page.getByRole("tab", { name: "Meanings" });
    await expect(overview).toHaveAttribute("aria-selected", "true");
    await expectSelectedHighlighted(page, overview, meanings, "tab overview");
    await meanings.click();
    await expect(meanings).toHaveAttribute("aria-selected", "true");
    await expectSelectedHighlighted(page, meanings, overview, "tab meanings");
    await expect(page.getByText("General Meaning")).toBeVisible();

    await page.goto("/learn/case-studies");
    await expectNoOverflow(page, "/learn/case-studies @768");
    const caseButton = page.getByRole("button", { name: /Career Relocation Question/i });
    await expect(caseButton).toHaveAttribute("aria-expanded", "false");
    await caseButton.click();
    await expect(caseButton).toHaveAttribute("aria-expanded", "true");
    const selectedCase = caseButton.locator("xpath=ancestor::*[@data-selected][1]");
    await expect(selectedCase).toHaveAttribute("data-selected", "true");
    await page.waitForTimeout(260);
    const caseStyle = await styles(selectedCase);
    const pageBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(luminance(caseStyle.background)).toBeGreaterThan(luminance(pageBg) + 0.015);
    expect(caseStyle.boxShadow).not.toBe("none");

    await page.goto("/learn/card-meanings");
    await expectNoOverflow(page, "/learn/card-meanings @768");
    const gridButton = page.getByRole("button", { name: "Grid", exact: true });
    const listButton = page.getByRole("button", { name: "List", exact: true });
    await expectSelectedHighlighted(page, gridButton, listButton, "grid view");
    await listButton.click();
    await expectSelectedHighlighted(page, listButton, gridButton, "list view");
    await expect(page.getByRole("link", { name: /Rider/i }).first()).toBeVisible();
  });

  test("desktop 1440: nav, practice, history expansion, flashcards and selected cards", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/learn/practice");
    await expectNoOverflow(page, "/learn/practice @1440");
    const exerciseButtons = page.locator('[aria-label="Choose practice exercise"] button');
    const firstExercise = exerciseButtons.nth(0);
    const secondExercise = exerciseButtons.nth(1);
    await expectSelectedHighlighted(page, firstExercise, secondExercise, "exercise 1");
    await secondExercise.click();
    await expect(secondExercise).toHaveAttribute("aria-pressed", "true");
    await expectSelectedHighlighted(page, secondExercise, firstExercise, "exercise 2");
    await expect(page.getByRole("heading", { name: "Career Decision Spread" })).toBeVisible();

    const hintsButton = page.getByRole("button", { name: /Reading hints/i });
    await expect(hintsButton).toHaveAttribute("aria-expanded", "false");
    await hintsButton.click();
    await expect(hintsButton).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Keep the order and positions clear")).toBeVisible();
    const hintsCard = hintsButton.locator("xpath=ancestor::*[@data-selected][1]");
    await expect(hintsCard).toHaveAttribute("data-selected", "true");

    await page.goto("/learn/flashcards");
    await expectNoOverflow(page, "/learn/flashcards @1440");
    const flipCard = page.getByRole("button", { name: /Reveal meaning of/i });
    await expect(flipCard).toBeVisible();
    await flipCard.click();
    await expect(page.getByRole("button", { name: /Hide meaning of/i })).toBeVisible();
    await expect(page.getByText("Click or press Space to hide")).toBeVisible();

    // Seed one saved reading and verify the expanded row's selected state.
    await page.addInitScript(() => {
      localStorage.setItem(
        "lenormand_readings",
        JSON.stringify([
          {
            id: "audit-reading",
            timestamp: Date.now(),
            question: "How will communication develop?",
            spreadType: "3 cards",
            cards: [
              { id: 27, name: "Letter", position: "First" },
              { id: 24, name: "Heart", position: "Second" },
              { id: 33, name: "Key", position: "Third" },
            ],
            interpretationFull: "A grounded saved reading.",
          },
        ]),
      );
    });
    await page.goto("/history");
    await expectNoOverflow(page, "/history @1440");
    const expandSaved = page.getByRole("button", { name: /How will communication develop\?/i });
    await expect(expandSaved).toHaveAttribute("aria-expanded", "false");
    await expandSaved.click();
    await expect(expandSaved).toHaveAttribute("aria-expanded", "true");
    const selectedHistory = page.locator('article[data-selected="true"]');
    await expect(selectedHistory).toBeVisible();
    await page.waitForTimeout(260);
    const historyStyle = await styles(selectedHistory);
    const historyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(luminance(historyStyle.background)).toBeGreaterThan(luminance(historyBg) + 0.015);
    await expect(page.getByText("A grounded saved reading.")).toBeVisible();

    await page.goto("/read/new");
    await activeNavSelected(page);
  });

});

test.describe("route overflow audit across mobile, tablet and desktop", () => {
  test.describe.configure({ mode: "serial" });

  test("key routes fit 390px mobile without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    for (const route of ["/", "/read/new", "/cards", "/learn", "/history", "/support"]) {
      await page.goto(route);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoOverflow(page, `${route} @390`);
    }
  });

  test("content routes fit 768px tablet without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    for (const route of [
      "/learn/card-meanings/27",
      "/learn/spreads",
      "/learn/case-studies",
      "/learn/practice",
      "/about",
      "/how-readings-work",
    ]) {
      await page.goto(route);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoOverflow(page, `${route} @768`);
    }
  });

  test("broad routes fit 1440px desktop without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of [
      "/cards/1",
      "/learn/flashcards",
      "/learn/card-meanings",
      "/learn/ethics",
      "/learn/card-combinations",
      "/learn/reading-fundamentals",
    ]) {
      await page.goto(route);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoOverflow(page, `${route} @1440`);
    }
  });
});

