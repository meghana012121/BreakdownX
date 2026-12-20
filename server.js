import { mailEnabled, sosRoute } from "./sos-route.js";
import { helpRoutes, stationRoutes } from "./assistance.js";
import express from "express";
import cookies from "cookie-parser";
import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { resolve } from "node:path";
import { seed } from "./seed.js";
import { services, vehicles } from "./src/data.js";

const production = process.argv.includes("--production");
const local = process.argv.includes("--local");
const demo = local || !process.env.DATABASE_URL;
if (production && demo)
  throw Error("Set DATABASE_URL before production startup");
const db = demo
  ? new (await import("@electric-sql/pglite")).PGlite(
      process.env.DEMO_DIR || ".demo",
    )
  : new (await import("pg")).default.Pool({
      connectionString: process.env.DATABASE_URL.replace(
        "sslmode=require",
        "sslmode=verify-full",
      ),
      enableChannelBinding: true,
      connectionTimeoutMillis: 15000,
    });
if (!demo)
  db.on("error", (err) =>
    console.error("Idle database connection closed", err.code),
  );
const query = async (sql, args) => (await db.query(sql, args)).rows;
for (const ddl of [
  "users(id serial primary key,email text unique,name text,hash text,role text)",
  "sessions(token text primary key,uid int references users,expires timestamptz)",
  "shops(id serial primary key,owner int references users,info jsonb,status text)",
  "messages(id serial primary key,shop int references shops,driver int references users,sender int references users,body text,created timestamptz default now())",
])
  await query("CREATE TABLE IF NOT EXISTS " + ddl);

await query(
  "alter table users add column if not exists disabled boolean not null default false, add column if not exists last_login timestamptz",
);
await query(
  "create table if not exists bookmarks(uid int references users, shop int references shops, primary key(uid,shop))",
);
await query(
  "create table if not exists ratings(uid int references users, shop int references shops, stars int check(stars between 1 and 5),primary key(uid,shop))",
);

async function create(name, email, password, role) {
  return (
    await query(
      "insert into users(name,email,hash,role) values($1,$2,$3,$4) on conflict(email) do nothing returning id",
      [name, email, await bcrypt.hash(password, 11), role],
    )
  )[0];
}
if (demo) {
  const owner = await create(
    "Demo Mechanic",
    "owner@roadfix.test",
    "roadfix-demo",
    "owner",
  );
  if (owner) await seed(query, owner.id);
  await create("Demo Admin", "admin@roadfix.test", "roadfix-demo", "admin");
  await create("Demo Driver", "driver@roadfix.test", "roadfix-demo", "driver");
} else if (
  process.env.ADMIN_EMAIL &&
  process.env.ADMIN_PASSWORD?.length >= 12
) {
  await create(
    "Admin",
    process.env.ADMIN_EMAIL.trim().toLowerCase(),
    process.env.ADMIN_PASSWORD,
    "admin",
  );
}

const app = express(),
  api = express.Router();
