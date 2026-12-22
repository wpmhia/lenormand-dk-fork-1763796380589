import { expect, test } from "@playwright/test";

async function advanceToVirtualDraw(page: import("@playwright/test").Page) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this move forward?");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("button", { name: "Draw the Cards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Draw the cards" })).toBeVisible();
}

test("Ask the cards shows the attentive reader avatar beside the heading and keeps form controls full width", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/read/new");

  const heading = page.getByRole("heading", { name: "Ask the cards" });
  const avatar = page.getByTestId("reader-ask-avatar");
  await expect(heading).toBeVisible();
  await expect(avatar).toBeVisible();
  await expect(page.getByTestId("reader-ask-avatar")).toHaveCount(1);
  const avatarImage = avatar.locator("img");
  await expect
    .poll(async () =>
      avatarImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
  await expect(avatarImage).toHaveAttribute("src", /lenormand-reader-ask[^/]*\.webp/);
  await expect(avatarImage).toHaveAttribute("alt", /fictional Victorian Lenormand reader/i);

  const layout = await page.evaluate(() => {
    const heading = document.querySelector("h1")!.getBoundingClientRect();
    const avatar = document.querySelector('[data-testid="reader-ask-avatar"]')!.getBoundingClientRect();
    const surface = document.querySelector('section[aria-label="Reading setup"]')!.getBoundingClientRect();
    const textarea = document.querySelector("#question")!.getBoundingClientRect();
    const action = document.querySelector('[data-testid="reading-continue"]')!.getBoundingClientRect();
    const method = document.querySelector('[role="radiogroup"]')!.getBoundingClientRect();
    return {
      avatarLeft: avatar.left,
      avatarRight: avatar.right,
      avatarTop: avatar.top,
      headingLeft: heading.left,
      headingTop: heading.top,
      surfaceWidth: surface.width,
      textareaWidth: textarea.width,
      actionWidth: action.width,
      methodWidth: method.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(layout.avatarLeft).toBeLessThan(layout.headingLeft);
  expect(Math.abs(layout.avatarTop - layout.headingTop)).toBeLessThan(20);
  expect(layout.textareaWidth).toBeGreaterThan(layout.surfaceWidth - 90);
  expect(layout.actionWidth).toBeGreaterThan(layout.surfaceWidth - 90);
  expect(layout.methodWidth).toBeGreaterThan(150);
  expect(layout.overflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const mobile = await page.evaluate(() => {
    const heading = document.querySelector("h1")!.getBoundingClientRect();
    const avatar = document.querySelector('[data-testid="reader-ask-avatar"]')!.getBoundingClientRect();
    const textarea = document.querySelector("#question")!.getBoundingClientRect();
    return {
      avatarWidth: avatar.width,
      avatarLeft: avatar.left,
      headingLeft: heading.left,
      textareaWidth: textarea.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(mobile.avatarWidth).toBeGreaterThanOrEqual(40);
  expect(mobile.avatarWidth).toBeLessThanOrEqual(48);
  expect(mobile.avatarLeft).toBeLessThan(mobile.headingLeft);
  expect(mobile.textareaWidth).toBeGreaterThan(280);
  expect(mobile.overflow).toBeLessThanOrEqual(1);
});

test("Desktop draw stage pairs the portrait with the interactive deck and draw action", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await advanceToVirtualDraw(page);

  const deckButton = page.getByRole("button", { name: /Click to draw 3 cards from deck of 36/ });
  const action = page.getByRole("button", { name: "Draw 3 cards", exact: true });
  const illustration = page.getByTestId("reader-draw-illustration");
  await expect(deckButton).toBeVisible();
  await expect(action).toBeVisible();
  await expect(illustration).toBeVisible();
  await expect(illustration).toHaveAttribute("alt", /single-strand pearl necklace/i);
  await expect
    .poll(async () =>
      illustration.evaluate((img: HTMLImageElement) => ({ loaded: img.complete && img.naturalWidth > 0, src: img.currentSrc })),
    )
    .toMatchObject({ loaded: true });
  const currentSrc = await illustration.evaluate((img: HTMLImageElement) => img.currentSrc);
  expect(currentSrc).toMatch(/lenormand-reader-draw-desktop/);
  await expect(page.getByTestId("draw-spread-name")).toHaveText("3-Card Sentence");
  await expect(page.getByText("Tap the deck or use the button.")).toBeVisible();
  await expect(page.getByTestId("reader-ask-avatar")).toHaveCount(0);
  await expect(page.getByTestId("reader-avatar")).toHaveCount(0);
  await expect(page.getByTestId("virtual-deck-button").locator(".deck-stack__layer")).toHaveCount(2);
  await expect(action.locator("svg")).toHaveCount(0);

  const boxes = await page.evaluate(() => {
    const deck = document.querySelector('[data-testid="virtual-deck-button"]')!.getBoundingClientRect();
    const artwork = document.querySelector('[data-testid="reader-draw-illustration"]')!.getBoundingClientRect();
    const action = document.querySelector('[data-testid="draw-action"]')!.getBoundingClientRect();
    const stage = document.querySelector('section[aria-label="Draw the cards"]')!.getBoundingClientRect();
    return {
      artworkLeft: artwork.left,
      artworkRight: artwork.right,
      artworkWidth: artwork.width,
      artworkRatio: artwork.width / artwork.height,
      deckLeft: deck.left,
      deckWidth: deck.width,
      actionBottom: action.bottom,
      stageWidth: stage.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(boxes.artworkLeft).toBeLessThan(boxes.deckLeft);
  expect(boxes.artworkWidth).toBeGreaterThan(220);
  expect(boxes.artworkRatio).toBeGreaterThan(0.78);
  expect(boxes.artworkRatio).toBeLessThan(0.82);
  expect(boxes.deckWidth).toBeGreaterThanOrEqual(130);
  expect(boxes.actionBottom).toBeLessThan(1000);
  expect(boxes.stageWidth).toBeLessThanOrEqual(900);
  expect(boxes.overflow).toBeLessThanOrEqual(1);

  await deckButton.click();
  await expect(page.getByTestId("dealing-overlay")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start New Reading" })).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId("dealing-overlay")).toHaveCount(0);
});

test("Mobile draw stage stacks the landscape illustration, deck and action compactly", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await advanceToVirtualDraw(page);
  await expect(page.getByRole("button", { name: /Click to draw 3 cards from deck of 36/ })).toBeVisible();
  const action = page.getByRole("button", { name: "Draw 3 cards", exact: true });
  await expect(action).toBeVisible();
  const illustration = page.getByTestId("reader-draw-illustration");
  await expect(illustration).toBeVisible();
  await expect
    .poll(async () =>
      illustration.evaluate((img: HTMLImageElement) => ({ loaded: img.complete && img.naturalWidth > 0, src: img.currentSrc })),
    )
    .toMatchObject({ loaded: true });
  const currentSrc = await illustration.evaluate((img: HTMLImageElement) => img.currentSrc);
  expect(currentSrc).toMatch(/lenormand-reader-draw-mobile/);
  await expect(page.getByTestId("reader-ask-avatar")).toHaveCount(0);
  const layout = await page.evaluate(() => {
    const deck = document.querySelector('[data-testid="virtual-deck-button"]')!.getBoundingClientRect();
    const artwork = document.querySelector('[data-testid="reader-draw-illustration"]')!.getBoundingClientRect();
    const action = document.querySelector('[data-testid="draw-action"]')!.getBoundingClientRect();
    return {
      stacked: artwork.bottom <= deck.top && deck.bottom <= action.top,
      artworkWidth: artwork.width,
      artworkRatio: artwork.width / artwork.height,
      actionBottom: action.bottom,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(layout.stacked).toBe(true);
  expect(layout.artworkWidth).toBeGreaterThan(280);
  expect(layout.artworkRatio).toBeGreaterThan(1.7);
  expect(layout.artworkRatio).toBeLessThan(1.86);
  expect(layout.actionBottom).toBeLessThan(844);
  expect(layout.overflow).toBeLessThanOrEqual(1);
});

test("Physical card entry stays focused without decorative reader artwork", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this move forward?");
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Draw the cards" })).toBeVisible();
  await expect(page.getByLabel("Enter your cards")).toBeVisible();
  await expect(page.getByTestId("reader-ask-avatar")).toHaveCount(0);
  await expect(page.getByTestId("reader-draw-illustration")).toHaveCount(0);
  await expect(page.getByTestId("reader-avatar")).toHaveCount(0);
});
