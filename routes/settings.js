const express = require("express");
const r = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/userController");
r.get("/", auth, c.getSettings);
r.put("/", auth, c.updateSettings);
r.post("/two-step-pin", auth, c.setTwoStepPin);
module.exports = r;
