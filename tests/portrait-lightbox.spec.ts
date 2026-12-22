import { expect, test, type Page } from "@playwright/test";

const QUESTION = "Will this move forward?";
const STRUCTURED = {
  source: "ai",
  originalQuestion: QUESTION,
  normalizedQuestion: QUESTION,
  language: "English",
  isEnglish: true,
  semanticTarget: "situation",
  propositionText: "it will move forward",
  propositionKind: "state",
  subject: null,
  subjects: [],
  intent: "yes-no",
  intents: ["yes-no"],
  requestedAnswerType: "yes-no",
  temporalOrientation: "future",
  temporalContext: null,
  timeframe: null,
  temporalAspect: "transition",
  referencedEvents: [],
  reportedFacts: [],
  implicitSubjects: [],
  embeddedAssumptions: [],
  unresolvedAmbiguities: [],
  missingInformation: [],
  semanticConfidence: 0.9,
  uncertain: false,
  negation: false,
  negationScope: "none",
  conditional: false,
  modality: "prediction",
  stakes: null,
  alternatives: [],
  entities: [],
  geographicConstraints: [],
  assumption: null,
  isProposition: true,
  propositionDesirability: "desirable",
  propositionConcepts: ["progress"],
  actionPhrase: null,
  actionStance: "none",
  semanticRoles: null,
  cached: false,
  fallback: false,
};

async function expectOpenOriginal(
  page: Page,
  triggerTestId: string,
  expected: { pattern: RegExp; width: number; height: number },
) {
  const trigger = page.getByTestId(triggerTestId);
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  await expect(trigger).toHaveCSS("cursor", "zoom-in");
  await expect(page.getByTestId("portrait-lightbox")).toHaveCount(0);

  await trigger.click();
  const lightbox = page.getByTestId("portrait-lightbox");
  await expect(lightbox).toBeVisible();
  const image = page.getByTestId("portrait-lightbox-image");
  await expect
    .poll(async () => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const details = await image.evaluate((img: HTMLImageElement) => {
    const rect = img.getBoundingClientRect();
    const style = getComputedStyle(img);
    return {
      src: img.currentSrc || img.src,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      renderedRatio: rect.width / rect.height,
      objectFit: style.objectFit,
    };
  });
  expect(details.src).toMatch(expected.pattern);
  expect(details.naturalWidth).toBe(expected.width);
  expect(details.naturalHeight).toBe(expected.height);
  expect(details.objectFit).toBe("contain");
  const naturalRatio = expected.width / expected.height;
  expect(Math.abs(details.renderedRatio - naturalRatio)).toBeLessThan(0.03);

  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  await expect
    .poll(async () => trigger.evaluate((el) => document.activeElement === el))
    .toBe(true);
}

test("homepage hero opens the responsive full-resolution original and restores focus", async ({ page }) => {
  await page.goto("/");
  const width = page.viewportSize()!.width;
  const mobilePortrait = width < 768;
  await expectOpenOriginal(page, "home-hero-portrait-trigger", {
    pattern: mobilePortrait
      ? /lenormand-hero-mobile-compact[^/]*\.png/
      : /lenormand-hero-desktop[^/]*\.png/,
    width: mobilePortrait ? 1536 : 1672,
    height: mobilePortrait ? 1024 : 941,
  });
});

test("ask, draw and preparation portraits open their own originals with keyboard and outside-click dismissal", async ({ page }) => {
  const width = page.viewportSize()!.width;
  await page.goto("/read/new");

  await expectOpenOriginal(page, "reader-ask-avatar", {
    pattern: /lenormand-reader-ask[^/]*\.png/,
    width: 1254,
    height: 1254,
  });

  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("button", { name: "Draw the Cards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Draw the cards" })).toBeVisible();

  const drawTrigger = page.getByTestId("reader-draw-trigger");
  await drawTrigger.focus();
  await page.keyboard.press("Enter");
  const lightbox = page.getByTestId("portrait-lightbox");
  await expect(lightbox).toBeVisible();
  const drawImage = page.getByTestId("portrait-lightbox-image");
  await expect
    .poll(async () => drawImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const drawSrc = await drawImage.evaluate((img: HTMLImageElement) => img.currentSrc || img.src);
  if (width >= 1024) {
    expect(drawSrc).toMatch(/lenormand-reader-draw-desktop[^/]*\.png/);
    expect(await drawImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1122);
    expect(await drawImage.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(1402);
  } else {
    expect(drawSrc).toMatch(/lenormand-reader-draw-mobile[^/]*\.png/);
    expect(await drawImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1672);
    expect(await drawImage.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(941);
  }
  // Clicking the dark stage outside the image dismisses and restores focus to the trigger.
  await page.getByTestId("portrait-lightbox-stage").click({ position: { x: 6, y: 6 } });
  await expect(lightbox).toHaveCount(0);
  await expect.poll(async () => drawTrigger.evaluate((el) => document.activeElement === el)).toBe(true);

  await page.route("**/api/readings/question-understanding", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 850));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(STRUCTURED),
    });
  });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("24, 21, 33");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("reading-preparing")).toBeVisible();
  const prepTrigger = page.getByTestId("reading-preparing-portrait-trigger");
  await prepTrigger.click();
  const prepImage = page.getByTestId("portrait-lightbox-image");
  await expect
    .poll(async () => prepImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const prepSrc = await prepImage.evaluate((img: HTMLImageElement) => img.currentSrc || img.src);
  if (width >= 640) {
    expect(prepSrc).toMatch(/lenormand-reader-preparing[^/]*\.png/);
    expect(await prepImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1086);
    expect(await prepImage.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(1448);
  } else {
    expect(prepSrc).toMatch(/lenormand-reader-reveal-mobile[^/]*\.png/);
    expect(await prepImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1672);
    expect(await prepImage.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(941);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("portrait-lightbox")).toHaveCount(0);

  await expectOpenOriginal(page, "reader-reveal-portrait", {
    pattern: /lenormand-reader-reveal[^/]*\.png/,
    width: 1254,
    height: 1254,
  });

  await page.getByTestId("native-answer").waitFor({ state: "visible", timeout: 15000 });
  if (width >= 640) {
    await expectOpenOriginal(page, "reader-avatar", {
      pattern: /lenormand-reader[^/]*\.png/,
      width: 1254,
      height: 1254,
    });
  } else {
    await expect(page.getByTestId("reader-avatar")).toBeHidden();
  }
});
