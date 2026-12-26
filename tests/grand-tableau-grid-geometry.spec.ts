import { expect, test } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

test("Grand Tableau omits the focus selector, includes both significators and keeps grid interactions request-free", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const bodies: Record<string, unknown>[] = [];
  await mockInterpretation(page, {
    answer: "A concise Grand Tableau answer.",
    reading: "A concise Grand Tableau reading.",
    onRequest: (body) => bodies.push(body),
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("What is happening in the family?");
  await page.getByRole("radio", { name: "Female", exact: true }).click();
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^Grand Tableau/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill(Array.from({ length: 36 }, (_, index) => index + 1).join(", "));
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15_000 });

  expect(bodies).toHaveLength(1);
  expect(bodies[0]?.significatorPreference).toBe("both");
  expect(bodies[0]?.subjectGender).toBe("female");

  await expect(page.getByText("Reading focus", { exact: false })).toHaveCount(0);
  await expect(page.getByLabel("Reading focus")).toHaveCount(0);
  await expect(page.getByText("Woman (29)", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Man (28)", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Reading focus and grid geometry", { exact: true })).toHaveCount(0);

  const geometry = page.getByRole("button", { name: "Grid geometry", exact: true });
  await expect(geometry).toBeVisible();
  await geometry.click();
  await expect(page.getByText("Significators", { exact: true })).toBeVisible();
  await expect(page.getByText(/Woman at position 29/)).toBeVisible();
  await expect(page.getByText(/Man at position 28/)).toBeVisible();
  expect(bodies).toHaveLength(1);

  await page.getByRole("button", { name: "Woman card", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Woman");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(bodies).toHaveLength(1);

  await page.getByTestId("reading-actions").getByRole("button", { name: "Copy for AI" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Significator: Woman at position 29 (anima)");
  expect(copied).toContain("Significator: Man at position 28 (animus)");
  expect(copied).toContain("Subject gender of the person asked about: female");
  expect(bodies).toHaveLength(1);

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(geometry).toBeVisible();
  await page.getByRole("button", { name: "Go to row 1" }).click();
  expect(bodies).toHaveLength(1);
});
