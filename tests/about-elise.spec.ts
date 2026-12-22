import { expect, test, type Page } from "@playwright/test";

async function waitForImage(page: Page, src: string) {
  const image = page.locator(`img[src="${src}"]`);
  await expect(image).toBeVisible();
  await expect
    .poll(async () => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  return image;
}

test("About presents Élise Laurent with the supplied photography and AI transparency", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/about");

  await expect(page.getByRole("heading", { level: 1, name: "Meet Élise Laurent" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /French tradition\.\s*Nordic simplicity\./ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why Denmark?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A moment for yourself" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Credits & transparency" })).toBeVisible();
  await expect(page.getByText(/AI-generated images created for the site/i)).toBeVisible();

  const editorialImages = page.locator("article img");
  await expect(editorialImages).toHaveCount(3);
  await waitForImage(page, "/images/about/elise-laurent.webp");
  await waitForImage(page, "/images/about/elise-victorian-navy.webp");
  await waitForImage(page, "/images/about/elise-victorian-burgundy.webp");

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
      const navy = await waitForImage(page, "/images/about/elise-victorian-navy.webp");
      const burgundy = await waitForImage(page, "/images/about/elise-victorian-burgundy.webp");
      await navy.scrollIntoViewIfNeeded();

      const layout = await page.evaluate(() => {
        const article = document.querySelector("article")!;
        const intro = article.querySelector("section")!;
        const text = intro.firstElementChild!.getBoundingClientRect();
        const modern = intro.querySelector("figure img")!.getBoundingClientRect();
        const pair = [...article.querySelectorAll("section")].find((section) =>
          section.querySelector('img[src*="elise-victorian-navy"]'),
        )!;
        const [navyImg, burgundyImg] = [...pair.querySelectorAll("img")].map((img) =>
          img.getBoundingClientRect(),
        );
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          text: { left: text.left, right: text.right, top: text.top, bottom: text.bottom },
          modern: { left: modern.left, top: modern.top, width: modern.width, height: modern.height },
          navy: { left: navyImg.left, top: navyImg.top, width: navyImg.width, height: navyImg.height },
          burgundy: {
            left: burgundyImg.left,
            top: burgundyImg.top,
            width: burgundyImg.width,
            height: burgundyImg.height,
          },
        };
      });

      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.modern.width / layout.modern.height).toBeCloseTo(1, 2);
      expect(layout.navy.width / layout.navy.height).toBeCloseTo(1, 2);
      expect(layout.burgundy.width / layout.burgundy.height).toBeCloseTo(1, 2);
      // The modern portrait is not an oversized hero image.
      expect(layout.modern.width).toBeLessThanOrEqual(width >= 1024 ? 460 : 420);

      if (width >= 1024) {
        expect(layout.modern.left).toBeGreaterThanOrEqual(layout.text.right);
        expect(layout.modern.top).toBeLessThan(layout.text.bottom);
        expect(Math.abs(layout.navy.top - layout.burgundy.top)).toBeGreaterThan(20);
        expect(layout.navy.left + layout.navy.width).toBeLessThanOrEqual(layout.burgundy.left + 1);
      } else {
        expect(layout.modern.top).toBeGreaterThanOrEqual(layout.text.bottom);
      }

      if (width >= 640) {
        expect(layout.navy.left + layout.navy.width).toBeLessThanOrEqual(layout.burgundy.left + 1);
      } else {
        expect(layout.burgundy.top).toBeGreaterThanOrEqual(layout.navy.top + layout.navy.height);
      }
    });
  }
});
