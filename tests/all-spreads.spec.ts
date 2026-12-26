import { expect, test } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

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

const QUESTION = "Will my relationship improve?";

async function mockProviders(page: import("@playwright/test").Page) {
  await mockInterpretation(page, {
    answer: "A concise DeepSeek answer.",
    reading: "The cards are read together in their spread positions.",
  });
}

for (const spread of SPREADS) {
  test(`completes a native reading for ${spread.label}`, async ({ page }) => {
    await mockProviders(page);
    await page.goto("/read/new");
    await page.getByLabel("Your Question").fill(QUESTION);
    await page.getByRole("combobox").first().click();
    await page.getByRole("option", { name: new RegExp(`^${spread.label}`) }).click();
    await page.getByRole("radio", { name: "My own cards" }).click();
    await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
    await page.getByLabel("Enter your cards").fill(spread.cards);
    await page.getByRole("button", { name: "Start Reading", exact: true }).click();

    await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("native-answer")).toContainText("A concise DeepSeek answer.");
    await expect(page.getByTestId("native-reading-body")).toBeVisible();
    await expect(page.getByTestId("reading-error")).toHaveCount(0);
  });
}
