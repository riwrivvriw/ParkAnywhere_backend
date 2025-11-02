const express = require("express");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const authMiddleware = require("../middleware/auth"); // JWT check
const router = express.Router();

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// JWT
function createAccessToken(user) {
  return jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET, { expiresIn: "15m" });
}

function createRefreshToken(user) {
  return jwt.sign({ id: user._id, username: user.username }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
}

// =====================
// REGISTER
// =====================
router.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "username and password required" });

    const exists = await User.findOne({ username });
    if (exists) return res.status(400).json({ error: "Username already exists" });

    const user = new User({ username, password });
    await user.save();
    res.status(201).json({ message: "User registered successfully", userId: user._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Registration failed" });
  }
});

// =====================
// LOGIN
// =====================
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "username and password required" });

    const user = await User.findOne({ username });
    if (!user || !(await user.comparePassword(password))) return res.status(400).json({ error: "Invalid username or password" });

    const accessToken = createAccessToken(user);
    const refreshToken = createRefreshToken(user);

    // เก็บ refresh token ล่าสุดเพียงตัวเดียว
    user.refreshTokens = [refreshToken];
    await user.save();

    res.json({ accessToken, refreshToken, username: user.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

// =====================
// GOOGLE LOGIN
// =====================
router.post("/google-login", async (req, res) => {
  try {
    const { tokenId } = req.body;
    if (!tokenId) return res.status(400).json({ error: "tokenId required" });

    const ticket = await client.verifyIdToken({ idToken: tokenId, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();

    const googleId = payload.sub;
    const email = payload.email;
    const username = payload.name || email;

    let user = await User.findOne({ googleId });
    if (!user) {
      user = new User({ username, googleId, email, password: "", refreshTokens: [] });
      await user.save();
    }

    const accessToken = createAccessToken(user);
    const refreshToken = createRefreshToken(user);

    // เก็บ refresh token ล่าสุดเพียงตัวเดียว
    user.refreshTokens = [refreshToken];
    await user.save();

    res.json({ accessToken, refreshToken, username: user.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Google login failed" });
  }
});

// =====================
// PROFILE
// =====================
router.get("/profile", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password -refreshTokens");
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

module.exports = router;
