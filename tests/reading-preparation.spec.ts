import { expect, test } from "@playwright/test";

const QUESTION = "What should I focus on next?";
const STRUCTURED = {
  source: "ai",
  originalQuestion: QUESTION,
  normalizedQuestion: QUESTION,
  language: "English",
  isEnglish: true,
  semanticTarget: "situation",
  propositionText: null,
  propositionKind: "other",
  subject: "development",
  subjects: ["development"],
  intent: "advice",
  intents: ["advice"],
  requestedAnswerType: "guidance",
  temporalOrientation: "future",
  temporalContext: null,
  timeframe: "next",
  temporalAspect: "unspecified",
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
  modality: "recommendation",
  stakes: null,
  alternatives: [],
  entities: [],
  geographicConstraints: [],
  assumption: null,
  isProposition: false,
  propositionDesirability: "neutral",
  propositionConcepts: [],
  actionPhrase: null,
  actionStance: "none",
  semanticRoles: null,
  cached: false,
  fallback: false,
};

test("premium preparation portrait is shown only while the authoritative reading loads and then crossfades out", async ({ page }) => {
  await page.route("**/api/readings/question-understanding", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 650));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(STRUCTURED),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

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
  if (width >= 640) {
    expect(currentSrc).toMatch(/lenormand-reader-preparing/);
  } else {
    expect(currentSrc).toMatch(/lenormand-reader-reveal-mobile/);
  }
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

  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(preparation).toHaveCount(0);
  const completed = page.getByTestId("native-reading");
  await expect(completed).toBeVisible();
  await expect(completed).toHaveClass(/reading-crossfade-in/);
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
});

test("preparation respects reduced-motion preferences", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/readings/question-understanding", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(STRUCTURED),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  const indicator = page.getByTestId("reading-preparing-indicator");
  await expect(indicator).toBeVisible();
  const motion = await indicator.evaluate((node) => {
    const style = getComputedStyle(node);
    return { name: style.animationName, duration: style.animationDuration };
  });
  expect(motion.name === "none" || parseFloat(motion.duration) <= 0.001).toBe(true);
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("reading-preparing")).toHaveCount(0);
});

test("keeps the internal native answer hidden while answer formulation is pending, then reveals the final answer with the deterministic explanation", async ({ page }) => {
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(STRUCTURED) });
  });
  let narrativeRequests = 0;
  await page.route("**/api/readings/narrative", async (route) => {
    narrativeRequests += 1;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ answer: "Formulated answer from DeepSeek." }),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("card-reveal").first()).toBeVisible();
  await expect(page.getByTestId("reading-preparing")).toBeVisible();
  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  await page.waitForTimeout(250);
  expect(narrativeRequests).toBe(1);
  await expect(page.getByTestId("reading-preparing")).toBeVisible();
  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  await expect(page.getByTestId("native-reading-body")).toHaveCount(0);

  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("native-answer")).toContainText("Formulated answer from DeepSeek.");
  await expect(page.getByTestId("native-reading-body")).toBeVisible();
  await expect(page.getByTestId("reading-preparing")).toHaveCount(0);
  const completed = page.getByTestId("native-reading");
  await expect(completed).toBeVisible();
  await expect(completed).toHaveClass(/reading-crossfade-in/);
});

test("reveals the native fallback answer with the deterministic explanation when answer formulation fails", async ({ page }) => {
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(STRUCTURED) });
  });
  await page.route("**/api/readings/narrative", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "unavailable" }) });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("card-reveal").first()).toBeVisible();
  await expect(page.getByTestId("reading-preparing")).toBeVisible();
  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("native-answer")).not.toContainText("Formulated answer from DeepSeek.");
  await expect(page.getByTestId("native-reading-body")).toBeVisible();
  await expect(page.getByTestId("reading-preparing")).toHaveCount(0);
});
