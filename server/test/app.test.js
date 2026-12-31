import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import bcrypt from "bcrypt";
import { createApp } from "../src/app.js";
import { reportRange, isDate, validateReading } from "../src/validation.js";
let db, app, a, b, readingId;
const date = "2026-10-15";
const credentials = (email) => ({
  name: "Test User",
  email,
  password: "ExamplePass123!",
});
const auth = (token) => ({ Authorization: "Bearer " + token });
const add = (token, reading) =>
  request(app).post("/api/readings").set(auth(token)).send(reading);
before(async () => {
  db = new PGlite();
  await db.exec(
    await readFile(new URL("../src/schema.sql", import.meta.url), "utf8"),
  );
  app = createApp({
    db,
    secret: "test-only-secret-32-characters-123456",
    clock: () => date,
    limitAuth: false,
  });
});
after(async () => db?.close());
test("strict dates, reading validation and calendar boundaries", () => {
  assert.equal(isDate("2026-02-29"), false);
  assert.equal(isDate("2024-02-29"), true);
  assert.equal(
    validateReading({ date, slot: "fasting", value: 40 }, date),
    null,
  );
  assert.match(
    validateReading({ date, slot: "fasting", value: 40.5 }, date),
    /whole number/,
  );
  assert.deepEqual(reportRange("2026-01-15", "monthly"), [
    "2025-12-01",
    "2025-12-31",
  ]);
  assert.deepEqual(reportRange("2024-03-01", "monthly"), [
    "2024-02-01",
    "2024-02-29",
  ]);
});
test("registration hashes passwords, duplicate rejected, login works", async () => {
  const user = credentials("a@example.test");
  const r = await request(app)
    .post("/api/auth/register")
    .send(user)
    .expect(201);
  a = r.body.token;
  assert.equal(r.body.user.email, user.email);
  assert.ok(!r.body.user.password_hash);
  const {
    rows: [row],
  } = await db.query("SELECT password_hash FROM users WHERE email=$1", [
    user.email,
  ]);
  assert.notEqual(row.password_hash, user.password);
  assert.ok(await bcrypt.compare(user.password, row.password_hash));
  await request(app).post("/api/auth/register").send(user).expect(409);
  await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password: "incorrect" })
    .expect(401);
  await request(app).post("/api/auth/login").send(user).expect(200);
  b = (
    await request(app)
      .post("/api/auth/register")
      .send(credentials("b@example.test"))
      .expect(201)
  ).body.token;
});
test("authentication, input validation, boundaries and four slot limit", async () => {
  await request(app).get("/api/readings").expect(401);
  await add(a, { date, slot: "fasting" }).expect(400);
  for (const value of [39, 601, 40.5, "100", null])
    await add(a, { date, slot: "fasting", value }).expect(400);
  await add(a, { date: "2026-10-16", slot: "fasting", value: 100 }).expect(400);
  await add(a, { date, slot: "midnight", value: 100 }).expect(400);
  readingId = (await add(a, { date, slot: "fasting", value: 40 }).expect(201))
    .body.id;
  await add(a, { date, slot: "fasting", value: 80 }).expect(409);
  for (const [slot, value] of [
    ["breakfast", 110],
    ["lunch", 130],
    ["dinner", 600],
  ])
    await add(a, { date, slot, value }).expect(201);
  const conflict = await add(a, { date, slot: "dinner", value: 100 }).expect(
    409,
  );
  assert.match(conflict.body.message, /only 4/);
  const r = await request(app)
    .get("/api/readings?date=" + date)
    .set(auth(a))
    .expect(200);
  assert.equal(r.body.readings.length, 4);
});
test("isolation for read, edit, delete and reports", async () => {
  const r = await request(app).get("/api/readings").set(auth(b)).expect(200);
  assert.equal(r.body.total, 0);
  await request(app)
    .put("/api/readings/" + readingId)
    .set(auth(b))
    .send({ date, slot: "fasting", value: 100 })
    .expect(404);
  await request(app)
    .delete("/api/readings/" + readingId)
    .set(auth(b))
    .expect(404);
  const report = await request(app)
    .get("/api/reports?date=" + date + "&period=daily")
    .set(auth(b))
    .expect(200);
  assert.equal(report.body.count, 0);
  assert.equal(report.body.average, null);
  await add(b, { date, slot: "fasting", value: 111 }).expect(201);
  await request(app)
    .put("/api/readings/" + readingId)
    .set(auth(a))
    .send({ date, slot: "fasting", value: 100 })
    .expect(200);
});
test("reports select exact date ranges and rounded average", async () => {
  await add(a, { date: "2026-10-01", slot: "fasting", value: 101 }).expect(201);
  await add(a, { date: "2026-09-30", slot: "fasting", value: 99 }).expect(201);
  await add(a, { date: "2026-09-01", slot: "fasting", value: 102 }).expect(201);
  await add(a, { date: "2026-08-31", slot: "fasting", value: 400 }).expect(201);
  async function report(period) {
    return (
      await request(app)
        .get("/api/reports?date=" + date + "&period=" + period)
        .set(auth(a))
        .expect(200)
    ).body;
  }
  const d = await report("daily");
  assert.deepEqual(
    [d.highest, d.lowest, d.average, d.count],
    [600, 100, 235, 4],
  );
  assert.equal(d.readings.length, 4);
  const mtd = await report("mtd");
  assert.deepEqual(
    [mtd.start, mtd.end, mtd.count, mtd.average],
    ["2026-10-01", date, 5, 208.2],
  );
  const monthly = await report("monthly");
  assert.deepEqual(
    [monthly.start, monthly.end, monthly.count, monthly.average],
    ["2026-09-01", "2026-09-30", 2, 100.5],
  );
});
test("pagination, deletion and edit collision", async () => {
  const p = await request(app)
    .get("/api/readings?page=2&limit=2")
    .set(auth(a))
    .expect(200);
  assert.equal(p.body.readings.length, 2);
  assert.equal(p.body.total, 8);
  await request(app)
    .put("/api/readings/" + readingId)
    .set(auth(a))
    .send({ date, slot: "dinner", value: 100 })
    .expect(409);
  await request(app)
    .delete("/api/readings/" + readingId)
    .set(auth(a))
    .expect(204);
  await request(app)
    .delete("/api/readings/" + readingId)
    .set(auth(a))
    .expect(404);
  await add(a, { date, slot: "fasting", value: 99 }).expect(201);
});
test("malformed input, token rejection, query shape and security headers", async () => {
  const response = await request(app).get("/api/health").expect(200);
  assert.equal(response.headers["cache-control"], "no-store");
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  await request(app)
    .get("/api/readings")
    .set("Authorization", "Bearer invalid")
    .expect(401);
  await request(app)
    .post("/api/readings")
    .set(auth(a))
    .set("Content-Type", "application/json")
    .send("null")
    .expect(400);
  await request(app).post("/api/readings").set(auth(a)).send([]).expect(400);
  await request(app)
    .post("/api/readings")
    .set(auth(a))
    .set("Content-Type", "application/json")
    .send("{")
    .expect(400);
  await request(app).get("/api/readings?page[]=1").set(auth(a)).expect(400);
  await request(app)
    .get("/api/reports?date=2026-02-30&period=daily")
    .set(auth(a))
    .expect(400);
  await request(app)
    .get("/api/reports?date=" + date + "&period=weekly")
    .set(auth(a))
    .expect(400);
});
test("concurrent duplicate inserts cannot violate the daily slot limit", async () => {
  const payload = { date: "2026-10-14", slot: "fasting", value: 95 };
  const results = await Promise.all([add(a, payload), add(a, payload)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const report = await request(app)
    .get("/api/reports?date=" + payload.date + "&period=daily")
    .set(auth(a))
    .expect(200);
  assert.equal(report.body.count, 1);
});
