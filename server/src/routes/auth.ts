import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, signToken } from "../middleware/auth";
import { AppError, asyncHandler } from "../utils/http";

const router = Router();

// Brute-force protection: 5 failed logins per IP every 15 minutes.
// Successful logins don't count, so a user who types the right password isn't blocked.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many failed login attempts. Try again in 15 minutes." },
});

// Stops one IP from creating accounts in bulk.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many accounts created from this network. Try again later." },
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const publicUser = { id: true, name: true, email: true, role: true } as const;

router.post(
  "/register",
  registerLimiter,
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(body.password, 10);

    // The very first account becomes ADMIN so a fresh install can be set up without seeding.
    const userCount = await prisma.user.count();
    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash,
        role: userCount === 0 ? "ADMIN" : "PHARMACIST",
      },
      select: publicUser,
    });

    res.status(201).json({ token: signToken(user.id, user.role), user });
  }),
);

router.post(
  "/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });

    // Same message for unknown email and wrong password, so nobody can probe which emails exist.
    const ok = user && (await bcrypt.compare(body.password, user.passwordHash));
    if (!user || !ok) throw new AppError(401, "Invalid email or password");

    res.json({
      token: signToken(user.id, user.role),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: publicUser });
    if (!user) throw new AppError(401, "User no longer exists");
    res.json(user);
  }),
);

export default router;
