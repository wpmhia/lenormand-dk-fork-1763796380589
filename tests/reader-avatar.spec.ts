import { expect, test } from "@playwright/test";

async function openThreeCardAnswer(page: import("@playwright/test").Page) {
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "ai",
        originalQuestion: "Will this move forward?",
        normalizedQuestion: "Will this move forward?",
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
        meta: { providerCalled: true, model: "deepseek-flash", inputTokens: 300, outputTokens: 80, latencyMs: 120, estimatedCostUsd: 0.001, cacheHit: false, reason: "normalized" },
      }),
    });
  });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this move forward?");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("24, 21, 33");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await page.getByTestId("native-answer").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(300);
}

test("Answer renders without a duplicate avatar while the heading reveal portrait stays visible", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openThreeCardAnswer(page);

  const answerSection = page.getByRole("region", { name: "Answer" });
  await expect(answerSection).toBeVisible();
  await expect(answerSection.getByRole("heading", { name: "Answer" })).toBeVisible();
  await expect(answerSection.getByTestId("reader-avatar")).toHaveCount(0);

  const revealPortrait = page.getByTestId("reader-reveal-portrait");
  await expect(revealPortrait).toBeVisible();
  const revealImage = revealPortrait.locator("img");
  await expect(revealImage).toHaveAttribute("src", /lenormand-reader-reveal[^/]*\.webp/);
  await expect
    .poll(async () =>
      revealImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await expect(revealPortrait).toBeVisible();
  await expect(answerSection.getByTestId("reader-avatar")).toHaveCount(0);
  const mobile = await answerSection.evaluate((section) => {
    const answer = section.querySelector('[data-testid="native-answer"]')!.getBoundingClientRect();
    const sectionBox = section.getBoundingClientRect();
    return {
      answerLeft: answer.left,
      answerWidth: answer.width,
      sectionWidth: sectionBox.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(mobile.answerWidth).toBeGreaterThanOrEqual(mobile.sectionWidth - 2);
  expect(mobile.answerLeft).toBeGreaterThan(0);
  expect(mobile.overflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForTimeout(200);
  await expect(answerSection.getByTestId("reader-avatar")).toHaveCount(0);
  const narrow = await answerSection.evaluate((section) => {
    const answer = section.querySelector('[data-testid="native-answer"]')!.getBoundingClientRect();
    return {
      answerWidth: answer.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(narrow.answerWidth).toBeGreaterThanOrEqual(240);
  expect(narrow.overflow).toBeLessThanOrEqual(1);
});

test("saved readings render the Answer without a duplicate avatar", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "lenormand_readings",
      JSON.stringify([
        {
          id: "saved-avatar-reading",
          timestamp: Date.now(),
          question: "How will communication develop?",
          spreadType: "3-Card Sentence",
          cards: [
            { id: 27, name: "Letter", position: "Card 1" },
            { id: 24, name: "Heart", position: "Card 2" },
            { id: 33, name: "Key", position: "Card 3" },
          ],
          interpretationFull:
            "## Answer\nCommunication opens through a heartfelt message.\n\n## Reading\nThe saved reading body remains unchanged.",
        },
      ]),
    );
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/history");
  await page.getByRole("button", { name: /How will communication develop\?/ }).click();
  const savedAnswer = page.getByTestId("saved-answer");
  await expect(savedAnswer).toBeVisible();
  await expect(page.getByRole("heading", { name: "Answer" })).toBeVisible();
  await expect(page.getByTestId("reader-avatar")).toHaveCount(0);
  await expect(savedAnswer).toContainText("Communication opens through a heartfelt message.");
  await expect(page.getByTestId("saved-reading-body")).toContainText(
    "The saved reading body remains unchanged.",
  );
});
