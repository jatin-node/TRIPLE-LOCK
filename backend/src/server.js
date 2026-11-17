
import "dotenv/config";
import app from "./app.js";
import { validateProductionConfig } from "./config/runtimeConfig.js";
import pool from "./config/database.js";
import { runMaintenance } from "./services/maintenanceService.js";

const PORT = process.env.PORT || 5000;

try {
  validateProductionConfig();
} catch (error) {
  console.error(`Startup configuration error: ${error.message}`);
  process.exit(1);
}

try {
  await pool.query("SELECT 1");
  await pool.query("SELECT 1 FROM login_attempt_buckets LIMIT 0");
  await runMaintenance();
} catch (error) {
  console.error(`Database startup check failed: ${error.code || error.name}. Apply required migrations before starting the API.`);
  process.exit(1);
}

const server = app.listen(PORT, () => {
  console.log("------------------------------------");
  console.log("       TRIPLE-LOCK API SERVER");
  console.log("------------------------------------");
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`Port: ${PORT}`);
  console.log(`Health: http://127.0.0.1:${PORT}/api/health`);
});

const maintenanceTimer = setInterval(() => {
  runMaintenance().catch((error) => {
    console.error(`Scheduled maintenance failed: ${error.code || error.name}`);
  });
}, 60 * 60 * 1000);
maintenanceTimer.unref();

// Handle server errors
server.on("error", (error) => {
  console.error("Server startup error:", error.message);
  process.exit(1);
});

// Graceful shutdown
const shutdown = () => {
  console.log("\nShutting down TRIPLE-LOCK API...");
  clearInterval(maintenanceTimer);

  server.close(async () => {
    await pool.end();
    console.log("Server closed successfully.");
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
