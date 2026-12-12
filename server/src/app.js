import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./modules/auth/auth.routes.js";
import { authenticate, authorize } from "./middleware/auth.js";
import categoryRoutes from "./modules/categories/category.routes.js";
import productRoutes from "./modules/products/product.routes.js";
import branchRoutes from "./modules/branches/branch.routes.js";

const app = express();

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);

app.use(express.json());
app.use(cookieParser());

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "METRO API is running!",
  });
});

// Auth
app.use("/api/auth", authRoutes);

// Categories
app.use("/api/categories", categoryRoutes);

// Products
app.use("/api/products", productRoutes);

// Branches
app.use("/api/branches", branchRoutes);

// Contoh rute yang dibatasi role (dipakai tim untuk dashboard admin nanti):
// app.use('/api/admin', authenticate, authorize('ADMIN'), adminRoutes)
app.get("/api/admin/ping", authenticate, authorize("ADMIN"), (req, res) => {
  res.json({ success: true, message: "Halo admin!" });
});

// Error handler terakhir
app.use((err, req, res, next) => {
  // eslint-disable-line no-unused-vars
  console.error(err);
  res
    .status(500)
    .json({ success: false, message: "Terjadi kesalahan pada server." });
});

export default app;
