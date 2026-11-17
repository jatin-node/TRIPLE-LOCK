
import pool from "./config/database.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./routes/authRoutes.js";
import deviceRoutes from "./routes/deviceRoutes.js";
import { requireTrustedOrigin } from "./middleware/originProtection.js";

const app = express();

const proxySetting = process.env.TRUST_PROXY?.trim();
if (proxySetting) {
  const hopCount = Number(proxySetting);
  app.set("trust proxy", Number.isInteger(hopCount) && hopCount >= 0
    ? hopCount
    : proxySetting.split(",").map((value) => value.trim()).filter(Boolean));
}

// Security headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  })
);
app.use(requireTrustedOrigin);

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
app.use("/api/devices", deviceRoutes);


// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Central error handler
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number(err.status);
  const isClientError = Number.isInteger(status) && status >= 400 && status < 500;
  console.error("API request failed:", {
    name: err.name,
    code: err.code,
    status: isClientError ? status : 500,
  });
  const safeMessages = {
    400: "Invalid request",
    413: "Request body is too large",
    415: "Unsupported request content type",
  };
  res.status(isClientError ? status : 500).json({
    success: false,
    message: safeMessages[status] || "Internal server error",
  });
});

export default app;
