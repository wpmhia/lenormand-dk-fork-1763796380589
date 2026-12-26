import { expect, test, type Page } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

const QUESTION = "Hoe kijkt Mahican op dit moment naar ons huwelijk?";

const SPREADS = [
  { label: "Single Card", cards: "24" },
  { label: "3-Card Sentence", cards: "24, 21, 33" },
  { label: "5-Card Sentence", cards: "36, 32, 26, 6, 21" },
  { label: "Petit Tableau", cards: "10, 1, 12, 5, 19, 11, 26, 32, 9" },
  {
    label: "Grand Tableau",
    cards: Array.from({ length: 36 }, (_, index) => index + 1).join(", "),
  },
] as const;

async function selectSpread(page: Page, label: string) {
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: new RegExp(`^${label}`) }).click();
}

for (const spread of SPREADS) {
  test(`subject gender is available for ${spread.label} and physical entry carries Female`, async ({ page }) => {
    const bodies: Record<string, unknown>[] = [];
    await mockInterpretation(page, {
      onRequest: (body) => bodies.push(body),
    });
    await page.goto("/read/new");
    await expect(page.getByRole("radiogroup", { name: "Subject gender (optional)" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Unspecified", exact: true })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("radio", { name: "Male", exact: true })).toHaveAttribute("aria-checked", "false");
    await expect(page.getByRole("radio", { name: "Female", exact: true })).toHaveAttribute("aria-checked", "false");

    await page.getByRole("radio", { name: "Female", exact: true }).click();
    await expect(page.getByRole("radio", { name: "Female", exact: true })).toHaveAttribute("aria-checked", "true");
    await page.getByLabel("Your Question").fill(QUESTION);
    await selectSpread(page, spread.label);
    await page.getByRole("radio", { name: "My own cards" }).click();
    await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
    await page.getByLabel("Enter your cards").fill(spread.cards);
    await page.getByRole("button", { name: "Start Reading", exact: true }).click();

    await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15_000 });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]?.subjectGender).toBe("female");
    expect(bodies[0]?.significatorPreference).toBe("both");
  });
}

test("subject gender selector fits desktop and mobile layouts directly below the question", async ({ page }) => {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/read/new");
    await page.getByLabel("Your Question").fill(QUESTION);
    const layout = await page.evaluate(() => {
      const question = document.querySelector("#question")!.getBoundingClientRect();
      const gender = document.querySelector('[data-testid="subject-gender-selector"]')!.getBoundingClientRect();
      const spread = document.querySelector("#spread-label")!.getBoundingClientRect();
      const method = document.querySelector("#method-label")!.getBoundingClientRect();
      return {
        questionBottom: question.bottom,
        genderTop: gender.top,
        genderBottom: gender.bottom,
        spreadTop: spread.top,
        methodTop: method.top,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(layout.genderTop).toBeGreaterThanOrEqual(layout.questionBottom - 1);
    expect(layout.genderBottom).toBeLessThanOrEqual(layout.spreadTop);
    expect(layout.genderBottom).toBeLessThanOrEqual(layout.methodTop);
    expect(layout.overflow).toBeLessThanOrEqual(1);
    await page.getByRole("radio", { name: "Female", exact: true }).click();
    await expect(page.getByRole("radio", { name: "Female", exact: true })).toHaveAttribute("aria-checked", "true");
  }
});

test("virtual entry carries Female through history, follow-up, Copy for AI and Share", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const bodies: Record<string, unknown>[] = [];
  await mockInterpretation(page, {
    answer: (body) => (body.originalQuestion ? "Follow-up answer." : "Initial answer."),
    onRequest: (body) => bodies.push(body),
  });
  let sharePayload: Record<string, unknown> | null = null;
  await page.route("**/api/readings/share", async (route) => {
    sharePayload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ encoded: "encoded.payload" }),
    });
  });

  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(QUESTION);
  await page.getByRole("radio", { name: "Female", exact: true }).click();
  await selectSpread(page, "3-Card Sentence");
  await page.getByRole("button", { name: "Draw the Cards", exact: true }).click();
  await page.getByRole("button", { name: "Draw 3 cards", exact: true }).click();

  await expect(page.getByTestId("native-answer")).toContainText("Initial answer.", { timeout: 15_000 });
  expect(bodies[0]?.subjectGender).toBe("female");
  expect(bodies[0]?.significatorPreference).toBe("both");

  const stored = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("lenormand_readings") ?? "[]") as { subjectGender?: string }[];
    return raw[0]?.subjectGender;
  });
  expect(stored).toBe("female");

  await page.getByText("Ask a follow-up question").click();
  await page.getByLabel("Follow-up question").fill("And what about next month?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByTestId("follow-up-answer")).toContainText("Follow-up answer.", { timeout: 15_000 });
  expect(bodies[1]?.subjectGender).toBe("female");
  expect(bodies[1]?.significatorPreference).toBe("both");

  await page.getByTestId("reading-actions").getByRole("button", { name: "Copy for AI" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(`## Question\n${QUESTION}`);
  expect(copied).toContain("Subject gender of the person asked about: female");
  expect(copied).toContain("she/her");

  await page.getByRole("button", { name: "Share reading" }).click();
  await expect.poll(() => sharePayload).not.toBeNull();
  expect(sharePayload?.subjectGender).toBe("female");

  await page.goto("/history");
  await expect(page.getByText(QUESTION)).toBeVisible();
  await expect.poll(async () =>
    page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem("lenormand_readings") ?? "[]") as { subjectGender?: string }[];
      return raw[0]?.subjectGender;
    }),
  ).toBe("female");
});
