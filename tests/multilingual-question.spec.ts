import { expect, test } from "@playwright/test";
import { interpretationPayload } from "./support/interpretation";

const ORIGINAL = "¿Seremos felices en los Países Bajos?";
const ANSWER = "Sí, el panorama favorece una etapa más luminosa y estable.";
const READING = "El Corazón y la Llave se leen juntos en sus posiciones.";

async function startReading(page: import("@playwright/test").Page, question: string) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(question);
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("36, 32, 26, 6, 21");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
}

test("non-English question is sent unchanged and the Answer and Reading are shown in that language", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  let providerCalls = 0;
  await page.route("**/api/readings/interpretation", async (route) => {
    providerCalls += 1;
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(interpretationPayload(ANSWER, READING)),
    });
  });

  await startReading(page, ORIGINAL);
  await expect(page.getByTestId("native-answer")).toContainText(ANSWER, { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText(READING);
  expect(providerCalls).toBe(1);
  expect(bodies[0]?.question).toBe(ORIGINAL);
  expect(bodies[0]?.spreadId).toBe("sentence-5");
  expect(bodies[0]?.cardIds).toEqual([36, 32, 26, 6, 21]);
  expect(bodies[0]?.subjectGender).toBe("unspecified");
  const bodiesWithoutSubjectGender = JSON.stringify(bodies).replace(
    /"subjectGender":"(?:male|female|unspecified)"/g,
    "",
  );
  expect(bodiesWithoutSubjectGender).not.toMatch(/account|profile|history|normalizedQuestion|subject|intent/i);
  await expect(page.getByTestId("reading-diagnostics")).toHaveCount(0);
});

test("provider failure shows a retryable error with no traditional fallback and recovers on retry", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/readings/interpretation", async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "We couldn't generate this reading right now. Please try again.",
          retryable: true,
          reason: "provider-unavailable",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        interpretationPayload(
          "Nog niet duidelijk; de kaarten wijzen op een geleidelijke opening.",
          "De Sleutel in het midden koppelt hoop aan een concreet gesprek.",
        ),
      ),
    });
  });

  await startReading(page, ORIGINAL);
  await expect(page.getByTestId("reading-error")).toContainText(
    "We couldn't generate this reading right now. Please try again.",
  );
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Continue with a traditional reading")).toHaveCount(0);
  await expect(page.getByTestId("continue-traditional-reading")).toHaveCount(0);
  await expect(page.getByTestId("native-reading")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Drawn cards", exact: true })).toBeVisible();
  expect(calls).toBe(1);

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("native-answer")).toContainText("Nog niet duidelijk", { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText("De Sleutel in het midden");
  await expect(page.getByTestId("reading-error")).toHaveCount(0);
  expect(calls).toBe(2);
});

test("incomplete provider output is rejected without repair or fallback, then retry recovers", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/readings/interpretation", async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ source: "deepseek", answer: "Only an answer" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(interpretationPayload("Hersteld antwoord.", "Herstelde lezing.")),
    });
  });

  await startReading(page, ORIGINAL);
  await expect(page.getByTestId("reading-error")).toContainText(
    "We couldn't generate this reading right now. Please try again.",
  );
  await expect(page.getByTestId("native-answer")).toHaveCount(0);
  expect(calls).toBe(1);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("native-answer")).toContainText("Hersteld antwoord.", { timeout: 15_000 });
  await expect(page.getByTestId("native-reading-body")).toContainText("Herstelde lezing.");
  expect(calls).toBe(2);
});
