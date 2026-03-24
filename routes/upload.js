const express = require("express");
const r = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/uploadController");
r.post("/:type", auth, c.uploadMiddleware, c.uploadFile);
module.exports = r;
