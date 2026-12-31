import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import {
  SLOTS,
  today,
  isDate,
  validateReading,
  reportRange,
} from "./validation.js";
const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, message, status = 400) =>
  res.status(status).json({ message });
const publicUser = ({ id, name, email }) => ({ id: String(id), name, email });
const ROW = "id::text AS id, reading_date::text AS date, slot, value";
const ORDER =
  "reading_date DESC, CASE slot WHEN 'fasting' THEN 1 WHEN 'breakfast' THEN 2 WHEN 'lunch' THEN 3 ELSE 4 END";
const validId = (id) => /^[1-9]\d{0,17}$/.test(id);
export function createApp({
  db,
  secret,
  origin = "http://localhost:5173",
  timezone = "Asia/Kolkata",
  clock = () => today(timezone),
  limitAuth = true,
}) {
  if (!secret || secret.length < 32)
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use(cors({ origin }));
  app.use(express.json({ limit: "16kb" }));
  app.get(
    "/api/health",
    asyncRoute(async (req, res) => {
      await db.query("SELECT 1");
      res.json({ status: "ok" });
    }),
  );
  if (limitAuth)
    app.use(
      "/api/auth",
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 50,
        standardHeaders: true,
        legacyHeaders: false,
        message: { message: "Too many requests. Please try again later." },
      }),
    );
  const tokenFor = (user) =>
    jwt.sign({ sub: String(user.id) }, secret, {
      expiresIn: "8h",
      algorithm: "HS256",
    });
  const sendAuth = (res, user, status = 200) =>
    res.status(status).json({ token: tokenFor(user), user: publicUser(user) });
  app.post(
    "/api/auth/register",
    asyncRoute(async (req, res) => {
      const { name, email, password } = req.body ?? {};
      if (typeof name !== "string" || !name.trim() || name.trim().length > 100)
        return bad(res, "Enter a name (1–100 characters).");
      if (
        typeof email !== "string" ||
        email.length > 254 ||
        !/^\S+@\S+\.\S+$/.test(email.trim())
      )
        return bad(res, "Enter a valid email address.");
      if (
        typeof password !== "string" ||
        password.length < 8 ||
        Buffer.byteLength(password) > 72
      )
        return bad(
          res,
          "Password must contain at least 8 characters and at most 72 bytes.",
        );
      const hash = await bcrypt.hash(password, 12);
      try {
        const { rows } = await db.query(
          "INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email",
          [name.trim(), email.trim().toLowerCase(), hash],
        );
        return sendAuth(res, rows[0], 201);
      } catch (e) {
        if (e.code === "23505")
          return bad(res, "An account with this email already exists.", 409);
        throw e;
      }
    }),
  );
  app.post(
    "/api/auth/login",
    asyncRoute(async (req, res) => {
      const { email, password } = req.body ?? {};
      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        Buffer.byteLength(password) > 72
      )
        return bad(res, "Invalid email or password.", 401);
      const { rows } = await db.query("SELECT * FROM users WHERE email=$1", [
        email.trim().toLowerCase(),
      ]);
      const user = rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash)))
        return bad(res, "Invalid email or password.", 401);
      sendAuth(res, user);
    }),
  );
  app.use(
    "/api",
    asyncRoute(async (req, res, next) => {
      const header = req.get("Authorization") ?? "";
      try {
        if (!header.startsWith("Bearer ")) throw Error();
        const claims = jwt.verify(header.slice(7), secret, {
          algorithms: ["HS256"],
        });
        if (typeof claims.sub !== "string" || !validId(claims.sub))
          throw Error();
        req.userId = claims.sub;
      } catch {
        return bad(res, "Please log in to continue.", 401);
      }
      next();
    }),
  );
  app.get(
    "/api/readings",
    asyncRoute(async (req, res) => {
      const { date, page = "1", limit = "20" } = req.query;
      if (date !== undefined && (!isDate(date) || date > clock()))
        return bad(res, "Select a valid date that is not in the future.");
      if (
        typeof page !== "string" ||
        typeof limit !== "string" ||
        !/^\d+$/.test(page) ||
        !/^\d+$/.test(limit) ||
        Number(page) < 1 ||
        Number(page) > 100000 ||
        Number(limit) < 1 ||
        Number(limit) > 100
      )
        return bad(res, "Invalid pagination.");
      const params = [req.userId];
      let where = "user_id=$1";
      if (date) {
        params.push(date);
        where += " AND reading_date=$2";
      }
      const {
        rows: [count],
      } = await db.query(
        "SELECT count(*)::int AS total FROM readings WHERE " + where,
        params,
      );
      const args = [
        ...params,
        Number(limit),
        (Number(page) - 1) * Number(limit),
      ];
      const { rows } = await db.query(
        `SELECT ${ROW} FROM readings WHERE ${where} ORDER BY ${ORDER} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        args,
      );
      res.json({
        readings: rows,
        total: count.total,
        page: Number(page),
        limit: Number(limit),
      });
    }),
  );
  async function saveReading(req, res, edit = false) {
    const error = validateReading(req.body, clock());
    if (error) return bad(res, error);
    const { date, slot, value } = req.body;
    if (edit && !validId(req.params.id))
      return bad(res, "Reading not found.", 404);
    try {
      // Four allowed slots and the unique composite constraint also enforce the daily limit under concurrent requests.
      const query = edit
        ? `UPDATE readings SET reading_date=$2,slot=$3,value=$4,updated_at=now() WHERE user_id=$1 AND id=$5 RETURNING ${ROW}`
        : `INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4) RETURNING ${ROW}`;
      const { rows } = await db.query(query, [
        req.userId,
        date,
        slot,
        value,
        ...(edit ? [req.params.id] : []),
      ]);
      if (!rows.length) return bad(res, "Reading not found.", 404);
      res.status(edit ? 200 : 201).json(rows[0]);
    } catch (e) {
      if (e.code === "23505") {
        const {
          rows: [r],
        } = await db.query(
          "SELECT count(*)::int AS n FROM readings WHERE user_id=$1 AND reading_date=$2",
          [req.userId, date],
        );
        return bad(
          res,
          r.n >= 4
            ? "You can add only 4 readings per day."
            : `You already have an ${SLOTS[slot]} reading for this date.`,
          409,
        );
      }
      if (e.code === "23503") return bad(res, "Please log in again.", 401);
      throw e;
    }
  }
  app.post(
    "/api/readings",
    asyncRoute((req, res) => saveReading(req, res)),
  );
  app.put(
    "/api/readings/:id",
    asyncRoute((req, res) => saveReading(req, res, true)),
  );
  app.delete(
    "/api/readings/:id",
    asyncRoute(async (req, res) => {
      if (!validId(req.params.id)) return bad(res, "Reading not found.", 404);
      const result = await db.query(
        "DELETE FROM readings WHERE user_id=$1 AND id=$2 RETURNING id",
        [req.userId, req.params.id],
      );
      if (!result.rows.length) return bad(res, "Reading not found.", 404);
      res.status(204).end();
    }),
  );
  app.get(
    "/api/reports",
    asyncRoute(async (req, res) => {
      const { date, period = "daily" } = req.query;
      if (!isDate(date) || date > clock())
        return bad(res, "Select a valid date that is not in the future.");
      if (!["daily", "mtd", "monthly"].includes(period))
        return bad(res, "Choose daily, mtd or monthly.");
      const [start, end] = reportRange(date, period),
        params = [req.userId, start, end];
      const filter = "user_id=$1 AND reading_date BETWEEN $2 AND $3";
      const {
        rows: [stats],
      } = await db.query(
        `SELECT max(value) AS highest,min(value) AS lowest,round(avg(value),1)::float8 AS average,count(*)::int AS count FROM readings WHERE ${filter}`,
        params,
      );
      const { rows } = await db.query(
        `SELECT ${ROW} FROM readings WHERE ${filter} ORDER BY ${ORDER}`,
        params,
      );
      res.json({
        period,
        start,
        end,
        ...stats,
        readings: rows
          .reverse()
          .sort(
            (a, b) =>
              a.date.localeCompare(b.date) ||
              Object.keys(SLOTS).indexOf(a.slot) -
                Object.keys(SLOTS).indexOf(b.slot),
          ),
      });
    }),
  );
  app.use((req, res) => bad(res, "Not found.", 404));
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") return bad(res, "Invalid JSON.");
    if (err.type === "entity.too.large")
      return bad(res, "Request is too large.", 413);
    console.error("Request failed:", err.code || err.type || err.name);
    bad(res, "Something went wrong. Please try again.", 500);
  });
  return app;
}
