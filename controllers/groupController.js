const db = require("../services/db");
const { genId } = require("../services/db");

exports.createGroup = (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ message: "Group name required" });
    const group = db.insert("groups", {
      name, description: description || "",
      avatar: null, creatorId: req.user.id,
      admins: [req.user.id], members: [req.user.id],
      inviteCode: Math.random().toString(36).slice(2, 10),
      announcements: [],
    });
    res.status(201).json(group);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getGroups = (req, res) => {
  try {
    const currentUser = db.findById("users", req.user.id);
    const archivedGroups = currentUser.archivedGroups || [];
    const groups = db.findAll("groups")
      .filter(g => g.members.includes(req.user.id))
      .map(g => ({ ...g, archived: archivedGroups.includes(g.id) }));
    res.json(groups);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getGroup = (req, res) => {
  const g = db.findById("groups", req.params.id);
  if (!g) return res.status(404).json({ message: "Not found" });
  if (!g.members.includes(req.user.id)) return res.status(403).json({ message: "Not a member of this group" });
  res.json(g);
};

exports.joinGroup = (req, res) => {
  try {
    const g = db.findById("groups", req.params.id);
    if (!g) return res.status(404).json({ message: "Not found" });
    if (g.members.includes(req.user.id)) return res.status(400).json({ message: "Already a member" });
    db.pushToArray("groups", g.id, "members", req.user.id);
    res.json({ message: "Joined" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.joinByInvite = (req, res) => {
  try {
    const { code } = req.params;
    const groups = db.findAll("groups");
    const g = groups.find((gr) => gr.inviteCode === code);
    if (!g) return res.status(404).json({ message: "Invalid invite code" });
    if (!g.members.includes(req.user.id)) db.pushToArray("groups", g.id, "members", req.user.id);
    res.json(db.findById("groups", g.id));
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.leaveGroup = (req, res) => {
  try {
    db.removeFromArray("groups", req.params.id, "members", req.user.id);
    db.removeFromArray("groups", req.params.id, "admins", req.user.id);
    res.json({ message: "Left group" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.removeMember = (req, res) => {
  try {
    const g = db.findById("groups", req.params.id);
    if (!g) return res.status(404).json({ message: "Not found" });
    if (!g.admins.includes(req.user.id)) return res.status(403).json({ message: "Not admin" });
    db.removeFromArray("groups", g.id, "members", req.params.memberId);
    res.json({ message: "Member removed" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.promoteAdmin = (req, res) => {
  try {
    const g = db.findById("groups", req.params.id);
    if (!g || !g.admins.includes(req.user.id)) return res.status(403).json({ message: "Not admin" });
    db.pushToArray("groups", g.id, "admins", req.params.memberId);
    res.json({ message: "Promoted" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.updateGroup = (req, res) => {
  try {
    const g = db.findById("groups", req.params.id);
    if (!g || !g.admins.includes(req.user.id)) return res.status(403).json({ message: "Not admin" });
    const { name, description, avatar } = req.body;
    const updated = db.update("groups", g.id, { name: name || g.name, description: description !== undefined ? description : g.description, avatar: avatar !== undefined ? avatar : g.avatar });
    res.json(updated);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.addAnnouncement = (req, res) => {
  try {
    const g = db.findById("groups", req.params.id);
    if (!g || !g.admins.includes(req.user.id)) return res.status(403).json({ message: "Not admin" });
    const ann = { id: genId(), text: req.body.text, by: req.user.username, at: new Date().toISOString() };
    const updated = db.update("groups", g.id, { announcements: [...(g.announcements || []), ann] });
    res.status(201).json(updated);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};
