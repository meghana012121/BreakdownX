import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1350, height: 870 } });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 120));
  });
  await p.goto("http://127.0.0.1:5180");
  await p.waitForTimeout(3000);
  console.log((await p.locator("body").innerText()).slice(0, 300));
  await p.screenshot({ path: "/tmp/desk.jpg" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: "/tmp/mobile.jpg" });
  await p.locator(".title").first().click({ timeout: 2000 });
  await p.getByRole("dialog").getByText("Chat", { exact: true }).click();
  if (await p.getByText("Driver", { exact: true }).count())
    await p.getByText("Driver", { exact: true }).click();
  else {
    await p.getByPlaceholder("Email").waitFor();
    console.log("Sign-in opened");
    process.exitCode = 0;
  }
  if ((await p.getByPlaceholder("Email").count()) === 0)
    await p.getByPlaceholder("Type a message").waitFor({ timeout: 3000 });
  console.log("Chat flow checked");
} finally {
  await browser.close();
}
