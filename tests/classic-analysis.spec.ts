import { expect, test, type Page } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

const QUESTION = "Will this situation move forward?";
const ANSWER = "The cards support a measured move forward.";
const READING = "Rider, Clover and Ship are read together in their positions.";

async function openThreeCardReading(page: Page) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("button", { name: "Draw the Cards" }).click();
  await page.getByRole("button", { name: "Draw 3 cards", exact: true }).click();
}

test("@smoke one interpretation call appears automatically after the cards are drawn", async ({ page }) => {
  let interpretationCalls = 0;
  await mockInterpretation(page, {
    answer: ANSWER,
    reading: READING,
    onRequest: () => {
      interpretationCalls += 1;
    },
  });

  await openThreeCardReading(page);

  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText(READING);
  await expect(page.getByText("Full traditional card meanings")).toBeVisible();
  expect(interpretationCalls).toBe(1);
});

test("@smoke shared link requests one interpretation and shows Answer first", async ({ page }) => {
  let interpretationCalls = 0;
  await mockInterpretation(page, {
    answer: ANSWER,
    reading: READING,
    onRequest: () => {
      interpretationCalls += 1;
    },
  });

  const share = await page.request.post("/api/readings/share", {
    data: {
      t: "Lenormand Reading",
      q: QUESTION,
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
  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText(READING);
  await expect(page.getByTestId("follow-up-block")).toHaveCount(0);
  expect(interpretationCalls).toBe(1);
});


test("follow-up sends one additional call with the original question and fixed cards", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await mockInterpretation(page, {
    answer: (body) => (body.originalQuestion ? "Follow-up answer on the same cards." : "Initial answer."),
    reading: (body) => (body.originalQuestion ? "Follow-up reading on the same spread." : "Initial reading."),
    onRequest: (body) => {
      bodies.push(body);
    },
  });

  await openThreeCardReading(page);
  await expect(page.getByTestId("native-answer")).toContainText("Initial answer.", { timeout: 15_000 });
  await page.getByText("Ask a follow-up question").click();
  await page.getByLabel("Follow-up question").fill("What should I watch for next?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByTestId("follow-up-answer")).toContainText("Follow-up answer on the same cards.", { timeout: 15_000 });
  await expect(page.getByTestId("follow-up-answer")).toContainText("Follow-up reading on the same spread.");
  expect(bodies).toHaveLength(2);
  expect(bodies[1]?.originalQuestion).toBe(QUESTION);
  expect(bodies[1]?.question).toBe("What should I watch for next?");
  expect(bodies[1]?.cardIds).toEqual(bodies[0]?.cardIds);
  expect(bodies[1]?.spreadId).toBe(bodies[0]?.spreadId);
});

test("shared link with stored Answer and Reading makes no interpretation call", async ({ page }) => {
  let providerCalls = 0;
  await page.route("**/api/readings/interpretation", async (route) => {
    providerCalls += 1;
    await route.fulfill({ status: 500, body: "{}" });
  });

  const share = await page.request.post("/api/readings/share", {
    data: {
      t: "Lenormand Reading",
      q: QUESTION,
      l: 3,
      c: [
        { i: 1, p: 0 },
        { i: 2, p: 1 },
        { i: 3, p: 2 },
      ],
      s: "sentence-3",
      a: "Stored answer about the opening ahead.",
      r: "Stored reading text about Rider, Clover and Ship.",
      v: "ai",
      u: { normalizedQuestion: "Legacy shared understanding field" },
    },
  });
  expect(share.ok()).toBeTruthy();
  const { encoded } = await share.json();

  await page.goto(`/read/shared/${encodeURIComponent(encoded)}`);
  await expect(page.getByTestId("native-answer")).toContainText("Stored answer about the opening ahead.", { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText("Stored reading text about Rider, Clover and Ship.");
  expect(providerCalls).toBe(0);
});
