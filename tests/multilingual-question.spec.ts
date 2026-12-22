import { expect, test } from "@playwright/test";

test("non-English question is understood through the API and answered natively", async ({ page }) => {
  const original = "¿Seremos felices en los Países Bajos?";
  let understandingRequest: { question?: string; originalQuestion?: string } | null = null;
  let editorialCalls = 0;

  await page.route("**/api/readings/question-understanding", async (route) => {
    understandingRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "ai",
        originalQuestion: original,
        normalizedQuestion: "Will we be happy in the Netherlands?",
        language: "spa",
        isEnglish: false,
        semanticTarget: "state",
        propositionText: "we will be happy in the Netherlands",
        propositionKind: "state",
        subject: "development",
        subjects: ["development", "love"],
        intent: "yes-no",
        intents: ["yes-no", "future"],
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
        cached: false,
        fallback: false,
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
        propositionConcepts: ["happiness", "netherlands"],
        actionPhrase: null,
        actionStance: "none",
        semanticRoles: null,
      }),
    });
  });
  await page.route("**/api/readings/editorial", async (route) => {
    editorialCalls += 1;
    await route.fulfill({ status: 404, body: "{}" });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(original);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("native-answer")).toBeVisible();
  const answer = await page.getByTestId("native-answer").innerText();
  expect(answer.length).toBeGreaterThan(40);
  expect(answer).toMatch(/path you are on|outcome|answer/i);
  expect((understandingRequest as { question?: string } | null)?.question).toBe(original);
  expect(JSON.stringify(understandingRequest)).not.toContain("cardIds");
  expect(JSON.stringify(understandingRequest)).not.toContain("spreadId");
  expect(editorialCalls).toBe(0);
  await expect(page.locator("text=AI-edited")).toHaveCount(0);
  if (process.env.E2E_PRODUCTION !== "1") {
    const diagnostics = page.getByTestId("reading-diagnostics");
    await expect(diagnostics).toBeVisible();
    await expect(diagnostics).toContainText('"finalRenderedSource": "native"');
    await expect(diagnostics).toContainText('"normalizedQuestion": "Will we be happy in the Netherlands?"');
  }
});

test("unavailable question understanding shows a retryable error and recovers on retry", async ({ page }) => {
  const original = "Worden we gelukkig in Nederland?";
  let calls = 0;
  let editorialCalls = 0;
  await page.route("**/api/readings/question-understanding", async (route) => {
    calls += 1;
    const body = route.request().postDataJSON() as { question?: string };
    expect(body.question).toBe(original);
    if (calls === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Question understanding is temporarily unavailable. Please try again.", retryable: true }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "ai",
        originalQuestion: original,
        normalizedQuestion: "Will we be happy in the Netherlands?",
        language: "Dutch",
        isEnglish: false,
        semanticTarget: "state",
        propositionText: "we will be happy in the Netherlands",
        propositionKind: "state",
        subject: "development",
        subjects: ["development", "love"],
        intent: "yes-no",
        intents: ["yes-no", "future"],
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
        propositionConcepts: ["happiness", "netherlands"],
        actionPhrase: null,
        actionStance: "none",
        semanticRoles: null,
        cached: false,
        fallback: false,
      }),
    });
  });
  await page.route("**/api/readings/editorial", async (route) => {
    editorialCalls += 1;
    await route.fulfill({ status: 404, body: "{}" });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(original);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  await expect(
    page.getByText("Question understanding is temporarily unavailable. Please try again."),
  ).toBeVisible();
  await expect(page.getByText("5-Card Sentence").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  expect(calls).toBe(1);

  await retry.click();
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("5-Card Sentence").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
  const answer = await page.getByTestId("native-answer").innerText();
  expect(answer).toMatch(/outcome|answer|path|yes|no/i);
  expect(calls).toBe(2);
  await expect(page.locator("text=AI-edited")).toHaveCount(0);
  expect(editorialCalls).toBe(0);
});


test("provider outage offers retry and a traditional reading using the same drawn cards", async ({ page }) => {
  const original = "Wat brengt de komende weken?";
  let calls = 0;
  await page.route("**/api/readings/question-understanding", async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          source: "native-neutral",
          fallback: true,
          degraded: true,
          retryable: true,
          error: "Question understanding is temporarily unavailable. Please try again.",
          failureKind: "provider",
          reason: "provider-unavailable",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "ai",
        originalQuestion: original,
        normalizedQuestion: "What do the coming weeks bring?",
        language: "Dutch",
        isEnglish: false,
        semanticTarget: "situation",
        propositionText: null,
        propositionKind: "other",
        subject: null,
        subjects: [],
        intent: "prediction",
        intents: ["prediction"],
        requestedAnswerType: "prediction",
        temporalOrientation: "future",
        temporalContext: null,
        timeframe: "the coming weeks",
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
        modality: "prediction",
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
      }),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(original);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  const retryButton = page.getByRole("button", { name: "Try again" });
  const traditionalButton = page.getByTestId("continue-traditional-reading");
  await expect(retryButton).toBeVisible();
  await expect(traditionalButton).toBeVisible();
  await expect(page.getByText(original).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
  expect(calls).toBe(1);

  await traditionalButton.click();
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("degraded-reading-notice")).toBeVisible();
  await expect(page.getByTestId("degraded-reading-notice")).toContainText(
    "traditional, question-independent reading",
  );
  await expect(page.getByText(original).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
  const degradedAnswer = await page.getByTestId("native-answer").innerText();
  expect(degradedAnswer.length).toBeGreaterThan(40);
  expect(calls).toBe(1);

  await page.getByTestId("degraded-reading-notice").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("degraded-reading-notice")).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  expect(calls).toBe(2);
});
