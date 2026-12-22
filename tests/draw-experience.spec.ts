import { expect, test } from "@playwright/test";

const FALLBACK_BODY = JSON.stringify({
  source: "native-neutral",
  fallback: true,
  degraded: true,
  retryable: true,
  error: "Question understanding is temporarily unavailable. Please try again.",
  failureKind: "provider",
  reason: "provider-unavailable",
});

async function openDraw(page: import("@playwright/test").Page, spreadLabel: string) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("What should I focus on next?");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: new RegExp(`^${spreadLabel}`) }).click();
  await page.getByRole("button", { name: "Draw the Cards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Draw the cards" })).toBeVisible();
}

test("draw button labels follow the selected spread and use no play icon", async ({ page }) => {
  for (const [spread, expected] of [
    ["Single Card", "Draw 1 card"],
    ["3-Card Sentence", "Draw 3 cards"],
    ["5-Card Sentence", "Draw 5 cards"],
    ["Petit Tableau", "Draw 9 cards"],
    ["Grand Tableau", "Draw 36 cards"],
  ] as const) {
    await openDraw(page, spread);
    const action = page.getByTestId("draw-action");
    await expect(action).toContainText(expected);
    await expect(action.locator("svg")).toHaveCount(0);
    await expect(page.getByTestId("draw-spread-name")).toContainText(spread);
  }
});

test("dealing moves the selected cards from the deck, blocks duplicate clicks and completes cleanly", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  let understandingCalls = 0;
  await page.route("**/api/readings/question-understanding", async (route) => {
    understandingCalls += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: FALLBACK_BODY });
  });
  await openDraw(page, "3-Card Sentence");

  const deck = page.getByTestId("virtual-deck-button");
  await deck.evaluate((button) => {
    const element = button as HTMLElement;
    element.click();
    element.click();
  });

  const overlay = page.getByTestId("dealing-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId("dealing-card")).toHaveCount(3);
  await expect(overlay).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByRole("button", { name: "Start New Reading" })).toBeVisible();
  const drawn = page.getByRole("region", { name: "Drawn cards", exact: true });
  await expect(drawn).toBeVisible();
  await expect(drawn.getByRole("button")).toHaveCount(3);
  expect(understandingCalls).toBe(1);
});

test("reduced motion skips the dealing animation and shows the spread immediately", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: FALLBACK_BODY });
  });
  await openDraw(page, "3-Card Sentence");
  await page.getByTestId("virtual-deck-button").click();
  await expect(page.getByTestId("dealing-overlay")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true }).getByRole("button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Start New Reading" })).toBeVisible({ timeout: 10000 });
});

test("keyboard activation deals the full Grand Tableau with a bounded transition", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: FALLBACK_BODY });
  });
  await openDraw(page, "Grand Tableau");
  const deck = page.getByTestId("virtual-deck-button");
  await deck.focus();
  await page.keyboard.press("Enter");
  const started = Date.now();
  const overlay = page.getByTestId("dealing-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId("dealing-card")).toHaveCount(36);
  await expect(overlay).toHaveCount(0, { timeout: 5000 });
  expect(Date.now() - started).toBeLessThan(4000);
  const drawn = page.getByRole("region", { name: "Drawn cards", exact: true });
  await expect(drawn).toBeVisible();
  await expect(drawn.getByRole("button", { name: /^.+ card$/ })).toHaveCount(36);
  await expect(page.getByRole("button", { name: "Start New Reading" })).toBeVisible({ timeout: 10000 });
});
