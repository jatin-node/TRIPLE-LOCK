
import "dotenv/config";
import app from "./app.js";

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log("------------------------------------");
  console.log("       TRIPLE-LOCK API SERVER");
  console.log("------------------------------------");
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`Port: ${PORT}`);
  console.log(`Health: http://127.0.0.1:${PORT}/api/health`);
});

// Handle server errors
server.on("error", (error) => {
  console.error("Server startup error:", error.message);
  process.exit(1);
});

// Graceful shutdown
const shutdown = () => {
  console.log("\nShutting down TRIPLE-LOCK API...");

  server.close(() => {
    console.log("Server closed successfully.");
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
