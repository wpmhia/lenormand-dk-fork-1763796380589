import { expect, test } from "@playwright/test";

test("stale chunk failure reloads once to the current deployment and cleans the URL", async ({ page }) => {
  let navigations = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigations += 1;
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const before = navigations;

  await page.evaluate(() => {
    const script = document.createElement("script");
    script.src = "/_next/static/chunks/5960-undefined.js";
    document.head.appendChild(script);
  });

  await expect.poll(() => navigations, { timeout: 10_000 }).toBeGreaterThan(before);
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("lenormand_chunk_reload_at")))
    .toBeTruthy();
  await expect(page).not.toHaveURL(/__chunk_reload=/);
});

test("beforeinstallprompt is not suppressed without prompting", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const defaultPrevented = await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(defaultPrevented).toBe(false);
});
