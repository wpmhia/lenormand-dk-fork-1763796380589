import { expect, test } from "@playwright/test";

test("non-English question is normalised through the API before native interpretation and enhanced English output is displayed", async ({ page }) => {
  const original = "¿Seremos felices en los Países Bajos?";
  let understandingRequest: { question?: string } | null = null;
  let editorialRequest: Record<string, unknown> | null = null;

  await page.route("**/api/readings/question-understanding", async (route) => {
    understandingRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "ai",
        originalQuestion: original,
        normalizedQuestion: "Will we be happy in the Netherlands?",
        language: "Spanish",
        isEnglish: false,
        subject: "travel",
        subjects: ["travel", "development"],
        intent: "prediction",
        intents: ["prediction", "future"],
        temporalContext: null,
        timeframe: null,
        uncertain: false,
        cached: false,
        fallback: false,
      }),
    });
  });
  await page.route("**/api/readings/editorial", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ enabled: true, killSwitch: false, hasApiKey: true, model: "deepseek-flash" }),
      });
      return;
    }
    editorialRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        enhanced: true,
        source: "deepseek",
        reading: {
          answer: "Happiness is possible, though the cards ask for patience and clarity.",
          reading: "The line moves through uncertainty toward a steadier outlook without promising a fixed outcome.",
        },
        fallback: false,
        cached: false,
        meta: { model: "deepseek-flash", inputTokens: 500, outputTokens: 40, latencyMs: 100, estimatedCostUsd: 0.00003 },
      }),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(original);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await page.locator("text=AI-edited").waitFor({ state: "visible", timeout: 15000 });
  await expect(page.getByTestId("native-answer")).toContainText("Happiness is possible");
  expect(understandingRequest?.question).toBe(original);
  expect(editorialRequest?.question).toBe(original);
  expect(editorialRequest?.cardIds).toEqual([36, 32, 26, 6, 21]);
  expect((editorialRequest?.understanding as { normalizedQuestion?: string } | undefined)?.normalizedQuestion).toBe(
    "Will we be happy in the Netherlands?",
  );
  expect(JSON.stringify(understandingRequest)).not.toContain("communication");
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
    await route.fulfill({ status: 500, body: "{}" });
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
