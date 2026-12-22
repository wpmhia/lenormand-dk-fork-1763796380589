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

test("Virtual draw keeps the deck primary and shows the illustration on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await advanceToVirtualDraw(page);

  const deckButton = page.getByRole("button", { name: /Click to draw 3 cards from deck of 36/ });
  const action = page.getByRole("button", { name: "Draw 3 Cards", exact: true });
  const illustration = page.getByTestId("reader-draw-illustration");
  await expect(deckButton).toBeVisible();
  await expect(action).toBeVisible();
  await expect(illustration).toBeVisible();
  await expect(illustration).toHaveAttribute("src", /lenormand-reader-draw[^/]*\.webp/);
  await expect(page.getByText("Click the deck or the button to reveal 3 cards")).toBeVisible();
  await expect(page.getByTestId("reader-ask-avatar")).toHaveCount(0);
  await expect(page.getByTestId("reader-avatar")).toHaveCount(0);

  const boxes = await page.evaluate(() => {
    const deck = document.querySelector('[aria-label^="Click to draw"]')!.getBoundingClientRect();
    const artwork = document.querySelector('[data-testid="reader-draw-illustration"]')!.getBoundingClientRect();
    return {
      deckCenter: deck.left + deck.width / 2,
      viewportCenter: window.innerWidth / 2,
      overlap: !(deck.right < artwork.left || artwork.right < deck.left || deck.bottom < artwork.top || artwork.bottom < deck.top),
      artworkWidth: artwork.width,
      deckWidth: deck.width,
    };
  });
  expect(Math.abs(boxes.deckCenter - boxes.viewportCenter)).toBeLessThan(25);
  expect(boxes.overlap).toBe(false);
  expect(boxes.artworkWidth).toBeLessThanOrEqual(140);
  expect(boxes.deckWidth).toBeGreaterThanOrEqual(110);

  // The existing deck click still draws the required random cards.
  await deckButton.click();
  await expect(page.getByRole("button", { name: "Start New Reading" })).toBeVisible({ timeout: 10000 });
});

test("Mobile virtual draw keeps the deck primary and shows responsive drawing artwork without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await advanceToVirtualDraw(page);
  await expect(page.getByRole("button", { name: /Click to draw 3 cards from deck of 36/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Draw 3 Cards", exact: true })).toBeVisible();
  const illustration = page.getByTestId("reader-draw-illustration");
  await expect(illustration).toBeVisible();
  await expect(illustration).toHaveAttribute("src", /lenormand-reader-draw[^/]*\.webp/);
  await expect
    .poll(async () =>
      illustration.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
  await expect(page.getByTestId("reader-ask-avatar")).toHaveCount(0);
  const layout = await page.evaluate(() => {
    const deck = document.querySelector('[aria-label^="Click to draw"]')!.getBoundingClientRect();
    const artwork = document.querySelector('[data-testid="reader-draw-illustration"]')!.getBoundingClientRect();
    return {
      overlap: !(deck.right < artwork.left || artwork.right < deck.left || deck.bottom < artwork.top || artwork.bottom < deck.top),
      artworkWidth: artwork.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(layout.overlap).toBe(false);
  expect(layout.artworkWidth).toBeLessThanOrEqual(128);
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
