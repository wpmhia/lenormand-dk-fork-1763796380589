import { test, expect } from "@playwright/test";

for (const viewport of [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
]) {
  test(`Astrodroid banner sits directly below the hero and before spread selection on ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");

    const layout = await page.evaluate(() => {
      const hero = document.querySelector("h1")?.closest(".container-hero");
      const banner = document.querySelector('a[href="https://astrodroid.net/"]');
      const chooseHeading = Array.from(document.querySelectorAll("h2")).find((heading) =>
        heading.textContent?.includes("Choose a spread"),
      );
      if (!hero || !banner || !chooseHeading) return null;
      const heroRect = hero.getBoundingClientRect();
      const bannerRect = banner.getBoundingClientRect();
      const chooseRect = chooseHeading.parentElement?.getBoundingClientRect() ?? chooseHeading.getBoundingClientRect();
      return {
        heroBottom: heroRect.bottom,
        bannerTop: bannerRect.top,
        bannerCenter: bannerRect.left + bannerRect.width / 2,
        viewportCenter: document.documentElement.clientWidth / 2,
        chooseTop: chooseRect.top,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        followsHero:
          Boolean(hero.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          Boolean(banner.compareDocumentPosition(chooseHeading) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    });

    expect(layout).not.toBeNull();
    if (!layout) return;
    expect(layout.followsHero).toBe(true);
    expect(layout.bannerTop).toBeGreaterThanOrEqual(layout.heroBottom - 1);
    expect(layout.bannerTop).toBeLessThan(layout.chooseTop);
    expect(Math.abs(layout.bannerCenter - layout.viewportCenter)).toBeLessThanOrEqual(1);
    expect(layout.overflow).toBeLessThanOrEqual(1);
    await expect(page.locator('a[href="https://astrodroid.net/"] img')).toBeVisible();
  });
}
