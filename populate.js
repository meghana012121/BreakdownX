import pg from "pg";
import { seed } from "./seed.js";
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL.replace(
    "sslmode=require",
    "sslmode=verify-full",
  ),
  enableChannelBinding: true,
  connectionTimeoutMillis: 12000,
});
await db.connect();
try {
  await db.query("begin");
  await db.query("lock table shops in share row exclusive mode");
  const {
    rows: [admin],
  } = await db.query("select id from users where role='admin' and email=$1", [
    process.env.ADMIN_EMAIL,
  ]);
  if (!admin) throw Error("Initialize admin first");
  const { rows } = await db.query(
    "select id from shops where info->>'demo'='true'",
  );
  if (!rows.length) await seed(db.query.bind(db), admin.id);
  console.log(
    (
      await db.query(
        "select count(*) total,count(*) filter(where info->>'demo'='true') samples from shops",
      )
    ).rows,
  );
  await db.query("commit");
} finally {
  await db.end();
}
