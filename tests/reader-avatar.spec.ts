import { expect, test } from "@playwright/test";

async function openThreeCardAnswer(page: import("@playwright/test").Page) {
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this move forward?");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("24, 21, 33");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await page.getByTestId("native-answer").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(300);
}

test("Answer uses the fictional reader avatar once, aligned beside the answer on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openThreeCardAnswer(page);

  const answerSection = page.getByRole("region", { name: "Answer" });
  await expect(answerSection).toBeVisible();
  await expect(answerSection.getByRole("heading", { name: "Answer" })).toBeVisible();
  await expect(answerSection.getByTestId("reader-avatar")).toHaveCount(1);
  await expect(answerSection.getByTestId("reader-avatar").locator("img")).toHaveAttribute(
    "alt",
    /Fictional Victorian Lenormand reader portrait/i,
  );

  const desktop = await answerSection.evaluate((section) => {
    const heading = section.querySelector("h2")!.getBoundingClientRect();
    const avatar = section.querySelector('[data-testid="reader-avatar"]')!.getBoundingClientRect();
    const answer = section.querySelector('[data-testid="native-answer"]')!.getBoundingClientRect();
    return {
      headingTop: heading.top,
      avatarWidth: avatar.width,
      avatarLeft: avatar.left,
      avatarTop: avatar.top,
      answerLeft: answer.left,
      answerTop: answer.top,
      answerWidth: answer.width,
    };
  });
  expect(desktop.avatarWidth).toBeGreaterThanOrEqual(68);
  expect(desktop.avatarWidth).toBeLessThanOrEqual(76);
  expect(desktop.headingTop).toBeLessThan(desktop.avatarTop);
  expect(desktop.answerLeft).toBeGreaterThan(desktop.avatarLeft + desktop.avatarWidth - 1);
  expect(Math.abs(desktop.avatarTop - desktop.answerTop)).toBeLessThanOrEqual(6);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const mobile = await answerSection.evaluate((section) => {
    const avatar = section.querySelector('[data-testid="reader-avatar"]')!.getBoundingClientRect();
    const answer = section.querySelector('[data-testid="native-answer"]')!.getBoundingClientRect();
    return {
      avatarWidth: avatar.width,
      avatarTop: avatar.top,
      answerLeft: answer.left,
      answerWidth: answer.width,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(mobile.avatarWidth).toBeGreaterThanOrEqual(48);
  expect(mobile.avatarWidth).toBeLessThanOrEqual(56);
  expect(mobile.answerWidth).toBeGreaterThanOrEqual(200);
  expect(mobile.answerLeft).toBeGreaterThan(0);
  expect(mobile.overflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForTimeout(200);
  const narrow = await answerSection.evaluate((section) => {
    const avatar = section.querySelector('[data-testid="reader-avatar"]')!.getBoundingClientRect();
    const answer = section.querySelector('[data-testid="native-answer"]')!.getBoundingClientRect();
    return {
      avatarWidth: avatar.width,
      avatarBottom: avatar.bottom,
      answerTop: answer.top,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(narrow.avatarWidth).toBeGreaterThanOrEqual(48);
  expect(narrow.avatarWidth).toBeLessThanOrEqual(56);
  expect(narrow.answerTop).toBeGreaterThanOrEqual(narrow.avatarBottom - 1);
  expect(narrow.overflow).toBeLessThanOrEqual(1);
});

test("saved readings reuse the same Answer avatar presentation once", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "lenormand_readings",
      JSON.stringify([
        {
          id: "saved-avatar-reading",
          timestamp: Date.now(),
          question: "How will communication develop?",
          spreadType: "3-Card Sentence",
          cards: [
            { id: 27, name: "Letter", position: "Card 1" },
            { id: 24, name: "Heart", position: "Card 2" },
            { id: 33, name: "Key", position: "Card 3" },
          ],
          interpretationFull:
            "## Answer\nCommunication opens through a heartfelt message.\n\n## Reading\nThe saved reading body remains unchanged.",
        },
      ]),
    );
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/history");
  await page.getByRole("button", { name: /How will communication develop\?/ }).click();
  const savedAnswer = page.getByTestId("saved-answer");
  await expect(savedAnswer).toBeVisible();
  await expect(page.getByRole("heading", { name: "Answer" })).toBeVisible();
  await expect(page.getByTestId("reader-avatar")).toHaveCount(1);
  await expect(savedAnswer).toContainText("Communication opens through a heartfelt message.");
  await expect(page.getByTestId("saved-reading-body")).toContainText(
    "The saved reading body remains unchanged.",
  );
  await expect(page.getByTestId("reader-avatar").locator("img")).toHaveAttribute(
    "src",
    "/images/lenormand-reader-avatar.webp",
  );
});
