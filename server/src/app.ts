import express from "express";
import cors from "cors";
import { env } from "./env";
import authRoutes from "./routes/auth";
import medicineRoutes from "./routes/medicines";
import stockRoutes from "./routes/stock";
import reportRoutes from "./routes/reports";
import { errorHandler, notFound } from "./middleware/error";

export const app = express();

// On Render (and most hosts) requests come through a proxy. Without this,
// the rate limiter would see every user as the same IP.
app.set("trust proxy", 1);

app.use(cors({ origin: env.CLIENT_ORIGIN, exposedHeaders: ["Content-Disposition"] }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/medicines", medicineRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/reports", reportRoutes);

app.use(notFound);
app.use(errorHandler);
