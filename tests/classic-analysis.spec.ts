import { expect, test, type Page } from "@playwright/test";

const QUESTION = "Will this situation move forward?";
const UNDERSTANDING = {
  source: "ai",
  originalQuestion: QUESTION,
  normalizedQuestion: QUESTION,
  language: "English",
  isEnglish: true,
  semanticTarget: "situation",
  propositionText: "the situation will move forward",
  propositionKind: "event",
  subject: "general",
  subjects: [],
  intent: "future",
  intents: ["future"],
  requestedAnswerType: "prediction",
  temporalOrientation: "future",
  temporalContext: null,
  timeframe: null,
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
};

async function mockQuestionUnderstanding(page: Page) {
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(UNDERSTANDING),
    });
  });
}

/**
 * Native interpretation flow. The engine runs on the device, so no interpretation or rewrite
 * request is ever made: the test proves that a completed spread is interpreted automatically
 * once question understanding is available and that no interpretation endpoint exists to call.
 */
test("@smoke the native interpretation appears automatically after the cards are drawn", async ({ page }) => {
  let interpretCalls = 0;
  await page.route("**/api/readings/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("interpret") || url.pathname.includes("followup")) {
      interpretCalls += 1;
      await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
      return;
    }
    await route.continue();
  });
  await mockQuestionUnderstanding(page);

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this situation move forward?");
  await page.getByRole("combobox").first().click();
  const threeCard = page.getByRole("option", { name: /^3-Card Sentence/ });
  await threeCard.waitFor({ state: "visible", timeout: 10_000 });
  await threeCard.click();
  await page.getByRole("button", { name: "Draw the Cards" }).click();
  await page.getByRole("button", { name: "Draw 3 cards", exact: true }).click();

  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toBeVisible();
  await expect(page.getByText("Full traditional card meanings")).toBeVisible();
  expect(interpretCalls).toBe(0);
});

test("@smoke shared link interprets locally and shows the answer first", async ({ page }) => {
  let interpretCalls = 0;
  await page.route("**/api/readings/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("interpret") || url.pathname.includes("followup")) {
      interpretCalls += 1;
      await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
      return;
    }
    await route.continue();
  });
  await mockQuestionUnderstanding(page);

  const share = await page.request.post("/api/readings/share", {
    data: {
      t: "Lenormand Reading",
      q: "Will this situation move forward?",
      l: 3,
      c: [
        { i: 1, p: 0, n: "Rider", cn: "Rider" },
        { i: 2, p: 1, n: "Clover", cn: "Clover" },
        { i: 3, p: 2, n: "Ship", cn: "Ship" },
      ],
      a: "",
      s: "sentence-3",
    },
  });
  expect(share.ok()).toBeTruthy();
  const { encoded } = await share.json();

  await page.goto(`/read/shared/${encodeURIComponent(encoded)}`);
  await expect(page.getByText("Full traditional card meanings")).toBeVisible();
  await page.getByRole("button", { name: "Interpret these cards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shared reading" })).toBeVisible();
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15_000 });
  expect(interpretCalls).toBe(0);
});

test("shared link with a completed reading reuses its stored Answer and Reading without provider calls", async ({ page }) => {
  let providerCalls = 0;
  await page.route("**/api/readings/question-understanding", async (route) => {
    providerCalls += 1;
    await route.fulfill({ status: 500, body: "{}" });
  });
  await page.route("**/api/readings/narrative", async (route) => {
    providerCalls += 1;
    await route.fulfill({ status: 500, body: "{}" });
  });

  const share = await page.request.post("/api/readings/share", {
    data: {
      t: "Lenormand Reading",
      q: "Will this situation move forward?",
      l: 3,
      c: [
        { i: 1, p: 0 },
        { i: 2, p: 1 },
        { i: 3, p: 2 },
      ],
      s: "sentence-3",
      a: "Stored native answer about the opening ahead.",
      r: "Stored native reading text about Rider, Clover and Ship.",
      v: "native",
      u: {
        normalizedQuestion: "Will this situation move forward?",
        subject: "general",
        intent: "yes-no",
      },
    },
  });
  expect(share.ok()).toBeTruthy();
  const { encoded } = await share.json();

  await page.goto(`/read/shared/${encodeURIComponent(encoded)}`);
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("native-answer")).toContainText("Stored native answer about the opening ahead.");
  await expect(page.getByTestId("native-reading-body")).toContainText("Stored native reading text about Rider, Clover and Ship.");
  expect(providerCalls).toBe(0);
});
