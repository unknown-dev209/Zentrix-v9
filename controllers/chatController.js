const db = require("../services/db");

const buildMsg = (base, extra) => ({
  ...base, ...extra,
  timestamp: new Date().toISOString(),
  status: "sent", reactions: {}, deleted: false,
});

exports.getMessages = (req, res) => {
  try {
    const { groupId, userId } = req.query;
    const currentUser = db.findById("users", req.user.id);
    const blockedUsers = currentUser.blockedUsers || [];
    const deletedMessages = currentUser.deletedMessages || [];
    let msgs;
    if (groupId) {
      msgs = db.findAll("messages").filter((m) => m.groupId === groupId && !deletedMessages.includes(m.id));
    } else if (userId) {
      if (blockedUsers.includes(userId)) return res.status(403).json({ message: "User is blocked" });
      msgs = db.getPrivateMessages(req.user.id, userId).filter(m => !deletedMessages.includes(m.id));
    } else {
      msgs = db.findAll("messages").filter((m) => !m.groupId && !m.receiverId && !deletedMessages.includes(m.id));
    }
    res.json(msgs);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getConversations = (req, res) => {
  try {
    const uid = req.user.id;
    const currentUser = db.findById("users", uid);
    const blockedUsers = currentUser.blockedUsers || [];
    const archivedChats = currentUser.archivedChats || [];
    const deletedMessages = currentUser.deletedMessages || [];
    const msgs = db.findAll("private_messages").filter(m => !deletedMessages.includes(m.id));
    const map = {};
    for (const m of msgs) {
      const other = m.senderId === uid ? m.receiverId : m.receiverId === uid ? m.senderId : null;
      if (!other || blockedUsers.includes(other)) continue;
      if (!map[other] || new Date(m.createdAt) > new Date(map[other].last.createdAt)) map[other] = { other, last: m };
    }
    const result = Object.values(map).map(({ other, last }) => {
      const u = db.findById("users", other) || {};
      return {
        userId: other,
        username: u.username || "Unknown",
        avatar: u.avatar || null,
        status: u.status || "Offline",
        lastSeen: u.lastSeen || null,
        lastMessage: last,
        unreadCount: msgs.filter((m) => m.senderId === other && m.receiverId === uid && m.status !== "read").length,
        archived: archivedChats.includes(other),
      };
    }).sort((a, b) => new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt));
    res.json(result);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.sendMessage = (req, res) => {
  try {
    const { text, groupId, receiverId, mediaUrl, mediaType, voiceUrl, voiceDuration, replyTo } = req.body;
    const base = { text: text || null, mediaUrl: mediaUrl || null, mediaType: mediaType || null, voiceUrl: voiceUrl || null, voiceDuration: voiceDuration || null, senderId: req.user.id, senderName: req.user.username, replyTo: replyTo || null };
    let msg;
    if (groupId) msg = db.insert("messages", buildMsg(base, { groupId }));
    else if (receiverId) msg = db.insertPrivateMessage(buildMsg(base, { receiverId }));
    else msg = db.insert("messages", buildMsg(base, { groupId: null, receiverId: null }));
    res.status(201).json(msg);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.deleteMessage = (req, res) => {
  try {
    const { id } = req.params;
    const col = req.query.collection || "private_messages";
    const msg = db.findById(col, id);
    if (!msg) return res.status(404).json({ message: "Not found" });
    if (msg.senderId !== req.user.id) return res.status(403).json({ message: "Forbidden" });
    db.update(col, id, { deleted: true, text: "This message was deleted", mediaUrl: null, voiceUrl: null });
    res.json({ message: "Deleted" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.starMessage = (req, res) => {
  try {
    const { messageId } = req.body;
    const user = db.findById("users", req.user.id);
    const starred = user.starredMessages || [];
    const updated = starred.includes(messageId) ? starred.filter((id) => id !== messageId) : [...starred, messageId];
    db.update("users", req.user.id, { starredMessages: updated });
    res.json({ starred: updated });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.getStarredMessages = (req, res) => {
  try {
    const user = db.findById("users", req.user.id);
    const ids = user.starredMessages || [];
    const allMsgs = [...db.findAll("messages"), ...db.findAll("private_messages")];
    const starred = allMsgs.filter((m) => ids.includes(m.id));
    res.json(starred);
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.editMessage = (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    const col = req.query.collection || "private_messages";
    const msg = db.findById(col, id);
    if (!msg) return res.status(404).json({ message: "Not found" });
    if (msg.senderId !== req.user.id) return res.status(403).json({ message: "Forbidden" });
    if (msg.deleted) return res.status(400).json({ message: "Cannot edit deleted message" });
    db.update(col, id, { text, edited: true, editedAt: new Date().toISOString() });
    res.json({ message: "Edited" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.deleteMessageForMe = (req, res) => {
  try {
    const { id } = req.params;
    const col = req.query.collection || "private_messages";
    const msg = db.findById(col, id);
    if (!msg) return res.status(404).json({ message: "Not found" });
    const user = db.findById("users", req.user.id);
    const deletedForMe = user.deletedMessages || [];
    if (!deletedForMe.includes(id)) {
      db.update("users", req.user.id, { deletedMessages: [...deletedForMe, id] });
    }
    res.json({ message: "Deleted for you" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.archiveChat = (req, res) => {
  try {
    const { userId } = req.body;
    const user = db.findById("users", req.user.id);
    const archived = user.archivedChats || [];
    if (!archived.includes(userId)) {
      db.update("users", req.user.id, { archivedChats: [...archived, userId] });
    }
    res.json({ message: "Chat archived" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.unarchiveChat = (req, res) => {
  try {
    const { userId } = req.body;
    const user = db.findById("users", req.user.id);
    const archived = user.archivedChats || [];
    db.update("users", req.user.id, { archivedChats: archived.filter(id => id !== userId) });
    res.json({ message: "Chat unarchived" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.archiveGroup = (req, res) => {
  try {
    const { groupId } = req.body;
    const user = db.findById("users", req.user.id);
    const archived = user.archivedGroups || [];
    if (!archived.includes(groupId)) {
      db.update("users", req.user.id, { archivedGroups: [...archived, groupId] });
    }
    res.json({ message: "Group archived" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.unarchiveGroup = (req, res) => {
  try {
    const { groupId } = req.body;
    const user = db.findById("users", req.user.id);
    const archived = user.archivedGroups || [];
    db.update("users", req.user.id, { archivedGroups: archived.filter(id => id !== groupId) });
    res.json({ message: "Group unarchived" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};

exports.setDisappearingTimer = (req, res) => {
  try {
    const { id, timer } = req.body;
    const col = req.query.collection || "private_messages";
    const msg = db.findById(col, id);
    if (!msg) return res.status(404).json({ message: "Not found" });
    if (msg.senderId !== req.user.id) return res.status(403).json({ message: "Forbidden" });
    db.update(col, id, { disappearTimer: timer, disappearAt: timer ? new Date(Date.now() + timer * 1000).toISOString() : null });
    res.json({ message: "Timer set" });
  } catch (e) { res.status(500).json({ message: "Server error" }); }
};
