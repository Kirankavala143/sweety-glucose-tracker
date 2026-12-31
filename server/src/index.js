import "dotenv/config";
import { createPool } from "./db.js";
import { createApp } from "./app.js";
const db = createPool();
await db.query("SELECT 1");
const app = createApp({
  db,
  secret: process.env.JWT_SECRET,
  origin: process.env.CLIENT_ORIGIN,
  timezone: process.env.APP_TIMEZONE,
});
const server = app.listen(Number(process.env.PORT || 5000), () =>
  console.log("Sweety API listening"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(async () => {
      await db.end();
      process.exit(0);
    }),
  );
