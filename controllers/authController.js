const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../services/db");
const SECRET = process.env.JWT_SECRET || "chatstream_secret";

const sign = (user) => jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: "7d" });
const safe = ({ password, ...u }) => u;

exports.register = async (req, res) => {
  try {
    const { username, password, email, phone } = req.body;
    if (!username || !password) return res.status(400).json({ message: "Username and password required" });
    if (db.findOne("users", { username })) return res.status(400).json({ message: "Username already taken" });

    const hashed = await bcrypt.hash(password, 10);
    const user = db.insert("users", {
      username, email: email || null, phone: phone || null,
      password: hashed,
      bio: "Hey there! I am using ChatStream.",
      avatar: null,
      status: "Online",
      lastSeen: new Date().toISOString(),
      blockedUsers: [],
      starredMessages: [],
      settings: {
        notifications: true, notificationSound: true,
        readReceipts: true, lastSeenVisible: true,
        profilePhotoVisible: "everyone", statusVisible: "contacts",
        theme: "dark", wallpaper: "default", fontSize: "medium",
        enterToSend: true, mediaAutoDownload: true, language: "en",
        twoStepPin: null, storageAutoDelete: false,
      },
    });

    res.status(201).json({ token: sign(user), user: safe(user) });
  } catch (e) {
    console.error(e); res.status(500).json({ message: "Server error" });
  }
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = db.findOne("users", { username });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });
    if (!await bcrypt.compare(password, user.password)) return res.status(400).json({ message: "Invalid credentials" });
    db.update("users", user.id, { status: "Online", lastSeen: new Date().toISOString() });
    res.json({ token: sign(user), user: safe({ ...user, status: "Online" }) });
  } catch (e) {
    res.status(500).json({ message: "Server error" });
  }
};

exports.getMe = (req, res) => {
  const user = db.findById("users", req.user.id);
  if (!user) return res.status(404).json({ message: "Not found" });
  res.json(safe(user));
};

exports.updateProfile = (req, res) => {
  const { bio, username, email, phone } = req.body;
  const updates = {};
  if (bio !== undefined) updates.bio = bio;
  if (email !== undefined) updates.email = email;
  if (phone !== undefined) updates.phone = phone;
  if (username && username !== req.user.username) {
    if (db.findOne("users", { username })) return res.status(400).json({ message: "Username taken" });
    updates.username = username;
  }
  const updated = db.update("users", req.user.id, updates);
  res.json(safe(updated));
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = db.findById("users", req.user.id);
  if (!user) return res.status(404).json({ message: "Not found" });
  if (!await bcrypt.compare(currentPassword, user.password)) return res.status(400).json({ message: "Wrong password" });
  db.update("users", req.user.id, { password: await bcrypt.hash(newPassword, 10) });
  res.json({ message: "Password changed" });
};

exports.deleteAccount = (req, res) => {
  db.delete("users", req.user.id);
  res.json({ message: "Account deleted" });
};
