// Temporary local browser-test harness, uses an in-memory PostgreSQL engine.
// This is not the production entry point. Never expose this server publicly.
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { createApp } from "./src/app.js";
const db = new PGlite();
await db.exec(
  await readFile(new URL("./src/schema.sql", import.meta.url), "utf8"),
);
const app = createApp({
  db,
  secret: "local-preview-only-secret-not-for-production",
  limitAuth: false,
});
app.listen(5000, "127.0.0.1", () => console.log("Preview API ready"));
