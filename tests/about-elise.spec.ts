import { expect, test, type Page } from "@playwright/test";

async function waitForImage(page: Page, src: string) {
  const image = page.locator(`img[src="${src}"]`);
  await expect(image).toBeVisible();
  await expect
    .poll(async () => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  return image;
}

test("About presents Élise Laurent with the supplied photography", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/about");

  await expect(page.getByRole("heading", { level: 1, name: "Meet Élise Laurent" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /French tradition\.\s*Nordic simplicity\./ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why Denmark?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A moment for yourself" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Credits & transparency" })).toBeVisible();
  await expect(page.getByText(/Élise Laurent is the Lenormand reader behind Lenormand\.dk/i)).toBeVisible();
  await expect(page.locator("article")).not.toContainText(/fictional|AI-generated|do not depict a real person/i);

  const editorialImages = page.locator("article img");
  await expect(editorialImages).toHaveCount(3);
  await waitForImage(page, "/images/about/elise-laurent.webp");
  for (const src of [
    "/images/about/elise-disneyland.jpg",
    "/images/about/elise-dinner.jpg",
  ]) {
    const image = page.locator(`img[src="${src}"]`);
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();
    await expect
      .poll(async () => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 1024))
      .toBe(true);
  }
  await expect(page.locator('img[src*="elise-victorian"]')).toHaveCount(0);

  for (const src of ["lenormand-about-hero", "lenormand-about-detail"]) {
    await expect(page.locator(`img[src*="${src}"]`)).toHaveCount(0);
  }
  const body = await page.locator("article").innerText();
  expect(body).not.toMatch(/Willem|Gielen|physician|software developer|founder/i);
  expect(body).not.toMatch(/pearl|necklace|jewellery|jewelry/i);
  expect(await page.title()).not.toMatch(/Willem|Gielen|About Lenormand$/i);
});

test.describe("About editorial layouts", () => {
  for (const [width, height, name] of [
    [1440, 1000, "desktop"],
    [1024, 768, "small desktop"],
    [768, 1024, "tablet"],
    [390, 844, "mobile"],
  ] as const) {
    test(`arranges ${name} ${width}x${height} naturally without overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/about");
      await waitForImage(page, "/images/about/elise-laurent.webp");
      for (const src of [
        "/images/about/elise-disneyland.jpg",
        "/images/about/elise-dinner.jpg",
      ]) {
        const image = page.locator(`img[src="${src}"]`);
        await image.scrollIntoViewIfNeeded();
        await expect
          .poll(async () => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 1024))
          .toBe(true);
      }
      await expect(page.locator('img[src*="elise-victorian"]')).toHaveCount(0);

      const layout = await page.evaluate(() => {
        const article = document.querySelector("article")!;
        const intro = article.querySelector("section")!;
        const text = intro.firstElementChild!.getBoundingClientRect();
        const modern = intro.querySelector("figure img")!.getBoundingClientRect();
        const extra = [...article.querySelectorAll<HTMLImageElement>(
          'img[src="/images/about/elise-disneyland.jpg"], img[src="/images/about/elise-dinner.jpg"]',
        )].map((img) => {
          const rect = img.getBoundingClientRect();
          return { top: rect.top, width: rect.width, height: rect.height };
        });
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          text: { left: text.left, right: text.right, top: text.top, bottom: text.bottom },
          modern: { left: modern.left, top: modern.top, width: modern.width, height: modern.height },
          extra,
          images: article.querySelectorAll("img").length,
        };
      });

      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.images).toBe(3);
      for (const extra of layout.extra) {
        expect(extra.width / extra.height).toBeCloseTo(1, 2);
        expect(extra.width).toBeGreaterThanOrEqual(width >= 640 ? 320 : 240);
        expect(extra.width).toBeLessThanOrEqual(420);
      }
      expect(layout.extra[1]!.top).toBeGreaterThan(layout.extra[0]!.top + layout.extra[0]!.height);
      expect(layout.modern.width / layout.modern.height).toBeCloseTo(1, 2);
      // The modern portrait is not an oversized hero image.
      expect(layout.modern.width).toBeLessThanOrEqual(width >= 1024 ? 460 : 420);

      if (width >= 1024) {
        expect(layout.modern.left).toBeGreaterThanOrEqual(layout.text.right);
        expect(layout.modern.top).toBeLessThan(layout.text.bottom);
      } else {
        expect(layout.modern.top).toBeGreaterThanOrEqual(layout.text.bottom);
      }
    });
  }
});
