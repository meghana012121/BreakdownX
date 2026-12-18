import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  await page.goto("http://127.0.0.1:5180");
  page.setDefaultTimeout(12500);
  await page.getByRole("button", { name: "Petrol", exact: true }).click();
  await page.locator(".petrol").first().waitFor();
  await page.getByRole("button", { name: "EV charging" }).click();
  await page.locator(".electric").first().waitFor();
  console.log(
    "Within 2km",
    await page.locator(".petrol").count(),
    "fuel",
    await page.locator(".electric").count(),
    "EV",
  );
  await page.waitForTimeout(700);
  await page.screenshot({ path: "/tmp/rf-stations.jpg" });
  await page.getByRole("button", { name: "Petrol", exact: true }).click();
  await page.locator(".electric").first().click();
  await page.getByText("Get directions ↗").waitFor();
} finally {
  await b.close();
}
