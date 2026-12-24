import { expect, test, type Page } from "@playwright/test";
import { interpretationPayload, mockInterpretation } from "./support/interpretation";

const QUESTION = "What should I focus on next?";
const ANSWER = "Focus on the undertaking that already has steady ground.";
const READING = "The centre card joins the surrounding cards in a measured reading.";

async function startFiveCardReading(page: Page) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
}

test("premium preparation portrait is shown only while the reading loads and then crossfades out", async ({ page }) => {
  await mockInterpretation(page, { answer: ANSWER, reading: READING, delayMs: 650 });
  await startFiveCardReading(page);

  const preparation = page.getByTestId("reading-preparing");
  await expect(preparation).toBeVisible();
  await expect(preparation).toContainText("Preparing your reading…");
  await expect(preparation).toHaveAttribute("role", "status");
  await expect(preparation).toHaveAttribute("aria-busy", "true");

  const portrait = preparation.getByTestId("reading-preparing-portrait");
  await expect(portrait).toBeVisible();
  await expect(portrait).toHaveAttribute("alt", /single-strand pearl necklace/i);
  await expect
    .poll(async () => portrait.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const width = page.viewportSize()?.width ?? 1280;
  const currentSrc = await portrait.evaluate((img: HTMLImageElement) => img.currentSrc);
  if (width >= 640) expect(currentSrc).toMatch(/lenormand-reader-preparing/);
  else expect(currentSrc).toMatch(/lenormand-reader-reveal-mobile/);
  await expect(preparation.getByTestId("reading-preparing-indicator")).toBeVisible();
  expect(await preparation.evaluate((node) => node.textContent)).not.toMatch(/%|simmer|shuffl|meditat/i);

  const layout = await preparation.evaluate((node) => {
    const portraitBox = node.querySelector('[data-testid="reading-preparing-portrait"]')!.getBoundingClientRect();
    return {
      portraitRatio: portraitBox.height / portraitBox.width,
      portraitHeight: portraitBox.height,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  const viewportWidth = page.viewportSize()?.width ?? 1280;
  if (viewportWidth >= 640) {
    expect(layout.portraitRatio).toBeGreaterThan(1.28);
    expect(layout.portraitRatio).toBeLessThan(1.38);
  } else {
    expect(layout.portraitRatio).toBeLessThan(0.8);
    expect(layout.portraitHeight).toBeGreaterThanOrEqual(170);
    expect(layout.portraitHeight).toBeLessThanOrEqual(240);
  }
  expect(layout.overflow).toBeLessThanOrEqual(1);

  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(preparation).toHaveCount(0);
  const completed = page.getByTestId("native-reading");
  await expect(completed).toBeVisible();
  await expect(completed).toHaveClass(/reading-crossfade-in/);
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
});

test("preparation respects reduced-motion preferences", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockInterpretation(page, { answer: ANSWER, reading: READING, delayMs: 900 });
  await startFiveCardReading(page);

  const indicator = page.getByTestId("reading-preparing-indicator");
  await expect(indicator).toBeVisible();
  const motion = await indicator.evaluate((node) => {
    const style = getComputedStyle(node);
    return { name: style.animationName, duration: style.animationDuration };
  });
  expect(motion.name === "none" || parseFloat(motion.duration) <= 0.001).toBe(true);
  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(page.getByTestId("reading-preparing")).toHaveCount(0);
});

test("shows preparation while the single interpretation call is pending, then reveals both parts", async ({ page }) => {
  let interpretationRequests = 0;
  await mockInterpretation(page, {
    answer: "Answer from the one DeepSeek call.",
    reading: "Reading from the one DeepSeek call.",
    delayMs: 1500,
    onRequest: () => {
      interpretationRequests += 1;
    },
  });

  await startFiveCardReading(page);

  await expect(page.getByTestId("card-reveal").first()).toBeVisible();
  await expect(page.getByTestId("reading-preparing")).toBeVisible();
  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  await page.waitForTimeout(250);
  expect(interpretationRequests).toBe(1);
  await expect(page.getByTestId("native-answer")).toHaveCount(0);

  await expect(page.getByTestId("native-answer")).toContainText("Answer from the one DeepSeek call.", { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText("Reading from the one DeepSeek call.");
  await expect(page.getByTestId("reading-preparing")).toHaveCount(0);
  await expect(page.getByTestId("native-reading")).toHaveClass(/reading-crossfade-in/);
});

test("provider failure shows a retryable error with no old-engine fallback, then retries", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/readings/interpretation", async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "We couldn't generate this reading right now. Please try again.",
          retryable: true,
          reason: "provider-unavailable",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(interpretationPayload("Recovered answer.", "Recovered reading.")),
    });
  });

  await startFiveCardReading(page);
  await expect(page.getByTestId("reading-error")).toContainText(
    "We couldn't generate this reading right now. Please try again.",
    { timeout: 15_000 },
  );
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Continue with a traditional reading")).toHaveCount(0);
  await expect(page.getByTestId("native-reading")).toHaveCount(0);
  expect(calls).toBe(1);

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("native-answer")).toContainText("Recovered answer.", { timeout: 15_000 });
  expect(calls).toBe(2);
});