app.disable("x-powered-by");
if (production && process.env.RENDER === "true") app.set("trust proxy", 1);
app.get("/healthz", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await query("select 1");
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});
const digest = (s) => createHash("sha256").update(s).digest("hex");
const reject = (res, error, status = 400) => res.status(status).json({ error });
app.use("/api", express.json({ limit: "64kb" }), cookies(), api);
api.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && req.get("X-RoadFix") !== "1")
    return reject(res, "Invalid request", 403);
  req.token = digest(req.cookies.session || "");
  req.user = req.cookies.session
    ? (
        await query(
          "select id,name,email,role from users join sessions on users.id=sessions.uid where token=$1 and expires>now() and not disabled",
          [req.token],
        )
      )[0]
    : undefined;
  next();
});
stationRoutes(api, reject);
function canSendSOS(req) {
  const preview =
    local &&
    !production &&
    req.socket.remoteAddress === "127.0.0.1" &&
    ["localhost", "127.0.0.1"].includes(req.hostname);
  return !!req.user || preview;
}
sosRoute(api, reject, canSendSOS);
api.get("/me", (req, res) =>
  res.json({
    user: req.user || null,
    demo,
    sosMail: mailEnabled && canSendSOS(req),
    ai: !!process.env.GEMINI_API_KEY,
  }),
);
api.get("/shops", async (req, res) => {
  const u = req.user;
  const rows = await query(
    `select s.id,info,status,owner=$1 as mine,case when $2 then owner end as "ownerId",
    exists(select 1 from bookmarks b where b.uid=$1 and b.shop=s.id) as saved,
    (select stars from ratings r where r.uid=$1 and r.shop=s.id) as stars,
    (select round(avg(stars),1)::float from ratings r where r.shop=s.id) as score,
    (select count(*)::int from ratings r where r.shop=s.id) as votes,
    u.disabled as inactive, u.role='owner' and not u.disabled as chatable
    from shops s join users u on u.id=s.owner
    where ((status='approved' and not u.disabled) or owner=$1 or $2) and (not $3 or not (info ? 'demo')) order by s.id`,
    [u?.id || 0, u?.role === "admin", production],
  );
  res.json(
    rows.map(({ info, ...rest }) => ({
      ...info,
      ...rest,
      ...(rest.votes ? { rating: rest.score, reviews: rest.votes } : {}),
    })),
  );
});
const attempts = new Map();
api.post("/auth", async (req, res) => {
  const now = Date.now(),
    ip = req.ip;
  const recent = (attempts.get(ip) || []).filter((t) => t > now - 60000);
  if (recent.length >= 20)
    return reject(res, "Please try again in a minute", 429);
  attempts.set(ip, [...recent, now]);
  const { name, password, role, register } = req.body;
  const email = String(req.body.email).trim().toLowerCase();
  if (
    !/^\S+@\S+\.\S+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    return reject(res, "Enter an email and an 8–72 byte password");
  let id;
  if (register) {
    if (
      !["owner", "driver"].includes(role) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 80
    )
      return reject(res, "Check your name and account type");
    id = (await create(name.trim(), email, password, role))?.id;
    if (!id) return reject(res, "Email already registered");
  } else {
    const user = (
      await query("select * from users where email=$1", [email])
    )[0];
    if (!user || user.disabled || !(await bcrypt.compare(password, user.hash)))
      return reject(res, "Incorrect email or password", 401);
    id = user.id;
  }
  const token = randomBytes(32).toString("hex");
  await query(
    "with logged as (update users set last_login=now() where id=$2 returning id) insert into sessions select $1,id,now()+interval '7 days' from logged",
    [digest(token), id],
  );
  res
    .cookie("session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: production,
      maxAge: 604800000,
    })
    .json({ id });
});
api.use((req, res, next) =>
  req.user ? next() : reject(res, "Please sign in", 401),
);
api.post("/logout", async (req, res) => {
  await query("delete from sessions where token=$1", [req.token]);
  res.clearCookie("session").json({});
});
api.get("/users", async ({ user, query: params }, res) => {
  if (user.role !== "admin") return reject(res, "Admin access required", 403);
  res.json(
    await query(
      params.stats === "1"
        ? `select u.id,u.name,u.email,u.role,u.disabled,u.last_login as "lastLogin",
          coalesce(s.n,0) as shops, coalesce(b.n,0) as saved,
          coalesce(r.n,0) as ratings,coalesce(t.n,0) as tickets,coalesce(t.pending,0) as "openTickets"
       from users u
       left join (select owner,count(*)::int n from shops group by owner) s on s.owner=u.id
       left join (select uid,count(*)::int n from bookmarks group by uid) b on b.uid=u.id
       left join (select uid,count(*)::int n from ratings group by uid) r on r.uid=u.id
       left join (select reporter,count(*)::int n,count(*) filter(where status!='Resolved')::int pending from tickets group by reporter) t on t.reporter=u.id
       order by u.id desc`
        : "select id,name,email,role,disabled from users order by id desc",
    ),
  );
});
api.post("/users", async ({ user, body: b }, res) => {
  if (user.role !== "admin") return reject(res, "Admin access required", 403);
  if (b.id) {
    if (!Number.isInteger(b.id) || b.id === user.id)
      return reject(res, "You cannot change your own access.", 403);
    if (b.role !== undefined) {
      if (
        !["driver", "owner", "admin"].includes(b.role) ||
        b.disabled !== undefined
      )
        return reject(res, "Choose a valid account role.");
      // Move listings to call-only management and revoke existing logins in the same statement.
      const [changed] = await query(
        `with changed as (
           update users set role=$1 where id=$2 and not disabled and role<>$1
             and (select count(*) from shops where owner=$2)=$4
           returning id
         ), reassigned as (
           update shops set owner=$3 where owner in (select id from changed)
         ), revoked as (
           delete from sessions where uid in (select id from changed)
         ) select id from changed`,
        [
          b.role,
          b.id,
          user.id,
          Number.isSafeInteger(b.transferShops) ? b.transferShops : 0,
        ],
      );
      if (!changed)
        return reject(
          res,
          "Check the current role and confirm any assigned shops before changing access.",
          409,
        );
      return res.json(changed);
    }
    if (typeof b.disabled !== "boolean")
      return reject(res, "Invalid account status");
    const rows = await query(
      `with changed as (update users set disabled=$1 where id=$2 and role!='admin' returning id),
        revoked as (delete from sessions where $1 and uid in (select id from changed))
        select id from changed`,
      [b.disabled, b.id],
    );
    if (!rows.length) return reject(res, "Cannot modify this account", 403);
    return res.json(rows[0]);
  }
  if (
    !["driver", "owner"].includes(b.role) ||
    typeof b.name !== "string" ||
    !b.name.trim() ||
    b.name.length > 80 ||
    typeof b.email !== "string" ||
    !/^\S+@\S+\.\S+$/.test(b.email) ||
    typeof b.password !== "string" ||
    b.password.length < 8 ||
    Buffer.byteLength(b.password) > 72
  )
    return reject(res, "Check account details");
  const row = await create(
    b.name.trim(),
    b.email.toLowerCase(),
    b.password,
    b.role,
  );
  if (!row) return reject(res, "Email already registered");
  res.json(row);
});
api.post("/bookmark", async ({ user, body: { id, saved } }, res) => {
  if (user.role === "admin")
    return reject(res, "Driver or mechanic required", 403);
  if (saved)
    await query(
      "insert into bookmarks select $1,id from shops where id=$2 and status='approved' on conflict do nothing",
      [user.id, id],
    );
  else
    await query("delete from bookmarks where uid=$1 and shop=$2", [
      user.id,
      id,
    ]);
  res.json({});
});
api.post("/rate", async ({ user, body: { id, stars } }, res) => {
  if (
    user.role !== "driver" ||
    !Number.isInteger(stars) ||
    stars < 1 ||
    stars > 5
  )
    return reject(res, "Choose a rating from 1 to 5");
  const rows = await query(
    `insert into ratings select $1,id,$3 from shops where id=$2 and status='approved' and not (info ? 'demo')
 on conflict(uid,shop) do update set stars=excluded.stars returning stars`,
    [user.id, id, stars],
  );
  if (!rows.length) return reject(res, "Rating unavailable");
  res.json(rows[0]);
});
api.post("/shops", async ({ body: b, user: u }, res) => {
  const admin = u.role === "admin";
  if (!admin && u.role !== "owner")
    return reject(res, "Mechanic access required", 403);
  const { id, name, address, phone, hours, lat, lng, open } = b;
  const valid = (a, allowed) =>
    Array.isArray(a) && a.length && a.every((v) => allowed.includes(v));
  if (
    ![name, address, hours, phone].every(
      (s) => typeof s === "string" && s.trim() && s.length <= 140,
    ) ||
    !/^\+?\d{7,15}$/.test(phone) ||
    !Number.isFinite(lat) ||
    Math.abs(lat) > 90 ||
    !Number.isFinite(lng) ||
    Math.abs(lng) > 180 ||
    !valid(b.services, services) ||
    !valid(b.vehicles, vehicles)
  )
    return reject(res, "Check shop fields, coordinates, services and vehicles");
  const info = JSON.stringify({
    name,
    address,
    phone,
    hours,
    lat,
    lng,
    open: !!open,
    services: b.services,
    vehicles: b.vehicles,
  });
  const owner = admin && b.ownerId ? Number(b.ownerId) : u.id;
  if (
    owner !== u.id &&
    !(
      await query(
        "select id from users where id=$1 and role='owner' and not disabled",
        [owner],
      )
    ).length
  )
    return reject(res, "Select an active mechanic");
  const rows = id
    ? await query(
        "update shops set owner=coalesce($5,owner),info=info || $1::jsonb,status=case when $4 then status else 'pending' end where id=$2 and ($4 or (owner=$3 and status not in ('suspended','archived'))) returning id",
        [info, id, u.id, admin, admin && b.ownerId ? owner : null],
      )
    : await query(
        "insert into shops(info,owner,status) values($1,$2,$3) returning id",
        [info, owner, admin ? "approved" : "pending"],
      );
  if (!rows.length) return reject(res, "Cannot edit this shop", 403);
  res.json(rows[0]);
});
api.post("/status", async ({ user: u, body: { id, status, open } }, res) => {
  const admin = u.role === "admin";
  let rows;
  if (
    admin &&
    ["approved", "suspended", "rejected", "archived", "pending"].includes(
      status,
    )
  )
    rows = await query("update shops set status=$1 where id=$2 returning id", [
      status,
      id,
    ]);
  else if ((admin || u.role === "owner") && typeof open === "boolean")
    rows = await query(
      "update shops set info=info || $1::jsonb where id=$2 and ($4 or (owner=$3 and status not in ('archived','suspended'))) returning id",
      [JSON.stringify({ open }), id, u.id, admin],
    );
  if (!rows?.length) return reject(res, "Access denied", 403);
  res.json(rows[0]);
});
await helpRoutes(api, query, reject, production);
api.use((req, res) => reject(res, "Not found", 404));
app.use((err, req, res, next) => {
  console.error(err.message);
  reject(res, "Request failed", err.status || 500);
});
app.use(express.static("dist"));
app.get("/{*rest}", (req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(
  process.env.PORT || 5180,
  production ? process.env.BIND_HOST || "0.0.0.0" : "127.0.0.1",
  () => console.log("GearUp ready on port", process.env.PORT || 5180),
);

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    if (demo) await db.close();
    else await db.end();
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
