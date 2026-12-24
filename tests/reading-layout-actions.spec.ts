import { expect, test } from "@playwright/test";
import { mockInterpretation } from "./support/interpretation";

async function openThreeCardReading(page: import("@playwright/test").Page, question: string) {
  await mockInterpretation(page, {
    answer: "The cards favour steady improvement.",
    reading: "The Key opens the line after Mountain, with Heart at its source.",
  });
  await page.goto("/read/new");
  await page.getByLabel("Your Question").fill(question);
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
  await page.getByRole("radio", { name: "My own cards" }).click();
  await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
  await page.getByLabel("Enter your cards").fill("24, 21, 33");
  await page.getByRole("button", { name: "Start Reading", exact: true }).click();
  await page.getByTestId("native-answer").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(600);
}

test("reading DOM order, compact icon actions, clipboard, PDF and native-only export", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let externalModelRequests = 0;
  page.on("request", (request) => {
    if (/api\.deepseek\.com|api\.openai\.com|anthropic\.com/i.test(request.url())) externalModelRequests += 1;
  });
  await openThreeCardReading(page, "Will my relationship improve?");
  const displayedAnswer = (await page.getByTestId("native-answer").innerText()).trim();

  const order = await page.evaluate(() => {
    const question = Array.from(document.querySelectorAll("p")).find((node) => node.textContent?.includes("Will my relationship improve?")) ?? null;
    const cards = document.querySelector('[aria-label="Drawn cards"]');
    const answer = document.querySelector('[data-testid="native-answer"]');
    const reading = document.querySelector('[data-testid="native-reading-body"]');
    const actions = document.querySelector('[data-testid="reading-actions"]');
    const followUp = document.querySelector('[data-testid="follow-up-block"]');
    const elements = { question, cards, answer, reading, actions, followUp };
    const positions = Object.fromEntries(Object.entries(elements).map(([key, el]) => [key, el ? el.getBoundingClientRect().top + window.scrollY : null]));
    const inOrder = (before: Element | null, after: Element | null) =>
      Boolean(before && after && (before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING));
    return {
      positions,
      checks: {
        questionBeforeCards: inOrder(question, cards),
        cardsBeforeAnswer: inOrder(cards, answer),
        answerBeforeReading: inOrder(answer, reading),
        readingBeforeActions: inOrder(reading, actions),
        actionsBeforeFollowUp: inOrder(actions, followUp),
      },
    };
  });
  expect(order.positions.question).not.toBeNull();
  expect(order.checks).toEqual({
    questionBeforeCards: true,
    cardsBeforeAnswer: true,
    answerBeforeReading: true,
    readingBeforeActions: true,
    actionsBeforeFollowUp: true,
  });
  await expect(page.getByTestId("classic-analysis-disclosure")).toHaveCount(0);
  await expect(page.getByText("Reading details")).toHaveCount(0);
  await expect(page.getByText("Full traditional card meanings")).toHaveCount(0);

  const actions = page.getByTestId("reading-actions");
  await expect(actions).toHaveClass(/justify-end/);
  await expect(actions).toHaveClass(/gap-0\.5/);
  const buttons = actions.locator("button");
  await expect(buttons).toHaveCount(3);
  const labels = await buttons.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  expect(labels).toEqual(["Copy complete reading", "Copy for AI", "Download PDF"]);

  const buttonInfo = await buttons.evaluateAll((els) =>
    els.map((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const svg = el.querySelector("svg");
      return {
        text: (el as HTMLElement).innerText.trim(),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        background: style.backgroundColor,
        border: style.borderTopWidth,
        shadow: style.boxShadow,
        title: el.getAttribute("title"),
        iconWidth: svg?.getAttribute("width"),
        strokeWidth: svg?.getAttribute("stroke-width"),
        iconClass: svg?.getAttribute("class"),
      };
    }),
  );
  for (const info of buttonInfo) {
    expect(info.text).toBe("");
    expect(info.width).toBeGreaterThanOrEqual(44);
    expect(info.height).toBeGreaterThanOrEqual(44);
    expect(info.background).toBe("rgba(0, 0, 0, 0)");
    expect(info.border).toBe("0px");
    expect(info.shadow).toMatch(/^(?:none|rgba\(0, 0, 0, 0\))/);
    expect(info.strokeWidth).toBe("1.6");
    expect(info.iconClass).toContain("h-[18px]");
    expect(info.iconClass).toContain("w-[18px]");
    expect(info.title).toBeTruthy();
  }

  // Copy plain text.
  await buttons.nth(0).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Will my relationship improve?");
  expect(copied).toContain("Heart");
  expect(copied).toContain("Mountain");
  expect(copied).toContain("Key");
  expect(copied).toContain("Answer");
  expect(copied).toContain("Your Reading");
  await expect(page.getByRole("status").filter({ hasText: "Complete reading copied" })).toBeAttached();

  // Copy for AI dialog: preview, explicit copy, no automatic network, focus restore.
  const aiNetworkCalls: string[] = [];
  const appOrigin = new URL(page.url()).origin;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin === appOrigin && url.pathname.startsWith("/api/") && !url.pathname.endsWith("/api/readings/completed")) {
      aiNetworkCalls.push(url.toString());
    }
  });
  const aiTrigger = buttons.nth(1);
  const networkBeforeCopy = aiNetworkCalls.length;
  await aiTrigger.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const aiCopied = await page.evaluate(() => navigator.clipboard.readText());
  expect(aiCopied).toContain("LENORMAND INTELLIGENCE");
  expect(aiCopied).toContain("lenormand.context.v6");
  expect(aiCopied).toContain("Will my relationship improve?");
  expect(aiCopied).toContain("Heart");
  expect(aiCopied).toContain(displayedAnswer);
  expect(aiCopied).toContain("Answer: The cards favour steady improvement.");
  expect(aiCopied).toContain("The Key opens the line after Mountain, with Heart at its source.");
  expect(aiCopied).not.toContain("Interpretation plan (actual native plan)");
  expect(aiCopied).not.toContain("native deterministic");
  expect(aiCopied).toContain("Geometrical relationships (valid pairs only)");
  expect(externalModelRequests).toBe(0);
  await expect(aiTrigger).toHaveAttribute("aria-label", "Copied for AI");
  await expect(aiTrigger).toBeFocused();
  expect(aiNetworkCalls.length, JSON.stringify(aiNetworkCalls)).toBe(networkBeforeCopy);

  // PDF download.
  const downloadPromise = page.waitForEvent("download");
  await buttons.nth(2).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const pdf = Buffer.concat(chunks).toString("latin1");
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  expect(pdf).toContain("Will my relationship improve?");

  expect(externalModelRequests).toBe(0);
});
