import { expect, test, type Page } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";
import { buildDeterministicReading } from "../lib/interpretation/nlg";
const GENERATED_LINE_READING = buildDeterministicReading({
  spreadId: "sentence-3",
  cardIds: [24, 21, 33],
}).reading;
const GENERATED_GRAND_TABLEAU_READING = buildDeterministicReading({
  spreadId: "grand-tableau",
  cardIds: [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36],
}).reading;
const REALISTIC_ANSWER =
  "The cards point to a measured **step forward** rather than an immediate leap.\n\nA practical opening appears once the obstacle is named, and the way ahead becomes easier to read.";


async function sectionStyles(page: Page, name: "Answer" | "Your reading") {
  const section = page.getByRole("region", { name, exact: true });
  await expect(section).toBeVisible();
  return section.evaluate((node) => {
    const surface = node.closest("article.reading-surface") ?? node.parentElement!;
    const heading = node.querySelector("h2")!;
    const body = node.querySelector("[data-testid]")!;
    const paragraph = body.querySelector("p") ?? body;
    const headingStyle = getComputedStyle(heading);
    const bodyStyle = getComputedStyle(body);
    const paragraphStyle = getComputedStyle(paragraph);
    const sectionStyle = getComputedStyle(node);
    const surfaceLeft = surface.getBoundingClientRect().left;
    return {
      heading: {
        color: headingStyle.color,
        fontFamily: headingStyle.fontFamily,
        fontSize: headingStyle.fontSize,
        fontWeight: headingStyle.fontWeight,
        lineHeight: headingStyle.lineHeight,
      },
      body: {
        color: paragraphStyle.color,
        fontFamily: paragraphStyle.fontFamily,
        fontSize: paragraphStyle.fontSize,
        fontWeight: paragraphStyle.fontWeight,
        lineHeight: paragraphStyle.lineHeight,
        letterSpacing: paragraphStyle.letterSpacing,
        textAlign: paragraphStyle.textAlign,
      },
      paragraphBox: {
        marginTop: paragraphStyle.marginTop,
        paddingLeft: paragraphStyle.paddingLeft,
        borderLeftWidth: paragraphStyle.borderLeftWidth,
        borderTopWidth: paragraphStyle.borderTopWidth,
        indent: Math.round((paragraph.getBoundingClientRect().left - surfaceLeft) * 100) / 100,
      },
      section: {
        borderLeftWidth: sectionStyle.borderLeftWidth,
        paddingLeft: sectionStyle.paddingLeft,
        borderTopWidth: sectionStyle.borderTopWidth,
        borderTopColor: sectionStyle.borderTopColor,
      },
      bodyGap: Math.round((body.getBoundingClientRect().top - heading.getBoundingClientRect().bottom) * 100) / 100,
      containerClass: surface.className,
      surfaceCount: surface.querySelectorAll("article.reading-surface").length,
      bodyRectLeft: Math.round((body.getBoundingClientRect().left - surfaceLeft) * 100) / 100,
      bodyStyleLeft: bodyStyle.textAlign,
    };
  });
}

