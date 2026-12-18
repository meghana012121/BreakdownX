// Only create and use a disposable PostgreSQL cluster. Never load .env.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import pg from "pg";
const dir = mkdtempSync("/tmp/roadfix-pg-");
const data = join(dir, "data");
const database =
  "postgresql://roadfix@localhost/postgres?host=" +
  encodeURIComponent(dir) +
  "&sslmode=disable";
const env = {
  ...process.env,
  DATABASE_URL: database,
  ADMIN_EMAIL: "admin@roadfix.test",
  ADMIN_PASSWORD: "temporary-test-password",
  NODE_ENV: "production",
  BIND_HOST: "127.0.0.1",
  RENDER: "true",
};
const run = (cmd, args) => execFileSync(cmd, args, { env, stdio: "inherit" });
let started = false;
try {
  run("initdb", [
    "-D",
    data,
    "-U",
    "roadfix",
    "--auth-local=trust",
    "--auth-host=reject",
    "--no-locale",
    "-E",
    "UTF8",
  ]);
  run("pg_ctl", [
    "-D",
    data,
    "-l",
    join(dir, "log"),
    "-o",
    "-k " + dir + " -c listen_addresses=''",
    "-w",
    "start",
  ]);
  started = true;
  const client = new pg.Client({ connectionString: database });
  assert.equal(client.host, dir);
  await client.connect();
  try {
    await client.query(
      "create table messages(id serial primary key, shop integer, driver integer, sender integer, body text, created timestamptz default now())",
    );
    run(process.execPath, ["flows.js", "--postgres"]);
    run(process.execPath, ["smoke.js"]);
    const { rows } = await client.query(
      "select kind,body,details,octet_length(photo) as bytes from messages order by id",
    );
    assert.equal(
      rows.filter((m) => m.bytes > 0 && m.kind === "photo").length,
      2,
    );
    assert.equal(rows.find((m) => m.kind === "invoice").details.total, 80000);
    assert.ok(rows.some((m) => m.body === "నా కారు ఆగిపోయింది"));
    assert.ok(rows.some((m) => m.body === "Resolved"));
    for (const table of ["tickets", "sessions", "bookmarks"])
      assert.ok((await client.query("select 1 from " + table)).rowCount);
    console.log(
      "PostgreSQL migration, production browser checks and persistence after restart passed.",
    );
  } finally {
    await client.end();
  }
} finally {
  if (started) run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
  rmSync(dir, { recursive: true, force: true });
}
