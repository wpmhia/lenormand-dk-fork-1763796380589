import { expect, test, type Page } from "@playwright/test";

const QUESTION = "Hoe moet ik me vandaag reageren na de autorit?";
const CARDS = "14, 18, 27, 13, 6";

const STRUCTURED = {
  source: "ai",
  originalQuestion: QUESTION,
  normalizedQuestion: "How should I react today after the car ride?",
  language: "nl",
  isEnglish: false,
  semanticTarget: "action",
  propositionText: "the querent should react today after the car ride",
  propositionKind: "action",
  subject: "communication",
  subjects: ["communication"],
  intent: "behavioral-guidance",
  intents: ["behavioral-guidance", "retrospective"],
  requestedAnswerType: "guidance",
  temporalOrientation: "mixed",
  temporalAspect: "event",
  temporalContext: "the car ride",
  timeframe: "today",
  referencedEvents: ["the car ride"],
  reportedFacts: [],
  implicitSubjects: ["communication"],
  embeddedAssumptions: [],
  unresolvedAmbiguities: [],
  missingInformation: [],
  semanticConfidence: 0.92,
  semanticRoles: {
    actor: "the querent",
    recipient: null,
    action: "react",
    purpose: null,
    temporalContext: "after the car ride",
    outcome: null,
  },
  geographicConstraints: [],
  uncertain: false,
  negation: false,
  negationScope: "none",
  conditional: false,
  modality: "recommendation",
  stakes: null,
  alternatives: [],
  entities: [],
  assumption: null,
  isProposition: false,
  propositionDesirability: "neutral",
  propositionConcepts: [],
  actionPhrase: "react",
  actionStance: "descriptive",
  cached: false,
  fallback: false,
};

async function openFiveCardReading(page: Page, question: string, cards: string) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(question);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill(cards);
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await page.getByTestId("native-answer").waitFor({ state: "visible", timeout: 15000 });
}

test("multilingual guidance runs through real UI, native engine and Copy for AI export", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let understandingRequests = 0;
  let providerRequests = 0;
  page.on("request", (request) => {
    if (/api\.deepseek\.com|api\.openai\.com|anthropic\.com/i.test(request.url())) providerRequests += 1;
  });
  await page.route("**/api/readings/question-understanding", async (route) => {
    understandingRequests += 1;
    const body = route.request().postDataJSON() as { question?: string };
    expect(body.question).toBe(QUESTION);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(STRUCTURED),
    });
  });

  await openFiveCardReading(page, QUESTION, CARDS);

  const answer = await page.getByTestId("native-answer").innerText();
  const reading = await page.getByTestId("native-reading-body").innerText();
  expect(understandingRequests).toBe(1);
  expect(answer).toMatch(/react(?:ing)? today after the car ride/i);
  expect(`${answer}\n${reading}`).toMatch(/Letter at the centre/i);
  expect(answer).toMatch(/avoid forcing|take a measured approach|lead with/i);
  expect(answer).not.toMatch(/Respond with caution|rephras|general picture|does not name/i);
  expect(reading).toMatch(/Fox and Dog combine caution with loyalty/i);
  expect(reading).toMatch(/Letter and Child favour simple, brief and uncomplicated communication/i);
  expect(reading).toMatch(/Clouds.*unclear message|premature conclusions/i);
  expect(reading).toMatch(/symbolic guidance.*not a factual account of the car ride/i);
  for (const name of ["Fox", "Dog", "Letter", "Child", "Clouds"]) expect(reading).toContain(name);
  expect(`${answer}\n${reading}`).not.toMatch(/second card changes the emphasis|keeps both currents in view/i);
  expect(providerRequests).toBe(0);

  const copyForAi = page.getByRole("button", { name: "Copy for AI" });
  await copyForAi.click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("lenormand.ai-context.v3");
  expect(copied).toContain(`Original question: ${QUESTION}`);
  expect(copied).toMatch(/Normalized question \([^)]+\): How should I react today after the car ride\?/);
  expect(copied).toContain("Requested answer type: guidance");
  expect(copied).toContain("Temporal orientation: mixed");
  expect(copied).toContain("Referenced events: the car ride");
  expect(copied).toMatch(/Semantic roles: actor=the querent;.*action=react/i);
  expect(copied).toContain("Fox → Dog — modification");
  expect(copied).toContain(answer);
  expect(copied).not.toContain("No reviewed meaning is catalogued");
});

test("malformed multilingual understanding surfaces a retryable error and recovers on retry", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/readings/question-understanding", async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ source: "ai", normalizedQuestion: "" }),
      });
      return;
    }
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
  await page.getByLabel("Enter your cards").fill(CARDS);
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  await expect(
    page.getByText("Question understanding is temporarily unavailable. Please try again."),
  ).toBeVisible();
  expect(calls).toBe(1);

  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByTestId("native-answer").waitFor({ state: "visible", timeout: 15000 });
  expect(calls).toBe(2);
  const answer = await page.getByTestId("native-answer").innerText();
  expect(answer).toMatch(/react(?:ing)? today after the car ride/i);
  expect(await page.getByTestId("native-reading-body").innerText()).toMatch(/Letter at the centre/i);
  expect(answer).not.toMatch(/Respond with caution/i);
});
