import dotenv from "dotenv";
import pg from "pg";
import { fileURLToPath } from "node:url";

const { Pool } = pg;

dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
  console.error("Unexpected database error:", error.message);
});

export default pool;