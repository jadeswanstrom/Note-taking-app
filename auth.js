// auth.router.js (server-side)
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const router = express.Router();

// Reuse existing model if already compiled
const User = mongoose.models.User || mongoose.model(
  "User",
  new mongoose.Schema({
    name: { type: String, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
  }, { timestamps: true })
);

function sign(userId) {
  if (!process.env.JWT_SECRET) throw new Error("Missing JWT_SECRET");
  return jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// POST /api/auth/register
router.post("/register", async (req, res, next) => {
  try {
    const { name = "", email = "", password = "" } = req.body || {};
    if (!email || !password) return res.status(400).json({ message: "Email and password required" });

    const exists = await User.findOne({ email });
    if (exists) return res.status(409).json({ message: "Email already in use" });

    const passwordHash = await bcrypt.hash(password, 12);
    const u = await User.create({ name, email, passwordHash });
    res.json({ token: sign(u._id), user: { id: u._id, name: u.name, email: u.email } });
  } catch (e) { next(e); }
});

// POST /api/auth/login
router.post("/login", async (req, res, next) => {
  try {
    const { email = "", password = "" } = req.body || {};
    const u = await User.findOne({ email });
    if (!u) return res.status(401).json({ message: "Invalid email or password" });

    const ok = await bcrypt.compare(password, u.passwordHash);
    if (!ok) return res.status(401).json({ message: "Invalid email or password" });

    res.json({ token: sign(u._id), user: { id: u._id, name: u.name, email: u.email } });
  } catch (e) { next(e); }
});

module.exports = router;
