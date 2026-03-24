// routes/auth.js
const express = require("express");
const r = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/authController");
r.post("/register", c.register);
r.post("/login", c.login);
r.get("/me", auth, c.getMe);
r.put("/profile", auth, c.updateProfile);
r.put("/change-password", auth, c.changePassword);
r.delete("/account", auth, c.deleteAccount);
module.exports = r;
