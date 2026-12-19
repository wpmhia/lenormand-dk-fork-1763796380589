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
        subject: "development",
        subjects: ["development", "love"],
        intent: "yes-no",
        intents: ["yes-no", "future"],
        temporalContext: null,
        timeframe: null,
        uncertain: false,
        cached: false,
        fallback: false,
        negation: false,
        conditional: false,
        stakes: null,
        alternatives: [],
        entities: [],
        assumption: null,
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
  const diagnostics = page.getByTestId("reading-diagnostics");
  await expect(diagnostics).toBeVisible();
  await expect(diagnostics).toContainText('"finalRenderedSource": "native"');
  await expect(diagnostics).toContainText('"normalizedQuestion": "Will we be happy in the Netherlands?"');
});

test("neutral native fallback is used when question understanding is unavailable", async ({ page }) => {
  const original = "Worden we gelukkig in Nederland?";
  let editorialCalls = 0;
  await page.route("**/api/readings/question-understanding", async (route) => {
    const body = route.request().postDataJSON() as { question?: string };
    expect(body.question).toBe(original);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "native-neutral",
        originalQuestion: original,
        normalizedQuestion: original,
        language: null,
        isEnglish: false,
        subject: null,
        subjects: [],
        intent: null,
        intents: [],
        temporalContext: null,
        timeframe: null,
        uncertain: true,
        cached: false,
        fallback: true,
        reason: "provider-failure",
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
  expect(answer).toMatch(/rephras|does not name|general picture/i);
  expect(answer).not.toMatch(/communication|conversation/i);
  await expect(page.locator("text=AI-edited")).toHaveCount(0);
  expect(editorialCalls).toBe(0);
});
