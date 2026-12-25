import { expect, test, type Page } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

async function sectionStyles(page: Page, name: "Answer" | "Your reading") {
  const section = page.getByRole("region", { name, exact: true });
  await expect(section).toBeVisible();
  return section.evaluate((node) => {
    const heading = node.querySelector("h2")!;
    const body = node.querySelector("[data-testid]")!;
    const paragraph = body.querySelector("p") ?? body;
    const headingStyle = getComputedStyle(heading);
    const bodyStyle = getComputedStyle(body);
    const paragraphStyle = getComputedStyle(paragraph);
    return {
      heading: {
        color: headingStyle.color,
        fontFamily: headingStyle.fontFamily,
        fontSize: headingStyle.fontSize,
        fontWeight: headingStyle.fontWeight,
        lineHeight: headingStyle.lineHeight,
      },
      body: {
        color: bodyStyle.color,
        fontFamily: bodyStyle.fontFamily,
        fontSize: paragraphStyle.fontSize,
        fontWeight: paragraphStyle.fontWeight,
        lineHeight: paragraphStyle.lineHeight,
      },
      bodyGap: body.getBoundingClientRect().top - heading.getBoundingClientRect().bottom,
      dividerTopWidth: getComputedStyle(node).borderTopWidth,
    };
  });
}

async function expectConsistentSections(page: Page) {
  const answer = await sectionStyles(page, "Answer");
  const reading = await sectionStyles(page, "Your reading");
  expect(reading.heading).toEqual(answer.heading);
  expect(reading.body).toEqual(answer.body);
  expect(Math.abs(reading.bodyGap - answer.bodyGap)).toBeLessThanOrEqual(1);
  expect(parseFloat(reading.dividerTopWidth)).toBeGreaterThan(0);
}

async function openReading(page: Page) {
  await mockInterpretation(page, {
    answer: "The cards favour measured progress.",
    reading: "The Key opens the line after Mountain, with Heart at its source.",
  });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this move forward?");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("24, 21, 33");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await expect(page.getByTestId("native-answer")).toBeVisible({ timeout: 15_000 });
}

test("Answer and Reading sections share identical presentation on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openReading(page);
  await expectConsistentSections(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectConsistentSections(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Answer and Reading sections share identical presentation in saved history", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "lenormand_readings",
      JSON.stringify([
        {
          id: "saved-consistency-reading",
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

  await page.goto("/history");
  await page.getByRole("button", { name: /How will communication develop\?/ }).click();
  await expectConsistentSections(page);
});

test("Answer and Reading sections share identical presentation in shared readings", async ({ page }) => {
  const share = await page.request.post("/api/readings/share", {
    data: {
      t: "Lenormand Reading",
      q: "Will this situation move forward?",
      l: 3,
      c: [
        { i: 24, p: 0 },
        { i: 21, p: 1 },
        { i: 33, p: 2 },
      ],
      s: "sentence-3",
      a: "A measured yes.",
      r: "The saved shared reading body.",
      v: "ai",
      subjectGender: "unspecified",
    },
  });
  expect(share.ok()).toBeTruthy();
  const { encoded } = (await share.json()) as { encoded: string };
  await page.goto(`/read/shared/${encodeURIComponent(encoded)}`);
  await expect(page.getByTestId("native-reading-body")).toContainText(
    "The saved shared reading body.",
  );
  await expectConsistentSections(page);
});
