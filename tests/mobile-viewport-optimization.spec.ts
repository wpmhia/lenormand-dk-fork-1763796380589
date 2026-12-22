import { expect, test } from "@playwright/test";

const FALLBACK_BODY = JSON.stringify({
  source: "native-neutral",
  fallback: true,
  degraded: true,
  retryable: true,
  error: "Question understanding is temporarily unavailable. Please try again.",
  failureKind: "provider",
  reason: "provider-unavailable",
});

const MOBILE_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 430, height: 932 },
];

test("mobile homepage keeps the compact hero and Start a reading action in view", async ({ page }) => {
  for (const viewport of MOBILE_VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const image = page.locator(".lenormand-hero__image");
    await expect
      .poll(async () => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    const result = await page.evaluate(() => {
      const img = document.querySelector(".lenormand-hero__image") as HTMLImageElement;
      const media = document.querySelector(".lenormand-hero__media")!.getBoundingClientRect();
      const cta = document.querySelector('a[href="/read/new"]')!.getBoundingClientRect();
      const style = getComputedStyle(img);
      return {
        currentSrc: img.currentSrc,
        mediaHeight: media.height,
        ctaBottom: cta.bottom,
        viewportHeight: window.innerHeight,
        objectFit: style.objectFit,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(result.currentSrc, `${viewport.width}x${viewport.height}`).toMatch(/lenormand-hero-mobile-compact/);
    expect(result.objectFit).toBe("cover");
    expect(result.mediaHeight).toBeGreaterThanOrEqual(190);
    expect(result.mediaHeight).toBeLessThanOrEqual(265);
    expect(result.overflow).toBeLessThanOrEqual(1);
    if (viewport.height >= 640) {
      expect(result.ctaBottom, `${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(result.viewportHeight);
    }
  }
});

test("mobile preparation uses the landscape artwork and stays compact in the viewport", async ({ page }) => {
  await page.route("**/api/readings/question-understanding", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 750));
    await route.fulfill({ status: 200, contentType: "application/json", body: FALLBACK_BODY });
  });
  for (const viewport of MOBILE_VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto("/read/new");
    await page.getByLabel("Your Question").fill("What should I focus on next?");
    await page.getByRole("combobox").first().click();
    await page.getByRole("option", { name: /^3-Card Sentence/ }).click();
    await page.getByRole("radio", { name: "My own cards" }).click();
    await page.getByRole("button", { name: "Enter My Cards", exact: true }).click();
    await page.getByLabel("Enter your cards").fill("36, 32, 26");
    await page.getByRole("button", { name: "Start Reading", exact: true }).click();

    const preparation = page.getByTestId("reading-preparing");
    await expect(preparation).toBeVisible();
    const portrait = preparation.getByTestId("reading-preparing-portrait");
    await expect
      .poll(async () => portrait.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    const result = await page.evaluate(() => {
      const img = document.querySelector('[data-testid="reading-preparing-portrait"]') as HTMLImageElement;
      const prep = document.querySelector('[data-testid="reading-preparing"]')!.getBoundingClientRect();
      return {
        currentSrc: img.currentSrc,
        imageHeight: img.getBoundingClientRect().height,
        preparationTop: prep.top,
        preparationBottom: prep.bottom,
        viewportHeight: window.innerHeight,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(result.currentSrc, `${viewport.width}x${viewport.height}`).toMatch(/lenormand-reader-reveal-mobile/);
    expect(result.imageHeight).toBeGreaterThanOrEqual(175);
    expect(result.imageHeight).toBeLessThanOrEqual(240);
    expect(result.overflow).toBeLessThanOrEqual(1);
    if (viewport.height >= 640) {
      expect(result.preparationBottom, `${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(result.viewportHeight);
    }
  }
});
