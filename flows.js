import { chromium } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { SMTPServer } from "smtp-server";
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const production = process.argv.includes("--postgres");
if (
  production &&
  !process.env.DATABASE_URL?.startsWith(
    "postgresql://roadfix@localhost/postgres?host=%2Ftmp%2Froadfix-pg-",
  )
)
  throw Error("Use npm run test:production");
// Isolated STARTTLS endpoint. Trust the ephemeral certificate only in the test child.
const directory = mkdtempSync(join(tmpdir(), "roadfix-smtp-"));
const cert = join(directory, "cert.pem"),
  key = join(directory, "key.pem");
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=127.0.0.1",
    "-addext",
    "subjectAltName=IP:127.0.0.1",
    "-keyout",
    key,
    "-out",
    cert,
  ],
  { stdio: "ignore" },
);
const received = [];
const smtp = new SMTPServer({
  cert: readFileSync(cert),
  key: readFileSync(key),
  onAuth(auth, session, done) {
    if (
      !session.secure ||
      auth.username !== "demo@roadfix.test" ||
      auth.password !== "test-only"
    )
      return done(Error("Authentication failed"));
    done(null, { user: auth.username });
  },
  onData(stream, session, done) {
    let body = "";
    stream.on("data", (chunk) => {
      body += chunk.toString();
    });
    stream.on("end", () => {
      received.push({
        to: session.envelope.rcptTo.map((r) => r.address),
        body,
      });
      done();
    });
  },
});
smtp.listen(0, "127.0.0.1");
await once(smtp.server, "listening");
const server = spawn(
  process.execPath,
  [
    "--import",
    "./test-gemini.js",
    "server.js",
    ...(production ? ["--production"] : []),
  ],
  {
    env: {
      ...process.env,
      PORT: "5192",
      SOS_FROM: "demo@roadfix.test",
      RESEND_API_KEY: production ? "test-only" : "",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(smtp.server.address().port),
      SMTP_USER: "demo@roadfix.test",
      SMTP_PASS: "test-only",
      NODE_EXTRA_CA_CERTS: cert,
      GEMINI_API_KEY: "test-only",
      DATABASE_URL: production ? process.env.DATABASE_URL : "",
      DEMO_DIR: "memory://",
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const login = async (role) => {
  const p = await browser.newPage({
    colorScheme: role === "Admin" ? "dark" : "light",
    viewport: { width: role === "Admin" ? 1300 : 390, height: 844 },
  });
  p.on("pageerror", (e) => console.error(e.stack));
  p.setDefaultTimeout(5000);
  await p.goto("http://127.0.0.1:5192", { waitUntil: "domcontentloaded" });
  if (role === "Driver") {
    await click(p, "Switch to dark theme");
    await p.reload();
    assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
    await click(p, "Switch to light theme");
    await click(p, "Switch to dark theme");
    await p.waitForTimeout(800);
    await p.screenshot({ path: "/tmp/roadfix-mobile.png" });
    await click(p, "SOS");
    await click(p, "Call 112 · India");
    assert.equal(await p.locator("dialog a").getAttribute("href"), "tel:112");
    await click(p, "Go back");
    await p.context().grantPermissions([]);
    await click(p, "Breakdown");
    await click(p, "No");
    await p.getByLabel("Location details").fill("Test road");
    await click(p, "Review email");
    const href = decodeURIComponent(
      await p.locator("dialog a").getAttribute("href"),
    );
    assert.ok(
      href.startsWith(
        "mailto:atthapurammeghana@gmail.com,vishalkumar.reach@gmail.com?",
      ) && href.includes("Test road"),
    );
    await click(p, "Close");
  }
  if (role === "Admin") {
    assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
    await p.waitForTimeout(700);
    await p.screenshot({ path: "/tmp/roadfix-dark.png" });
    await click(p, "Switch to light theme");
    await p.screenshot({ path: "/tmp/roadfix-light.png" });
    await click(p, "Switch to dark theme");
  }
  await click(p, "Sign in");
  if (production) {
    assert.equal(await p.getByText("Try a demo account").count(), 0);
    const dialog = p.locator("dialog");
    await dialog
      .locator("input[name=email]")
      .fill(role.toLowerCase() + "@roadfix.test");
    await dialog
      .locator("input[name=password]")
      .fill(process.env.ADMIN_PASSWORD);
    await click(dialog, "Sign in");
    await p
      .locator(".login")
      .getByText(role === "Admin" ? "Admin" : "Demo")
      .waitFor();
    assert.ok(
      (await p.context().cookies()).some(
        (c) => c.name === "session" && c.secure && c.httpOnly,
      ),
    );
  } else {
    await click(p.locator("dialog"), role === "Owner" ? "Mechanic" : role);
    await p.locator(".login").getByText("Demo").waitFor();
  }
  return p;
};
try {
  if (!server.stdout.readableLength)
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Server startup failed");
      }),
    ]);
  if (production) {
    for (const role of ["Driver", "Owner"]) {
      const r = await fetch("http://127.0.0.1:5192/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-RoadFix": "1" },
        body: JSON.stringify({
          name: "Demo " + (role === "Owner" ? "Mechanic" : role),
          email: role.toLowerCase() + "@roadfix.test",
          role: role.toLowerCase(),
          register: true,
          password: process.env.ADMIN_PASSWORD,
        }),
      });
      assert.equal(r.status, 200);
    }
  }
  const a = await login("Admin");
  const ad = a.locator("dialog");
  await a.screenshot({ path: "/tmp/roadfix-management.png" });
  await click(ad, "Add shop");
  await ad.getByLabel("Managed by").selectOption({ index: 1 });
  for (const [k, v] of Object.entries({
    "Shop name": "Flow Garage",
    Address: "Test Road",
    "Phone with country code": "+910000000000",
    "Opening hours": "24 hours",
  }))
    await ad.getByLabel(k, { exact: true }).fill(v);
  await click(ad, "Car");
  await click(ad, "Battery");
  await click(ad, "Tyre repair");
  await click(ad, "Bike");
  await ad.getByLabel("Latitude", { exact: true }).fill("17.385");
  await ad.getByLabel("Longitude", { exact: true }).fill("78.4867");
  await click(ad, "Publish shop");
  await a.locator('.pin[title="Flow Garage"]').waitFor();
  await a.reload();
  await a.locator('.pin[title="Flow Garage"]').click();
  await click(ad, "Close");
  await click(a, "Admin");
  await click(
    ad.locator(".panel").filter({ hasText: "Flow Garage" }),
    "View on map",
  );
  await a.locator('.pin[title="Flow Garage"]').waitFor();
  await a.screenshot({ path: "/tmp/admin.jpg" });
  const d = await login("Driver");
  await d.context().grantPermissions(["geolocation"]);
  await d
    .context()
    .setGeolocation({ latitude: 12.9352, longitude: 77.6245, accuracy: 10 });
  await click(d, "SOS");
  await click(d, "Accident");
  await click(d, "Unsure");
  await d.getByText(/GPS · within/).waitFor();
  await d.screenshot({ path: "/tmp/roadfix-sos.png" });
  await click(d, "Review email");
  assert.equal(received.length, 0);
  await click(d, "Confirm and send email");
  await d.getByText("Email accepted for sending").waitFor();
  if (production) {
    assert.equal(received.length, 0);
  } else {
    assert.equal(received.length, 1);
    assert.deepEqual(received[0].to.sort(), [
      "atthapurammeghana@gmail.com",
      "vishalkumar.reach@gmail.com",
    ]);
    const content = received[0].body.replace(/=\r?\n/g, "");
    for (const detail of ["12.935200,77.624500", "Accident", "Demo Driver"])
      assert.ok(content.includes(detail));
  }

  await click(d, "Close");
  await d.getByPlaceholder("Search mechanics or services").fill("Flow Garage");
  if (!production)
    await d.locator(".empty button").filter({ hasText: "Flow Garage" }).click();
  await click(d, "List");
  const card = d.locator(".card").filter({ hasText: "Flow Garage" });
  assert.equal(
    await card.locator("a").getAttribute("href"),
    "tel:+910000000000",
  );
  await click(card, "Save shop");
  await click(card, "Chat");
  await click(d, "Back to messages");
  await click(d, "Chat with AI");
  await d.screenshot({ path: "/tmp/rf-mobile-ai.png" });
  await d.setViewportSize({ width: 1330, height: 855 });
  await d.screenshot({ path: "/tmp/rf-ai.png" });
  await click(d, "Flat tyre");
  await click(d, "Send to AI");
  await d.getByText("Test follow-up question").waitFor();
  await d.getByLabel("Message GearUp AI").fill("Rear wheel on my motorbike");
  await d.getByLabel("Message GearUp AI").press("Enter");
  await d.getByText("Thanks for clarifying.").waitFor();
  await d.reload();
  await click(d, "Messages");
  await d.getByText("Thanks for clarifying.").waitFor();
  await d.screenshot({ path: "/tmp/rf-ai-reply.png" });
  await d.setViewportSize({ width: 390, height: 844 });
  const suggestions = d.getByRole("region", { name: "Suggested shops" });
  await suggestions.getByText("Bike · Tyre repair").waitFor();
  assert.equal(
    await suggestions.locator("a").first().getAttribute("href"),
    "tel:+910000000000",
  );
  await click(d, "Talk to a mechanic");
  await d.locator(".pickMechanic").getByText("Flow Garage").waitFor();
  await click(d, "Close mechanic list");
  await click(suggestions, "Chat with Flow Garage");
  assert.equal(
    await d.getByPlaceholder("Type a message").inputValue(),
    "I have a flat tyre. Rear wheel on my motorbike",
  );
  await d.getByPlaceholder("Type a message").fill("Need help");
  await click(d, "Send");
  await d.locator(".mine").filter({ hasText: "Need help" }).waitFor();
  const o = await login("Owner");
  await click(o, "Close");
  await click(o, "Messages");
  await o.locator(".threadRow").filter({ hasText: "Flow Garage" }).click();
  await o.getByPlaceholder("Type a message").fill("On my way");
  await click(o, "Send");
  await d
    .locator(".conversation")
    .filter({ hasText: "On my way" })
    .waitFor({ timeout: 8000 });
  await d.getByLabel("Read in", { exact: true }).selectOption("Telugu");
  await d.locator(".mine").getByText("సహాయం కావాలి").waitFor();
  await d.getByText("దారిలో ఉన్నాను").waitFor();
  await click(d.locator(".mine"), "Show original");
  await d.locator(".mine").getByText("Need help").waitFor();
  await click(d.locator(".mine"), "Show translation");
  await o.getByLabel("Read in", { exact: true }).selectOption("English");
  await d.getByPlaceholder("Type a message").fill("నా కారు ఆగిపోయింది");
  await click(d, "Send");
  await o
    .locator(".conversation")
    .getByText("My car stopped")
    .waitFor({ timeout: 9000 });
  await d.locator(".mine").getByText("నా కారు ఆగిపోయింది").waitFor();
  await o.getByLabel("Read in", { exact: true }).selectOption("");
  await o.locator(".conversation").getByText("నా కారు ఆగిపోయింది").waitFor();
  const photo = await d.screenshot();
  const selectPhoto = async (page) => {
    await page.locator('input[type="file"]').setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer: photo,
    });
    await page.getByText("Photo ready").waitFor();
  };
  await selectPhoto(d);
  await click(d, "Remove photo");
  await selectPhoto(d);
  await d.getByPlaceholder("Add a caption (optional)").fill("Rear wheel");
  await click(d, "Send");
  await o
    .locator(".conversation")
    .getByText("Rear wheel", { exact: true })
    .waitFor({ timeout: 8000 });
  await click(o, "View photo");
  await o.waitForFunction(
    () => document.querySelector(".photoViewer[open] img")?.naturalWidth > 0,
  );
  await click(o, "Close photo");
  await selectPhoto(o);
  await click(o, "Send");
  await d.locator(".messagePhoto").nth(1).waitFor({ timeout: 8000 });
  await d.screenshot({ path: "/tmp/roadfix-photo.png" });
  await click(d, "Estimate");
  await click(d, "Get AI estimate");
  await d.getByText("Test preliminary estimate").waitFor();
  await click(d, "Estimate");
  await click(o, "Estimate");
  await click(o, "Create estimate");
  await o.getByLabel("Description", { exact: true }).fill("Battery");
  await o.getByLabel("Amount", { exact: true }).fill("800");
  await click(o, "Send estimate");
  await o.locator(".paper").first().waitFor();
  await click(o, "Invoice");
  await click(o, "Send invoice");
  await d.getByText(/Invoice #/).waitFor({ timeout: 8000 });
  await d.screenshot({ path: "/tmp/rf-chat.jpg" });
  await o.setViewportSize({ width: 1280, height: 850 });
  await o.screenshot({ path: "/tmp/rf-desktop.jpg" });
  await click(d, "Open");
  await click(d, "Resolved");
  await d.getByText("Reopen conversation").waitFor();
  await click(d, "Back to messages");
  await d.locator(".threadRow").filter({ hasText: "Flow Garage" }).click();
  assert.equal(await d.locator(".messagePhoto").count(), 2);
  await click(d, "Reopen conversation");
  await d.getByPlaceholder("Type a message").waitFor();
  await click(d, "Back to messages");
  await click(d, "Report an issue");
  await d.locator("textarea[name=issue]").fill("Support request");
  await click(d, "Submit ticket");
  await d.getByText("Support request", { exact: true }).waitFor();
  await click(a, "View tickets");
  await a
    .locator(".deskIssue")
    .filter({ hasText: "Support request" })
    .waitFor();
  await a.getByLabel("Support reply").fill("We are reviewing your report.");
  await a.getByLabel("Ticket status").selectOption("In review");
  await click(a, "Save changes");
  await a.locator(".deskDetail .deskBadge.review").waitFor();
  await a.screenshot({ path: "/tmp/rf-tickets.png" });
  await a.setViewportSize({ width: 375, height: 812 });
  await a.locator(".deskCounts .review").click();
  await a.getByPlaceholder("Search ID, name, role or issue").fill("driver");
  await a.locator(".deskItem").first().click();
  await a.locator(".deskIssue").waitFor();
  await a.screenshot({ path: "/tmp/rf-ticket-mobile.png" });
  await click(a, "Back to tickets");
  await a.setViewportSize({ width: 1300, height: 850 });
  await d.reload();
  await click(d, "Saved");
  await card.waitFor();
  await click(a, "Users");
  await a.locator(".userLine").filter({ hasText: "Demo Driver" }).click();
  await a.locator(".personTickets").getByText("Support request").waitFor();
  await a.screenshot({ path: "/tmp/rf-users.png" });
  await a.locator(".personTickets textarea").fill("Reviewed");
  await a.locator(".personTickets select").selectOption("Resolved");
  await click(a, "Update");
  await a
    .locator(".personTickets .state")
    .filter({ hasText: "Resolved" })
    .waitFor();
  await click(a, "Add user");
  const form = a.locator(".directory dialog");
  await form.locator("[name=name]").fill("Test Account");
  await form.locator("[name=email]").fill("account@roadfix.test");
  await form.locator("[name=password]").fill("demo-user-password");
  await click(form, "Create account");
  await a
    .locator(".profileHead h2")
    .filter({ hasText: "Test Account" })
    .waitFor();
  a.on("dialog", (popup) => popup.accept());
  await a.getByLabel("Account role").selectOption("owner");
  await click(a, "Save role");
  await a.getByText("Role updated", { exact: true }).waitFor();
  await click(a, "Disable");
  await click(a, "Enable");
  await a
    .locator(".profileHead .accountState")
    .filter({ hasText: "Active" })
    .waitFor();
  await a.setViewportSize({ width: 375, height: 812 });
  await click(a, "All users");
  await a.getByPlaceholder("Search name, email or ID").fill("driver@");
  await a.locator(".userLine").filter({ hasText: "Demo Driver" }).click();
  await a.locator(".personTickets").getByText("Support request").waitFor();
  await a.screenshot({ path: "/tmp/rf-users-mobile.png" });
  assert.ok(
    await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log(
    "Publishing, driver chat, simulated Gemini, translation, billing, history, support and bookmarks passed",
  );
} finally {
  await browser.close();
  server.kill();
  smtp.close();
  unlinkSync(key);
  unlinkSync(cert);
  rmdirSync(directory);
}
