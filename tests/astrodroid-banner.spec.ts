import { test, expect } from "@playwright/test";

for (const viewport of [
  { name: "mobile", width: 390, height: 844, minHeight: 64, maxHeight: 80 },
  { name: "desktop", width: 1280, height: 900, minHeight: 64, maxHeight: 72 },
]) {
  test(`Astrodroid banner is compact and placed between hero and spreads on ${viewport.name}`, async ({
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
      const logo = banner.querySelector("img")?.getBoundingClientRect();
      const arrow = banner.querySelector("svg")?.getBoundingClientRect();
      return {
        heroBottom: heroRect.bottom,
        bannerTop: bannerRect.top,
        bannerWidth: bannerRect.width,
        bannerHeight: bannerRect.height,
        bannerCenter: bannerRect.left + bannerRect.width / 2,
        viewportCenter: document.documentElement.clientWidth / 2,
        chooseTop: chooseRect.top,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        logoWidth: logo?.width ?? 0,
        logoHeight: logo?.height ?? 0,
        arrowWidth: arrow?.width ?? 0,
        text: banner.textContent ?? "",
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
    expect(layout.bannerHeight).toBeGreaterThanOrEqual(viewport.minHeight);
    expect(layout.bannerHeight).toBeLessThanOrEqual(viewport.maxHeight);
    expect(layout.logoWidth).toBeGreaterThanOrEqual(32);
    expect(layout.logoWidth).toBeLessThanOrEqual(40);
    expect(layout.logoHeight).toBeGreaterThanOrEqual(32);
    expect(layout.logoHeight).toBeLessThanOrEqual(40);
    expect(layout.arrowWidth).toBeGreaterThan(0);
    expect(layout.arrowWidth).toBeLessThanOrEqual(20);
    expect(layout.bannerWidth).toBeLessThanOrEqual(viewport.name === "desktop" ? 520 : viewport.width);
    expect(Math.abs(layout.bannerCenter - layout.viewportCenter)).toBeLessThanOrEqual(1);
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.text).toContain("AstroDroid");
    expect(layout.text).toContain("Your personal astrology companion");
    expect(layout.text).not.toMatch(/Visit Astrodroid|free/i);
    await expect(page.locator('a[href="https://astrodroid.net/"] img')).toBeVisible();
    await expect(page.locator('a[href="https://astrodroid.net/"] svg')).toBeVisible();
  });
}
