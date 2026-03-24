require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const cors = require("cors");
const bodyParser = require("body-parser");
const fs = require("fs");
const db = require("./services/db");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET","POST","PUT","DELETE"] },
  maxHttpBufferSize: 20e6,
});

app.use(cors());
app.use(bodyParser.json({ limit: "20mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "20mb" }));
app.use(express.static(path.join(__dirname, "public")));

["avatars","media","status","voice"].forEach(d => {
  const dir = path.join(__dirname, "public/uploads", d);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use("/api/auth",     require("./routes/auth"));
app.use("/api/users",    require("./routes/users"));
app.use("/api/chat",     require("./routes/chat"));
app.use("/api/groups",   require("./routes/groups"));
app.use("/api/status",   require("./routes/status"));
app.use("/api/upload",   require("./routes/upload"));
app.use("/api/settings", require("./routes/settings"));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public/index.html")));

const socketMap = {};

io.on("connection", socket => {
  socket.on("register_user", userId => {
    socketMap[userId] = socket.id;
    socket.userId = userId;
    db.update("users", userId, { status: "Online", lastSeen: new Date().toISOString() });
    io.emit("presence", { userId, online: true });
  });

  socket.on("join_room", room => socket.join(room));

  socket.on("send_message", data => {
    const base = {
      text: data.text || null, mediaUrl: data.mediaUrl || null,
      mediaType: data.mediaType || null, voiceUrl: data.voiceUrl || null,
      voiceDuration: data.voiceDuration || null, senderId: data.senderId,
      senderName: data.senderName, replyTo: data.replyTo || null,
      timestamp: new Date().toISOString(), status: "sent", reactions: {}, deleted: false,
    };
    let msg;
    if (data.groupId) {
      msg = db.insert("messages", { ...base, groupId: data.groupId });
      io.to(data.groupId).emit("receive_message", msg);
    } else if (data.receiverId) {
      msg = db.insertPrivateMessage({ ...base, receiverId: data.receiverId });
      const rs = socketMap[data.receiverId];
      if (rs) {
        io.to(rs).emit("receive_message", msg);
        setTimeout(() => {
          db.update("private_messages", msg.id, { status: "delivered" });
          socket.emit("msg_status", { id: msg.id, status: "delivered" });
        }, 150);
      }
      socket.emit("receive_message", msg);
    } else {
      msg = db.insert("messages", { ...base });
      io.emit("receive_message", msg);
    }
  });

  socket.on("msg_read", ({ id, col, senderId }) => {
    db.update(col || "private_messages", id, { status: "read" });
    const ss = socketMap[senderId];
    if (ss) io.to(ss).emit("msg_status", { id, status: "read" });
  });

  socket.on("react", ({ id, emoji, userId, col, groupId, receiverId }) => {
    const collection = col || (groupId ? "messages" : "private_messages");
    const msg = db.findById(collection, id);
    if (!msg) return;
    const rx = { ...(msg.reactions || {}) };
    if (!rx[emoji]) rx[emoji] = [];
    rx[emoji] = rx[emoji].includes(userId) ? rx[emoji].filter(u => u !== userId) : [...rx[emoji], userId];
    if (!rx[emoji].length) delete rx[emoji];
    db.update(collection, id, { reactions: rx });
    const payload = { id, reactions: rx };
    if (groupId) io.to(groupId).emit("reaction", payload);
    else { socket.emit("reaction", payload); const rs = socketMap[receiverId]; if (rs) io.to(rs).emit("reaction", payload); }
  });

  socket.on("delete_msg", ({ id, groupId, receiverId }) => {
    const col = groupId ? "messages" : "private_messages";
    db.update(col, id, { deleted: true, text: "This message was deleted", mediaUrl: null, voiceUrl: null });
    const p = { id };
    if (groupId) io.to(groupId).emit("msg_deleted", p);
    else { socket.emit("msg_deleted", p); const rs = socketMap[receiverId]; if (rs) io.to(rs).emit("msg_deleted", p); }
  });

  socket.on("typing", d => {
    if (d.groupId) socket.to(d.groupId).emit("typing", d);
    else { const s = socketMap[d.receiverId]; if (s) io.to(s).emit("typing", d); }
  });
  socket.on("stop_typing", d => {
    if (d.groupId) socket.to(d.groupId).emit("stop_typing", d);
    else { const s = socketMap[d.receiverId]; if (s) io.to(s).emit("stop_typing", d); }
  });

  socket.on("call_user", ({ to, from, fromName, callType, offer }) => {
    const s = socketMap[to];
    if (s) { io.to(s).emit("incoming_call", { from, fromName, callType, offer }); socket.emit("call_ringing"); }
    else socket.emit("call_error", { message: "User is not online" });
  });
  socket.on("call_answer",   ({ to, answer })   => { const s=socketMap[to]; if(s) io.to(s).emit("call_answered",  {answer}); });
  socket.on("call_reject",   ({ to })           => { const s=socketMap[to]; if(s) io.to(s).emit("call_rejected"); });
  socket.on("call_end",      ({ to })           => { const s=socketMap[to]; if(s) io.to(s).emit("call_ended"); });
  socket.on("ice_candidate", ({ to, candidate })=> { const s=socketMap[to]; if(s) io.to(s).emit("ice_candidate",{candidate,from:socket.userId}); });

  socket.on("status_update", d => io.emit("status_changed", { ...d, at: new Date().toISOString() }));
  socket.on("story_posted",  d => io.emit("new_story", d));

  socket.on("disconnect", () => {
    if (socket.userId) {
      delete socketMap[socket.userId];
      const ls = new Date().toISOString();
      db.update("users", socket.userId, { status: "Offline", lastSeen: ls });
      io.emit("presence", { userId: socket.userId, online: false, lastSeen: ls });
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`\n🚀  ChatStream → http://localhost:${PORT}\n`));
