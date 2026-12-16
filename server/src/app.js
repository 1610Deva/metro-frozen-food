import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./modules/auth/auth.routes.js";
import { authenticate, authorize } from "./middleware/auth.js";
import categoryRoutes from "./modules/categories/category.routes.js";
import productRoutes from "./modules/products/product.routes.js";
import branchRoutes from "./modules/branches/branch.routes.js";
import aiRoutes from "./modules/ai/ai.routes.js";
import { catalogSnapshot } from "./modules/ai/catalog-snapshot.js";
import checkoutRoutes from "./modules/checkout/checkout.routes.js";
import paymentRoutes from "./modules/orders/payment.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import { errorHandler } from "./middleware/error.js";

const app = express();

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);

app.use(["/api/admin/products", "/api/admin/categories", "/api/admin/branches", "/api/admin/inventory", "/api/admin/orders"], (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const parseJson = express.json();
app.use((req, res, next) => {
  if (req.method === "POST" && /^\/api\/admin\/products\/image\/?$/i.test(req.path)) return next();
  return parseJson(req, res, next);
});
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
app.use("/api/ai", aiRoutes);
app.get("/api/internal/catalog/snapshot", catalogSnapshot);

app.use("/api/checkout", checkoutRoutes);
app.use("/api/orders", paymentRoutes);
app.use("/api/orders", orderRoutes);

app.use("/api/admin", adminRoutes);
app.get("/api/admin/ping", authenticate, authorize("ADMIN"), (req, res) => {
  res.json({ success: true, message: "Halo admin!" });
});

app.use(errorHandler);

export default app;
