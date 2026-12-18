import sharp from "sharp";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
test("Shop moderation, roles and private conversations", async () => {
  const server = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: "5188",
      DATABASE_URL: "",
      DEMO_DIR: "memory://",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Startup failed");
      }),
    ]);
    async function client(role) {
      let cookie = "";
      async function send(path, data, status = 200) {
        const res = await fetch("http://127.0.0.1:5188/api/" + path, {
          method: data ? "POST" : "GET",
          headers: {
            cookie,
            "X-RoadFix": "1",
            ...(data instanceof FormData
              ? {}
              : { "content-type": "application/json" }),
          },
          body: data instanceof FormData ? data : JSON.stringify(data),
        });
        const result =
          res.headers.get("content-type") === "image/jpeg"
            ? Buffer.from(await res.arrayBuffer())
            : await res.json();
        assert.equal(res.status, status, JSON.stringify(result));
        if (res.headers.has("set-cookie"))
          cookie = res.headers.get("set-cookie").split(";")[0];
        return result;
      }
      if (role)
        await send("auth", {
          email: role + "@roadfix.test",
          password: "roadfix-demo",
        });
      return send;
    }
    const driver = await client("driver"),
      owner = await client("owner"),
      admin = await client("admin"),
      other = await client();
    await other("messages", undefined, 401);
    await other(
      "auth",
      {
        email: "a@demo.test",
        password: "12345678",
        register: true,
        name: "Other",
        role: "admin",
      },
      400,
    );
    await other("auth", {
      email: "a@demo.test",
      password: "12345678",
      register: true,
      name: "Other",
      role: "driver",
    });
    const shop = {
      name: "Test Garage",
      phone: "+910000000000",
      address: "Road 1",
      lat: 12,
      lng: 77,
      open: true,
      hours: "24 hours",
      services: ["Battery"],
      vehicles: ["Car"],
    };
    await driver("shops", shop, 403);
    const { id } = await owner("shops", shop);
    const visible = async () =>
      (await driver("shops")).some((s) => s.id === id);
    assert.equal(await visible(), false);
    await owner("status", { id, status: "approved" }, 403);
    await admin("status", { id, status: "approved" });
    assert.equal(await visible(), true);
    const uid = (await driver("me")).user.id;
    const data = { shop: id, driver: uid, body: "Flat tyre" };
    await driver("messages", data);
    assert.equal((await owner("messages"))[0].body, data.body);
    await other("messages", data, 403);
    assert.deepEqual(await other("messages"), []);
    await owner("messages", { ...data, body: "On my way" });
    assert.equal((await driver("messages"))[1].body, "On my way");
    await admin("messages", undefined, 403);
    await admin("messages", data, 403);
    await admin("ai", { task: "quick", text: "Test" }, 403);
    const uploadPhoto = (bytes) => {
      const form = new FormData();
      for (const [k, v] of Object.entries(data)) form.append(k, v);
      form.append(
        "photo",
        new Blob([bytes], { type: "image/jpeg" }),
        "photo.jpg",
      );
      return form;
    };
    await driver("messages", uploadPhoto("invalid"), 400);
    await driver("messages", { ...data, kind: "photo" }, 400);
    const pixels = await sharp({
      create: { width: 2000, height: 500, channels: 3, background: "red" },
    })
      .withMetadata()
      .jpeg()
      .toBuffer();
    await other("messages", uploadPhoto(pixels), 403);
    const image = await driver("messages", uploadPhoto(pixels));
    const path = "messages/" + image.id + "/photo";
    await other(path, undefined, 404);
    await admin(path, undefined, 403);
    const bytes = await owner(path);
    assert.deepEqual(bytes, await driver(path));
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.width, 1600);
    assert.equal(meta.exif, undefined);
    const listing = (await owner("messages")).at(-1);
    assert.equal(listing.kind, "photo");
    assert.equal(listing.body, "Flat tyre");
    assert.ok(!("photo" in listing));
    const bill = {
      ...data,
      kind: "invoice",
      items: [
        { label: "Labour", paise: 14550 },
        { label: "Parts", paise: 1000 },
      ],
    };
    await driver("messages", bill, 403);
    await owner("messages", { ...bill, items: [] }, 400);
    await owner("messages", { ...bill, kind: "estimate" });
    await owner("messages", bill);
    await driver("messages", { ...data, kind: "status", body: "Resolved" });
    const log = await driver("messages");
    assert.equal(log.at(-2).details.total, 15550);
    assert.equal(log.at(-1).body, "Resolved");
    const ticket = await driver("tickets", { issue: "Need support" });
    await owner("tickets", { id: ticket.id, status: "Resolved" }, 403);
    assert.deepEqual(await other("tickets"), []);
    await admin("tickets", {
      id: ticket.id,
      status: "Resolved",
      reply: "Done",
    });
    assert.equal((await driver("tickets"))[0].reply, "Done");
    await owner("shops", { ...shop, id, name: "Changed" });
    assert.equal(await visible(), false);
    await admin("status", { id, status: "suspended" });
    await owner("shops", { ...shop, id }, 403);
    await driver("messages", data, 403);
    const { id: created } = await admin("shops", {
      ...shop,
      ownerId: (await owner("me")).user.id,
    });
    await driver("users", undefined, 403);
    await admin("shops", { ...shop, id: created, name: "New name" });
    await driver("bookmark", { id: created, saved: true });
    await driver("rate", { id: created, stars: 4 });
    await driver("rate", { id: created, stars: 5 });
    const getShop = async () =>
      (await driver("shops")).find((s) => s.id === created);
    const entry = await getShop();
    assert.equal(entry.name, "New name");
    assert.equal(entry.votes, 1);
    assert.equal(entry.rating, 5);
    assert.equal(entry.saved, true);
    await admin("status", { id: created, status: "archived" });
    assert.equal(await getShop(), undefined);
    await admin("status", { id: created, status: "approved" });
    await admin("users", { id: (await owner("me")).user.id, disabled: true });
    assert.equal(await getShop(), undefined);
    await owner("shops", shop, 401);
    const added = await admin("users", {
      role: "owner",
      email: "test-owner@example.org",
      password: "test-test",
      name: "Account",
    });
    assert((await admin("users")).some((u) => u.id === added.id && !u.hash));
    const current = (await admin("me")).user;
    const stats = await admin("users?stats=1");
    const driverStats = stats.find((p) => p.id === uid);
    assert.equal(driverStats.tickets, 1);
    assert.equal(driverStats.openTickets, 0);
    assert.equal(driverStats.saved, 1);
    assert.equal(driverStats.ratings, 1);
    assert.ok(driverStats.lastLogin && !driverStats.hash);
    assert.equal((await admin("tickets?reporter=" + uid)).length, 1);
    assert.deepEqual(await other("tickets?reporter=" + uid), []);
    await driver("users", { id: uid, role: "admin" }, 403);
    await admin("users", { id: current.id, role: "driver" }, 403);
    await admin("users", { id: added.id, role: "bad" }, 400);
    const oid = stats.find((p) => p.email === "owner@roadfix.test");
    await admin("users", { id: oid.id, disabled: false });
    await admin("users", { id: oid.id, role: "driver" }, 409);
    await admin("users", {
      id: oid.id,
      role: "driver",
      transferShops: oid.shops,
    });
    assert.ok(
      (await admin("shops"))
        .filter((s) => s.id === created)
        .every((s) => s.ownerId === current.id && !s.chatable),
    );
    const otherId = (await other("me")).user.id;
    await admin("users", { id: otherId, role: "owner" });
    await other("messages", undefined, 401);
    await other("auth", { email: "a@demo.test", password: "12345678" });
    assert.equal((await other("me")).user.role, "owner");
    await admin("users", { id: otherId, role: "admin" });
    await other("users", undefined, 401);
    await driver("logout", {});
    await driver("messages", undefined, 401);
  } finally {
    server.kill();
  }
});

import { phrases, starterTranslation } from "./src/phrases.js";
test("Both roles can translate every starter without sending text to a provider", () => {
  for (const source of Object.values(phrases)) {
    assert.equal(source.length, 8);
    for (const [language, target] of Object.entries(phrases)) {
      source.forEach((text, i) =>
        assert.equal(starterTranslation(text, language), target[i]),
      );
    }
  }
  assert.equal(starterTranslation("Private free text", "Hindi"), undefined);
});
