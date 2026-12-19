import { expect, test, type Page } from "@playwright/test";

const QUESTION = "Hoe moet ik me vandaag reageren na de autorit?";
const CARDS = "14, 18, 27, 13, 6";

const STRUCTURED = {
  source: "ai",
  originalQuestion: QUESTION,
  normalizedQuestion: "How should I react today after the car ride?",
  language: "nl",
  isEnglish: false,
  subject: "communication",
  subjects: ["communication"],
  intent: "behavioral-guidance",
  intents: ["behavioral-guidance", "retrospective"],
  requestedAnswerType: "guidance",
  temporalOrientation: "mixed",
  temporalContext: "the car ride",
  timeframe: "today",
  referencedEvents: ["the car ride"],
  implicitSubjects: ["communication"],
  embeddedAssumptions: [],
  unresolvedAmbiguities: [],
  missingInformation: [],
  semanticConfidence: 0.92,
  uncertain: false,
  cached: false,
  fallback: false,
};

async function mockEditorialDisabled(page: Page) {
  await page.route("**/api/readings/editorial", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ enabled: false, killSwitch: false, hasApiKey: false }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        enhanced: false,
        source: "native",
        fallback: true,
        reading: { answer: "", reading: "" },
      }),
    });
  });
}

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
  await mockEditorialDisabled(page);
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
  expect(answer).toMatch(/Respond with caution, friendliness and restraint\./i);
  expect(answer).toMatch(/With Letter at the centre, keep communication simple and respectful/i);
  expect(answer).toMatch(/about the car ride/i);
  expect(answer).toMatch(/Fox and Dog combine caution with loyalty/i);
  expect(answer).toMatch(/Letter and Child favour simple, brief and uncomplicated communication/i);
  expect(answer).toMatch(/Clouds closes the line with unresolved uncertainty/i);
  expect(answer).not.toMatch(/rephras|general picture|does not name/i);
  expect(reading).toMatch(/symbolic guidance.*not a factual account of the car ride/i);
  for (const name of ["Fox", "Dog", "Letter", "Child", "Clouds"]) expect(reading).toContain(name);
  expect(`${answer}\n${reading}`).not.toMatch(/second card changes the emphasis|keeps both currents in view/i);
  expect(providerRequests).toBe(0);

  const copyForAi = page.getByRole("button", { name: "Copy for AI" });
  await copyForAi.click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("lenormand.ai-context.v3");
  expect(copied).toContain(`Original question: ${QUESTION}`);
  expect(copied).toContain("Normalized question (nld): How should I react today after the car ride?");
  expect(copied).toContain("Requested answer type: guidance");
  expect(copied).toContain("Temporal orientation: mixed");
  expect(copied).toContain("Referenced events: the car ride");
  expect(copied).toContain("Fox → Dog — modification");
  expect(copied).toContain(answer);
  expect(copied).not.toContain("No reviewed meaning is catalogued");
});

test("malformed or unavailable multilingual understanding falls back to a coherent native reading", async ({ page }) => {
  await mockEditorialDisabled(page);
  await page.route("**/api/readings/question-understanding", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ source: "ai", normalizedQuestion: "" }),
    });
  });

  await openFiveCardReading(page, QUESTION, CARDS);
  const answer = await page.getByTestId("native-answer").innerText();
  const reading = await page.getByTestId("native-reading-body").innerText();
  expect(answer.length).toBeGreaterThan(40);
  expect(answer).toMatch(/does not give a reliable subject|symbolic picture/i);
  expect(reading).toContain("Fox");
  expect(reading).toContain("Clouds");
});
