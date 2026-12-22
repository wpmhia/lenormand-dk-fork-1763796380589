import { expect, test, type Page } from "@playwright/test";
import { DAILY_CARD_CONTENT } from "../lib/daily-card-content";

async function openFreshHome(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function openDailyCard(page: Page) {
  const trigger = page.getByRole("button", { name: /^(Draw today's card|View today's card)$/ });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.getByTestId("daily-card-dialog")).toBeVisible();
}

async function revealDailyCard(page: Page) {
  await page.getByTestId("daily-card-reveal").click();
  await expect(page.getByTestId("daily-card-result")).toBeVisible({ timeout: 5000 });
}

function completionRoute(page: Page) {
  let calls = 0;
  page.route("**/api/readings/completed", async (route) => {
    calls += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, count: 1 }),
    });
  });
  return () => calls;
}

test("draws an authored card, persists it for the local day and never recounts cached reopens", async ({ page }) => {
  const completedCalls = completionRoute(page);
  await openFreshHome(page);
  await expect(page.getByRole("button", { name: "Draw today's card" })).toBeVisible();

  await openDailyCard(page);
  await expect(page.getByRole("button", { name: "Reveal my card", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Draw your daily card" })).toBeVisible();
  await page.getByTestId("daily-card-reveal").click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Turning the card");
  await expect(page.getByTestId("daily-card-result")).toBeVisible({ timeout: 5000 });

  const kicker = await page.getByTestId("daily-reading").getByText(/Your daily card · \d{2}/).innerText();
  const cardId = Number(kicker.split("·")[1]!.trim());
  const content = DAILY_CARD_CONTENT[cardId]!;
  await expect(page.getByTestId("daily-card-title")).toHaveText(content.title);
  await expect(page.getByTestId("daily-card-keywords")).toHaveText(content.keywords.join(" · "));
  await expect(page.getByTestId("daily-card-headline")).toHaveText(content.headline);
  await expect(page.getByTestId("daily-card-interpretation")).toHaveText(content.interpretation);
  await expect(page.getByTestId("daily-card-focus")).toContainText("Your focus today");
  await expect(page.getByTestId("daily-card-focus")).toContainText(content.focus);
  await expect(page.getByTestId("daily-card-deeper-reading")).toHaveAttribute("href", "/read/new");
  const animationName = await page.locator(".daily-card-turn").evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toBe("dailyCardTurn");

  await expect.poll(completedCalls).toBe(1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("daily_card_cache_v2")!));
  const today = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  expect(stored).toEqual({ date: today, cardId, drawn: true });

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "View today's card" })).toBeVisible();

  await openDailyCard(page);
  await expect(page.getByTestId("daily-card-title")).toHaveText(content.title);
  await page.waitForTimeout(300);
  expect(completedCalls()).toBe(1);
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(page.getByRole("button", { name: "View today's card" })).toBeVisible();
  await openDailyCard(page);
  await expect(page.getByTestId("daily-card-title")).toHaveText(content.title);
  await page.waitForTimeout(300);
  expect(completedCalls()).toBe(1);
});

test("ignores rapid repeated activations and cancels an interrupted draw", async ({ page }) => {
  const completedCalls = completionRoute(page);
  await openFreshHome(page);
  await openDailyCard(page);

  const deck = page.getByRole("button", { name: "Draw your daily card" });
  await deck.evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(page.getByTestId("daily-card-result")).toBeVisible({ timeout: 5000 });
  await expect.poll(completedCalls).toBe(1);
  await expect.poll(() => page.evaluate(() => Boolean(localStorage.getItem("daily_card_cache_v2")))).toBe(true);
  await page.keyboard.press("Escape");

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await openDailyCard(page);
  await page.getByTestId("daily-card-reveal").click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Turning the card");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => localStorage.getItem("daily_card_cache_v2"))).toBeNull();
  expect(completedCalls()).toBe(1);
  await openDailyCard(page);
  await expect(page.getByTestId("daily-card-reveal")).toBeVisible();
  expect(completedCalls()).toBe(1);
});

test("treats a stale previous-day cache as a new daily draw", async ({ page }) => {
  const completedCalls = completionRoute(page);
  await openFreshHome(page);
  await openDailyCard(page);
  await revealDailyCard(page);
  await expect.poll(completedCalls).toBe(1);
  await page.keyboard.press("Escape");

  const cardId = await page.evaluate(() => {
    const cached = JSON.parse(localStorage.getItem("daily_card_cache_v2")!);
    localStorage.setItem("daily_card_cache_v2", JSON.stringify({ ...cached, date: "2000-01-01" }));
    return cached.cardId as number;
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Draw today's card" })).toBeVisible();
  await openDailyCard(page);
  await expect(page.getByRole("button", { name: "Reveal my card", exact: true })).toBeVisible();
  await expect(page.getByTestId("daily-card-result")).toHaveCount(0);
  expect(typeof cardId).toBe("number");
});

test.describe("responsive editorial ritual", () => {
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`fits ${width}x${height} with the card and interpretation in reading order`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const completedCalls = completionRoute(page);
      await openFreshHome(page);
      await openDailyCard(page);
      await revealDailyCard(page);

      const layout = await page.evaluate(() => {
        const dialog = document.querySelector('[data-testid="daily-card-dialog"]')!.getBoundingClientRect();
        const art = document.querySelector('[data-testid="daily-reading"]')!.parentElement!.querySelector("button")!.getBoundingClientRect();
        const reading = document.querySelector('[data-testid="daily-reading"]')!.getBoundingClientRect();
        const focus = document.querySelector('[data-testid="daily-card-focus"]')!.getBoundingClientRect();
        const headline = document.querySelector('[data-testid="daily-card-headline"]')!.getBoundingClientRect();
        const turn = document.querySelector(".daily-card-turn")!;
        return {
          dialog: { left: dialog.left, top: dialog.top, right: dialog.right, bottom: dialog.bottom },
          art: { left: art.left, top: art.top, right: art.right, bottom: art.bottom, width: art.width, height: art.height },
          reading: { left: reading.left, top: reading.top, right: reading.right, bottom: reading.bottom },
          focus: { top: focus.top, bottom: focus.bottom },
          headline: { top: headline.top, bottom: headline.bottom },
          animationName: getComputedStyle(turn).animationName,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.dialog.left).toBeGreaterThanOrEqual(0);
      expect(layout.dialog.right).toBeLessThanOrEqual(width);
      expect(layout.dialog.top).toBeGreaterThanOrEqual(0);
      expect(layout.dialog.bottom).toBeLessThanOrEqual(height);
      expect(layout.art.width).toBeGreaterThanOrEqual(150);
      expect(layout.art.width / layout.art.height).toBeGreaterThan(0.64);
      expect(layout.art.width / layout.art.height).toBeLessThan(0.69);
      expect(layout.animationName).toBe("none");
      if (width >= 640) {
        expect(layout.art.right).toBeLessThanOrEqual(layout.reading.left + 1);
        expect(Math.abs(layout.art.top - layout.reading.top)).toBeLessThan(40);
      } else {
        expect(layout.art.bottom).toBeLessThanOrEqual(layout.reading.top + 1);
        expect(Math.abs((layout.art.left + layout.art.right) / 2 - width / 2)).toBeLessThan(12);
      }
      expect(layout.headline.bottom).toBeLessThan(layout.focus.top + 20);
      await expect(page.getByTestId("daily-card-deeper-reading")).toBeVisible();
      await expect.poll(completedCalls).toBe(1);
    });
  }
});
