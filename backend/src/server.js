
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import prisma from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";

const app = express();
const PORT = Number(process.env.PORT || 5000);

if (!process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32) {
  throw new Error("Configure a strong JWT_SECRET in .env");
}

app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL ||
    "http://localhost:5173",
}));

app.use(express.json({ limit: "100kb" }));

app.get("/", (req, res) => {
  res.json({
    name: "TenantOS API",
    version: "1.0.0",
    status: "Running",
  });
});

app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      status: "healthy",
      database: "connected",
      service: "TenantOS API",
    });
  } catch {
    res.status(503).json({
      status: "unhealthy",
      database: "disconnected",
    });
  }
});

app.use("/api/auth", authRoutes);

app.use((req, res) => {
  res.status(404).json({
    message: "API route not found",
  });
});

app.use((error, req, res, next) => {
  console.error(error.name, error.code || "");

  if (error.code === "P2002") {
    return res.status(409).json({
      message: "Record already exists",
    });
  }

  if (error.status === 400) {
    return res.status(400).json({
      message: "Invalid request",
    });
  }

  res.status(500).json({
    message: "Internal server error",
  });
});

async function startServer() {
  try {
    await prisma.$connect();

    app.listen(PORT, "127.0.0.1", () => {
      console.log("--------------------------------");
      console.log("TenantOS Backend Started");
      console.log(`API: http://localhost:${PORT}`);
      console.log("PostgreSQL: Connected");
      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("Backend startup failed:", error.name);
    await prisma.$disconnect();
    process.exit(1);
  }
}

startServer();