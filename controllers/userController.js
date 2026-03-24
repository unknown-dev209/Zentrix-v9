const db = require("../services/db");

// ── User Controller ──────────────────────────────────────────────────────────
exports.getAllUsers = (req, res) => {
  try {
    const currentUser = db.findById("users", req.user.id);
    const blockedUsers = currentUser.blockedUsers || [];
    const users = db.findAll("users")
      .filter(u => !blockedUsers.includes(u.id) && u.id !== req.user.id)
      .map(({ password, phone, ...u }) => {
        const settings = u.settings || {};
        if (settings.profilePhotoVisible === "nobody") u.avatar = null;
        if (settings.statusVisible === "nobody") u.status = "Offline";
        return u;
      });
    res.json(users);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.searchUsers = (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.status(400).json({ message: "Query required" });
    const currentUser = db.findById("users", req.user.id);
    const blockedUsers = currentUser.blockedUsers || [];
    const results = db.searchUsers(query)
      .filter(u => !blockedUsers.includes(u.id) && u.id !== req.user.id);
    res.json(results);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getUser = (req, res) => {
  try {
    const user = db.findById("users", req.params.id);
    if (!user) return res.status(404).json({ message: "Not found" });
    const currentUser = db.findById("users", req.user.id);
    const blockedUsers = currentUser.blockedUsers || [];
    if (blockedUsers.includes(user.id)) return res.status(403).json({ message: "User is blocked" });
    const { password, phone, ...u } = user;
    const settings = u.settings || {};
    if (settings.profilePhotoVisible === "nobody") u.avatar = null;
    if (settings.statusVisible === "nobody") u.status = "Offline";
    res.json(u);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.blockUser = (req, res) => {
  try {
    db.pushToArray("users", req.user.id, "blockedUsers", req.params.id);
    res.json({ message: "Blocked" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.unblockUser = (req, res) => {
  try {
    db.removeFromArray("users", req.user.id, "blockedUsers", req.params.id);
    res.json({ message: "Unblocked" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getBlockedUsers = (req, res) => {
  try {
    const user = db.findById("users", req.user.id);
    const blocked = (user.blockedUsers || []).map((id) => {
      const u = db.findById("users", id);
      return u ? { id: u.id, username: u.username, avatar: u.avatar } : null;
    }).filter(Boolean);
    res.json(blocked);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

// ── Settings Controller ──────────────────────────────────────────────────────
exports.getSettings = (req, res) => {
  try {
    const user = db.findById("users", req.user.id);
    res.json(user.settings || {});
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.updateSettings = (req, res) => {
  try {
    const user = db.findById("users", req.user.id);
    const current = user.settings || {};
    const updated = db.update("users", req.user.id, { settings: { ...current, ...req.body } });
    res.json(updated.settings);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.setTwoStepPin = async (req, res) => {
  try {
    const { pin } = req.body;
    const bcrypt = require("bcryptjs");
    const hashed = pin ? await bcrypt.hash(pin, 10) : null;
    const user = db.findById("users", req.user.id);
    const settings = user.settings || {};
    db.update("users", req.user.id, { settings: { ...settings, twoStepPin: hashed } });
    res.json({ message: pin ? "PIN set" : "PIN removed" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};
