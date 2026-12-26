import { expect, test } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

test("follow-up exchanges read as a continuation with clean prose, dividers and bottom input", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let followUpCount = 0;
  const bodies: Record<string, unknown>[] = [];
  await mockInterpretation(page, {
    answer: (body) => {
      if (!body.originalQuestion) return "The initial Answer.";
      followUpCount += 1;
      return `Follow-up prose answer ${followUpCount}.`;
    },
    reading: "The initial Reading paragraph explains the cards in the spread.",
    onRequest: (body) => bodies.push(body),
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill("Will this move forward?");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("24, 21, 33");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await expect(page.getByTestId("native-answer")).toContainText("The initial Answer.", { timeout: 15_000 });

  const block = page.getByTestId("follow-up-block");
  await block.getByText("Ask a follow-up question", { exact: true }).click();
  const input = block.getByLabel("Follow-up question");
  await expect(input).toHaveAttribute("placeholder", "Ask a follow-up question…");
  await expect(block).not.toContainText("Same cards");

  await input.fill("What should I watch for next?");
  await input.press("Enter");
  const first = block.getByTestId("follow-up-answer").first();
  await expect(first).toContainText("Follow-up prose answer 1.", { timeout: 15_000 });
  await expect(first).toContainText("What should I watch for next?");
  expect(bodies).toHaveLength(2);

  await expect(page.getByText("Follow-up answer", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Follow-up question", { exact: true })).toHaveCount(0);

  const typography = await first.evaluate((article) => {
    const question = article.querySelector('[data-testid="follow-up-question"]')!;
    const answer = article.querySelector(".reading-copy")!;
    const paragraph = answer.querySelector("p") ?? answer;
    const mainParagraph = document.querySelector('[data-testid="native-answer"] p')!;
    const qStyle = getComputedStyle(question);
    const bodyStyle = getComputedStyle(answer);
    const pStyle = getComputedStyle(paragraph);
    const mainStyle = getComputedStyle(mainParagraph);
    const articleStyle = getComputedStyle(article);
    return {
      questionWeight: Number(qStyle.fontWeight),
      questionSize: qStyle.fontSize,
      bodySize: bodyStyle.fontSize,
      paragraphSize: pStyle.fontSize,
      paragraphLineHeight: pStyle.lineHeight,
      paragraphColor: pStyle.color,
      mainSize: mainStyle.fontSize,
      mainLineHeight: mainStyle.lineHeight,
      mainColor: mainStyle.color,
      articleBackground: articleStyle.backgroundColor,
      articleBorderTop: articleStyle.borderTopWidth,
    };
  });
  expect(typography.questionWeight).toBeGreaterThanOrEqual(500);
  expect(typography.questionSize).toBe(typography.mainSize);
  expect(typography.paragraphSize).toBe(typography.mainSize);
  expect(typography.paragraphLineHeight).toBe(typography.mainLineHeight);
  expect(typography.paragraphColor).toBe(typography.mainColor);
  expect(typography.articleBackground).toBe("rgba(0, 0, 0, 0)");
  expect(typography.articleBorderTop).toBe("0px");

  const actions = first.getByTestId("follow-up-actions");
  await expect(actions).toHaveClass(/justify-end/);
  await expect(actions.getByRole("button")).toHaveCount(2);
  await expect(actions.getByRole("button", { name: "Copy follow-up answer" })).toBeVisible();
  await expect(actions.getByRole("button", { name: "Copy for AI" })).toBeVisible();

  await actions.getByRole("button", { name: "Copy follow-up answer" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("What should I watch for next?");
  expect(copied).toContain("Follow-up prose answer 1.");

  await input.fill("And after that?");
  await block.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(block.getByTestId("follow-up-answer")).toHaveCount(2, { timeout: 15_000 });
  const second = block.getByTestId("follow-up-answer").nth(1);
  await expect(second).toContainText("Follow-up prose answer 2.");
  const divider = await second.evaluate((article) => {
    const style = getComputedStyle(article);
    return { borderTop: style.borderTopWidth, paddingTop: parseFloat(style.paddingTop) };
  });
  expect(parseFloat(divider.borderTop)).toBeGreaterThan(0);
  expect(divider.paddingTop).toBeGreaterThan(0);

  const placement = await block.evaluate((node) => {
    const history = node.querySelector('[data-testid="follow-up-history"]')!;
    const input = node.querySelector('input[aria-label="Follow-up question"]')!;
    const entries = node.querySelectorAll('[data-testid="follow-up-answer"]');
    const last = entries[entries.length - 1]!;
    return {
      inputBelowHistory: input.getBoundingClientRect().top >= history.getBoundingClientRect().bottom,
      inputBelowLastAnswer: input.getBoundingClientRect().top >= last.getBoundingClientRect().bottom,
      domOrder: Boolean(history.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  expect(placement).toEqual({ inputBelowHistory: true, inputBelowLastAnswer: true, domOrder: true });
  expect(bodies).toHaveLength(3);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await block.evaluate((node) => {
    const input = node.querySelector('input[aria-label="Follow-up question"]')!;
    const rect = input.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      inputWidth: rect.width,
      viewportWidth: document.documentElement.clientWidth,
    };
  });
  expect(mobile.overflow).toBeLessThanOrEqual(1);
  expect(mobile.inputWidth).toBeLessThanOrEqual(mobile.viewportWidth);
  await expect(input).toBeVisible();
  await expect(second).toBeVisible();
});
