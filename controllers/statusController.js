const db = require("../services/db");

// ── Status/Story Controller ──────────────────────────────────────────────────
exports.updateStatus = (req, res) => {
  try {
    const { status } = req.body;
    const updated = db.update("users", req.user.id, { status, statusUpdatedAt: new Date().toISOString() });
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json({ status: updated.status });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getAllStatuses = (req, res) => {
  try {
    const users = db.findAll("users").map(({ password, ...u }) => u);
    res.json(users);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.postStory = (req, res) => {
  try {
    const { mediaUrl, mediaType, text, bgColor } = req.body;
    const story = db.insert("stories", {
      userId: req.user.id,
      username: req.user.username,
      mediaUrl: mediaUrl || null,
      mediaType: mediaType || "text",
      text: text || null,
      bgColor: bgColor || "#6C3EF4",
      views: [],
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
    res.status(201).json(story);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getStories = (req, res) => {
  try {
    const now = new Date();
    const stories = db.findAll("stories").filter((s) => new Date(s.expiresAt) > now);
    // Group by user
    const grouped = {};
    for (const s of stories) {
      if (!grouped[s.userId]) grouped[s.userId] = { userId: s.userId, username: s.username, stories: [] };
      grouped[s.userId].stories.push(s);
    }
    res.json(Object.values(grouped));
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.viewStory = (req, res) => {
  try {
    const story = db.findById("stories", req.params.id);
    if (!story) return res.status(404).json({ message: "Not found" });
    const views = story.views || [];
    if (!views.includes(req.user.id)) db.update("stories", req.params.id, { views: [...views, req.user.id] });
    res.json({ message: "Viewed" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.addStoryComment = (req, res) => {
  try {
    const { storyId, text } = req.body;
    const story = db.findById("stories", storyId);
    if (!story) return res.status(404).json({ message: "Story not found" });
    const comment = {
      id: db.genId(),
      userId: req.user.id,
      username: req.user.username,
      avatar: req.user.avatar || null,
      text,
      createdAt: new Date().toISOString(),
    };
    const comments = story.comments || [];
    db.update("stories", storyId, { comments: [...comments, comment] });
    res.status(201).json(comment);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getStoryComments = (req, res) => {
  try {
    const { storyId } = req.params;
    const story = db.findById("stories", storyId);
    if (!story) return res.status(404).json({ message: "Story not found" });
    res.json(story.comments || []);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.deleteStoryComment = (req, res) => {
  try {
    const { storyId, commentId } = req.params;
    const story = db.findById("stories", storyId);
    if (!story) return res.status(404).json({ message: "Story not found" });
    const comment = (story.comments || []).find(c => c.id === commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });
    if (comment.userId !== req.user.id && story.userId !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const updated = (story.comments || []).filter(c => c.id !== commentId);
    db.update("stories", storyId, { comments: updated });
    res.json({ message: "Comment deleted" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getStoryViewers = (req, res) => {
  try {
    const { storyId } = req.params;
    const story = db.findById("stories", storyId);
    if (!story) return res.status(404).json({ message: "Story not found" });
    if (story.userId !== req.user.id) {
      return res.status(403).json({ message: "Only the story owner can see viewers" });
    }
    const viewers = (story.views || []).map(userId => {
      const user = db.findById("users", userId);
      return { userId, username: user?.username || "Unknown", avatar: user?.avatar || null };
    });
    res.json(viewers);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};
