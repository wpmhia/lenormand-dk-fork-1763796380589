import { expect, test } from "@playwright/test";

const QUESTION_REQUIRED = "Please enter a question to guide your reading.";

test("@smoke drawing method selection is independent from advancing", async ({ page }) => {
  await page.goto("/read/new");

  const virtual = page.getByRole("radio", { name: "Virtual deck" });
  const physical = page.getByRole("radio", { name: "My own cards" });

  await expect(virtual).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Draw the Cards", exact: true })).toBeVisible();

  await physical.click();
  await expect(physical).toHaveAttribute("aria-checked", "true");
  await expect(virtual).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("heading", { name: "Ask the cards" })).toBeVisible();
  await expect(page.getByLabel("Your Question")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter My Cards", exact: true })).toBeVisible();

  await virtual.click();
  await expect(virtual).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("heading", { name: "Ask the cards" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Draw the Cards", exact: true })).toBeVisible();
});

test("empty question shows an error, method switching stays on setup, and correction clears the error", async ({ page }) => {
  await page.goto("/read/new");

  await page.getByRole("button", { name: "Draw the Cards", exact: true }).click();
  await expect(page.getByText(QUESTION_REQUIRED)).toBeVisible();
  await expect(page.getByLabel("Your Question")).toBeVisible();

  await page.getByRole("radio", { name: "My own cards" }).click();
  await expect(page.getByText(QUESTION_REQUIRED)).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter My Cards", exact: true })).toBeVisible();

  await page.getByLabel("Your Question").fill("Will this situation move forward?");
  await expect(page.getByText(QUESTION_REQUIRED)).toHaveCount(0);
});

test("both methods survive navigating backwards from the drawing step", async ({ page }) => {
  await page.goto("/read/new");

  // Physical method
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByLabel("Your Question").fill("Will this situation move forward?");
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Enter Your Cards" })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("radio", { name: "My own cards" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Enter My Cards", exact: true })).toBeVisible();
  await expect(page.getByLabel("Your Question")).toHaveValue("Will this situation move forward?");

  // Virtual method
  await page.getByRole("radio", { name: "Virtual deck" }).click();
  await page.getByRole("button", { name: "Draw the Cards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Draw Virtual Cards" })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Virtual deck" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Draw the Cards", exact: true })).toBeVisible();
});
