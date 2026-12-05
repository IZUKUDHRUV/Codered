import { Router } from "express";
import bcrypt from "bcryptjs";
import { db } from "../db.js";
import { requireAuth, signToken } from "../middleware/auth.js";

const router = Router();

router.post("/login", (req, res) => {
  const { identifier, email, password } = req.body || {};
  const loginKey = String(identifier ?? email ?? "").trim();
  if (!loginKey || !password) {
    return res.status(400).json({ error: "Username/email and password are required" });
  }

  const user = db
    .prepare("SELECT * FROM users WHERE lower(username) = lower(?) OR lower(email) = lower(?)")
    .get(loginKey, loginKey);

  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: "Invalid username/email or password" });
  }

  const safeUser = {
    id: user.id,
    username: user.username || user.email,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  return res.json({ token: signToken(safeUser), user: safeUser });
});

router.post("/register", (req, res) => {
  const { name, email, username, password, role = "learner" } = req.body || {};
  if (!name || !email || !password || String(password).length < 6) {
    return res
      .status(400)
      .json({ error: "Name, email, and password (min 6 chars) are required" });
  }

  const cleanRole = role === "trainer" ? "trainer" : "learner";
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = String(username || cleanEmail.split("@")[0]).trim();

  const existing = db
    .prepare("SELECT id FROM users WHERE lower(email) = ? OR lower(username) = lower(?)")
    .get(cleanEmail, cleanUsername);
  if (existing) {
    return res.status(409).json({ error: "Email or username already registered" });
  }

  const hash = bcrypt.hashSync(String(password), 10);
  const info = db
    .prepare("INSERT INTO users (username, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)")
    .run(cleanUsername, String(name).trim(), cleanEmail, hash, cleanRole);

  if (cleanRole === "learner") {
    db.prepare(
      "INSERT INTO learner_profiles (user_id, initial_weeks, hours_per_day, on_job_hours_week) VALUES (?, 3, 6, 3)"
    ).run(info.lastInsertRowid);
  }

  const safeUser = {
    id: info.lastInsertRowid,
    username: cleanUsername,
    name: String(name).trim(),
    email: cleanEmail,
    role: cleanRole,
  };
  return res.status(201).json({ token: signToken(safeUser), user: safeUser });
});

router.get("/me", requireAuth, (req, res) => {
  const user = db
    .prepare("SELECT id, username, name, email, role, created_at FROM users WHERE id = ?")
    .get(req.user.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  return res.json({ user });
});

export default router;
