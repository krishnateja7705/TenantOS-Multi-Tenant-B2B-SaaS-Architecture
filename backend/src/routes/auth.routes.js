
import { Router } from "express";
import {
  register,
  login,
} from "../controllers/auth.controller.js";

import {
  authenticate,
} from "../middleware/auth.middleware.js";

const router = Router();

// Local-development abuse protection; applies to public auth endpoints only.
const attempts = new Map();
const WINDOW = 60_000;
function limitAuth(req, res, next) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const key = req.ip || req.socket.remoteAddress;
  const entry = attempts.get(key) || { count: 0, until: now + WINDOW };
  if (entry.count >= 60) {
    res.set("Retry-After", String(Math.ceil((entry.until - now) / 1000)));
    return res.status(429).json({ message: "Too many authentication requests. Try again shortly." });
  }
  entry.count++;
  attempts.set(key, entry);
  next();
}
router.post("/register", limitAuth, register);
router.post("/login", limitAuth, login);

router.get("/me", authenticate, (req, res) => {
  res.json({
    user: req.user,
  });
});

export default router;