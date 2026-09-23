import { Router } from "express";
import authRoutes from "../modules/auth/auth-routes.js";
const router = Router();

router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to TinyLink API",
  });
});

router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "TinyLink API is healthy",
  });
});
router.use("/auth", authRoutes);

export default router;
