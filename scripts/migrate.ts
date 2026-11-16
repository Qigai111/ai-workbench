import { getDb, closeDb } from "@/db/client";

try {
  getDb();
  console.log("SQLite migrations are up to date.");
} finally {
  closeDb();
}
