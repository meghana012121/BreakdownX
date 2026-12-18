import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
if (!process.env.DATABASE_URL)
  throw Error("Provide a PostgreSQL URL for production smoke testing");
const server = spawn(process.execPath, ["server.js", "--production"], {
  env: {
    ...process.env,
    NODE_ENV: "production",
    RENDER: "true",
    BIND_HOST: "127.0.0.1",
    PORT: "5199",
    ADMIN_EMAIL: "",
    ADMIN_PASSWORD: "",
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
  const check = async (path) => {
    const r = await fetch("http://127.0.0.1:5199" + path);
    assert.equal(r.status, 200);
    return r;
  };
  assert.match(await (await check("/")).text(), /id="root"/);
  assert.equal((await (await check("/healthz")).json()).status, "ok");
  assert.equal((await (await check("/api/me")).json()).demo, false);
  const shops = await (await check("/api/shops")).json();
  assert(shops.every((s) => !s.demo && s.status === "approved"));
  console.log(
    "Production frontend, health and API OK. Public shops:",
    shops.length,
  );
} finally {
  server.kill();
}