async function expectConsistentSections(page: Page) {
  const answer = await sectionStyles(page, "Answer");
  const reading = await sectionStyles(page, "Your reading");
  expect(reading.heading).toEqual(answer.heading);
  expect(reading.body).toEqual(answer.body);
  expect(reading.paragraphBox).toEqual(answer.paragraphBox);
  expect(reading.bodyGap).toBeCloseTo(answer.bodyGap, 1);
  expect(reading.bodyRectLeft).toBeCloseTo(answer.bodyRectLeft, 1);
  expect(reading.bodyStyleLeft).toBe(answer.bodyStyleLeft);
  expect(answer.section.borderLeftWidth).toBe("0px");
  expect(reading.section.borderLeftWidth).toBe("0px");
  expect(answer.section.paddingLeft).toBe("0px");
  expect(reading.section.paddingLeft).toBe("0px");
  expect(answer.section.borderTopWidth).toBe("0px");
  expect(parseFloat(reading.section.borderTopWidth)).toBeGreaterThan(0);
  expect(parseFloat(reading.section.borderTopWidth)).toBeLessThanOrEqual(1.5);
  expect(reading.containerClass).toBe(answer.containerClass);
  expect(reading.surfaceCount).toBe(answer.surfaceCount);
}
async function openReading(page: Page, reading?: string, answer?: string) {
  await mockInterpretation(page, {
    answer: answer ?? REALISTIC_ANSWER,
    reading: reading ?? GENERATED_LINE_READING,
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

const STRUCTURED_READING = [
  "The reading opens with a written message of affection and a measured answer.",
  "",
  "### Horizontal lines",
  "",
  "#### Top row",
  "",
  "- **Letter with Heart**: A written message of affection.",
  "- **Heart with Key**: A heartfelt answer.",
  "",
  "### Vertical lines",
  "",
  "#### Left column",
  "",
  "- **Letter with Moon**: A message that stirs feeling.",
].join("\n");

test("Answer and Reading sections share identical presentation on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openReading(page);
  await expect(page.locator("article.reading-surface")).toHaveCount(1);
  await expectConsistentSections(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectConsistentSections(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Reading subsections have one clear hierarchy, muted gold headings and emphasised combination names", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openReading(page, STRUCTURED_READING);

  const body = page.getByTestId("native-reading-body");
  await expect(body.locator("h3")).toHaveText(["Horizontal lines", "Vertical lines"]);
  await expect(body.locator("h4")).toHaveText(["Top row", "Left column"]);
  await expect(body.locator("h2")).toHaveCount(0);
  const display = page.getByTestId("native-reading");
  await expect(display.getByRole("heading", { name: "Your reading", exact: true })).toHaveCount(1);
  await expect(display.getByRole("heading", { name: "Reading", exact: true })).toHaveCount(0);
  await expect(body.getByText("Reading", { exact: true })).toHaveCount(0);

  const hierarchy = await body.evaluate((node) => {
    const h3 = node.querySelector("h3")!;
    const h4 = node.querySelector("h4")!;
    const li = node.querySelector("li")!;
    const strong = li.querySelector("strong")!;
    const h3Style = getComputedStyle(h3);
    const h4Style = getComputedStyle(h4);
    return {
      h3Font: h3Style.fontFamily,
      h3Size: parseFloat(h3Style.fontSize),
      h4Size: parseFloat(h4Style.fontSize),
      h3Color: h3Style.color,
      h4Color: h4Style.color,
      bodyColor: getComputedStyle(node).color,
      liWeight: getComputedStyle(li).fontWeight,
      strongWeight: getComputedStyle(strong).fontWeight,
      liBorder: getComputedStyle(li).borderTopWidth,
      liLineHeight: parseFloat(getComputedStyle(li).lineHeight),
      liFontSize: parseFloat(getComputedStyle(li).fontSize),
    };
  });
  expect(hierarchy.h3Font).toContain("Cormorant Garamond");
  expect(hierarchy.h4Size).toBeLessThan(hierarchy.h3Size);
  expect(hierarchy.h3Color).not.toBe(hierarchy.bodyColor);
  expect(hierarchy.h4Color).not.toBe(hierarchy.bodyColor);
  expect(Number(hierarchy.strongWeight)).toBeGreaterThan(Number(hierarchy.liWeight));
  expect(hierarchy.strongWeight).toBe("600");
  expect(hierarchy.liBorder).toBe("0px");
  expect(hierarchy.liLineHeight / hierarchy.liFontSize).toBeGreaterThanOrEqual(1.5);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(body.locator("h3")).toHaveText(["Horizontal lines", "Vertical lines"]);
  const mobile = await body.evaluate((node) => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    bodyWidth: node.getBoundingClientRect().width,
    maxChildWidth: Math.max(...Array.from(node.children).map((child) => child.getBoundingClientRect().width)),
  }));
  expect(mobile.overflow).toBeLessThanOrEqual(1);
  expect(mobile.maxChildWidth).toBeLessThanOrEqual(mobile.bodyWidth + 1);
  await expectConsistentSections(page);
});

test("Answer and Reading sections share identical presentation in saved history and strip legacy Reading headings", async ({ page }) => {
  const storedFull = `## Answer\nCommunication opens through a heartfelt message.\n\n## Reading\n\nReading\n\n${STRUCTURED_READING}`;
  await page.addInitScript((interpretationFull) => {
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
          interpretationFull,
        },
      ]),
    );
  }, storedFull);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/history");
  await page.getByRole("button", { name: /How will communication develop\?/ }).click();
  const body = page.getByTestId("saved-reading-body");
  await expect(body).toContainText("A written message of affection.");
  await expect(body.locator("h3")).toHaveText(["Horizontal lines", "Vertical lines"]);
  await expect(body.locator("h4")).toHaveText(["Top row", "Left column"]);
  await expect(page.getByRole("heading", { name: "Reading", exact: true })).toHaveCount(0);
  await expect(body.getByText("Reading", { exact: true })).toHaveCount(0);
  await expectConsistentSections(page);

  const stored = await page.evaluate(() => localStorage.getItem("lenormand_readings"));
  expect(JSON.parse(stored!)[0].interpretationFull).toBe(storedFull);
});

