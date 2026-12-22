import { test, expect } from "@playwright/test";

test("card detail presents larger artwork left of the information and opens the accessible lightbox", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards/1");

  const trigger = page.getByRole("button", { name: "Enlarge Rider card artwork" });
  await expect(trigger).toBeVisible();
  const artBox = await trigger.boundingBox();
  const titleBox = await page.getByRole("heading", { name: "Rider", level: 1 }).boundingBox();
  expect(artBox).not.toBeNull();
  expect(titleBox).not.toBeNull();
  expect(artBox!.width).toBeGreaterThanOrEqual(340);
  expect(artBox!.width).toBeLessThanOrEqual(400);
  expect(titleBox!.x).toBeGreaterThan(artBox!.x + artBox!.width - 1);

  await trigger.click();
  const lightbox = page.getByTestId("card-lightbox");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.getByRole("heading", { name: "Rider" })).toBeVisible();
  await expect(lightbox.getByText("1 / 36")).toBeVisible();

  const artwork = lightbox.locator('[data-card-artwork-lightbox="true"]');
  await expect(artwork).toBeVisible();
  const imageBox = await artwork.boundingBox();
  expect(imageBox!.width / imageBox!.height).toBeCloseTo(2 / 3, 1);

  await lightbox.getByRole("button", { name: "Zoom in" }).click();
  await expect(lightbox.getByText("150%")).toBeVisible();
  await lightbox.getByRole("button", { name: "Zoom out" }).click();
  await expect(lightbox.getByText("100%")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(lightbox.getByRole("heading", { name: "Clover" })).toBeVisible();
  await expect(lightbox.getByText("2 / 36")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(lightbox.getByRole("heading", { name: "Rider" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
});

test("card detail artwork is prominent on mobile without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards/1");

  const trigger = page.getByRole("button", { name: "Enlarge Rider card artwork" });
  const box = await trigger.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(280);
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await trigger.click();
  const lightbox = page.getByTestId("card-lightbox");
  await expect(lightbox).toBeVisible();
  const stage = lightbox.getByTestId("card-lightbox-stage");
  await expect(stage).toBeVisible();
  const stageBox = await stage.boundingBox();
  await page.evaluate(({ x, y }) => {
    const element = document.querySelector('[data-testid="card-lightbox-stage"]');
    if (!element) return;
    const start = new Touch({ identifier: 1, target: element, clientX: x, clientY: y });
    element.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [start], changedTouches: [start] }));
    const end = new Touch({ identifier: 1, target: element, clientX: x - 140, clientY: y });
    element.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [end] }));
  }, { x: stageBox!.x + stageBox!.width * 0.75, y: stageBox!.y + stageBox!.height / 2 });
  await expect(lightbox.getByRole("heading", { name: "Clover" })).toBeVisible();
});

test("card library artwork opens the shared lightbox while its detail link still works", async ({ page }) => {
  await page.goto("/cards");

  await page.getByRole("button", { name: "Enlarge Rider card artwork" }).click();
  const lightbox = page.getByTestId("card-lightbox");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.getByRole("heading", { name: "Rider" })).toBeVisible();
  await lightbox.getByRole("button", { name: "Next card" }).click();
  await expect(lightbox.getByRole("heading", { name: "Clover" })).toBeVisible();
  await lightbox.getByRole("button", { name: "Close" }).click();
  await expect(lightbox).toHaveCount(0);
  await expect(page).toHaveURL(/\/cards$/);

  const riderDetailLink = page.locator('a[href="/cards/1"]').first();
  const linkBox = await riderDetailLink.boundingBox();
  expect(linkBox).not.toBeNull();
  // The artwork opens the viewer; the card name below it remains the details link.
  await page.mouse.click(linkBox!.x + linkBox!.width / 2, linkBox!.y + linkBox!.height - 8);
  await expect(page).toHaveURL(/\/cards\/1$/);
});

test("daily card artwork opens the reusable lightbox", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Draw today's card" }).first().click();
  const dailyDialog = page.getByRole("dialog");
  await expect(dailyDialog).toBeVisible();
  await dailyDialog.getByRole("button", { name: "Reveal my card" }).click();
  const enlarge = dailyDialog.getByRole("button", { name: /Enlarge .* card artwork/ });
  await expect(enlarge).toBeVisible({ timeout: 5000 });
  await enlarge.click();
  const lightbox = page.getByTestId("card-lightbox");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.getByText("Full artwork")).toBeVisible();
  await lightbox.getByRole("button", { name: "Close" }).click();
  await expect(lightbox).toHaveCount(0);
  await expect(dailyDialog).toBeVisible();
});

test("pairs tab explains the empty source-reviewed registry and separates native-derived interpretations", async ({ page }) => {
  await page.goto("/cards/1");
  await page.getByRole("tab", { name: "Pairs" }).click();
  await expect(page.getByRole("heading", { name: "Source-reviewed combinations" })).toBeVisible();
  await expect(page.getByText("0 recorded")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Native engine-derived interpretations" })).toBeVisible();
  await expect(page.getByText(/not source-reviewed historical definitions/i)).toBeVisible();
});
