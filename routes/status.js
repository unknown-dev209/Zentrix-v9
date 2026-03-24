// routes/status.js
const express = require("express");
const r = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/statusController");
r.post("/", auth, c.updateStatus);
r.get("/users", auth, c.getAllStatuses);
r.post("/story", auth, c.postStory);
r.get("/stories", auth, c.getStories);
r.post("/stories/:id/view", auth, c.viewStory);
r.post("/stories/:id/comments", auth, c.addStoryComment);
r.get("/stories/:storyId/comments", auth, c.getStoryComments);
r.delete("/stories/:storyId/comments/:commentId", auth, c.deleteStoryComment);
r.get("/stories/:storyId/viewers", auth, c.getStoryViewers);
module.exports = r;
