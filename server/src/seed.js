import bcrypt from "bcrypt";
import { createPool } from "./db.js";
import { today } from "./validation.js";
const pool = createPool();
const db = await pool.connect();
try {
  await db.query("BEGIN");
  const hash = await bcrypt.hash("DemoSweety123!", 12);
  const { rows } = await db.query(
    "INSERT INTO users(name,email,password_hash) VALUES('Demo Patient','demo@example.test',$1) ON CONFLICT(email) DO NOTHING RETURNING id",
    [hash],
  );
  if (!rows.length) {
    console.log("Demo user already exists; no data changed.");
  } else {
    const date = new Date(today(process.env.APP_TIMEZONE) + "T00:00:00Z");
    for (let i = 0; i < 8; i++) {
      const day = new Date(date);
      day.setUTCDate(day.getUTCDate() - i);
      for (const [j, slot] of [
        "fasting",
        "breakfast",
        "lunch",
        "dinner",
      ].entries()) {
        await db.query(
          "INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4)",
          [
            rows[0].id,
            day.toISOString().slice(0, 10),
            slot,
            90 + j * 14 + i * 3,
          ],
        );
      }
    }
    console.log("Demo user: demo@example.test / DemoSweety123! (local only)");
  }
  await db.query("COMMIT");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  db.release();
  await pool.end();
}
