import { expect, test } from "@playwright/test";
import { interpretationPayload, mockInterpretation } from "./support/interpretation";

const QUESTION = "Hoe moet ik me vandaag reageren na de autorit?";
const CARDS = "14, 18, 27, 13, 6";
const ANSWER = "Reageer vandaag rustig en check eerst wat de ander werkelijk bedoelt.";
const READING =
  "De Brief in het centrum vraagt om duidelijke communicatie; Vos en Hond wijzen op belang en loyaliteit.";

test("multilingual behavioural question travels to one call and Copy for AI exports the new context", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const requestBodies: Record<string, unknown>[] = [];
  let providerCalls = 0;
  await mockInterpretation(page, {
    answer: ANSWER,
    reading: READING,
    onRequest: (body) => {
      requestBodies.push(body);
      providerCalls += 1;
    },
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill(CARDS);
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText(READING);
  expect(providerCalls).toBe(1);
  expect(requestBodies[0]?.question).toBe(QUESTION);
  expect(requestBodies[0]?.cardIds).toEqual([14, 18, 27, 13, 6]);
  expect(requestBodies[0]?.spreadId).toBe("sentence-5");
  expect(requestBodies[0]?.subjectGender).toBe("unspecified");
  const bodiesWithoutSubjectGender = JSON.stringify(requestBodies).replace(
    /"subjectGender":"(?:male|female|unspecified)"/g,
    "",
  );
  expect(bodiesWithoutSubjectGender).not.toMatch(/normalizedQuestion|subject|intent|polarity|account|history/i);

  await page.getByRole("button", { name: "Copy for AI" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("lenormand.context.v6");
  expect(copied).toContain(`## Question\n${QUESTION}`);
  expect(copied).toContain("Fox");
  expect(copied).toContain("Dog");
  expect(copied).toContain("fixed pair doctrine");
  expect(copied).toContain(`Answer: ${ANSWER}`);
  expect(copied).toContain(READING);
  expect(copied).not.toMatch(/Normalized question|Ordered reading|AI-edited/);
});

test("malformed interpretation response surfaces a retryable error and recovers on retry", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/readings/interpretation", async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ source: "deepseek", answer: "Missing reading" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(interpretationPayload(ANSWER, READING)),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill(CARDS);
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();

  await expect(page.getByTestId("reading-error")).toContainText(
    "We couldn't generate this reading right now. Please try again.",
  );
  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  expect(calls).toBe(1);

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText(READING);
  expect(calls).toBe(2);
});
