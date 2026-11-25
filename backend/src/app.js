
import pool from "./config/database.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

import authRoutes from "./routes/authRoutes.js";
import mfaRoutes from "./routes/mfaRoutes.js";
import accountRoutes from "./routes/accountRoutes.js";
import deviceRoutes from "./routes/deviceRoutes.js";
import securityRoutes from "./routes/securityRoutes.js";
import webauthnRoutes from "./routes/webauthnRoutes.js";
import mfaManagementRoutes from "./routes/mfaManagementRoutes.js";

const app = express();

// Security headers
app.use(helmet());

// CORS configuration
const frontendOrigins = new Set([
  process.env.FRONTEND_URL || "http://localhost:5173",
]);
if (process.env.NODE_ENV !== "production") {
  frontendOrigins.add("http://localhost:5173");
  frontendOrigins.add("http://127.0.0.1:5173");
}

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || frontendOrigins.has(origin));
    },
    credentials: true,
  })
);

// Request parsing
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false }));

// Root route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to TRIPLE-LOCK API",
  });
});

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "TRIPLE-LOCK API is running",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/health/db", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.status(200).json({
      success: true,
      message: "Database connection successful",
    });
  } catch (error) {
    console.error("Database health check failed:", error.message);

    res.status(503).json({
      success: false,
      message: "Database connection failed",
    });
  }
});

// Routes here
app.use("/api/auth", authRoutes);
app.use("/api/mfa", mfaRoutes);
app.use("/api/mfa", mfaManagementRoutes);
app.use("/api/users", accountRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/security", securityRoutes);
app.use("/api/webauthn", webauthnRoutes);
app.get("/api/system/version", (req,res) => res.json({success:true,data:{name:"TRIPLE-LOCK API",version:process.env.npm_package_version||"1.0.0"}}));



// Production React frontend hosting
const frontendDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../frontend/dist"
);

app.use(express.static(frontendDist));

app.get("/{*splat}", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(frontendDist, "index.html"), (error) => {
    if (error) next(error);
  });
});
// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Central error handler
app.use((err, req, res, next) => {
  console.error("API Error:", err.message);

  const requestedStatus = err.statusCode || err.status;
  const status = Number.isInteger(requestedStatus) && requestedStatus >= 400 && requestedStatus <= 599
    ? requestedStatus
    : 500;
  const message = status < 500 || err.statusCode ? err.message : "Internal server error";

  res.status(status).json({
    success: false,
    message,
  });
});

export default app;