test("Answer and Reading sections share identical presentation in shared readings", async ({ page }) => {
  const storedReading = `Reading\n\n${STRUCTURED_READING}`;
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
      r: storedReading,
      v: "ai",
      subjectGender: "unspecified",
    },
  });
  expect(share.ok()).toBeTruthy();
  const { encoded } = (await share.json()) as { encoded: string };
  await page.goto(`/read/shared/${encodeURIComponent(encoded)}`);
  const body = page.getByTestId("native-reading-body");
  await expect(body).toContainText("A written message of affection.");
  await expect(body.locator("h3")).toHaveText(["Horizontal lines", "Vertical lines"]);
  await expect(page.getByRole("heading", { name: "Reading", exact: true })).toHaveCount(0);
  await expect(body.getByText("Reading", { exact: true })).toHaveCount(0);
  await expectConsistentSections(page);
});

test("Grand Tableau evidence stays in one compact expandable section on desktop and mobile", async ({ page }) => {
  const reading = [
    "At the centre stands **Heart**, with **Letter** beside it.",
    "",
    "### Explore all card combinations and houses",
    "",
    "#### Houses",
    "",
    "- **House 1**: Rider in its own house: News, messages, arrival, movement.",
  ].join("\n");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openReading(page, reading);

  const body = page.getByTestId("native-reading-body");
  const details = body.getByTestId("reading-evidence");
  await expect(details).toHaveCount(1);
  await expect(details.locator("summary")).toHaveText("Explore all card combinations and houses");
  await expect(details).toHaveJSProperty("open", false);
  await expect(body.getByText("Explore all card combinations and houses", { exact: true })).toHaveCount(1);
  await expect(body.getByRole("heading", { name: "Explore all card combinations and houses", exact: true })).toHaveCount(0);
  await expect(details.getByText("Rider in its own house")).not.toBeVisible();

  await details.locator("summary").click();
  await expect(details).toHaveJSProperty("open", true);
  await expect(details.getByText("Rider in its own house")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await expectConsistentSections(page);
});

test("realistic generated prose shares paragraph rhythm, inline weights, indentation, borders and spacing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openReading(page, GENERATED_GRAND_TABLEAU_READING, REALISTIC_ANSWER);
  await expectConsistentSections(page);

  const answer = page.getByTestId("native-answer");
  const reading = page.getByTestId("native-reading-body");
  const answerStrong = answer.locator("strong").first();
  await expect(answerStrong).toHaveText("step forward");
  const readingStrong = reading.locator("details strong").first();
  const strongStyles = await Promise.all([answerStrong, readingStrong].map((locator) =>
    locator.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        fontWeight: style.fontWeight,
        color: style.color,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
      };
    }),
  ));
  expect(strongStyles[0]).toEqual(strongStyles[1]);
  expect(strongStyles[0]!.fontWeight).toBe("600");

  const mainBoldCount = await reading.locator(":scope > p strong").count();
  expect(mainBoldCount).toBe(0);

  const paragraphSpacing = await page.evaluate(() => {
    const read = (testId: string) => {
      const body = document.querySelector(`[data-testid="${testId}"]`)!;
      const paragraphs = Array.from(body.querySelectorAll(":scope > p"));
      const first = getComputedStyle(paragraphs[0]!);
      const second = getComputedStyle(paragraphs[1]!);
      return {
        marginBottom: first.marginBottom,
        marginTop: second.marginTop,
        gap: Math.round(
          (paragraphs[1]!.getBoundingClientRect().top - paragraphs[0]!.getBoundingClientRect().bottom) * 100,
        ) / 100,
      };
    };
    return { answer: read("native-answer"), reading: read("native-reading-body") };
  });
  expect(paragraphSpacing.answer.marginBottom).toBe("12px");
  expect(paragraphSpacing.reading).toEqual(paragraphSpacing.answer);

  const details = reading.getByTestId("reading-evidence");
  await details.locator("summary").click();
  await expect(details).toHaveJSProperty("open", true);
  await expect(readingStrong).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expectConsistentSections(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

